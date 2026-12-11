// GPL-2.0-only. MCP compositions over the existing bridge, with no new native methods.
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { BridgeError, type BridgeResult } from "./bridge-client.js";
import { referenceInput, reference, reviewInput, review } from "./sprite-review.js";
import { motionInput, motion } from "./motion.js";
import { patchInput, patch } from "./pixels.js";
import { candidateInput, candidate } from "./candidate.js";

export function registerArtTools(
  server: McpServer,
  root: () => Promise<string>,
  request: (method: string, args: BridgeResult, signal: AbortSignal) => Promise<BridgeResult>,
  port?: number,
) {
  const read = { readOnlyHint: true, openWorldHint: false };
  async function run(task: () => BridgeResult | Promise<BridgeResult>) {
    try {
      const { pngBase64, ...result } = await task();
      return {
        content: [
          { type: "text" as const, text: JSON.stringify(result) },
          ...(typeof pngBase64 === "string"
            ? [{ type: "image" as const, mimeType: "image/png", data: pngBase64 }]
            : []),
        ],
      };
    } catch (e) {
      const code = e instanceof BridgeError ? e.code : "ART_ERROR";
      return {
        isError: true,
        content: [
          {
            type: "text" as const,
            text: JSON.stringify({
              code,
              message: e instanceof Error ? e.message : String(e),
              ...(e instanceof BridgeError ? { details: e.data } : {}),
            }),
          },
        ],
      };
    }
  }
  server.registerTool(
    "libresprite_character_reference",
    {
      description:
        "Load a local character by name. Supply capture only to create a NEW sprite-<name>.json in the configured artwork root from a saved, trusted root-relative PNG/ASE. Returns image, grid and palette. On stale:true inspect the changed art before reuse. Never overwrites or edits a document.",
      inputSchema: referenceInput,
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    (args, extra) => run(async () => reference(await root(), args, (m, p) => request(m, p, extra.signal))),
  );
  server.registerTool(
    "libresprite_review_sprite",
    {
      description:
        "Compare an explicit rectangular part between two rendered frames on one document/revision. Optional layerId isolates the same layer. PNG panels show reference, candidate and residual. Optional view silhouette or values simplifies the first two panels only. Radius 0 disables translation search. Ambiguous, uniform or weak matches fall back to fixed coordinates. Grid and new colors describe the entire target render. Inspect before correcting.",
      inputSchema: reviewInput,
      annotations: read,
    },
    (args, extra) => run(() => review(args, (m, p) => request(m, p, extra.signal))),
  );
  server.registerTool(
    "libresprite_prepare_patch",
    {
      description:
        "Preview reusable RGBA text rows. Alphanumeric keys map to #RRGGBB or #RRGGBBAA. Dot preserves, hyphen erases. Both appear transparent in this isolated preview. Optional prepare with current document/revision and one placement per layer/frame returns a guarded editToken for libresprite_apply_edit. Max 16384 expanded pixels. No document changes until apply.",
      inputSchema: patchInput,
      annotations: read,
    },
    (args, extra) =>
      run(async () => {
        const { result, operation } = patch(args);
        if (!args.prepare || !operation) return { ...result, applied: false };
        const { documentId, expectedRevision, placements } = args.prepare;
        const info = await request("inspect", { documentId }, extra.signal);
        if (info.status === "deferred" || info.status === "conflict") return info;
        if (info.revision !== expectedRevision)
          return { status: "conflict", reason: "STALE_REVISION", applied: false };
        const { width, height } = info;
        if (
          typeof width !== "number" ||
          typeof height !== "number" ||
          placements.some((p) => p.x + result.width > width || p.y + result.height > height)
        )
          throw new BridgeError("INVALID_PARAMS", "Patch footprint outside canvas.");
        const prepared = await request("prepare_edit", { documentId, expectedRevision, operation }, extra.signal);
        return { ...result, ...prepared };
      }),
  );
  server.registerTool(
    "libresprite_review_motion",
    {
      description:
        "Render and measure planned landmarks, not observed pixels. Choose template idle/walk/stomp or pass an editable plan. Pose order defines playback steps. Contacts use inclusive step windows. Supply cumulative root displacement for world-space drift, including explicit zero for stationary motion. Missing data yields null.",
      inputSchema: motionInput,
      annotations: read,
    },
    (args) => run(() => motion(args)),
  );
  if (port !== undefined)
    server.registerTool(
      "libresprite_generate_candidate",
      {
        description:
          "Explicitly request one draft from the configured local txt2img service. Sends prompt, seed and generation settings only. Can take 90s. Returns a palette-mapped PNG and editable patch rows. No editor reads or writes. Inspect and mask background before preparing edits.",
        inputSchema: candidateInput,
        annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
      },
      (args, extra) => run(() => candidate(port, args, extra.signal)),
    );
}
