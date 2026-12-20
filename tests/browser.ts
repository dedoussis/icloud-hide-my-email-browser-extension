import { existsSync } from 'node:fs';
import { cp, readFile, writeFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { expect, test as base, type BrowserContext } from '@playwright/test';
import { setupUrl } from './mock';

const extensionDir = resolve(
  __dirname,
  process.env.EXTENSION_DIR || '../build'
);

const localChrome = resolve(__dirname, '.chrome/chrome');
const executablePath =
  process.env.CHROME_PATH ||
  (existsSync(localChrome) ? localChrome : undefined);

export const test = base.extend<{
  live: boolean;
  menuDisplay: string | undefined;
}>({
  live: false,
  menuDisplay: undefined,
  context: async ({ playwright, live, menuDisplay }, use) => {
    const args = ['--enable-unsafe-extension-debugging'];
    // Block external traffic before Chrome starts installing the extension.
    if (!live)
      args.push(
        '--host-resolver-rules=MAP * ~NOTFOUND',
        '--proxy-server=http://127.0.0.1:1'
      );
    if (menuDisplay) args.push('--ozone-platform=x11', '--lang=en-US');

    const context = await playwright.chromium.launchPersistentContext('', {
      executablePath,
      channel: executablePath ? undefined : 'chrome',
      headless: !live && !menuDisplay,
      env: menuDisplay ? { ...process.env, DISPLAY: menuDisplay } : undefined,
      ignoreDefaultArgs: ['--disable-extensions'],
      args,
      viewport: live ? null : { width: 420, height: 720 },
      locale: 'en-US',
      timezoneId: 'UTC',
    });
    try {
      await use(context);
    } finally {
      await context.close();
    }
  },
});

async function loadUnpacked(context: BrowserContext, path: string) {
  const browser = context.browser();
  if (!browser) throw new Error('Missing persistent Chrome browser');
  const session = await browser.newBrowserCDPSession();
  try {
    const { id } = await session.send('Extensions.loadUnpacked', { path });
    return id;
  } finally {
    await session.detach();
  }
}

// Change only the manifest in this test's disposable unpacked directory.
export async function updateExtension(context: BrowserContext) {
  const path = test.info().outputPath('unpacked', 'manifest.json');
  const manifest = JSON.parse(await readFile(path, 'utf8'));
  manifest.version += '.1';
  await writeFile(path, JSON.stringify(manifest));
  const id = await loadUnpacked(context, test.info().outputPath('unpacked'));
  return { id, version: manifest.version };
}

export async function initializeExtension(
  context: BrowserContext,
  startSignedOut = false
) {
  // Chrome writes indexed rules into _metadata. Concurrent installations
  // must never share this directory or modify the production build.
  const path = test.info().outputPath('unpacked');
  await cp(extensionDir, path, {
    recursive: true,
    filter: (source) => basename(source) !== '_metadata',
  });
  const id = await loadUnpacked(context, path);
  const origin = 'chrome-extension://' + id + '/';
  const worker =
    context.serviceWorkers().find((w) => w.url().startsWith(origin)) ||
    (await context.waitForEvent('serviceworker', {
      predicate: (w) => w.url().startsWith(origin),
      timeout: 10000,
    }));
  const findGuide = () =>
    context.pages().find((page) => page.url() === origin + 'userguide.html');
  await expect.poll(() => findGuide()?.url()).toBe(origin + 'userguide.html');
  // Separate install listeners open the guide and initialize the session.
  // A signed-out installation writes popupState and removes clientState.
  await expect
    .poll(
      () =>
        worker.evaluate(
          async ({ startSignedOut, setupUrl }) => {
            const state = await chrome.storage.local.get([
              'popupState',
              'clientState',
            ]);
            if (startSignedOut)
              return state.popupState !== undefined && !state.clientState;
            return state.clientState?.setupUrl === setupUrl;
          },
          { startSignedOut, setupUrl }
        ),
      {
        timeout: 15000,
        message: 'Waiting for the extension to persist its initial session',
      }
    )
    .toBe(true);
  await findGuide()?.close();
  return worker.evaluate(() => {
    const popup = chrome.runtime.getManifest().action?.default_popup;
    if (!popup) throw new Error('Extension manifest has no popup');
    return chrome.runtime.getURL(popup);
  });
}
