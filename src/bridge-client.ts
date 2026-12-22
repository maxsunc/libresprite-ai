import type { ChildProcess } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { randomUUID } from "node:crypto";
import { createConnection, type Socket } from "node:net";

export type BridgeResult = Record<string, unknown>;

export class BridgeError extends Error {
  constructor(public readonly code: string, message: string, public readonly data: BridgeResult = {}) {
    super(message);
    this.name = "BridgeError";
  }
}

/** One request at a time. A timeout/disconnect never automatically retries an
 * edit: the editor may already have committed it. Reconnect and inspect first. */
export class BridgeClient {
  private socket?: Socket;
  private input = "";
  private queue: Promise<unknown> = Promise.resolve();
  private closed = false;
  private pending?: {
    id: string;
    resolve: (value: BridgeResult) => void;
    reject: (error: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  };
  sessionId?: string;
  assetRoot?: string;
  private supportedMethods?: ReadonlySet<string>;

  constructor(readonly socketPath: string, private readonly timeoutMs = 10_000) {}

  supports(method: string): boolean { return this.supportedMethods?.has(method) ?? false; }

  request(method: string, params: BridgeResult = {}, signal?: AbortSignal): Promise<BridgeResult> {
    return this.enqueue(() => this.send(method, params, signal));
  }

  // Hold the request queue until we have verified the new process. Only retry
  // missing/refused endpoints during startup, never a sent request or an edit.
  connectLaunched(child: Pick<ChildProcess, "pid" | "exitCode" | "signalCode">, logPath: string, signal?: AbortSignal): Promise<BridgeResult> {
    return this.enqueue(async () => {
      const deadline = Date.now() + 30_000;
      const details = { pid: child.pid, logPath };
      while (true) {
        if (child.exitCode !== null || child.signalCode !== null)
          throw new BridgeError("LAUNCH_FAILED", "Editor exited before connecting. Check its log.", details);
        try {
          const status = await this.send("status", {}, signal);
          if (status.pid !== child.pid || status.connected !== true || status.paused === true) {
            const error = new BridgeError("EDITOR_MISMATCH", "Expected the newly launched, edit-ready editor. Check the endpoint and rebuild the matching editor and server.", details);
            this.fail(error);
            throw error;
          }
          return status;
        } catch (error) {
          if (!(error instanceof BridgeError) || error.code !== "CONNECTION_FAILED" ||
              !["ENOENT", "ECONNREFUSED"].includes(String(error.data.errno))) throw error;
          if (Date.now() >= deadline)
            throw new BridgeError("LAUNCH_TIMEOUT", "Editor started but its bridge is unavailable. Check the log and use libresprite_connect before launching again.", details);
          await delay(100, undefined, { signal });
        }
      }
    });
  }

  private enqueue(operation: () => Promise<BridgeResult>): Promise<BridgeResult> {
    const next = this.queue.then(operation);
    this.queue = next.catch(() => undefined);
    return next;
  }

  close(): void {
    this.closed = true;
    this.fail(new BridgeError("DISCONNECTED", "Bridge connection closed; no requests were retried."));
  }

  private fail(error: Error): void {
    const pending = this.pending;
    this.pending = undefined;
    if (pending) {
      clearTimeout(pending.timer);
      pending.reject(error);
    }
    const socket = this.socket;
    this.socket = undefined;
    socket?.destroy();
    this.input = "";
    // Do not carry a session token into a new connection/process.
    this.sessionId = undefined;
    this.assetRoot = undefined;
    this.supportedMethods = undefined;
  }

  private async connect(): Promise<void> {
    if (this.closed) throw new BridgeError("DISCONNECTED", "This bridge client has been closed.");
    if (this.socket && !this.socket.destroyed) return;
    await new Promise<void>((resolve, reject) => {
      const socket = createConnection(this.socketPath);
      this.socket = socket;
      const timer = setTimeout(() => {
        reject(new BridgeError("CONNECT_TIMEOUT", "Could not connect to the LibreSprite bridge."));
        this.fail(new BridgeError("CONNECT_TIMEOUT", "Bridge connection timed out."));
      }, this.timeoutMs);
      socket.once("connect", () => {
        clearTimeout(timer);
        resolve();
      });
      socket.on("error", (error: NodeJS.ErrnoException) => {
        clearTimeout(timer);
        reject(new BridgeError("CONNECTION_FAILED", error.message, { errno: error.code }));
        if (this.socket === socket) this.fail(this.pending
          ? new BridgeError("OUTCOME_UNKNOWN", `Bridge connection failed during an operation (${error.message}). It may have completed; reconnect and inspect before another edit.`)
          : new BridgeError("CONNECTION_FAILED", error.message));
      });
      socket.on("close", () => {
        clearTimeout(timer);
        reject(new BridgeError("DISCONNECTED", "LibreSprite disconnected."));
        if (this.socket === socket) this.fail(new BridgeError("OUTCOME_UNKNOWN", "LibreSprite disconnected. An in-flight edit may have completed; reconnect and inspect before issuing another edit."));
      });
      socket.setEncoding("utf8");
      socket.on("data", (data: string) => {
        if (this.socket !== socket) return;
        this.input += data;
        if (Buffer.byteLength(this.input) > 8 * 1024 * 1024 + 1) {
          this.fail(new BridgeError("INVALID_RESPONSE", "Bridge response exceeds the protocol limit."));
          return;
        }
        const newline = this.input.indexOf("\n");
        if (newline < 0) return;
        const line = this.input.slice(0, newline);
        this.input = this.input.slice(newline + 1);
        try {
          const response = JSON.parse(line) as {
            jsonrpc?: string;
            id?: unknown;
            result?: BridgeResult;
            error?: { message?: string; data?: { code?: string; [key: string]: unknown } };
          };
          const pending = this.pending;
          if (!pending || response.jsonrpc !== "2.0" || response.id !== pending.id || this.input.length) {
            throw new Error("Unexpected response ID, protocol, or extra data.");
          }
          clearTimeout(pending.timer);
          this.pending = undefined;
          if (response.error) {
            pending.reject(new BridgeError(response.error.data?.code ?? "BRIDGE_ERROR", response.error.message ?? "Native bridge failed.", response.error.data ?? {}));
          } else if (response.result && typeof response.result === "object" && !Array.isArray(response.result)) {
            pending.resolve(response.result);
          } else {
            pending.reject(new BridgeError("INVALID_RESPONSE", "Native bridge returned an invalid result."));
            this.fail(new BridgeError("INVALID_RESPONSE", "Invalid result."));
          }
        } catch (error) {
          this.fail(new BridgeError("INVALID_RESPONSE", error instanceof Error ? error.message : "Invalid JSON response."));
        }
      });
    });
  }

  private async send(method: string, params: BridgeResult, signal?: AbortSignal): Promise<BridgeResult> {
    if (signal?.aborted) throw new BridgeError("ABORTED", "Request cancelled before sending; no edit was applied.", { notStarted: true });
    if (method !== "status" && !this.sessionId) {
      throw new BridgeError("NOT_CONNECTED", "Use libresprite_launch for a new editor or libresprite_connect for an existing editor before editing.");
    }
    if (method === "status") await this.connect();
    if (signal?.aborted) throw new BridgeError("ABORTED", "Request cancelled before sending; no edit was applied.", { notStarted: true });
    if (this.closed || !this.socket || this.socket.destroyed) {
      throw new BridgeError("DISCONNECTED", "Bridge connection closed before the request was sent.");
    }
    if (method !== "status" && this.supportedMethods && !this.supportedMethods.has(method)) {
      throw new BridgeError("UNSUPPORTED_METHOD", `This editor does not support ${method}. Rebuild LibreSprite and launch a NEW development window; running windows keep their old bridge.`);
    }
    // Capture the token at execution time, not when a request entered the queue.
    const payload = method === "status" ? params : { ...params, sessionId: this.sessionId };
    const id = randomUUID();
    const line = JSON.stringify({ jsonrpc: "2.0", id, method, params: payload }) + "\n";
    if (Buffer.byteLength(line) > 1024 * 1024) throw new BridgeError("REQUEST_TOO_LARGE", "Split the edit into smaller batches.");
    const result = await new Promise<BridgeResult>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.fail(new BridgeError("OUTCOME_UNKNOWN", "Bridge timed out. The operation may have completed; reconnect and inspect. No automatic retry was attempted."));
      }, this.timeoutMs);
      this.pending = { id, resolve, reject, timer };
      this.socket!.write(line);
    });
    if (method === "status") {
      if (result.protocolVersion !== 1 || typeof result.sessionId !== "string") {
        this.fail(new BridgeError("PROTOCOL_MISMATCH", "Unsupported native bridge version."));
        throw new BridgeError("PROTOCOL_MISMATCH", "Unsupported native bridge version.");
      }
      this.sessionId = result.sessionId;
      this.assetRoot = typeof result.assetRoot === "string" ? result.assetRoot : undefined;
      if (Array.isArray(result.methods) && result.methods.every((method) => typeof method === "string")) {
        this.supportedMethods = new Set(result.methods as string[]);
      }
    }
    return result;
  }
}
