import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { test as base } from '@playwright/test';

export const extensionDir = resolve(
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
