const { getStrings, selectLocale } = require('../src/i18n');

test.each([
  [['zh-Hans-CN', 'en-US'], 'zh-Hans'],
  [['en-GB', 'zh-CN'], 'en'],
  [['ja-JP', 'zh_CN'], 'zh-Hans'],
  [['fr-FR'], 'en'],
  [[], 'en'],
])('selects the first supported locale in %j', (languages, expected) => {
  expect(selectLocale(languages)).toBe(expected);
});

function catalogShape(value) {
  if (typeof value !== 'object') return typeof value;
  return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, catalogShape(entry)]));
}

test('the Simplified Chinese catalog includes every English label and formatter', () => {
  const chinese = getStrings('zh-Hans');
  expect(catalogShape(chinese)).toEqual(catalogShape(getStrings('en')));
  expect(chinese.reminders.startFocus(25)).toBe('开始 25 分钟专注');
  expect(chinese.appearance.sizeLabel(64)).toBe('64 像素');
});
