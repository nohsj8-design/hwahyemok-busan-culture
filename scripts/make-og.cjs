const sharp = require('../.qa-tools/node_modules/sharp');
const { mkdirSync } = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../dist/assets');
mkdirSync(path.join(root, 'og'), { recursive: true });
sharp(path.join(root, 'redesign/worlds/world-seomyeon-cover.webp'))
  .resize(1200, 630, { fit: 'cover' }).jpeg({ quality: 91 })
  .toFile(path.join(root, 'og/hwahyemok-og.jpg'))
  .then(result => console.log('OG image:', result.width, result.height));
