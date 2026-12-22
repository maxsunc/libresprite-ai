// GPL-2.0-only. Shared onboarding for any MCP client; no agent-specific APIs.
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export const SERVER_INSTRUCTIONS = `Use this local, visible LibreSprite editor with one writer per editor. When asked to launch LibreSprite, call libresprite_launch directly. It opens and connects a new editor in one call. Use libresprite_connect for an existing available bridge or to reconnect. Editing is enabled on connection. Inspect current document/layer IDs and revisions before edits. Render PNG results to verify work; visual review requires an image-capable client/model. Save native artwork inside the configured asset root, using copies and unique filenames. After timeouts/disconnects, reconnect and inspect instead of blindly retrying mutations. A normal manually launched window cannot be attached retroactively. Do not connect a second agent or diagnostic client to an editor owned by another agent. For sprite design, read libresprite://skills/pixel-art or .agents/skills/pixel-art/SKILL.md. For animation, read the optional MCP resource libresprite://skills/pixel-animation or the shared .agents/skills/pixel-animation/SKILL.md. Deferred/conflict results are not queued edits; inspect/replan.`;

export function guideRoot(root: string): string {
  return existsSync(path.join(root, "package-layout.json")) ? path.dirname(root) : root;
}

export function registerGuides(server: McpServer): void {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  server.registerResource("getting-started", "libresprite://guides/getting-started", {
    description: "Safe first-session workflow for any LibreSprite MCP agent.", mimeType: "text/markdown",
  }, async (uri) => ({ contents: [{ uri: uri.href, mimeType: "text/markdown", text: SERVER_INSTRUCTIONS }] }));
  server.registerResource("pixel-animation", "libresprite://skills/pixel-animation", {
    description: "Optional portable pixel-animation skill: key poses, timing, evidence-based review and bounded correction passes.", mimeType: "text/markdown",
  }, async (uri) => ({ contents: [{ uri: uri.href, mimeType: "text/markdown",
    text: await readFile(path.join(guideRoot(root), ".agents/skills/pixel-animation/SKILL.md"), "utf8") }] }));
  server.registerResource("pixel-art", "libresprite://skills/pixel-art", {
    description: "Sprite design, readability, palette roles, character references and selective repairs.", mimeType: "text/markdown",
  }, async (uri) => ({ contents: [{ uri: uri.href, mimeType: "text/markdown",
    text: await readFile(path.join(guideRoot(root), ".agents/skills/pixel-art/SKILL.md"), "utf8") }] }));
}
