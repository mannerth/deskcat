const { app, dialog, nativeImage } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { createHash } = require('node:crypto');
const { COATS, SPRITE_DIMENSIONS } = require('../renderer/sprite-config');

const CAT_SIZES = [48, 64, 96];
const MAX_CAT_NAME_LENGTH = 24;
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function isSpriteSheet(bytes) {
  const { width, height } = SPRITE_DIMENSIONS;
  if (bytes.length < 24 || !bytes.subarray(0, 8).equals(PNG_SIGNATURE)) return false;
  if (bytes.readUInt32BE(16) !== width || bytes.readUInt32BE(20) !== height) return false;
  return !nativeImage.createFromBuffer(bytes).isEmpty();
}

function createAppearance(win, store, onChange, labels) {
  const isMac = process.platform === 'darwin';
  const folder = path.join(app.getPath('userData'), 'skins');
  const fileFor = (id) => path.join(folder, id + '.png');
  const saved = store.get('appearance', {}) ?? {};
  let imported = Array.isArray(saved.imported) ? saved.imported.filter((entry) => (
    entry && /^[a-f0-9]{64}$/.test(entry.id) && typeof entry.label === 'string' && fs.existsSync(fileFor(entry.id))
  )) : [];

  const builtIn = Object.keys(COATS).map((id) => ({ id, label: labels.coats[id] }));
  const hasSkin = (id) => Object.hasOwn(COATS, id) || imported.some((entry) => entry.id === id);
  let settings = {
    name: typeof saved.name === 'string' ? saved.name.trim().slice(0, MAX_CAT_NAME_LENGTH) : '',
    size: CAT_SIZES.includes(saved.size) ? saved.size : 64,
    skin: hasSkin(saved.skin) ? saved.skin : 'black',
  };
  let importing = false;

  function getState() {
    const { skin } = settings;
    return { ...settings, spriteUrl: Object.hasOwn(COATS, skin) ? null : pathToFileURL(fileFor(skin)).href };
  }

  function save(patch, nextImported = imported) {
    const next = { ...settings, ...patch };
    store.set('appearance', { ...next, imported: nextImported });
    settings = next;
    imported = nextImported;
    if (!win.isDestroyed()) {
      win.webContents.send('cat:appearance', getState());
      onChange();
    }
  }

  function showImportError(detail, owner) {
    if (owner.isDestroyed()) return;
    const options = { type: 'error', message: labels.importError, detail, buttons: [labels.ok] };
    return isMac && owner === win ? dialog.showMessageBox(options) : dialog.showMessageBox(owner, options);
  }

  async function importSheet(owner = win) {
    if (importing) return;
    importing = true;
    try {
      const options = {
        title: labels.importTitle,
        buttonLabel: labels.importButton,
        filters: [{ name: labels.pngImages, extensions: ['png'] }],
        properties: ['openFile'],
      };
      if (isMac) app.focus({ steal: true });
      const selected = await (isMac && owner === win ? dialog.showOpenDialog(options) : dialog.showOpenDialog(owner, options));
      if (selected.canceled || win.isDestroyed() || owner.isDestroyed()) return;

      const source = selected.filePaths[0];
      const bytes = await fs.promises.readFile(source);
      if (!isSpriteSheet(bytes)) {
        await showImportError(labels.invalidSheet, owner);
        return;
      }
      const id = createHash('sha256').update(bytes).digest('hex');
      const known = imported.find((entry) => entry.id === id);
      if (known) {
        if (settings.skin !== id) save({ skin: id });
        return;
      }

      const label = path.basename(source, path.extname(source));
      await fs.promises.mkdir(folder, { recursive: true });
      await fs.promises.writeFile(fileFor(id), bytes);
      const entry = { id, label };
      save({ skin: id }, [...imported, entry]);
    } catch (error) {
      console.error('Could not import the DeskCat sprite sheet', error);
      await showImportError(labels.importFailed, owner);
    } finally {
      importing = false;
    }
  }

  return {
    getState,
    getSkins: () => [...builtIn, ...imported],
    setName(name) {
      if (typeof name !== 'string') return false;
      const value = name.trim();
      if (value.length > MAX_CAT_NAME_LENGTH) return false;
      if (value !== settings.name) save({ name: value });
      return true;
    },
    setSize(size) {
      if (CAT_SIZES.includes(size) && size !== settings.size) save({ size });
    },
    setSkin(id) {
      if (hasSkin(id) && id !== settings.skin) save({ skin: id });
    },
    importSheet,
  };
}

module.exports = { createAppearance, CAT_SIZES, MAX_CAT_NAME_LENGTH };
