# Chrome regression tests

One Playwright suite exercises the unpacked extension in Google Chrome. The default run uses a fresh profile and in-memory iCloud account for each scenario. It runs identically in Codex Cloud, locally and on GitHub Actions without credentials. Three optional [live checks](#live-icloud-checks) require an interactive login in a trusted desktop session.

## Setup

Run from the repository root with the Node version in `.nvmrc`.

```sh
npm ci
npm ci --prefix tests
npm run build
```

Use a production build. The development server injects a live reload client.

The runner uses Google Chrome Stable. On Debian-based Linux x86-64 machines with only Chromium (including Codex Cloud), install a separate copy in `tests/.chrome` with the following command.

```sh
npm --prefix tests run install:chrome
```

This requires Bash, curl, GnuPG, sha256sum, dpkg-deb, Chrome runtime libraries and download access to `dl.google.com`. It checks Google's signing key fingerprint, repository signature and package checksums before extracting Chrome. It leaves the system browser and policies unchanged. Set `CHROME_PATH` to override the executable. Otherwise the runner prefers the private copy and falls back to the installed Google Chrome channel. Managed Chromium builds in Codex Cloud reject unpacked extensions.

Linux context-menu tests require Xvfb and xdotool. On Ubuntu or Debian, run `sudo apt-get install xvfb xdotool`. GitHub Actions installs them automatically. On Codex Cloud (Debian 13 x86-64), use `npm --prefix tests run install:menu` to extract signed Debian packages under `tests/.menu` without root access. This assumes the desktop image already has the X11 runtime libraries and xkbcomp.

## Run

```sh
npm --prefix tests test
npm --prefix tests test -- -g autofill
npm --prefix tests test -- -g "context menu autofill"
npm --prefix tests run typecheck
```

Rebuild after editing the application. The default target is `build/`. Override it with `EXTENSION_DIR` (absolute or relative to `tests/`). To diagnose functional behavior separately, run `npm --prefix tests test -- --ignore-snapshots`.

Open the latest report with `cd tests && npx playwright show-report`. Review expected, actual and difference images and failure traces. Each run replaces the previous report.

## Visual baseline and GitHub Actions

The 26 reference images come from the 1.2.9 production build at `c63890f` and were verified on Debian 13 with Google Chrome 159 and OpenAI Sans. The suite allows up to eight changed pixels per image for antialiasing noise. The default run never updates references.

To reproduce 1.2.9 and compare the current build on the same machine, use these commands.

```sh
npm --prefix tests run build:baseline
npm --prefix tests run compare
```

The baseline build needs Bash, tar, Git history containing the pinned commit and npm registry access. It exports that revision to a temporary directory, installs locked dependencies and keeps the production build under `tests/.baseline/build`. On Linux x86-64 it installs Node 18.20.8 and npm 9.9.4 temporarily for legacy Node Sass. On other platforms run this build step under Node 18 with a compatible Node Sass toolchain.

GitHub Actions runs the same comparison. It first runs all tests against the historical build to render temporary reference images with the runner's fonts and Chrome version. It then runs the same tests against the candidate, failing on behavior or screenshot differences. The checked-in images stay intact. The workflow uploads the Playwright report on failure. Use `npm --prefix tests run test:baseline` to compare the historical build directly with the checked-in images.

## Coverage

| Area                            | Checks                                                                                                                                                           |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Installation and authentication | First-run guide, session expiry, website sign-out and login, extension sign-out, worker restart and Chrome request rule matching for global and China endpoints  |
| Generator                       | Tab hostname, refresh, label validation, note persistence, pending submission, retry, confirmation, clipboard and autofill                                       |
| Manager                         | Ordering, filtering by label or address, empty results, long metadata, deactivation, reactivation, deletion, recovery from API errors and persisted state        |
| Websites                        | Loading, blur, hover, multiple inputs, form replacement, emitted events, injected CSS and error messages                                                         |
| Context menu                    | Right-click targeting with the inline button disabled, loading, website events, clipboard, coexistence with the inline button, expired sessions and API failures |
| Settings and help               | Forwarding address updates, saved autofill preferences, disabled controls, signed-out state and guide navigation                                                 |
| iCloud                          | All three live workflows rehearsed against mock responses                                                                                                        |

On Linux the context-menu tests run Chrome on a separate virtual display per test. Playwright right-clicks the field and xdotool selects “Generate and reserve Hide My Email address” using its English G shortcut. On other platforms the same scenarios right-click the field and dispatch the Chrome event in the real service worker. That fallback cannot verify native menu registration or visibility. The toolbar frame remains outside the suite.

### Worker and content-script state

Run `npm --prefix tests test -- state.spec.ts` for the 18 state scenarios. Use `npm --prefix tests run test:baseline -- state.spec.ts` to run them against the historical build.

The tests stop real Chrome workers, reload a disposable unpacked copy with an incremented manifest version, and hold mock responses until the user changes tabs, focus or the form. For races, a passive listener in the isolated content script counts delivered messages so assertions run after the response reaches the page. The update check exercises storage and installation behaviour with the same bundle. It does not simulate a marketplace download.

Both 1.2.9 and 1.2.11 have the following known failures. Playwright runs these tests and counts expected failures as passing in its summary. Remove the corresponding `test.fail` marker when a fix produces an unexpected pass.

- A failed web logout clears the extension session.
- Switching tabs during inline generation or reservation sends the response to the newly active tab (two tests).
- A late response can overwrite a newer suggestion after refocusing.
- Moving focus during context-menu reservation can overwrite an unrelated input.
- Inserting a standalone input or removing an identical sibling can leave a field without autofill (two tests).
- Replacing an identical form in a single DOM mutation loses autofill (`replaceWith` in `autofill.spec.ts`).

## Browser and network boundaries

Playwright launches an isolated profile, enables extension debugging over its private pipe and loads the unpacked build via Chrome DevTools Protocol. The tests wait for Chrome's actual Manifest V3 worker, welcome tab and storage initialization. They open the declared popup URL in a tab with the registration site active. Chrome injects the content script into the test form and handles messaging and storage.

In the default run network routing is installed before extension loading. Playwright intercepts requests from both pages and the worker, serves a synthetic registration form and mocks sign-in, sign-out, validation, generation, reservation, listing, forwarding and alias changes. Unexpected HTTP requests fail the test. Chrome also starts with external DNS and proxy access blocked. The suite never needs a personal browser profile.

## Live iCloud checks

Use one of the following commands on a trusted machine with a display, a reviewed production build and an iCloud+ account. The default test command, comparison script and CI do not contact Apple. Live mode refuses to start in CI.

| Command                                      | Real extension requests after login                                                                                  |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `npm --prefix tests run test:live`           | Validate the session, list aliases once and check the selected forwarding address in Settings                        |
| `npm --prefix tests run test:live:suggest`   | Validate the session, list aliases once and request one suggestion in the popup                                      |
| `npm --prefix tests run test:live:lifecycle` | Generate and reserve one disposable alias, deactivate it, permanently delete it and verify removal with a fresh list |

Choose one command. The lifecycle test **writes to your account**. It requests one suggestion and at most three lists (initial state, manager and final verification). The other two tests never reserve or change an alias. Each run allows at most three session validation requests because installation, menu initialization and the UI can each validate. There are no automatic retries. The limits apply to extension operations after login. Apple's interactive login generates its own network requests.

1. Start the chosen command and sign in directly in the new Chrome window. Complete two-factor authentication within five minutes.
2. Close only the iCloud tab after the account page loads. Leave the blank tab open. The test installs the extension after sign-in and runs the check automatically.
3. Chrome closes at the end. Each run uses a disposable profile. Keep credentials and session data out of the repository.

The lifecycle test prints a unique temporary label before reservation. It checks the address, label and new ID against the suggestion and initial account list. Each write is allowed once with the expected payload. Deletion requires a successful deactivation response. If the manager UI is unavailable, the test attempts cleanup from the extension page and reports the UI failure. If interrupted or cleanup cannot be confirmed, check the printed label in iCloud, including inactive addresses, before running again.

The live checks target global iCloud endpoints. Avoid repeated runs if Apple reports a rate limit. Live mode disables traces, snapshots of account data and HTML reporting. Use the offline tests for debugging. In Codex Cloud, the managed proxy can inspect login traffic. Use a local computer if you prefer to keep the session on your device.
