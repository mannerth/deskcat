const settings = window.catSettings;
const byId = (id) => document.getElementById(id);
const nameInput = byId('name');
const nameButton = byId('save-name');
const nameFeedback = byId('name-feedback');
const volumeInput = byId('volume');
const timerStart = byId('timer-start');
const timerActive = byId('timer-active');
const timerToggle = byId('timer-toggle');
const timerValue = byId('timer-value');
let labels;
let savedName = '';
let pendingNameSave = null;
let pomodoro = null;

function errorFor(key) {
  return byId(key + '-error') ?? byId('error');
}

function update(key, value) {
  errorFor(key).hidden = true;
  settings.update(key, value);
}

function showVolume() {
  byId('volume-value').value = volumeInput.value + '%';
}

function updateNameButton() {
  nameButton.disabled = pendingNameSave !== null || nameInput.value === savedName;
}

function showNameFeedback(message, failed = false) {
  nameFeedback.classList.toggle('field-error', failed);
  nameFeedback.textContent = message;
  nameFeedback.hidden = false;
}

function saveName() {
  const draft = nameInput.value;
  if (pendingNameSave) {
    return pendingNameSave.then((saved) => {
      if (saved && nameInput.value === draft) return saveName();
      return saved;
    });
  }
  if (draft === savedName) return Promise.resolve(true);

  pendingNameSave = settings.saveName(draft).then((name) => {
    savedName = name;
    if (nameInput.value === draft) {
      nameInput.value = name;
      showNameFeedback(labels.nameSaved);
    }
    return true;
  }).catch(() => {
    showNameFeedback(labels.applyFailed, true);
    return false;
  }).finally(() => {
    pendingNameSave = null;
    updateNameButton();
  });
  updateNameButton();
  return pendingNameSave;
}

function renderTimerValue() {
  if (!pomodoro) return;
  const value = formatPomodoro(pomodoro, Date.now(), labels);
  if (timerValue.textContent !== value) timerValue.textContent = value;
}

function renderTimerControls() {
  const focused = document.activeElement;
  timerStart.hidden = pomodoro !== null;
  timerActive.hidden = pomodoro === null;
  if (pomodoro) {
    timerToggle.textContent = pomodoro.deadline === null ? labels.resume : labels.pause;
    renderTimerValue();
    if (focused === timerStart) timerToggle.focus();
  } else if (timerActive.contains(focused)) {
    timerStart.focus();
  }
}

function initialize(state) {
  labels = state.labels;
  document.title = labels.title;
  document.documentElement.lang = state.locale;
  nameInput.maxLength = state.maxNameLength;
  for (const label of document.querySelectorAll('[data-label]')) label.textContent = labels[label.dataset.label];
  for (const control of document.querySelectorAll('input[type="checkbox"]')) {
    control.addEventListener('change', () => update(control.id, control.checked));
  }
  for (const select of document.querySelectorAll('select')) {
    select.addEventListener('change', () => {
      const value = select.value;
      if (select.id === 'displayId') update(select.id, value === '' ? null : Number(value));
      else update(select.id, select.id === 'size' ? Number(value) : value);
    });
  }
  document.querySelector('main').hidden = false;
}

function selectOptions(select, options, selected) {
  const existing = Array.from(select.options);
  const same = existing.length === options.length && options.every(({ value, label }, i) =>
    existing[i].value === String(value) && existing[i].text === label);
  if (!same) select.replaceChildren(...options.map(({ value, label }) => new Option(label, String(value))));
  select.value = selected;
}

settings.onState((state) => {
  if (!labels) initialize(state);
  const { values, options } = state;
  if (nameInput.value === savedName) nameInput.value = values.name;
  savedName = values.name;
  updateNameButton();
  if (document.activeElement !== volumeInput) volumeInput.value = String(values.volume);
  showVolume();
  for (const input of document.querySelectorAll('input[type="checkbox"]')) input.checked = values[input.id] === true;
  byId('autostart-row').hidden = values.autostart === null;
  const displayId = values.displayId == null ? '' : String(values.displayId);
  const displays = options.displayId.some(({ value }) => String(value) === displayId) ? options.displayId
    : [...options.displayId, { value: displayId, label: labels.disconnected }];
  for (const [key, choices] of Object.entries({ ...options, displayId: displays })) {
    selectOptions(byId(key), choices, key === 'displayId' ? displayId : String(values[key]));
  }
  pomodoro = values.pomodoro;
  renderTimerControls();
});

settings.onError((key, message) => {
  const error = errorFor(key);
  error.textContent = message;
  error.hidden = false;
});
volumeInput.addEventListener('input', () => { showVolume(); update('volume', volumeInput.valueAsNumber); });
nameInput.addEventListener('input', () => { nameFeedback.hidden = true; updateNameButton(); });
nameInput.addEventListener('change', saveName);
byId('name-form').addEventListener('submit', (event) => { event.preventDefault(); saveName(); });
byId('import-skin').addEventListener('click', () => { byId('error').hidden = true; settings.importSkin(); });
timerStart.addEventListener('click', () => update('pomodoro', 'start'));
timerToggle.addEventListener('click', () => {
  if (pomodoro) update('pomodoro', pomodoro.deadline === null ? 'resume' : 'pause');
});
byId('timer-cancel').addEventListener('click', () => update('pomodoro', 'cancel'));
byId('timer-view').addEventListener('click', () => update('pomodoro', 'view'));
setInterval(renderTimerValue, 250);

document.addEventListener('keydown', async (event) => {
  if (event.key === 'Escape' && !event.isComposing && await saveName()) window.close();
});
