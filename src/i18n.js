const en = require('./locales/en');
const zhHans = require('./locales/zh-Hans');

function selectLocale(preferredLanguages) {
  for (const language of preferredLanguages) {
    const code = language.toLowerCase().split(/[-_]/, 1)[0];
    if (code === 'zh') return 'zh-Hans';
    if (code === 'en') return 'en';
  }
  return 'en';
}

function getStrings(locale) {
  return locale === 'zh-Hans' ? zhHans : en;
}

module.exports = { selectLocale, getStrings };
