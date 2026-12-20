import { expect, type Page } from '@playwright/test';
import { appendToForm, test } from './extension';
import { suggestion } from './mock';
import { countMessages } from './worker';
import { selectMenu, useContextMenu, menuOnly } from './contextMenu';

const email = (page: Page) => page.getByLabel('Email', { exact: true });
const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name });
const second = 'violet@example.test';

test('blurring before generation completes keeps the suggestion dismissed', async ({
  extension,
}) => {
  const { website, account } = extension;
  const received = await countMessages(website);
  account.pauseNext('generation');
  await email(website).click();
  await expect.poll(() => account.generated).toBe(1);
  await email(website).blur();
  account.resume();
  await expect.poll(received).toBe(1);
  await expect(website.getByRole('button')).toHaveCount(0);
  await expect(email(website)).toHaveValue('');
  expect(account.reservations).toBe(0);
});

test('known bug: a late response replaces the newer suggestion after refocus', async ({
  extension,
}) => {
  const { website, account } = extension;
  const received = await countMessages(website);
  account.suggestions = [suggestion, second];
  account.pauseNext('generation');
  await email(website).click();
  await expect.poll(() => account.generated).toBe(1);
  await email(website).blur();
  await email(website).click();
  await expect(button(website, second)).toBeEnabled();
  account.resume();
  await expect.poll(received).toBe(2);
  await expect(website.getByRole('button')).toHaveCount(1);
  await expect(button(website, suggestion)).toBeEnabled();
});

test('refocusing a filled input leaves the alias intact without another suggestion', async ({
  extension,
}) => {
  const { website, account } = extension;
  await email(website).click();
  await button(website, suggestion).click();
  await expect(email(website)).toHaveValue(suggestion);
  await email(website).blur();
  await email(website).click();
  await expect(email(website)).toBeFocused();
  await expect(email(website)).toHaveValue(suggestion);
  await expect(website.getByRole('button')).toHaveCount(0);
  expect(account.generated).toBe(1);
});

test.describe('context menu focus', () => {
  useContextMenu();
  test('known bug: a menu reservation overwrites the newly focused field', async ({
    extension,
    menuDisplay,
  }) => {
    const { website, account } = extension;
    await menuOnly(extension);
    await appendToForm(website, '<label>Name<input value="Alex"></label>');
    account.pauseNext('reservation');
    await selectMenu(email(website), menuDisplay);
    await expect.poll(() => account.reservations).toBe(1);
    await expect(email(website)).toHaveValue(/Loading/);
    const received = await countMessages(website);
    const name = website.getByLabel('Name');
    await name.click();
    await expect(name).toBeFocused();
    account.resume();
    await expect.poll(received).toBe(1);
    expect(account.emails.at(-1)?.hme).toBe(suggestion);
    await expect(name).toHaveValue(suggestion);
  });
});

test('known bug: a directly inserted email field has no autofill button', async ({
  extension,
}) => {
  const { website } = extension;
  await appendToForm(website, '<input type="email" aria-label="Backup">');
  const target = website.getByLabel('Backup');
  await target.click();
  await expect(target).toBeFocused();
  await expect(website.getByRole('button')).toHaveCount(0);
  expect(extension.account.generated).toBe(0);
});

test('known bug: removing an identical sibling disables autofill', async ({
  extension,
}) => {
  const { website } = extension;
  await appendToForm(
    website,
    '<section><input type="email"></section><section><input type="email"></section>'
  );
  await website
    .locator('section')
    .first()
    .evaluate((e) => e.remove());
  const target = website.locator('section input');
  await target.click();
  await expect(target).toBeFocused();
  await expect(website.getByRole('button')).toHaveCount(0);
  expect(extension.account.generated).toBe(0);
});

test('repeatedly detaching and reattaching a form produces one request and one reservation', async ({
  extension,
}) => {
  const { website, account } = extension;
  await website.locator('form').evaluate(async (form) => {
    for (let i = 0; i < 3; i++) {
      form.remove();
      await Promise.resolve();
      document.body.append(form);
      await Promise.resolve();
    }
  });
  await email(website).click();
  await button(website, suggestion).click();
  await expect(email(website)).toHaveValue(suggestion);
  expect([account.generated, account.reservations]).toEqual([1, 1]);
});

test('removing a form during reservation never fills its replacement', async ({
  extension,
}) => {
  const { website, account } = extension;
  const received = await countMessages(website);
  account.pauseNext('reservation');
  account.suggestions = [suggestion, second];
  await email(website).click();
  await button(website, suggestion).click();
  await expect.poll(() => account.reservations).toBe(1);
  await website.locator('form').evaluate((form) => {
    form.remove();
    document.body.insertAdjacentHTML(
      'beforeend',
      '<form><label>New<input type="email"></label></form>'
    );
  });
  const replacement = website.getByLabel('New');
  await replacement.click();
  await expect(button(website, second)).toBeEnabled();
  account.resume();
  await expect.poll(received).toBe(3);
  await expect(replacement).toHaveValue('');
  await expect(button(website, second)).toBeEnabled();
  expect(account.emails.at(-1)?.hme).toBe(suggestion);
});

test('known bug: replacing a form with an identical copy loses autofill', async ({
  extension,
}) => {
  const { website } = extension;
  const field = website.getByLabel('Email');
  await field.click();
  const button = website.getByRole('button', { name: suggestion });
  await expect(button).toBeVisible();
  await field.blur();
  await website
    .locator('form')
    .evaluate((form) => form.replaceWith(form.cloneNode(true)));
  await field.click();
  await expect(field).toBeFocused();
  await expect(website.getByRole('button')).toHaveCount(0);
  expect(extension.account.generated).toBe(1);
});
