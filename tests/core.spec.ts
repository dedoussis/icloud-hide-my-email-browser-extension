import { expect } from '@playwright/test';
import { test } from './extension';
import { suggestion } from './mock';

test('expired session shows sign-in instructions', async ({ extension }) => {
  extension.account.expired = true;
  const popup = await extension.openPopup();
  await expect(
    popup.getByText('Sign in to iCloud', { exact: true })
  ).toBeVisible();
  await expect(popup.getByRole('link', { name: 'Help' })).toHaveAttribute(
    'href',
    /userguide.html$/
  );
  await expect.soft(popup.locator('body')).toHaveScreenshot('signed-out.png');
});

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
  await popup.getByRole('button', { name: 'Use', exact: true }).click();
  await expect(popup.getByRole('alert')).toContainText(
    suggestion + ' has successfully been reserved!'
  );
  await expect.soft(popup.locator('body')).toHaveScreenshot('reserved.png');
  await popup.getByText('Manage emails').click();
  await popup.getByRole('button', { name: 'Shopping' }).click();
  await expect(popup.getByText('Receipts')).toBeVisible();
  await expect(popup.getByText(suggestion)).toBeVisible();
});

test('search filters saved aliases and handles no matches', async ({
  extension,
}) => {
  const popup = await extension.openPopup();
  await popup.getByText('Manage emails').click();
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

test('autofill reserves the suggestion and notifies the website', async ({
  extension,
}) => {
  const { website, account } = extension;
  const field = website.getByLabel('Email');
  await field.click();
  const button = website.getByRole('button', { name: suggestion });
  await expect(button).toBeEnabled();
  await expect.soft(website.locator('form')).toHaveScreenshot('autofill.png');
  await button.click();
  await expect(field).toHaveValue(suggestion);
  await expect(button).toHaveCount(0);
  expect(await website.evaluate('window.events')).toEqual(['input', 'change']);
  expect(account.emails).toContainEqual(
    expect.objectContaining({ hme: suggestion, label: 'shop.test' })
  );
});

test('a failed reservation preserves the form for retry', async ({
  extension,
}) => {
  extension.account.rejectReservation = true;
  const popup = await extension.openPopup();
  await expect(popup.getByLabel('Label')).toHaveValue('shop.test');
  await popup.getByLabel('Note').fill('Keep this note');
  const submit = popup.getByRole('button', { name: 'Use', exact: true });
  await submit.click();
  await expect(popup.getByText(/Address unavailable/)).toBeVisible();
  await expect(popup.getByLabel('Note')).toHaveValue('Keep this note');
  await expect
    .soft(popup.locator('body'))
    .toHaveScreenshot('reservation-error.png');
  extension.account.rejectReservation = false;
  await submit.click();
  await expect(popup.getByRole('alert')).toContainText(
    'successfully been reserved'
  );
  expect(extension.account.emails.at(-1)?.note).toBe('Keep this note');
});
