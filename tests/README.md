# Chrome regression tests

Playwright runs the unpacked extension in Chrome with a fresh profile and mock iCloud account for each test.

## Setup

Use Node 18 (`.nvmrc`), npm, Bash and Docker with BuildKit. On Windows, use WSL. Docker must support Linux amd64 containers, including emulation on ARM.

The [Dockerfile](../Dockerfile) supplies Chrome Stable, fonts, Xvfb and xdotool. Playwright comes from the project lockfile. The offline suite runs without network access, including the native context menu tests.

## Running tests

Stop the dev server. Run `npm ci` once from the repository root, then rebuild and test after each change.

```sh
npm run build && npm test
npm test -- background.spec.ts contentScript.spec.ts
npm test -- -g autofill
npm test -- --ignore-snapshots  # Skip visual checks
npm run typecheck
npx playwright show-report tests/playwright-report
```

## Visual changes

`npm test` compares the current build against [committed screenshots](snapshots/) originally captured from 1.2.9 (`c63890f`). Missing or changed screenshots fail the test.

After an intentional UI change, rebuild and run `npm run test:update` to update the references. Limit updates to a spec with `npm run test:update -- manager.spec.ts`. Review the PNG changes and commit them with the UI change.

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
