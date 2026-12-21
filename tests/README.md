# Chrome regression tests

Playwright runs the unpacked extension in Chrome with a fresh profile and mock iCloud account for each test.

## Setup

Use Node 18 (`.nvmrc`), npm, Bash, Git, tar and Docker with BuildKit. On Windows, use WSL. Docker must support Linux amd64 containers, including emulation on ARM.

The [Dockerfile](../Dockerfile) supplies Chrome Stable, fonts, Xvfb and xdotool. Playwright comes from the project lockfile. The offline suite runs without network access, including the native context menu tests.

## First run

Stop the dev server. From the repository root, run the same comparison as CI. Building both extensions and the image requires internet access and Git history containing `c63890f`.

```sh
npm ci
npm run build
npm run build:baseline
npm run compare
```

`compare` renders 26 reference screenshots from 1.2.9 in `tests/.baseline/screenshots/`, then tests your build against them. Rerun it when the image or screenshot tests change. To update Chrome, change `CHROME_VERSION` in the Dockerfile.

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

## Live iCloud check

`npm run test:live` checks forwarding and generates one suggestion. **Every run reserves, deactivates and permanently deletes that temporary alias.**

Use a trusted machine and network with an iCloud+ account. The test uses local Chrome Stable outside Docker (`CHROME_PATH` overrides the executable) and refuses to run in CI.

Sign in and complete two-factor authentication within five minutes. Once iCloud loads, close only the iCloud tab. Leave the blank tab open. The test runs once without retries or traces.

The test prints a unique label before reservation and verifies the new alias ID before cleanup. If interrupted, check both active and inactive addresses for that label.
