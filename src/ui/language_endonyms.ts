import type { SupportedLanguage } from './i18n';

// Endonyms for the in-game language picker; never localized (they render
// identically in every locale, matching the homepage footer picker), keyed by
// SupportedLanguage so a new locale appears once its label is added here. Shared by
// the options language picker and the chat composer's translate-into picker.
export const LANGUAGE_ENDONYMS: Record<SupportedLanguage, string> = {
  en: 'English (US)',
  es: 'Español (LatAm)',
  es_ES: 'Español (España)',
  fr_FR: 'Français (France)',
  fr_CA: 'Français (Canada)',
  en_CA: 'English (Canada)',
  it_IT: 'Italiano',
  de_DE: 'Deutsch',
  zh_CN: '简体中文',
  zh_TW: '繁體中文',
  ko_KR: '한국어',
  ja_JP: '日本語',
  pt_BR: 'Português (Brasil)',
  ru_RU: 'Русский',
  cs_CZ: 'Čeština',
  nl_NL: 'Nederlands',
  pl_PL: 'Polski',
  id_ID: 'Bahasa Indonesia',
  tr_TR: 'Türkçe',
  sv_SE: 'Svenska',
  vi_VN: 'Tiếng Việt',
  da_DK: 'Dansk',
};
