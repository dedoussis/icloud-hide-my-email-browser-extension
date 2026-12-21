import { test, type Extension } from './extension';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { expect, type Locator } from '@playwright/test';

// Each browser gets its own X server. Native input must never go to
// another worker or to the developer's desktop.
async function withDisplay(use: (display: string) => Promise<void>) {
  const server = spawn(
    'Xvfb',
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

export async function selectMenu(
  field: Locator,
  display?: string,
  method: 'keyboard' | 'mouse' = 'keyboard'
) {
  const page = field.page();
  await page.bringToFront();
  if (!display) throw new Error('Native menu tests require Xvfb');
  const xdo = (...args: string[]) =>
    execFileSync('xdotool', args, {
      env: { ...process.env, DISPLAY: display },
      encoding: 'utf8',
      timeout: 3000,
    });
  // The menu appears as a new, untitled native window outside the page DOM.
  const windows = () =>
    xdo('search', '--onlyvisible', '--name', '^$').trim().split('\n');
  const before = new Set(windows());
  await field.click({ button: 'right' });
  const menu = () => windows().find((id) => !before.has(id));
  await expect.poll(menu).toBeDefined();
  if (method === 'mouse') {
    // In the pinned Chrome image, Generate and reserve sits just above Inspect.
    const id = menu();
    if (!id) throw new Error('Chrome closed the context menu before the click');
    const geometry = xdo('getwindowgeometry', '--shell', id);
    const height = Number(geometry.match(/HEIGHT=(\d+)/)?.[1]);
    xdo('mousemove', '--window', id, '100', String(height - 65), 'click', '1');
    return;
  }
  // The unique G mnemonic immediately activates Generate and reserve.
  // Escape dismisses the native menu when the extension item is hidden.
  xdo('key', 'g', 'Escape');
}

export function useContextMenu() {
  test.use({
    menuDisplay: async ({ browserName }, use) => {
      expect(browserName).toBe('chromium');
      await withDisplay(use);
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
