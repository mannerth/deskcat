const { createStatusBubble } = require('../src/renderer/status-bubble');
const { status: labels } = require('../src/locales/zh-Hans');

function createFixture() {
  const heading = {};
  const extraNote = {};
  const meterBar = {};
  const meterNumber = {};
  const meterParts = { span: {}, progress: meterBar, 'span:last-child': meterNumber };
  const energyRow = { dataset: { mood: 'energy' }, querySelector: (selector) => meterParts[selector] };
  const systemPanel = { setAttribute() {}, querySelectorAll: () => [] };
  const children = {
    strong: heading,
    '#status-cat-name': {},
    '#status-extra-note': extraNote,
    '#status-timer': {},
    '#status-system': systemPanel,
  };
  const element = {
    hidden: true,
    style: {},
    offsetWidth: 200,
    offsetHeight: 100,
    setAttribute() {},
    querySelector: (selector) => children[selector],
    querySelectorAll: () => [energyRow],
  };
  const bubble = createStatusBubble(element, { w: 800, h: 600 }, labels);
  const cat = { x: 300, y: 300, w: 64, h: 64 };
  const mood = { energy: 80, dominantMood: () => 'content' };
  const update = () => bubble.update(performance.now(), cat, mood, new Date(), '', null, null);
  return { bubble, element, heading, extraNote, cat, mood, meterNumber, update };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('status is hidden by default and a manual view lasts eight seconds', () => {
  const { bubble, element, update } = createFixture();
  update();
  expect(element.hidden).toBe(true);
  bubble.show();
  jest.advanceTimersByTime(7999);
  update();
  expect(element.hidden).toBe(false);
  jest.advanceTimersByTime(1);
  update();
  expect(element.hidden).toBe(true);
});

test('pinned status keeps updating its position and energy until unpinned', () => {
  const { bubble, element, cat, mood, meterNumber, update } = createFixture();
  bubble.setPinned(true);
  update();
  const initialPosition = element.style.transform;
  jest.advanceTimersByTime(30000);
  cat.x += 40;
  mood.energy = 95;
  update();
  expect(element.hidden).toBe(false);
  expect(element.style.transform).not.toBe(initialPosition);
  expect(meterNumber.textContent).toBe('95');
  bubble.setPinned(false);
  update();
  expect(element.hidden).toBe(true);
});

test.each([true, false])('viewing status preserves the active reminder when pinned is %s', (pinned) => {
  const { bubble, element, heading, extraNote, update } = createFixture();
  bubble.setPinned(pinned);
  bubble.show(['起来活动一下吧。', '该喝水了。']);
  jest.advanceTimersByTime(1000);
  bubble.show();
  update();
  expect(heading.textContent).toBe('起来活动一下吧。');
  expect(extraNote.textContent).toBe('该喝水了。');

  jest.advanceTimersByTime(7000);
  update();
  expect(element.hidden).toBe(!pinned);
  if (!pinned) {
    bubble.show();
    update();
  }
  expect(heading.textContent).toBe(labels.moods.content);
  expect(extraNote.hidden).toBe(true);
});
