const { BrowserWindow, ipcMain } = require('electron');
const path = require('node:path');
const { MAX_CAT_NAME_LENGTH } = require('./appearance');

function createNameDialog(parent, appearance) {
  let editor = null;

  function save(event, name) {
    if (editor && event.sender === editor.webContents && appearance.setName(name)) editor.close();
  }

  ipcMain.on('cat:save-name', save);
  parent.once('closed', () => ipcMain.removeListener('cat:save-name', save));

  return () => {
    if (editor && !editor.isDestroyed()) {
      editor.focus();
      return;
    }

    editor = new BrowserWindow({
      parent,
      modal: true,
      show: false,
      width: 360,
      height: 170,
      useContentSize: true,
      resizable: false,
      title: 'Cat name',
      backgroundColor: '#25212f',
      autoHideMenuBar: true,
      webPreferences: { preload: path.join(__dirname, 'name-preload.js') },
    });
    editor.removeMenu();
    editor.once('ready-to-show', () => editor.show());
    editor.once('closed', () => { editor = null; });
    editor.loadFile(path.join(__dirname, '../renderer/name-dialog.html'), {
      query: { name: appearance.getState().name, maxLength: String(MAX_CAT_NAME_LENGTH) },
    });
  };
}

module.exports = { createNameDialog };
