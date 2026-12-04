const { app } = require('electron');

function applyAutostart(enabled) {
  const settings = { openAtLogin: !!enabled };
  if (process.platform === 'win32') {
    settings.path = process.execPath;
    settings.args = app.isPackaged ? [] : ['"' + app.getAppPath() + '"'];
  }
  app.setLoginItemSettings(settings);
}

module.exports = { applyAutostart };
