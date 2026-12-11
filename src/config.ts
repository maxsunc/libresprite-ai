// GPL-2.0-only. Packaged defaults never write inside the installed application.
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ServerOptions } from "./server.js";
import { windowsPipeName } from "./endpoint.js";

export function resolveOptions(root: string, env: NodeJS.ProcessEnv = process.env): ServerOptions {
  const port = env.LIBRESPRITE_MODEL_PORT;
  if (port && (!/^[1-9][0-9]{3,4}$/.test(port) || Number(port) < 1024 || Number(port) > 65535))
    throw new Error("LIBRESPRITE_MODEL_PORT must be an integer from 1024 to 65535.");
  const packaged = existsSync(path.join(root, "package-layout.json"));
  return {
    ...(port ? { modelPort: Number(port) } : {}),
    socketPath: process.platform === "win32"
      ? env.LIBRESPRITE_SOCKET ?? windowsPipeName(root)
      : path.resolve(env.LIBRESPRITE_SOCKET ?? (packaged
        ? path.join(os.tmpdir(), `lsai-${process.getuid?.() ?? "user"}`, "b.sock")
        : path.join(root, ".runtime/bridge.sock"))),
    executable: path.resolve(env.LIBRESPRITE_EXECUTABLE ?? (packaged
      ? process.platform === "win32" ? path.join(root, "../LibreSprite-AI.exe") : path.join(root, "../LibreSprite AI.app/Contents/MacOS/libresprite")
      : path.join(root, `build/libresprite/bin/libresprite${process.platform === "win32" ? ".exe" : ""}`))),
    assetRoot: path.resolve(env.LIBRESPRITE_ASSET_ROOT ?? (packaged
      ? path.join(os.homedir(), "Pictures/LibreSprite AI MCP") : path.join(root, "assets"))),
  };
}
