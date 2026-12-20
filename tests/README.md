# Chrome regression tests

Playwright runs the unpacked extension in Chrome with a fresh profile and mock iCloud account for each test.

## Setup

Use Node 18 (`.nvmrc`), npm, Bash, Git, tar and Docker with BuildKit. On Windows, use WSL. Docker must support Linux amd64 containers, including emulation on ARM.

The [test image](Dockerfile) supplies Chrome Stable, fonts, Xvfb and xdotool. Playwright comes from the project lockfile. The offline suite runs without network access, including the native context menu tests.

## First run

Stop the dev server. From the repository root, run the same comparison as CI. Building both extensions and the image requires internet access and Git history containing `c63890f`.

```sh
npm ci
npm run build
npm run build:baseline
npm run compare
```

`compare` renders 26 reference screenshots from 1.2.9 in `tests/.baseline/screenshots/`, then tests your build against them. Rerun it when the image or screenshot tests change. To update Chrome, change the package URL and SHA-256 together in the Dockerfile.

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

These commands run outside Docker with local Google Chrome Stable (`CHROME_PATH` overrides the executable). They contact Apple and won't run in CI. Use a trusted machine and network with an iCloud+ account. A managed proxy may inspect login traffic.

```sh
npm run test:live            # Check the forwarding address
npm run test:live:suggest    # Generate one suggestion without saving
npm run test:live:lifecycle  # Reserve, deactivate and permanently delete one alias
```

Sign in and complete two-factor authentication within five minutes. Once iCloud loads, close only the iCloud tab. Leave the blank tab open. The test installs the extension and runs once, without retries or traces.

**Only the lifecycle check changes your account.** It prints a unique label before reserving the alias and verifies the new ID before cleanup. If the popup fails, it attempts cleanup from the extension page. If the run stops early or can't confirm deletion, look for the printed label in both active and inactive addresses before trying again.
