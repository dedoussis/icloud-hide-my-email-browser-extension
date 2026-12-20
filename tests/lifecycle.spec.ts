import { stopWorker } from './worker';
import { expect } from '@playwright/test';
import { test, webAuth } from './extension';
import { suggestion } from './mock';

test('a web sign-out and subsequent iCloud login update the extension', async ({
  extension,
  context,
}) => {
  expect(await webAuth(context, 'logout')).toBe(200);
  const worker = context.serviceWorkers()[0];
  const signedIn = () =>
    worker.evaluate(
      async () => !!(await chrome.storage.local.get('clientState')).clientState
    );
  await expect.poll(signedIn).toBe(false);
  const first = await extension.openPopup();
  await expect(
    first.getByText('Sign in to iCloud', { exact: true })
  ).toBeVisible();
  await first.close();
  expect(await webAuth(context, 'accountLogin')).toBe(200);
  await expect.poll(signedIn).toBe(true);
  const next = await extension.openPopup();
  await expect(next.getByText(suggestion)).toBeVisible();
});

test('an email field wakes a stopped extension worker', async ({
  extension,
  context,
}) => {
  await stopWorker(context);
  await extension.website.getByLabel('Email').click();
  await expect(
    extension.website.getByRole('button', { name: suggestion })
  ).toBeEnabled();
});

test('declarative rules apply only to requests from outside the iCloud and Apple sites', async ({
  extension,
}) => {
  const popup = await extension.openPopup();
  await expect(popup.getByText(suggestion)).toBeVisible();
  const matches = await popup.evaluate(async () => {
    const query = async (url: string, initiator: string) => {
      // This unpacked-only diagnostic is missing from our Chrome type definitions.
      const dnr =
        chrome.declarativeNetRequest as typeof chrome.declarativeNetRequest & {
          testMatchOutcome(request: {
            url: string;
            initiator: string;
            type: string;
          }): Promise<{ matchedRules: { ruleId: number }[] }>;
        };
      const result = await dnr.testMatchOutcome({
        url,
        initiator,
        type: chrome.declarativeNetRequest.ResourceType.XMLHTTPREQUEST,
      });
      return result.matchedRules.map((rule) => rule.ruleId);
    };
    const origin = location.origin;
    const target = 'https://setup.icloud.com/setup/ws/1/validate';
    return Promise.all([
      query(target, origin),
      query(target, 'https://www.icloud.com'),
      query(target, 'https://appleid.apple.com'),
      query(target.replace('.com/', '.com.cn/'), origin),
      query('https://shop.test/', origin),
    ]);
  });
  expect(matches).toEqual([[1], [], [], [2], []]);
});
