const { formatPomodoro } = require('../pomodoro-label');

const VISIBLE_MS = 8000;
const GAP = 8;

function optionalText(element, text) {
  if (element.textContent !== text) element.textContent = text;
  if (element.hidden !== !text) element.hidden = !text;
}

function meters(element, attribute, labels) {
  return [...element.querySelectorAll('[data-' + attribute + ']')].map((row) => {
    const key = row.dataset[attribute];
    row.querySelector('span').textContent = labels[key];
    return { key, bar: row.querySelector('progress'), number: row.querySelector('span:last-child') };
  });
}

function updateMeter({ bar, number }, value, suffix = '') {
  const available = Number.isFinite(value);
  if (bar.hidden === available) bar.hidden = !available;
  if (available && bar.value !== Math.round(value)) bar.value = Math.round(value);
  const text = available ? Math.round(value) + suffix : '—';
  if (number.textContent !== text) number.textContent = text;
}

function createStatusBubble(element, bounds, labels) {
  const heading = element.querySelector('strong');
  const nameLabel = element.querySelector('#status-cat-name');
  const extraNote = element.querySelector('#status-extra-note');
  const timer = element.querySelector('#status-timer');
  const moodRows = meters(element, 'mood', labels.meters);
  const systemPanel = element.querySelector('#status-system');
  const systemRows = meters(systemPanel, 'system', labels.meters);
  element.setAttribute('aria-label', labels.title);
  systemPanel.setAttribute('aria-label', labels.system);
  let pinned = false;
  let visibleUntil = 0;
  let messages = [];

  function setPinned(enabled) {
    pinned = enabled === true;
    if (pinned && messages.length === 0) visibleUntil = 0;
  }

  function show(note = []) {
    const notes = Array.isArray(note) ? note : [note];
    const now = performance.now();
    if (notes.length === 0 && (pinned || (messages.length > 0 && now < visibleUntil))) return visibleUntil;
    messages = notes;
    visibleUntil = now + VISIBLE_MS;
    element.hidden = false;
    return visibleUntil;
  }

  function update(now, cat, mood, clock, name, pomodoro, system, idleSleeping) {
    const temporary = now < visibleUntil;
    const visible = pinned || temporary;
    if (element.hidden === visible) element.hidden = !visible;
    if (!temporary && messages.length > 0) messages = [];
    if (!visible) return;

    const title = messages[0] || (idleSleeping ? labels.sleeping : labels.moods[mood.dominantMood(clock)]);
    if (heading.textContent !== title) heading.textContent = title;
    optionalText(nameLabel, name);
    optionalText(extraNote, messages.slice(1).join('\n'));
    optionalText(timer, formatPomodoro(pomodoro, clock.getTime(), labels));
    for (const row of moodRows) updateMeter(row, mood[row.key]);
    if (systemPanel.hidden !== !system) systemPanel.hidden = !system;
    if (system) {
      for (const row of systemRows) {
        const value = row.key === 'battery' ? system.battery?.percent : system[row.key];
        updateMeter(row, value, '%');
      }
    }

    const width = element.offsetWidth;
    const height = element.offsetHeight;
    const centered = cat.x + (cat.w - width) / 2;
    const left = Math.max(GAP, Math.min(centered, bounds.w - width - GAP));
    const above = cat.y - height - GAP;
    const top = above >= GAP ? above : Math.max(GAP, Math.min(cat.y + cat.h + GAP, bounds.h - height - GAP));
    element.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
  }

  return { setPinned, show, update };
}

module.exports = { createStatusBubble };
