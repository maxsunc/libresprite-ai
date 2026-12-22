# LibreSprite AI — agent guide

This project uses standard **local stdio MCP**, not a particular agent SDK.
For setup, client formats, platform limits and skill installation, read
[docs/setup.md](docs/setup.md). Source builds need Node.js 20+ and the modified
native editor; stock LibreSprite is not compatible.

## When using the editor

- Use an image-capable client/model to review rendered PNG tool results.
- Keep one writer per editor. Do not connect to a session owned by another agent.
- Use `libresprite_launch` to open and connect a new editor in one call, or
  `libresprite_connect` for an existing available bridge. Editing is enabled
  on connection. Never kill a window with unsaved work or blindly repeat a
  mutation after a timeout/disconnect.
- Inspect current document/layer IDs and revisions, verify with renders, and save
  copies under unique names inside the configured artwork root.
- For sprite design, read [.agents/skills/pixel-art/SKILL.md](.agents/skills/pixel-art/SKILL.md) or `libresprite://skills/pixel-art`.
- For animation, read [.agents/skills/pixel-animation/SKILL.md](.agents/skills/pixel-animation/SKILL.md).
  Clients without filesystem skill discovery can read MCP resource
  `libresprite://skills/pixel-animation`. MCP also advertises shared onboarding
  instructions and `libresprite://guides/getting-started`.

## When changing this repository

- Use a separate worktree/build when another agent is running this checkout's
  server/editor. Do not rewrite its `dist/`, client settings or running session.
- `npm ci && npm test` builds/tests the TypeScript server. Python helper tests:
  `python -m unittest discover -s tests -v` (some require a native toolchain).
- Default `npm run doctor` and setup are read-only; **do not** use
  `--doctor --connect` against another agent's editor. Live/native tests must use
  their own disposable editor and artwork.
