import { expect } from '@playwright/test';
import { test } from './extension';

test('Chrome selects the regional iCloud header rule for extension requests', async ({
  extension,
}) => {
  const popup = await extension.openPopup();
  // Ask Chrome which rules from src/rules.json would match without sending requests.
  const matchedRules = (url: string, initiator?: string) =>
    popup.evaluate(
      async ({ url, initiator }) => {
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
          initiator: initiator ?? location.origin,
          type: chrome.declarativeNetRequest.ResourceType.XMLHTTPREQUEST,
        });
        return result.matchedRules.map((rule) => rule.ruleId);
      },
      { url, initiator }
    );

  const worldwide = 'https://setup.icloud.com/setup/ws/1/validate';
  const china = 'https://setup.icloud.com.cn/setup/ws/1/validate';
  expect(await matchedRules(worldwide)).toEqual([1]);
  expect(await matchedRules(china)).toEqual([2]);
  expect(await matchedRules('https://shop.test/')).toEqual([]);

  // Leave requests from Apple and iCloud pages alone.
  expect(await matchedRules(worldwide, 'https://www.icloud.com')).toEqual([]);
  expect(await matchedRules(worldwide, 'https://appleid.apple.com')).toEqual(
    []
  );
  expect(await matchedRules(china, 'https://www.icloud.com.cn')).toEqual([]);
  expect(await matchedRules(china, 'https://appleid.apple.com.cn')).toEqual([]);
});
