const { app } = require('electron');

function getAutostart(fallback) {
  if (process.platform !== 'darwin') return fallback;
  return app.isPackaged && app.getLoginItemSettings().openAtLogin;
}

function applyAutostart(enabled) {
  if (process.platform === 'darwin' && !app.isPackaged) return;
  const settings = { openAtLogin: !!enabled };
  if (process.platform === 'win32') {
    settings.path = process.execPath;
    settings.args = app.isPackaged ? [] : ['"' + app.getAppPath() + '"'];
  }
  app.setLoginItemSettings(settings);
}

module.exports = { applyAutostart, getAutostart };
