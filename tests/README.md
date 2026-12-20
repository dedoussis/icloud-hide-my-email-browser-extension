# Chrome regression tests

Playwright runs the unpacked extension in Chrome with a fresh profile and mock iCloud account for each test.

## Setup

Use Node 18 (`.nvmrc`) and Google Chrome Stable. Set `CHROME_PATH` to use a different Chrome executable.

On Linux, install `xvfb` and `xdotool` to test the native context menu. On other platforms the tests simulate the menu selection.

For local installs without root access, use `npm run install:chrome` on Debian-based x86-64 Linux or `npm run install:menu` for the menu tools on Debian 13 x86-64.

## Running tests

Stop the dev server first. Its reload client can interfere with the tests. From the repo root, run `npm ci` once, then rebuild and test after each change.

```sh
npm run build && npm test

# Optional
npm test -- state.spec.ts       # Worker and content-script state
npm test -- -g autofill         # Filter by test name
npm test -- --ignore-snapshots  # Skip screenshots
npm run typecheck
npx playwright show-report tests/playwright-report
```

## Visual baseline

`npm test` checks 26 screenshots against 1.2.9. If fonts or Chrome versions differ, compare both builds on your machine as CI does. This leaves the committed screenshots untouched.

```sh
npm run build:baseline
npm run compare
```

You need Git history containing `c63890f` and npm registry access. To check 1.2.9 against the committed images, run `npm run test:baseline`.

## Known failures

Playwright counts eight expected failures as passes. Remove the relevant `test.fail` marker when you fix the bug.

- A failed web logout clears the session.
- Switching tabs redirects the generation or reservation response to the wrong tab.
- Refocusing can let an older suggestion overwrite a newer one.
- Changing focus during a context-menu reservation can overwrite another field.
- Autofill can break after inserting an input, removing an identical sibling or replacing a form with an identical copy.

## Live iCloud checks

These commands contact Apple and won't run in CI. Use a trusted machine and network with an iCloud+ account. A managed proxy may inspect login traffic.

```sh
npm run test:live            # Check the forwarding address
npm run test:live:suggest    # Generate one suggestion without saving
npm run test:live:lifecycle  # Reserve, deactivate and permanently delete one alias
```

Sign in and complete two-factor authentication within five minutes. Once iCloud loads, close only the iCloud tab. Leave the blank tab open. The test installs the extension and runs once, without retries or traces.

**Only the lifecycle check changes your account.** It prints a unique label before reserving the alias and verifies the new ID before cleanup. If the popup fails, it attempts cleanup from the extension page. If the run stops early or can't confirm deletion, look for the printed label in both active and inactive addresses before trying again.
