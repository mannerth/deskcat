const { readFile } = require('node:fs/promises');
const { SPRITES, COATS } = require('./sprite-config');

function isLoaded(image) {
  return image?.complete && image.naturalWidth > 0;
}

function recolor(image, palette) {
  const sheet = document.createElement('canvas');
  sheet.width = image.naturalWidth;
  sheet.height = image.naturalHeight;
  const context = sheet.getContext('2d');
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, sheet.width, sheet.height);
  const { data } = pixels;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const original = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    const color = palette[original];
    if (color) data.set(color, i);
  }
  context.putImageData(pixels, 0, 0);
  return sheet;
}

function createSpriteSheets() {
  const images = {};
  const tinted = new Map();
  let skin = 'black';
  let imported = null;

  for (const [key, sheet] of Object.entries(SPRITES.sheets)) {
    const image = new Image();
    images[key] = image;
    const source = new URL(sheet.src, location.href);
    if (key !== 'main' || source.protocol !== 'file:') {
      image.src = sheet.src;
    } else {
      // A data URL lets Canvas read the local sprite palette without file origin restrictions.
      readFile(source).then((bytes) => { image.src = 'data:image/png;base64,' + bytes.toString('base64'); })
        .catch(() => { image.src = sheet.src; });
    }
  }

  function select(appearance) {
    skin = appearance.skin;
    if (!appearance.spriteUrl) {
      imported = null;
    } else if (imported?.src !== appearance.spriteUrl) {
      imported = new Image();
      imported.src = appearance.spriteUrl;
    }
  }

  function get(key) {
    const original = images[key];
    if (key !== 'main') return isLoaded(original) ? original : null;
    if (isLoaded(imported)) return imported;
    if (!isLoaded(original)) return null;

    const palette = COATS[skin]?.palette;
    if (!palette) return original;
    if (!tinted.has(skin)) {
      try {
        tinted.set(skin, recolor(original, palette));
      } catch (error) {
        console.error('Could not apply the DeskCat coat', error);
        tinted.set(skin, original);
      }
    }
    return tinted.get(skin);
  }

  return { select, get };
}

module.exports = { createSpriteSheets };
