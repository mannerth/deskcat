const { createRequire } = require('node:module');
const { packager } = require('@electron/packager');
const { parseArgs, run } = require('@electron/packager/dist/cli');
const packagerRequire = createRequire(require.resolve('@electron/packager'));
const { initializeProxy } = packagerRequire('@electron/get');

const args = ['.', 'DeskCat', ...process.argv.slice(2)];
const options = {
  overwrite: true,
  out: 'dist',
  appBundleId: 'com.mannerth.deskcat',
  extendInfo: 'assets/macos-info.plist',
  ...parseArgs(args),
};
options.ignore = [].concat(options.ignore ?? [], /^\/dist(?:\/|$)/);

if (process.platform === 'darwin' && options.osxSign === undefined) {
  options.osxSign = {
    identity: '-',
    identityValidation: false,
    preAutoEntitlements: false,
    continueOnError: false,
    // Local ad hoc builds have no Team ID for hardened runtime library validation.
    optionsForFile: () => ({ hardenedRuntime: false, timestamp: 'none' }),
  };
}

if (options.help || options.version) {
  run(args);
} else {
  initializeProxy();
  packager(options).then((paths) => {
    if (!options.quiet) for (const path of paths) console.log(`Wrote new app to: ${path}`);
  }).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
