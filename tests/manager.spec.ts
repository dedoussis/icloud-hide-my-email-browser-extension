import { expect } from '@playwright/test';
import { openManager, test } from './extension';

test('search filters saved aliases and handles no matches', async ({
  extension,
}) => {
  const popup = await openManager(extension);
  const search = popup.getByRole('searchbox');
  await expect(popup.getByRole('button', { name: 'Travel' })).toBeVisible();
  await search.fill('Bookshop');
  await expect(popup.getByText('books@example.test')).toBeVisible();
  await expect(popup.getByRole('button', { name: 'Travel' })).toHaveCount(0);
  await expect.soft(popup.locator('body')).toHaveScreenshot('search.png');
  await search.fill('zzzzzzz');
  await expect(popup.getByText(/No results for/)).toBeVisible();
  await expect.soft(popup.locator('body')).toHaveScreenshot('no-results.png');
  await search.clear();
  await expect(popup.getByText('train@example.test')).toBeVisible();
});

test('the newest alias is selected first and search also matches addresses', async ({
  extension,
}) => {
  const popup = await openManager(extension);
  await expect(popup.getByText('train@example.test')).toBeVisible();
  await expect(popup.getByRole('button', { name: 'Travel' })).toHaveAttribute(
    'aria-current',
    'true'
  );
  await expect.soft(popup.locator('body')).toHaveScreenshot('manager.png');
  await popup.getByRole('searchbox').fill('books@');
  await expect(popup.getByText('Reading')).toBeVisible();
  await expect(popup.getByRole('button', { name: 'Travel' })).toHaveCount(0);
});

test('deactivate and reactivate the selected alias across popup sessions', async ({
  extension,
}) => {
  const popup = await openManager(extension);
  await popup.getByRole('button', { name: 'Bookshop' }).click();
  await expect(popup.getByTitle('Delete')).toHaveCount(0);
  await popup.getByTitle('Deactivate').click();
  await expect(popup.getByTitle('Reactivate')).toBeEnabled();
  // Chrome 159 on Linux varied by nine pixels between two 1.2.9 renders.
  await expect.soft(popup.locator('body')).toHaveScreenshot('deactivated.png', {
    maxDiffPixels: 9,
  });
  await popup.close();
  const reopened = await extension.openPopup();
  await reopened.getByRole('button', { name: 'Bookshop' }).click();
  await reopened.getByTitle('Reactivate').click();
  await expect(reopened.getByTitle('Deactivate')).toBeEnabled();
  await expect(reopened.getByTitle('Delete')).toHaveCount(0);
  expect(extension.account.emails.every((item) => item.isActive)).toBe(true);
});

test('deactivation preserves focus on the Copy button', async ({
  extension,
}) => {
  const popup = await openManager(extension);
  extension.account.pauseNext('alias change');
  const deactivate = popup.getByTitle('Deactivate', { exact: true });
  await deactivate.click();
  await expect(deactivate).toBeDisabled();

  const copy = popup.getByTitle('Copy', { exact: true });
  await copy.focus();
  await expect(copy).toBeFocused();
  extension.account.resume();
  await expect(popup.getByTitle('Reactivate')).toBeEnabled();
  await expect(copy).toBeFocused();
});

test('delete only the inactive alias and select the remaining row', async ({
  extension,
}) => {
  const popup = await openManager(extension);
  await popup.getByRole('button', { name: 'Bookshop' }).click();
  await popup.getByTitle('Deactivate').click();
  await popup.getByTitle('Delete').click();
  await expect(popup.getByText('train@example.test')).toBeVisible();
  await expect(popup.getByText('Bookshop')).toHaveCount(0);
  await popup.reload();
  await expect(popup.getByText('Tickets')).toBeVisible();
  await expect(popup.getByText('Bookshop')).toHaveCount(0);
});

test('deleting the last inactive address shows the empty manager', async ({
  extension,
}) => {
  extension.account.emails.splice(1);
  extension.account.emails[0].isActive = false;
  const popup = await openManager(extension);
  await popup.getByTitle('Delete').click();
  await expect(popup.getByText('There are no emails to list')).toBeVisible();
  await expect
    .soft(popup.locator('body'))
    .toHaveScreenshot('empty-manager.png');
  await popup.getByText('Generate new email').click();
  await expect(popup.getByLabel('Label')).toHaveValue('shop.test');
});

for (const action of ['Deactivate', 'Reactivate', 'Delete']) {
  test(
    'failed ' + action + ' preserves the alias and allows retry',
    async ({ extension }) => {
      const account = extension.account;
      account.emails[1].isActive = action === 'Deactivate';
      account.rejectChange = true;
      const popup = await openManager(extension);
      await popup.getByTitle(action).click();
      await expect(popup.getByRole('alert')).toContainText(
        'Failed to ' + action.toLowerCase()
      );
      await expect(popup.getByText('train@example.test')).toBeVisible();
      expect(account.emails[1].isActive).toBe(action === 'Deactivate');
      account.rejectChange = false;
      await popup.getByTitle(action).click();
      await expect(popup.getByRole('alert')).toHaveCount(0);
      if (action === 'Delete')
        await expect(popup.getByText('books@example.test')).toBeVisible();
      else
        await expect(
          popup.getByTitle(
            action === 'Deactivate' ? 'Reactivate' : 'Deactivate'
          )
        ).toBeEnabled();
    }
  );
}

test('a list outage is recoverable by reopening the manager', async ({
  extension,
}) => {
  const popup = await extension.openPopup();
  await expect(popup.getByText(/Forward to:/)).toBeVisible();
  extension.account.rejectList = true;
  await popup.getByText('Manage emails').click();
  await expect(popup.getByRole('alert')).toContainText('503');
  await expect.soft(popup.locator('body')).toHaveScreenshot('list-error.png');
  extension.account.rejectList = false;
  await popup.reload();
  await expect(popup.getByText('Tickets')).toBeVisible();
});

test('long labels and notes remain accessible within the popup', async ({
  extension,
}) => {
  const item = extension.account.emails[1];
  item.label = 'subdomain.'.repeat(8) + 'example.test';
  item.note = 'A long account note '.repeat(12).trim();
  const popup = await openManager(extension);
  await expect(popup.getByTitle(item.note)).toHaveText(item.note);
  await expect(popup.getByTitle(item.label)).toBeVisible();
  expect(await popup.evaluate(() => document.documentElement.scrollWidth)).toBe(
    420
  );
  await expect.soft(popup.locator('body')).toHaveScreenshot('long-details.png');
});
