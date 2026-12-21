import { expect, type Page } from '@playwright/test';
import { test } from './extension';
import { suggestion } from './mock';

// The refresh icon is the only unnamed button in the generator.
const refresh = (page: Page) =>
  page.getByRole('button', { name: '', exact: true });
const submit = (page: Page) =>
  page.getByRole('button', { name: 'Use', exact: true });

test('generator defaults to the active website', async ({ extension }) => {
  const popup = await extension.openPopup();
  await expect(popup.getByLabel('Label')).toHaveValue('shop.test');
  await expect(popup.getByText(suggestion)).toBeVisible();
  await expect(popup.getByText('Forward to: owner@example.test')).toBeVisible();
  await expect.soft(popup.locator('body')).toHaveScreenshot('generator.png');
});

test('reserve an alias and retrieve its note in Manage emails', async ({
  extension,
}) => {
  const popup = await extension.openPopup();
  await expect(popup.getByLabel('Label')).toHaveValue('shop.test');
  await popup.getByLabel('Label').fill('Shopping');
  await popup.getByLabel('Note').fill('Receipts');
  await submit(popup).click();
  await expect(popup.getByRole('alert')).toContainText(
    suggestion + ' has successfully been reserved!'
  );
  await expect.soft(popup.locator('body')).toHaveScreenshot('reserved.png');
  await popup.getByText('Manage emails').click();
  await popup.getByRole('button', { name: 'Shopping' }).click();
  await expect(popup.getByText('Receipts')).toBeVisible();
  await expect(popup.getByText(suggestion)).toBeVisible();
});

test('a failed reservation preserves the form for retry', async ({
  extension,
}) => {
  extension.account.rejectReservation = true;
  const popup = await extension.openPopup();
  await expect(popup.getByLabel('Label')).toHaveValue('shop.test');
  await popup.getByLabel('Note').fill('Keep this note');
  await submit(popup).click();
  await expect(popup.getByText(/Address unavailable/)).toBeVisible();
  await expect(popup.getByLabel('Note')).toHaveValue('Keep this note');
  await expect
    .soft(popup.locator('body'))
    .toHaveScreenshot('reservation-error.png');
  extension.account.rejectReservation = false;
  await submit(popup).click();
  await expect(popup.getByRole('alert')).toContainText(
    'successfully been reserved'
  );
  expect(extension.account.emails.at(-1)?.note).toBe('Keep this note');
});

test('refresh replaces a suggestion and uses the active tab hostname', async ({
  extension,
}) => {
  await extension.website.goto('https://news.test/');
  const popup = await extension.openPopup();
  await expect(popup.getByLabel('Label')).toHaveValue('news.test');
  await expect(popup.getByText(suggestion)).toBeVisible();
  extension.account.suggestions.push('fresh@example.test');
  await refresh(popup).click();
  await expect(popup.getByText('fresh@example.test')).toBeVisible();
  await expect(popup.getByText(suggestion)).toHaveCount(0);
  await submit(popup).click();
  await expect(popup.getByRole('alert')).toContainText('fresh@example.test');
  expect(extension.account.emails.at(-1)).toMatchObject({
    label: 'news.test',
    hme: 'fresh@example.test',
  });
});

test('required label prevents submission and preserves a typed note', async ({
  extension,
}) => {
  const popup = await extension.openPopup();
  const label = popup.getByLabel('Label');
  await expect(label).toHaveValue('shop.test');
  await popup.getByLabel('Note').fill('First order');
  await label.clear();
  await submit(popup).click();
  await expect(label).toBeFocused();
  await expect(label).toHaveJSProperty('required', true);
  expect(extension.account.reservations).toBe(0);
  await label.fill('Online shop');
  await expect(popup.getByLabel('Note')).toHaveValue('First order');
  await expect
    .soft(popup.locator('body'))
    .toHaveScreenshot('filled-generator.png');
});

test('one submission while pending, then refresh clears the result', async ({
  extension,
}) => {
  const popup = await extension.openPopup();
  await expect(popup.getByLabel('Label')).toHaveValue('shop.test');
  extension.account.pauseNext('reservation');
  await submit(popup).click();
  await expect(submit(popup)).toBeDisabled();
  await expect.poll(() => extension.account.reservations).toBe(1);
  extension.account.resume();
  await expect(popup.getByRole('alert')).toContainText('successfully');
  await expect(submit(popup)).toBeDisabled();
  await expect(popup.getByLabel('Label')).toBeDisabled();
  extension.account.suggestions.push('new@example.test');
  await refresh(popup).click();
  await expect(popup.getByText('new@example.test')).toBeVisible();
  await expect(popup.getByRole('alert')).toHaveCount(0);
  await expect(submit(popup)).toBeEnabled();
  expect(extension.account.reservations).toBe(1);
});

test('generation failure can be retried without reopening the popup', async ({
  extension,
}) => {
  extension.account.rejectGeneration = true;
  const popup = await extension.openPopup();
  await expect(popup.getByRole('alert')).toContainText(
    'Generation unavailable'
  );
  await expect(popup.getByText(/Forward to:/)).toBeVisible();
  await expect(submit(popup)).toHaveCount(0);
  await expect
    .soft(popup.locator('body'))
    .toHaveScreenshot('generation-error.png');
  extension.account.rejectGeneration = false;
  await refresh(popup).click();
  await expect(popup.getByText(suggestion)).toBeVisible();
  await expect(popup.getByRole('alert')).toHaveCount(0);
});

test('autofill a reserved address from the popup into the active form', async ({
  extension,
}) => {
  const popup = await extension.openPopup();
  await expect(popup.getByLabel('Label')).toHaveValue('shop.test');
  await submit(popup).click();
  await popup.getByRole('button', { name: 'Autofill' }).click();
  await expect(extension.website.getByLabel('Email')).toHaveValue(suggestion);
});

test('copy the suggested address after reservation', async ({ extension }) => {
  const popup = await extension.openPopup();
  await expect(popup.getByLabel('Label')).toHaveValue('shop.test');
  await popup.bringToFront();
  await popup.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await submit(popup).click();
  await popup.getByText('Copy to clipboard').click();
  await expect
    .poll(() => popup.evaluate(() => navigator.clipboard.readText()))
    .toBe(suggestion);
});
