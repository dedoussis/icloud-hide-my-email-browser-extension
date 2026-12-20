import { test, type Extension } from './extension';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { once } from 'node:events';
import { expect, type Locator } from '@playwright/test';

const tools = resolve(__dirname, '.menu');
function binary(name: string) {
  const local = resolve(tools, 'bin', name);
  return existsSync(local) ? local : name;
}

// Each browser gets its own X server. Native keystrokes must never go to
// another worker or to the developer's desktop.
async function withDisplay(use: (display: string) => Promise<void>) {
  const server = spawn(
    binary('Xvfb'),
    ['-displayfd', '1', '-screen', '0', '1280x1024x24', '-nolisten', 'tcp'],
    { stdio: ['ignore', 'pipe', 'inherit'] }
  );
  try {
    const [number] = await Promise.race([
      once(server.stdout, 'data'),
      once(server, 'exit').then(() => {
        throw new Error('Xvfb stopped before the display was ready');
      }),
    ]);
    const id = number.toString().trim();
    if (!/^\d+$/.test(id)) throw new Error('Invalid Xvfb display');
    await use(':' + id);
  } finally {
    if (server.exitCode === null && server.kill()) await once(server, 'exit');
  }
}

export async function selectMenu(field: Locator, display?: string) {
  const page = field.page();
  await page.bringToFront();
  if (display) {
    const xdo = (...args: string[]) =>
      execFileSync(binary('xdotool'), args, {
        env: {
          ...process.env,
          DISPLAY: display,
          LD_LIBRARY_PATH: [resolve(tools, 'lib'), process.env.LD_LIBRARY_PATH]
            .filter(Boolean)
            .join(':'),
        },
        encoding: 'utf8',
        timeout: 3000,
      });
    // The menu appears as a new, untitled native window outside the page DOM.
    const windows = () =>
      xdo('search', '--onlyvisible', '--name', '^$').trim().split('\n');
    const before = new Set(windows());
    await field.click({ button: 'right' });
    await expect.poll(() => windows().some((id) => !before.has(id))).toBe(true);
    // The unique G mnemonic immediately activates Generate and reserve.
    xdo('key', 'g');
    return;
  }

  // Non-Linux hosts lack Xvfb. Dispatch the Chrome event to the real
  // extension listener after right-clicking the field in headless Chrome.
  await field.click({ button: 'right' });
  await page
    .context()
    .serviceWorkers()[0]
    .evaluate(async (pageUrl) => {
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      if (!tab || tab.url !== pageUrl)
        throw new Error('Expected the registration tab');
      const event = chrome.contextMenus
        .onClicked as typeof chrome.contextMenus.onClicked & {
        dispatch(
          info: chrome.contextMenus.OnClickData,
          tab: chrome.tabs.Tab
        ): void;
      };
      event.dispatch(
        {
          menuItemId: chrome.runtime.id + '/hme_generation_and_reservation',
          editable: true,
          pageUrl,
        },
        tab
      );
    }, page.url());
}

export function useContextMenu() {
  test.use({
    menuDisplay: async ({ browserName }, use) => {
      expect(browserName).toBe('chromium');
      if (process.platform === 'linux') await withDisplay(use);
      else await use(undefined);
    },
  });
}

export async function menuOnly(extension: Extension) {
  const options = await extension.openOptions();
  await options.getByLabel('Button', { exact: true }).uncheck();
  await options.close();
  await extension.website.bringToFront();
  await extension.website.reload();
}
