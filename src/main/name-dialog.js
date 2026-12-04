const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('node:path');
const { MAX_CAT_NAME_LENGTH } = require('./appearance');

function createNameDialog(parent, appearance, { locale, nameDialog }) {
  const isMac = process.platform === 'darwin';
  let editor = null;

  function save(event, name) {
    if (editor && event.sender === editor.webContents && appearance.setName(name)) editor.close();
  }

  ipcMain.on('cat:save-name', save);
  parent.once('closed', () => {
    ipcMain.removeListener('cat:save-name', save);
    if (editor && !editor.isDestroyed()) editor.close();
  });

  return () => {
    if (editor && !editor.isDestroyed()) {
      if (isMac) app.focus({ steal: true });
      editor.focus();
      return;
    }

    editor = new BrowserWindow({
      parent: isMac ? undefined : parent,
      modal: !isMac,
      show: false,
      width: 360,
      height: 170,
      useContentSize: true,
      resizable: false,
      title: nameDialog.title,
      backgroundColor: '#25212f',
      autoHideMenuBar: true,
      webPreferences: { preload: path.join(__dirname, 'name-preload.js') },
    });
    editor.removeMenu();
    if (isMac) {
      editor.setAlwaysOnTop(true, 'modal-panel');
      editor.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
    }
    editor.once('ready-to-show', () => {
      if (isMac) app.focus({ steal: true });
      editor.show();
    });
    editor.once('closed', () => { editor = null; });
    editor.loadFile(path.join(__dirname, '../renderer/name-dialog.html'), {
      query: { locale, ...nameDialog, name: appearance.getState().name, maxLength: String(MAX_CAT_NAME_LENGTH) },
    });
  };
}

module.exports = { createNameDialog };
