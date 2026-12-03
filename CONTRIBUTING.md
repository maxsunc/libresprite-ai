# Contributing to LibreSprite AI

LibreSprite AI is a source alpha. Bugs, clean-build reports, docs fixes, and
small pull requests are welcome. Start with a
[good first issue](https://github.com/maxsunc/libresprite-ai/issues?q=is%3Aopen+label%3A%22good+first+issue%22)
or open an issue before taking on a larger change.

## Find the right code

| What you want to change | Start here |
| --- | --- |
| AI client setup, MCP tools, or error messages | [`src/`](src/) and [`src/tests/`](src/tests/) |
| Drawing, animation, or native bridge behavior | [Native changes](docs/native-changes.md), [`vendor/libresprite/src/app/automation/`](vendor/libresprite/src/app/automation/), and [the regression checklist](docs/testing-v0.13.md) |
| Build, packaging, or test scripts | [`scripts/`](scripts/) and [`tests/`](tests/) |
| Onboarding or usage docs | [Documentation index](docs/README.md) and [client setup](docs/setup.md) |

## Build and test

Install Node.js 20+ (CI uses 22). From your checkout:

```sh
npm ci
npm test
python3 -m unittest discover -s tests -v
```

TypeScript tests don't require a native editor. Some Python tests need a C++
compiler. For editor changes, follow the
[macOS](docs/building.md) or [Windows](docs/windows.md#building-from-source)
build guide and run `npm run test:native` after building. Use Python 3 in the
UCRT64 shell on Windows (`python scripts/smoke-test-libresprite.py`).
Only run live tests with disposable artwork, profiles, and endpoints. Don't
connect to another agent's editor or test on your only copy of a sprite.

## Report a bug or open a pull request

- For a bug, include the commit, OS/architecture, client (if relevant), exact
  steps, expected and actual results, and the first useful error. Redact
  credentials, private paths, and artwork you can't share.
- For a pull request, explain what changed and how you tested it. Add a small
  regression test for behavior changes and update the relevant guide if the
  user workflow changed. Keep unrelated vendored changes out of the diff.
- For code licensing and asset redistribution, see [LICENSE.md](LICENSE.md)
  and [CREDITS.md](CREDITS.md). Only submit media you can redistribute.
