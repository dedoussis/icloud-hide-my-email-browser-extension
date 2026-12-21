import { expect, type BrowserContext, type Page } from '@playwright/test';

// Playwright can keep a stopped worker in serviceWorkers(). Check Chrome directly.
export async function stopWorker(context: BrowserContext) {
  const browser = context.browser();
  if (!browser) throw new Error('Missing persistent Chrome browser');
  const session = await browser.newBrowserCDPSession();
  try {
    const url = context.serviceWorkers()[0].url();
    const { targetInfos } = await session.send('Target.getTargets');
    const worker = targetInfos.find(
      (target) => target.type === 'service_worker' && target.url === url
    );
    if (!worker) throw new Error('Extension worker missing');
    const { targetId } = worker;
    await session.send('Target.closeTarget', { targetId });
    await expect
      .poll(async () => {
        const { targetInfos } = await session.send('Target.getTargets');
        return targetInfos.some((target) => target.targetId === targetId);
      })
      .toBe(false);
  } finally {
    await session.detach();
  }
}

// Observe delivery in Chrome's isolated content-script world. A completed HTTP
// response alone does not mean the worker has notified the page yet.
export async function countMessages(page: Page) {
  const session = await page.context().newCDPSession(page);
  let contextId: number | undefined;
  session.on('Runtime.executionContextCreated', ({ context }) => {
    if (context.origin.startsWith('chrome-extension://'))
      contextId = context.id;
  });
  await session.send('Runtime.enable');
  if (!contextId) throw new Error('Missing extension content script');
  const evaluate = async (expression: string) => {
    const { result, exceptionDetails } = await session.send(
      'Runtime.evaluate',
      { expression, contextId, returnByValue: true }
    );
    if (exceptionDetails)
      throw new Error('Cannot observe content script messages');
    return result.value as number;
  };
  await evaluate(`globalThis.delivered = 0;
    chrome.runtime.onMessage.addListener(() => {globalThis.delivered++});`);
  return () => evaluate('globalThis.delivered');
}
