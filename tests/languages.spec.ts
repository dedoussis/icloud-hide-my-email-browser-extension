import { expect } from '@playwright/test';
import { test } from './extension';
import { suggestion } from './mock';

const cases = [
  {
    locale: 'de-DE',
    lang: 'de',
    signIn: 'Bei iCloud anmelden',
    help: 'Hilfe',
    guide: 'Kurzanleitung',
    use: 'Adresse verwenden',
    reserved: 'wurde reserviert.',
    signOut: 'Abmelden',
  },
  {
    locale: 'zh-CN',
    lang: 'zh-CN',
    signIn: '请先登录到 iCloud 账号',
    help: '帮助',
    guide: '快速开始指南',
    use: '立即使用',
    reserved: '已被成功保留！',
    signOut: '退出登录',
  },
  // Traditional Chinese and unsupported languages fall back to English.
  ...['zh-TW', 'da-DK'].map((locale) => ({
    locale,
    lang: 'en',
    signIn: 'Sign in to iCloud',
    help: 'Help',
    guide: 'Quickstart guide',
    use: 'Use',
    reserved: 'has successfully been reserved!',
    signOut: 'Sign out',
  })),
];

for (const copy of cases) {
  test.describe(copy.locale, () => {
    test.use({ locale: copy.locale });

    test('popup and guide follow the browser language', async ({
      extension,
    }) => {
      const popup = await extension.openPopup();
      await expect(popup.locator('html')).toHaveAttribute('lang', copy.lang);
      await expect(popup.getByText(suggestion)).toBeVisible();
      await popup.getByRole('button', { name: copy.use, exact: true }).click();
      await expect(popup.getByRole('alert')).toContainText(copy.reserved);
      await popup.getByRole('button', { name: copy.signOut }).click();
      await expect(popup.getByText(copy.signIn, { exact: true })).toBeVisible();
      const opened = popup.context().waitForEvent('page');
      await popup.getByRole('link', { name: copy.help, exact: true }).click();
      const guide = await opened;
      await expect(guide.getByText(copy.guide)).toBeVisible();
      await expect(guide.locator('html')).toHaveAttribute('lang', copy.lang);
    });
  });
}
