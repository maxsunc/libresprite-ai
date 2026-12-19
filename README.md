<p align="center">
  <img src="vendor/libresprite/desktop/icons/hicolor/256x256/apps/libresprite.png" alt="LibreSprite mascot with a pink pixel-art bow" width="128">
</p>

<h1 align="center">LibreSprite AI</h1>

Draw and animate pixel art alongside an AI agent in a real LibreSprite window.
Watch the agent work, pause it when you want to take over, and undo its edits
with the editor's normal Undo command.

**Source alpha — v0.13.0.** An independent LibreSprite fork, not an official
release. The project code is [GPL-2.0-only](LICENSE.md). Build it from source and
bring a compatible AI client; there’s no public installer or bundled AI model.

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

![Mage idle sprite sheet](examples/sprites/mage-idle.png)

![Mage glide sprite sheet](examples/sprites/mage-glide.png)

![Mage volley sprite sheet](examples/sprites/mage-volley.png)

![Mage call-down sprite sheet](examples/sprites/mage-call-down.png)

![Mage hand-seal sprite sheet](examples/sprites/mage-hand-seal.png)

## Get started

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
   Agent editing starts paused. A pause set with the editor’s **Pause** button
   can only be lifted in the editor.

## Contribute

First-time contributors and build testers are welcome. Read
[CONTRIBUTING.md](CONTRIBUTING.md) or pick a
[good first issue](https://github.com/maxsunc/libresprite-ai/issues?q=is%3Aopen+label%3A%22good+first+issue%22).
You don’t need to touch the C++ editor to help: setup reports, clearer docs,
and small tests are useful too.

[Documentation](docs/README.md) · [Pixel-animation skill](.agents/skills/pixel-animation/SKILL.md) · [Changelog](CHANGELOG.md) · [Credits](CREDITS.md) · [License](LICENSE.md)
