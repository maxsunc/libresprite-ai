<p align="center">
  <img src="vendor/libresprite/desktop/icons/hicolor/256x256/apps/libresprite.png" alt="LibreSprite mascot with a pink pixel-art bow" width="128">
</p>

<h1 align="center">LibreSprite AI</h1>

Draw and animate pixel art alongside an AI agent in a real LibreSprite window.
Watch the agent work and undo its edits with the editor's normal Undo command.

## Download the alpha

| Platform | Portable ZIP | Run setup from the extracted folder |
| --- | --- | --- |
| macOS 26+ · Apple Silicon | [Download for Mac](https://github.com/maxsunc/libresprite-ai/releases/download/v0.13.0-alpha.1/LibreSprite-AI-macos-arm64.zip) | Terminal · `bash mcp/start-mcp.sh --setup` |
| Windows 11 · x64 | [Download for Windows](https://github.com/maxsunc/libresprite-ai/releases/download/v0.13.0-alpha.1/LibreSprite-AI-windows-x64.zip) | PowerShell · `.\start-mcp.cmd --setup` |

Extract the whole ZIP and keep the folder together. Both downloads include the
editor, MCP server, Node.js and agent skills. Open the app for manual editing,
or run setup to connect your own [MCP client and model](docs/setup.md).
No compiler or npm install is needed.

The Mac build is ad-hoc signed and unnotarized. The Windows build is unsigned.
Your OS may show a warning. Check the [release notes and checksums](https://github.com/maxsunc/libresprite-ai/releases/tag/v0.13.0-alpha.1)
before opening the app. Test with copies of your artwork.

**Source alpha — v0.14.0.** This independent LibreSprite fork is
[GPL-2.0-only](LICENSE.md). [Build from source](#build-from-source).

## Design and review sprites

Use the [pixel-art skill](.agents/skills/pixel-art/SKILL.md) to explore silhouettes,
choose palette roles and save character references. [Sprite workflow examples](docs/sprite-workflow.md)
show how to preview patches, compare a moving detail and check a planned walk
before committing edits. Optional local model drafts are disabled by default.

## Animation showcase

| Amalgamation | Mage stomp | Mage run — forward lean |
| --- | --- | --- |
| <img src="examples/animations/amalgamation.gif" alt="The Amalgamation walks, winds up, and bursts" width="192"> | <img src="examples/animations/mage-stomp.gif" alt="A mage raises a foot and stomps" width="192"> | <img src="examples/animations/mage-run.gif" alt="A mage runs in a forward-leaning loop" width="192"> |

| Mawbound | Marrow Stalker | Penitent |
| --- | --- | --- |
| <img src="examples/animations/mawbound.gif" alt="Mawbound idles, walks on its knuckles, and lunges with snapping rib teeth" width="256"> | <img src="examples/animations/marrow-stalker.gif" alt="Marrow Stalker idles, scuttles, and pounces with its hanging skull" width="256"> | <img src="examples/animations/penitent.gif" alt="Penitent prays, crawls, and reveals an eye that releases a red burst" width="256"> |

![Mage idle, glide, volley, call-down and hand-seal animations](examples/animations/mage-all.gif)

## Build from source

Clone the source:

```sh
git clone https://github.com/maxsunc/libresprite-ai.git
cd libresprite-ai
```

1. **Build the editor and server.** Follow the [Apple Silicon macOS build guide](docs/building.md)
   (verified) or the [Windows x64 build guide](docs/windows.md#building-from-source)
   (experimental; use MSYS2 UCRT64). The full Linux editor workflow is unverified.
2. **Connect your AI client.** Run `npm run setup` from the built checkout. The
   wizard previews the configuration before writing anything. Your client needs
   local MCP over stdio; visual previews also require MCP image support. See the
   [client setup guide](docs/setup.md) for supported configuration formats.
3. **Make a test sprite.** Use a disposable artwork folder and try the
   [first-sprite prompt](docs/setup.md#3-verify-and-make-the-first-sprite).
   With the v0.14 source build, ask your agent to “Launch LibreSprite.”
   It opens a new window and connects in one call. Editing starts enabled.
   The v0.13 downloads above still use the older launch and resume steps.

## Contribute

First-time contributors and build testers are welcome. Read
[CONTRIBUTING.md](CONTRIBUTING.md) or pick a
[good first issue](https://github.com/maxsunc/libresprite-ai/issues?q=is%3Aopen+label%3A%22good+first+issue%22).
You don’t need to touch the C++ editor to help: setup reports, clearer docs,
and small tests are useful too.

[Documentation](docs/README.md) · [Pixel-animation skill](.agents/skills/pixel-animation/SKILL.md) · [Changelog](CHANGELOG.md) · [Credits](CREDITS.md) · [License](LICENSE.md)
