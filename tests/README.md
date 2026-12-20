# Chrome regression tests

Playwright runs the unpacked extension in Chrome with a fresh profile and mock iCloud account for each test.

## Setup

Use Node 18 (`.nvmrc`), npm, Bash, Git, tar and Google Chrome Stable. Set `CHROME_PATH` for a custom Chrome executable. On Windows, use WSL with Linux Chrome and run all commands inside WSL.

On Linux, install `xvfb` and `xdotool` for native context menus. Other platforms simulate menu selection.

## First run

Stop the dev server. From the repository root, run the same comparison as CI. You need npm registry access and Git history containing `c63890f`.

```sh
npm ci
npm run build
npm run build:baseline
npm run compare
```

`compare` renders 26 reference screenshots from 1.2.9 in `tests/.baseline/screenshots/`, then tests your build against them. Rerun it when Chrome, fonts or screenshot tests change.

## Iterating

```sh
npm run build && npm test       # Reuse local references
npm test -- background.spec.ts contentScript.spec.ts
npm test -- -g autofill
npm test -- --ignore-snapshots  # No baseline needed
npm run typecheck
npx playwright show-report tests/playwright-report
```

## Known bugs

Eight tests named `known bug:` check the current behavior directly. Run `npm test -- -g "known bug:"` to see them.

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
