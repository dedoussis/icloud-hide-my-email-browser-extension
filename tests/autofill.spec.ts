import { selectMenu, useContextMenu, menuOnly } from './contextMenu';
import { expect } from '@playwright/test';
import { appendToForm, test, openManager } from './extension';
import { suggestion } from './mock';

test('autofill reserves the suggestion and notifies the website', async ({
  extension,
}) => {
  const { website, account } = extension;
  // A site can customize Tailwind spacing without resizing our button.
  await website.addStyleTag({ content: ':root { --spacing: 8px; }' });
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

test('inline autofill works on a plain HTTP page', async ({ extension }) => {
  const { website } = extension;
  await website.goto('http://shop.test/');
  expect(await website.evaluate(() => isSecureContext)).toBe(false);
  const field = website.getByLabel('Email');
  await field.click();
  await website.getByRole('button', { name: suggestion }).click();
  await expect(field).toHaveValue(suggestion);
});

test('show a disabled loading button, then a suggestion that disappears on blur', async ({
  extension,
}) => {
  const { account, website } = extension;
  account.pauseNext('generation');
  const form = website.locator('form');
  await expect.soft(form).toHaveScreenshot('form-before.png');
  await website.getByLabel('Email').click();
  await expect(website.getByRole('button', { name: /Loading/ })).toBeDisabled();
  await expect.soft(form).toHaveScreenshot('form-loading.png');
  account.resume();
  const button = website.getByRole('button', { name: suggestion });
  await button.hover();
  await expect.soft(form).toHaveScreenshot('form-hover.png');
  await website.getByLabel('Email').blur();
  await expect(button).toHaveCount(0);
  expect(account.reservations).toBe(0);
});

test('a dynamic replacement form still receives exactly one suggestion', async ({
  extension,
}) => {
  const { website, account } = extension;
  const field = website.getByLabel('Email');
  await field.click();
  await expect(website.getByRole('button', { name: suggestion })).toBeVisible();
  await field.blur();
  await website.locator('form').evaluate((form) => {
    const replacement = form.cloneNode(true);
    const parent = form.parentNode;
    if (!parent) throw new Error('Form is detached');
    form.remove();
    parent.appendChild(replacement);
  });
  await field.click();
  await website.getByRole('button', { name: suggestion }).click();
  await expect(field).toHaveValue(suggestion);
  expect(account.generated).toBe(2);
  expect(account.reservations).toBe(1);
  await expect
    .soft(website.locator('form'))
    .toHaveScreenshot('form-filled.png');
});

test('choose the second email field without overwriting other form data', async ({
  extension,
}) => {
  const { website } = extension;
  await appendToForm(
    website,
    '<section><label>Backup<input name="email"></label><label>Username<input type="text"></label></section>'
  );
  await website.getByLabel('Username').fill('Alex');
  await expect(website.getByRole('button')).toHaveCount(0);
  await website.getByLabel('Backup').click();
  await website.getByRole('button', { name: suggestion }).click();
  await expect(website.getByLabel('Backup')).toHaveValue(suggestion);
  await expect(website.getByLabel('Username')).toHaveValue('Alex');
  await expect(website.getByLabel('Email')).toHaveValue('');
});

test('manager autofill fills email and confirmation, leaving unrelated inputs alone', async ({
  extension,
}) => {
  const { website } = extension;
  await appendToForm(
    website,
    '<section><label>Confirm<input type="email"></label><label>Name<input type="text"></label></section>'
  );
  const popup = await openManager(extension);
  await popup.getByRole('button', { name: 'Bookshop' }).click();
  await popup.getByTitle('Autofill').click();
  for (const name of ['Email', 'Confirm'])
    await expect(website.getByLabel(name)).toHaveValue('books@example.test');
  await expect(website.getByLabel('Name')).toHaveValue('');
  expect(await website.evaluate('window.events')).toEqual(['input', 'input']);
});

const failures = [
  {
    name: 'generation',
    flag: 'rejectGeneration',
    message: /Generation unavailable/,
  },
  {
    name: 'reservation',
    flag: 'rejectReservation',
    message: /Address unavailable/,
  },
  {
    name: 'expired session',
    flag: 'expired',
    message: /Please sign-in to iCloud/,
  },
] as const;

for (const { name, flag, message } of failures) {
  test(
    'inline ' + name + ' error keeps the field empty',
    async ({ extension }) => {
      const { website, account } = extension;
      account[flag] = true;
      await website.getByLabel('Email').click();
      if (account.rejectReservation)
        await website.getByRole('button', { name: suggestion }).click();
      const error = website.getByRole('button', { name: message });
      await expect(error).toBeDisabled();
      await expect(website.getByLabel('Email')).toHaveValue('');
      expect(account.emails).toHaveLength(2);
      await expect
        .soft(website.locator('form'))
        .toHaveScreenshot('inline-' + name.replace(' ', '-') + '.png');
    }
  );
}

test('injected CSS preserves host page styles', async ({ extension }) => {
  const { website } = extension;
  await website.addStyleTag({
    content: `
      :root { --tw-font-weight: 700; }
      label { font-weight: var(--tw-font-weight, 400); }
    `,
  });
  await expect(website.locator('label')).toHaveCSS('font-weight', '700');
  await appendToForm(website, '<button type="button">Register</button>');
  await website.getByLabel('Email').click();
  await expect(website.getByRole('button', { name: suggestion })).toBeVisible();
  await expect(website.getByRole('button', { name: 'Register' })).toHaveCSS(
    'cursor',
    'default',
    { timeout: 1500 }
  );
});

test.describe('context menu autofill', () => {
  useContextMenu();

  test('turning the context menu off and on controls whether it fills an email', async ({
    extension,
    menuDisplay,
  }) => {
    const { website, account } = extension;
    await menuOnly(extension);
    const options = await extension.openOptions();
    const menu = options.getByLabel('Context Menu');
    const field = website.getByLabel('Email');

    await menu.uncheck();
    await selectMenu(field, menuDisplay);
    await options.bringToFront();
    await expect(field).toHaveValue('');
    expect(account.generated).toBe(0);
    expect(account.reservations).toBe(0);

    await menu.check();
    await selectMenu(field, menuDisplay);
    await expect(field).toHaveValue(suggestion);
    expect(account.generated).toBe(1);
    expect(account.reservations).toBe(1);
  });

  test('left-clicking the menu item fills only the right-clicked field, notifies the site and copies the alias', async ({
    extension,
    menuDisplay,
  }) => {
    await menuOnly(extension);
    const { website, account } = extension;
    await website
      .context()
      .grantPermissions(['clipboard-read', 'clipboard-write']);
    await appendToForm(website, '<label>Backup<input type="email"></label>');
    const field = website.getByLabel('Backup');
    account.pauseNext('reservation');
    await selectMenu(field, menuDisplay, 'mouse');
    await expect(field).toHaveValue('Hide My Email — Loading...');
    await expect.poll(() => account.reservations).toBe(1);
    await expect(website.getByRole('button')).toHaveCount(0);
    account.resume();
    await expect(field).toHaveValue(suggestion);
    await expect(website.getByLabel('Email')).toHaveValue('');
    expect(await website.evaluate('window.events')).toEqual([
      'input',
      'change',
      'input',
      'change',
    ]);
    expect(account.generated).toBe(1);
    expect(account.emails).toContainEqual(
      expect.objectContaining({ hme: suggestion, label: 'shop.test' })
    );
    await expect
      .poll(() => website.evaluate(() => navigator.clipboard.readText()))
      .toBe(suggestion);
  });

  test('replaces an inline suggestion with the menu reservation', async ({
    extension,
    menuDisplay,
  }) => {
    const { website, account } = extension;
    account.suggestions = ['inline@example.test', suggestion];
    const field = website.getByLabel('Email');
    await field.click();
    await expect(
      website.getByRole('button', { name: 'inline@example.test' })
    ).toBeVisible();
    await selectMenu(field, menuDisplay);
    await expect(field).toHaveValue(suggestion);
    await expect(website.getByRole('button')).toHaveCount(0);
    expect(account.reservations).toBe(1);
    expect(account.emails.at(-1)?.hme).toBe(suggestion);
  });

  for (const { name, flag, message } of failures) {
    test(
      name + ' error is shown without saving an alias',
      async ({ extension, menuDisplay }) => {
        await menuOnly(extension);
        const { website, account } = extension;
        account[flag] = true;
        const field = website.getByLabel('Email');
        await selectMenu(field, menuDisplay);
        await expect(field).toHaveValue(message);
        expect(account.generated).toBe(account.expired ? 0 : 1);
        expect(account.reservations).toBe(account.rejectReservation ? 1 : 0);
        expect(account.emails).toHaveLength(2);
      }
    );
  }
});
