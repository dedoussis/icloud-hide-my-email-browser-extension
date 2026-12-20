# Chrome regression tests

Playwright loads the unpacked extension in a fresh Chrome profile for each test. The default suite mocks iCloud, including the three [live checks](#live-icloud-checks).

## Setup

Use Node 18 (`.nvmrc`) and Google Chrome Stable. Run these commands from the repo root.

```sh
npm ci
npm ci --prefix tests
npm run build
npm --prefix tests test
```

The tests have their own lockfile so updating Playwright or its TypeScript dependencies leaves the extension build unchanged. Rebuild after editing the extension. The dev server injects a reload client that can interfere with tests.

On Linux, install `xvfb` and `xdotool` for native context-menu tests. Other platforms dispatch the menu event to the worker and can't check whether Chrome displays the menu.

In Codex Cloud, run these once before testing. Managed Chromium blocks unpacked extensions.

```sh
npm --prefix tests run install:chrome
npm --prefix tests run install:menu
```

These install Chrome and the menu tools under `tests/`. Set `CHROME_PATH` to use another Chrome executable.

## Running tests

```sh
npm --prefix tests test -- state.spec.ts       # Worker and content-script state
npm --prefix tests test -- -g autofill         # Filter by test name
npm --prefix tests test -- --ignore-snapshots  # Skip screenshots
npm --prefix tests run typecheck
(cd tests && npx playwright show-report)
```

## Visual baseline

The default run compares `build/` with 26 screenshots from 1.2.9. If fonts or Chrome versions differ, run the same comparison as GitHub Actions. This renders temporary screenshots from the historical build on your machine and leaves the checked-in images alone.

```sh
npm --prefix tests run build:baseline
npm --prefix tests run compare
```

You need Git history containing `c63890f` and npm registry access. To check 1.2.9 against the committed images, run `npm --prefix tests run test:baseline`.

## Known failures

Playwright counts eight expected failures as passes. Remove the relevant `test.fail` marker when you fix the bug.

- A failed web logout clears the session.
- Switching tabs redirects the generation or reservation response to the wrong tab.
- Refocusing can let an older suggestion overwrite a newer one.
- Changing focus during a context-menu reservation can overwrite another field.
- Autofill can break after inserting an input, removing an identical sibling or replacing a form with an identical copy.

## Live iCloud checks

These commands contact Apple and won't run in CI. Choose one on a trusted desktop with a reviewed build and an iCloud+ account. In Codex Cloud the managed proxy can inspect login traffic.

```sh
npm --prefix tests run test:live            # Check the forwarding address
npm --prefix tests run test:live:suggest    # Generate one suggestion without saving
npm --prefix tests run test:live:lifecycle  # Reserve, deactivate and permanently delete one alias
```

Sign in and complete two-factor authentication within five minutes. Once iCloud loads, close only the iCloud tab. Leave the blank tab open. The test installs the extension and runs once, without retries or traces.

**Only the lifecycle check changes your account.** It prints a unique label before reserving the alias and verifies the new ID before cleanup. If the popup fails, it attempts cleanup from the extension page. If the run stops early or can't confirm deletion, look for the printed label in both active and inactive addresses before trying again.
