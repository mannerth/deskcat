const { createRequire } = require('node:module');
const { access, cp, mkdir, mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { packager } = require('@electron/packager');
const { parseArgs, run } = require('@electron/packager/dist/cli');
const packagerRequire = createRequire(require.resolve('@electron/packager'));
const { initializeProxy } = packagerRequire('@electron/get');
const extractZip = packagerRequire('extract-zip');

async function prepareApp(appDir, platform, arch) {
  if (platform === 'win32' || platform === 'darwin') {
    const target = `${platform}-${arch}`;
    const binding = path.join(appDir, 'node_modules', '@koromix', `koffi-${target}`, `${platform}_${arch}`, 'koffi.node');
    try {
      await access(binding);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      throw new Error(`Missing Koffi binary for ${target}. Run npm ci --include=dev --include=optional for the target OS and architecture before packaging.`);
    }
  }

  const bundled = path.join(__dirname, '..', 'bundled-assets');
  const staging = await mkdtemp(path.join(tmpdir(), 'deskcat-assets-'));
  try {
    for (const [archive, folder] of [['cat-art.zip', 'cats'], ['cat-sounds.zip', 'sounds']]) {
      const source = path.join(bundled, archive);
      try {
        await access(source);
      } catch (error) {
        if (error.code === 'ENOENT') continue;
        throw error;
      }
      const defaults = path.join(staging, folder);
      await extractZip(source, { dir: defaults });
      await cp(defaults, path.join(appDir, 'assets', folder), { recursive: true, force: false });
    }
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

const args = ['.', 'DeskCat', ...process.argv.slice(2)];
const options = {
  overwrite: true,
  out: 'dist',
  appBundleId: 'com.mannerth.deskcat',
  extendInfo: 'assets/macos-info.plist',
  ...parseArgs(args),
};
options.ignore = [].concat(options.ignore ?? [], /^\/dist(?:\/|$)/);
options.afterCopy = [(appDir, _version, platform, arch, done) => {
  prepareApp(appDir, platform, arch).then(() => done(), done);
}];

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

async function build() {
  let scratch;
  try {
    // Packager clears its temporary directory on startup. Give each build its own.
    if (options.tmpdir !== false) {
      const parent = options.tmpdir ? path.resolve(options.tmpdir) : tmpdir();
      await mkdir(parent, { recursive: true });
      scratch = await mkdtemp(path.join(parent, 'deskcat-packager-'));
      options.tmpdir = scratch;
    }
    const paths = await packager(options);
    if (paths.length === 0) throw new Error('No application packages were produced.');
    if (!options.quiet) for (const output of paths) console.log(`Wrote new app to: ${output}`);
  } finally {
    if (scratch) await rm(scratch, { recursive: true, force: true });
  }
}

if (options.help || options.version) {
  run(args);
} else {
  initializeProxy();
  build().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
