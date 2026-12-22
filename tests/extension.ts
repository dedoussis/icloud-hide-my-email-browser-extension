import { expect, type BrowserContext, type Page } from '@playwright/test';
import { test as base, initializeExtension } from './browser';
import { MockAccount, setupUrl } from './mock';

const registration = `<!doctype html>
  <style>form {width: 300px; padding: 16px} input {display:block; width: 95%}</style>
  <form><label for="email">Email</label><input id="email" type="email"></form>
  <script>window.events = []; for (const type of ['input', 'change']) {
    document.addEventListener(type, event => events.push(event.type));
  }</script>`;

export type Extension = {
  openOptions: () => Promise<Page>;
  account: MockAccount;
  website: Page;
  openPopup: () => Promise<Page>;
};

export const test = base.extend<{
  extension: Extension;
  startSignedOut: boolean;
}>({
  startSignedOut: false,
  extension: async ({ context, startSignedOut }, use) => {
    const account = new MockAccount();
    account.expired = startSignedOut;
    const errors: string[] = [];
    context.on('weberror', (error) => errors.push(error.error().message));
    await context.route(/^https?:/, (route) => {
      const url = route.request().url();
      if (
        url === 'https://shop.test/' ||
        url === 'http://shop.test/' ||
        url === 'https://news.test/'
      ) {
        return route.fulfill({ contentType: 'text/html', body: registration });
      }
      if (
        url.startsWith(
          'https://github.blog/wp-content/uploads/2008/12/forkme_right_darkblue_121621.png'
        )
      ) {
        return route.abort();
      }
      return account.handle(route);
    });
    const popupURL = await initializeExtension(context, startSignedOut);
    const website = await context.newPage();
    await website.goto('https://shop.test/');
    const openPopup = async () => {
      const popup = await context.newPage();
      await website.bringToFront();
      await popup.goto(popupURL);
      return popup;
    };
    const openOptions = async () => {
      const page = await context.newPage();
      await page.setViewportSize({ width: 1024, height: 900 });
      await page.goto(new URL('options.html', popupURL).href);
      return page;
    };
    try {
      await use({ website, account, openPopup, openOptions });
    } finally {
      // Release a held request even when an assertion failed.
      account.resume();
    }
    expect(errors).toEqual([]);
    expect(account.unexpected).toEqual([]);
  },
});

export async function openManager(extension: Extension) {
  const popup = await extension.openPopup();
  await popup.getByText('Manage emails').click();
  return popup;
}

export async function webAuth(
  context: BrowserContext,
  action: 'accountLogin' | 'logout'
) {
  const site = await context.newPage();
  await site.goto('https://www.icloud.com/');
  const status = await site.evaluate(
    (url) =>
      fetch(url, {
        method: 'POST',
        body: JSON.stringify({ allBrowsers: false }),
      }).then((r) => r.status),
    setupUrl + '/' + action
  );
  await site.close();
  return status;
}

export async function appendToForm(page: Page, html: string) {
  await page
    .locator('form')
    .evaluate(
      (form, markup) => form.insertAdjacentHTML('beforeend', markup),
      html
    );
}
