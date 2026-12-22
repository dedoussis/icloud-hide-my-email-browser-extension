import React, { ReactNode } from 'react';
import { Link } from '../../commonComponents';
import { Language, language } from '../../language';

const ICloudLink = () => (
  <Link
    href="https://icloud.com"
    className="font-semibold"
    aria-label="Go to iCloud.com"
  >
    icloud.com
  </Link>
);

const FirefoxContainersLink = (props: { children: string }) => (
  <Link
    href="https://support.mozilla.org/en-US/kb/containers"
    className="font-semibold"
    aria-label="Firefox Multi-Account Containers docs"
  >
    {props.children}
  </Link>
);

const Strong = (props: { children: string }) => (
  <span className="font-semibold">{props.children}</span>
);

const en = {
  signInSubtitle: 'Sign in to iCloud',
  signInIntro: (
    <>
      To use this extension, sign in to your iCloud account on <ICloudLink />.
    </>
  ) as ReactNode,
  signInSteps: (
    <>
      Complete the full sign-in process, including{' '}
      <Strong>two-factor authentication</Strong> and{' '}
      <Strong>Trust This Browser</Strong>.
    </>
  ) as ReactNode,
  signInTip: (
    <>
      <Strong>Pro-tip:</Strong> Tick the <Strong>Keep me signed in</Strong> box
    </>
  ) as ReactNode,
  firefoxContainers: (
    <>
      If using <FirefoxContainersLink>Firefox Containers</FirefoxContainersLink>
      , sign in to iCloud from a tab outside of a container.
    </>
  ) as ReactNode,
  help: 'Help',
  goToICloud: 'Go to icloud.com',
  reserved: 'has successfully been reserved!',
  copyToClipboard: 'Copy to clipboard',
  copy: 'Copy',
  autofill: 'Autofill',
  signOut: 'Sign out',
  createSubtitle: (host: string) => `Create an address for '${host}'`,
  forwardTo: 'Forward to: ',
  label: 'Label',
  note: 'Note',
  notePlaceholder: 'Make a note (optional)',
  use: 'Use',
  manage: 'Manage emails',
  email: 'Email',
  deactivated: 'Deactivated',
  forwardToLabel: 'Forward To',
  createdAt: 'Created at',
  deactivate: 'Deactivate',
  reactivate: 'Reactivate',
  delete: 'Delete',
  search: 'Search',
  searchLabel: 'Search through your HideMyEmail addresses',
  noResults: (prompt: string) => `No results for "${prompt}"`,
  noEmails: 'There are no emails to list',
  manageSubtitle: 'Manage your HideMyEmail addresses',
  generate: 'Generate new email',
};

const de: typeof en = {
  signInSubtitle: 'Bei iCloud anmelden',
  signInIntro: (
    <>
      Melde dich in diesem Browser auf <ICloudLink /> an, um die Erweiterung zu
      nutzen.
    </>
  ),
  signInSteps: (
    <>
      Schließe die <Strong>Zwei-Faktor-Authentifizierung</Strong> ab und
      bestätige, dass du <Strong>diesem Browser vertraust</Strong>.
    </>
  ),
  signInTip: (
    <>
      <Strong>Tipp:</Strong> Wähle <Strong>Angemeldet bleiben</Strong> aus
    </>
  ),
  firefoxContainers: (
    <>
      Wenn du <FirefoxContainersLink>Firefox-Container</FirefoxContainersLink>{' '}
      nutzt, melde dich in einem Tab außerhalb eines Containers an.
    </>
  ),
  help: 'Hilfe',
  goToICloud: 'Zu icloud.com',
  reserved: 'wurde reserviert.',
  copyToClipboard: 'Kopieren',
  copy: 'Kopieren',
  autofill: 'Ausfüllen',
  signOut: 'Abmelden',
  createSubtitle: (host) => `Adresse für „${host}“ erstellen`,
  forwardTo: 'Weiterleitung an: ',
  label: 'App oder Website',
  note: 'Notiz',
  notePlaceholder: 'Notiz hinzufügen (optional)',
  use: 'Adresse verwenden',
  manage: 'Adressen verwalten',
  email: 'E-Mail-Adresse',
  deactivated: 'Deaktiviert',
  forwardToLabel: 'Weiterleitung an',
  createdAt: 'Erstellt am',
  deactivate: 'Deaktivieren',
  reactivate: 'Erneut aktivieren',
  delete: 'Löschen',
  search: 'Suchen',
  searchLabel: 'Gespeicherte Adressen durchsuchen',
  noResults: (prompt) => `Keine Treffer für „${prompt}“`,
  noEmails: 'Keine gespeicherten Adressen',
  manageSubtitle: 'Gespeicherte Adressen verwalten',
  generate: 'Neue Adresse',
};

const zhCN: typeof en = {
  signInSubtitle: '请先登录到 iCloud 账号',
  signInIntro: (
    <>
      要使用此扩展，请先在以下网站登录您的 iCloud 账号： <ICloudLink />。
    </>
  ),
  signInSteps: (
    <>
      请确保完成完整的登录验证流程，包括 <Strong>双重认证</Strong> 和{' '}
      <Strong>信任此浏览器</Strong>。
    </>
  ),
  signInTip: (
    <>
      <Strong>提示：</Strong> 建议勾选 <Strong>保持登录状态</Strong>
    </>
  ),
  firefoxContainers: (
    <>
      如果您正在使用{' '}
      <FirefoxContainersLink>Firefox 容器功能</FirefoxContainersLink>
      ，请在容器以外的标签页中登录您的 iCloud 账号。
    </>
  ),
  help: '帮助',
  goToICloud: '前往 icloud.com',
  reserved: '已被成功保留！',
  copyToClipboard: '复制',
  copy: '复制到剪贴板',
  autofill: '填充',
  signOut: '退出登录',
  createSubtitle: (host) => `为 ${host} 创建专属隐藏邮箱`,
  forwardTo: '所有邮件将转发至：',
  label: '应用/网站标签',
  note: '备忘录',
  notePlaceholder: '添加备忘录（可选）',
  use: '立即使用',
  manage: '管理地址',
  email: '生成的匿名邮箱',
  deactivated: '目前已停用',
  forwardToLabel: '邮件转发至',
  createdAt: '创建时间',
  deactivate: '停用此邮箱',
  reactivate: '重新启用',
  delete: '彻底删除',
  search: '搜索',
  searchLabel: '搜索您保留的邮箱地址',
  noResults: (prompt) => `没有找到与“${prompt}”相关的邮箱`,
  noEmails: '没有可显示的隐藏邮箱',
  manageSubtitle: '管理您的保留邮箱',
  generate: '生成新地址',
};

const translations: Record<Language, typeof en> = { en, de, 'zh-CN': zhCN };

export const copy = translations[language];
