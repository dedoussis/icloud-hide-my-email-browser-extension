import { expect } from '@playwright/test';
import { test } from './extension';
import { alternate, suggestion } from './mock';

test('forwarding changes persist and are reflected in the generator', async ({
  extension,
}) => {
  const options = await extension.openOptions();
  const original = options.getByLabel('owner@example.test');
  await expect(original).toBeChecked();
  await expect
    .soft(options)
    .toHaveScreenshot('settings.png', { fullPage: true });
  await options.getByLabel(alternate).check();
  await expect(original).not.toBeChecked();
  await options.getByRole('button', { name: 'Update' }).click();
  await expect.poll(() => extension.account.selected).toBe(alternate);
  await options.reload();
  await expect(options.getByLabel(alternate)).toBeChecked();
  const popup = await extension.openPopup();
  await expect(popup.getByText('Forward to: ' + alternate)).toBeVisible();
});

test('failed forwarding update leaves the original selection on reload', async ({
  extension,
}) => {
  extension.account.rejectChange = true;
  const options = await extension.openOptions();
  await options.getByLabel(alternate).check();
  await options.getByText('Update', { exact: true }).click();
  await expect(options.getByRole('alert')).toContainText('Failed to update');
  await expect
    .soft(options)
    .toHaveScreenshot('forwarding-error.png', { fullPage: true });
  await options.reload();
  await expect(options.getByLabel('owner@example.test')).toBeChecked();
});

test('independent autofill preferences persist and affect new page loads', async ({
  extension,
}) => {
  const options = await extension.openOptions();
  const button = options.getByLabel('Button', { exact: true });
  const menu = options.getByLabel('Context Menu');
  await expect(button).toBeChecked();
  await expect(menu).toBeChecked();
  await button.uncheck();
  await menu.uncheck();
  await options.reload();
  await expect(menu).not.toBeChecked();
  await expect(button).not.toBeChecked();
  await expect
    .soft(options)
    .toHaveScreenshot('autofill-disabled.png', { fullPage: true });
  const site = extension.website;
  await site.bringToFront();
  await site.reload();
  await site.getByLabel('Email').click();
  await expect(site.getByRole('button')).toHaveCount(0);
  expect(extension.account.generated).toBe(0);
  await button.check();
  await expect(menu).not.toBeChecked();
  await site.reload();
  await site.getByLabel('Email').click();
  await expect(site.getByRole('button', { name: suggestion })).toBeVisible();
});

test('sign out persists across popup and options and disables suggestions', async ({
  extension,
}) => {
  const popup = await extension.openPopup();
  await popup.getByText('Sign out').click();
  await expect(
    popup.getByText('Sign in to iCloud', { exact: true })
  ).toBeVisible();
  expect(extension.account.expired).toBe(true);
  await popup.reload();
  await expect(popup.getByRole('link', { name: 'Help' })).toBeVisible();
  const options = await extension.openOptions();
  await expect(options.getByRole('alert')).toContainText(
    'first need to sign-in'
  );
  await expect
    .soft(options)
    .toHaveScreenshot('settings-signed-out.png', { fullPage: true });
  await extension.website.bringToFront();
  await extension.website.getByLabel('Email').click();
  await expect(
    extension.website.getByRole('button', { name: /Please sign-in/ })
  ).toBeDisabled();
});

test('Help opens the quickstart guide and links to extension settings', async ({
  extension,
}) => {
  extension.account.expired = true;
  const popup = await extension.openPopup();
  const opened = popup.context().waitForEvent('page');
  await popup.getByRole('link', { name: 'Help' }).click();
  const guide = await opened;
  await guide.setViewportSize({ width: 1024, height: 900 });
  await expect(guide.getByText('Quickstart guide')).toBeVisible();
  await expect(guide.getByLabel('Autofill via button')).toBeEditable();
  await expect(
    guide.getByLabel('Autofill via right-click context menu')
  ).toBeEditable();
  await expect(guide.getByText('extension Options')).toHaveAttribute(
    'href',
    './options.html'
  );
  await guide.waitForLoadState('load');
  await expect
    .soft(guide)
    .toHaveScreenshot('quickstart.png', { fullPage: true });
});
