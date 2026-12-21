# Chrome regression tests

## How the suite works

```text
Playwright → Chrome with the unpacked extension
                ├─ npm test          → Mock iCloud API (default and CI)
                └─ npm run test:live → Real iCloud API (manual only)
```

- Exercise user flows through the popup, settings, web forms and native context menu. Check what the user and the website see.
- Start each test with a fresh Chrome profile. Give each offline test its own mock account so failures and delays are repeatable.
- Pair behavior checks with [screenshots](snapshots/) of key UI states to catch visual regressions.

## Setup

Run all commands from the repository root. Stop the dev server so it cannot overwrite the production build. With Node 18, run `npm ci` once and `npm run build` after each change.

Use the [test image](../Dockerfile) to match CI’s Chrome, fonts and native context menus. On ARM, add `--platform linux/amd64` to both Docker commands and enable emulation.

```sh
docker build -t hme .
docker run --rm --init --network none --shm-size=1g \
  -u "$(id -u):$(id -g)" -v "$PWD:/repo" hme npm test
```

Append filters to the command or replace `npm test` with `npm run test:update`.

## Running tests

The npm scripts run Playwright directly. Running the full suite on the host requires Google Chrome Stable, Xvfb and xdotool. Different fonts or Chrome versions can affect screenshots.

```sh
npm test
npm test -- background.spec.ts contentScript.spec.ts
npm test -- -g autofill
npm test -- --ignore-snapshots  # Skip visual checks
npm run typecheck
npx playwright show-report tests/playwright-report
```

## Visual changes

`npm test` compares the current build against [committed screenshots](snapshots/) originally captured from 1.2.9 (`c63890f`). A test fails if a reference is missing or more than 8 pixels differ. The limit for `deactivated.png` is 9 pixels.

After an intentional UI change, rebuild and run `npm run test:update` in Docker to update the references. Limit updates to a spec with `npm run test:update -- manager.spec.ts`. Review the PNG changes and commit them with the UI change.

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
