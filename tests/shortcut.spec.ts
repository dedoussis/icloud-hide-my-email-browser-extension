import { execFileSync } from 'node:child_process';
import { expect, type Page } from '@playwright/test';
import { useContextMenu } from './contextMenu';
import { appendToForm, test } from './extension';
import { suggestion } from './mock';

// Chrome handles extension shortcuts itself, so page.keyboard cannot trigger them.
useContextMenu();

async function pressShortcut(page: Page, display?: string) {
  if (!display) throw new Error('Native shortcut tests require Xvfb');
  await page.bringToFront();
  execFileSync('xdotool', ['key', 'alt+shift+e'], {
    env: { ...process.env, DISPLAY: display },
    timeout: 3000,
  });
}

test('the shortcut fills only the focused field and labels the address', async ({
  extension,
  menuDisplay,
}) => {
  const { website, account } = extension;
  await appendToForm(website, '<label>Username<input type="text"></label>');
  const field = website.getByLabel('Username');
  await field.click();
  await pressShortcut(website, menuDisplay);
  await expect(field).toHaveValue(suggestion);
  await expect(website.getByLabel('Email')).toHaveValue('');
  expect(account.reservations).toBe(1);
  expect(account.emails).toContainEqual(
    expect.objectContaining({ hme: suggestion, label: 'shop.test' })
  );
});

test('pressing the shortcut twice reserves one address', async ({
  extension,
  menuDisplay,
}) => {
  const { website, account } = extension;
  const field = website.getByLabel('Email');
  await field.click();
  await expect(website.getByRole('button', { name: suggestion })).toBeVisible();
  account.pauseNext('reservation');
  await pressShortcut(website, menuDisplay);
  await expect.poll(() => account.reservations).toBe(1);
  await pressShortcut(website, menuDisplay);
  await website.waitForTimeout(500);
  account.resume();
  await expect(field).toHaveValue(suggestion);
  await expect(website.getByRole('button')).toHaveCount(0);
  expect(account.reservations).toBe(1);
});

for (const [name, attributes] of [
  ['a password field', 'type="password"'],
  ['a read-only field', 'type="text" readonly'],
]) {
  test(`the shortcut leaves ${name} alone and reserves nothing`, async ({
    extension,
    context,
    menuDisplay,
  }) => {
    const { website, account } = extension;
    await appendToForm(website, `<label>Other<input ${attributes}></label>`);
    const field = website.getByLabel('Other');
    await field.click();
    // Dismiss the sign-in notification, so only the shortcut's hint can appear.
    const [worker] = context.serviceWorkers();
    const notifications = () =>
      worker.evaluate(
        () =>
          new Promise<string[]>((resolve) =>
            chrome.notifications.getAll((all) => resolve(Object.keys(all)))
          )
      );
    await worker.evaluate(
      (ids) => ids.forEach((id) => chrome.notifications.clear(id)),
      await notifications()
    );
    await expect.poll(notifications).toHaveLength(0);
    await pressShortcut(website, menuDisplay);
    await expect.poll(notifications).toHaveLength(1);
    await expect(field).toHaveValue('');
    expect(account.generated).toBe(0);
    expect(account.reservations).toBe(0);
  });
}
