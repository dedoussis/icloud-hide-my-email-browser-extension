export type Language = 'en' | 'de' | 'zh-CN';

/**
 * Picks the closest supported language, falling back to English.
 * Readers of Traditional Chinese get English rather than Simplified Chinese.
 */
export const resolveLanguage = (locale: string): Language => {
  if (/^de\b/i.test(locale)) {
    return 'de';
  }

  if (/^zh\b/i.test(locale) && !/\b(hant|tw|hk|mo)\b/i.test(locale)) {
    return 'zh-CN';
  }

  return 'en';
};

export const language = resolveLanguage(navigator.language);
