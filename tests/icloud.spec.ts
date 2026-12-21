import {
  expect,
  type BrowserContext,
  type Request,
  type Page,
} from '@playwright/test';
import { AliasLifecycle } from './aliasLifecycle';
import { test, initializeExtension } from './browser';
import { MockAccount, setupUrl } from './mock';

const live = process.env.HME_LIVE === '1';
test.use({ live });

async function manualSignIn(context: BrowserContext) {
  // The extension is not installed until the interactive sign-in tab is closed.
  const login = await context.newPage();
  console.log(
    'This test reserves, deactivates and permanently deletes one temporary alias. ' +
      'Sign in to iCloud in the new Chrome window, finish 2FA, then close only the iCloud tab.'
  );
  await login.goto('https://www.icloud.com/', {
    waitUntil: 'domcontentloaded',
  });
  await login.waitForEvent('close', { timeout: 5 * 60_000 });
  if (context.pages().some((p) => p.url() !== 'about:blank'))
    throw new Error('Close all sign-in tabs before testing.');
}

function operation(request: Request) {
  const url = new URL(request.url());
  if (
    request.postData() ||
    url.protocol !== 'https:' ||
    url.port ||
    url.search ||
    !url.hostname.endsWith('.icloud.com')
  )
    return;
  if (request.method() === 'POST' && url.href === setupUrl + '/validate')
    return 'validate';
  if (request.method() === 'GET' && url.pathname.endsWith('/v2/hme/list'))
    return 'list';
  if (request.method() === 'POST' && url.pathname.endsWith('/v1/hme/generate'))
    return 'generate';
}

// Only assertions on booleans leave the browser for account-specific UI.
async function checkSuggestion(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() => {
        const [suggestion, forwarding] =
          document.body.innerText.split('Forward to:');
        return (
          !!document.querySelector('input#label') &&
          forwarding !== undefined &&
          suggestion.includes('@')
        );
      })
    )
    .toBe(true);
}

async function checkForwarding(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() => !!document.querySelector('input[type=radio]:checked'))
    )
    .toBe(true);
}

const title = live ? 'live' : 'offline rehearsal';
test(`${title} iCloud forwarding and alias lifecycle`, async ({ context }) => {
  if (live) {
    test.setTimeout(420000);
    await manualSignIn(context);
  }
  const account = live ? undefined : new MockAccount();
  const lifecycle = new AliasLifecycle();
  // Installation, menu setup, options and popup can each validate once.
  // Options, popup, manager and cleanup can each fetch the list once.
  const remaining = { validate: 4, list: 4, generate: 1 };
  let blocked = false;
  await context.route(/^https?:/, (route) => {
    const request = route.request();
    const name = operation(request);
    if (name && remaining[name] > 0) remaining[name]--;
    else if (!lifecycle.consume(request)) {
      if (request.resourceType() !== 'image') blocked = true;
      return route.abort();
    }
    return account ? account.handle(route) : route.continue();
  });

  const popup = await initializeExtension(context);
  const page = await context.newPage();
  await page.goto(new URL('options.html', popup).href);
  await checkForwarding(page);

  const waitFor = (name: 'list' | 'generate') =>
    page.waitForResponse((r) => operation(r.request()) === name, {
      timeout: 15000,
    });
  // The popup fetches both responses concurrently.
  const [list, generated] = await Promise.all([
    waitFor('list'),
    waitFor('generate'),
    page.goto(popup),
  ]);
  expect(list.ok()).toBe(true);
  const data = await list.json().catch(() => null);
  expect(Array.isArray(data?.result?.hmeEmails)).toBe(true);
  expect(Array.isArray(data?.result?.forwardToEmails)).toBe(true);

  await checkSuggestion(page);
  await lifecycle.run(page, list, generated, data.result.hmeEmails);
  expect(remaining.validate).toBeLessThan(4);
  expect(remaining.generate).toBe(0);
  expect(blocked).toBe(false);
});
