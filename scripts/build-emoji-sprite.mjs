/**
 * Generates public/emojis/twemoji-sprite.webp from existing SVGs in public/emojis/twemoji/
 * and prunes catalog entries in src/data/emoji_2d_catalog.json that have no SVG asset on disk.
 */
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(path.join(ROOT, 'package.json'));
const puppeteer = require('puppeteer');

const CATALOG_PATH = path.join(ROOT, 'src', 'data', 'emoji_2d_catalog.json');
const TWEMOJI_DIR = path.join(ROOT, 'public', 'emojis', 'twemoji');
const SPRITE_OUT = path.join(ROOT, 'public', 'emojis', 'twemoji-sprite.webp');
const META_OUT = path.join(ROOT, 'src', 'data', 'emoji_sprite_meta.json');

const CELL_SIZE = 48; // 2x retina for 24x24 display tiles
const ART_PAD = 2; // 2px transparent border around 44x44 art to avoid bilinear bleed
const COLS = 45;

async function main() {
  const rawCatalog = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
  const existingFiles = new Set(
    fs
      .readdirSync(TWEMOJI_DIR)
      .filter((f) => f.endsWith('.svg'))
      .map((f) => f.slice(0, -4).toLowerCase())
  );

  const validCatalog = rawCatalog.filter((item) =>
    existingFiles.has(String(item.unified || '').toLowerCase())
  );

  const prunedCount = rawCatalog.length - validCatalog.length;
  const rows = Math.ceil(validCatalog.length / COLS);
  const width = COLS * CELL_SIZE;
  const height = rows * CELL_SIZE;

  console.log(
    `Valid emojis: ${validCatalog.length} (pruned ${prunedCount} missing). Grid: ${COLS}x${rows} (${width}x${height}px)`
  );

  // Read SVG contents as data URLs so Chromium renders them in-memory at max speed without HTTP overhead
  const svgItems = validCatalog.map((item, index) => {
    const svgPath = path.join(TWEMOJI_DIR, `${item.unified}.svg`);
    const svgRaw = fs.readFileSync(svgPath, 'utf8');
    const base64 = Buffer.from(svgRaw, 'utf8').toString('base64');
    return {
      index,
      col: index % COLS,
      row: Math.floor(index / COLS),
      dataUrl: `data:image/svg+xml;base64,${base64}`,
    };
  });

  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  try {
    const page = await browser.newPage();
    await page.setContent(`<!doctype html><html><body><canvas id="c" width="${width}" height="${height}"></canvas></body></html>`);

    // Send items in batches to avoid exceeding evaluation payload limits
    const CHUNK = 300;
    for (let i = 0; i < svgItems.length; i += CHUNK) {
      const slice = svgItems.slice(i, i + CHUNK);
      await page.evaluate(
        async ({ items, cellSize, pad }) => {
          const canvas = document.getElementById('c');
          const ctx = canvas.getContext('2d');
          const drawSize = cellSize - pad * 2;

          await Promise.all(
            items.map(
              (entry) =>
                new Promise((resolve, reject) => {
                  const img = new Image();
                  img.onload = () => {
                    ctx.drawImage(
                      img,
                      entry.col * cellSize + pad,
                      entry.row * cellSize + pad,
                      drawSize,
                      drawSize
                    );
                    resolve();
                  };
                  img.onerror = () => reject(new Error('Failed to decode SVG index ' + entry.index));
                  img.src = entry.dataUrl;
                })
            )
          );
        },
        { items: slice, cellSize: CELL_SIZE, pad: ART_PAD }
      );
    }

    const webpDataUrl = await page.evaluate(() => {
      const canvas = document.getElementById('c');
      return canvas.toDataURL('image/webp', 0.92);
    });

    const base64Body = webpDataUrl.replace(/^data:image\/webp;base64,/, '');
    fs.writeFileSync(SPRITE_OUT, Buffer.from(base64Body, 'base64'));
  } finally {
    await browser.close();
  }

  fs.writeFileSync(CATALOG_PATH, JSON.stringify(validCatalog));
  fs.writeFileSync(
    META_OUT,
    JSON.stringify({
      spriteUrl: '/emojis/twemoji-sprite.webp',
      cols: COLS,
      rows,
      cellSize: CELL_SIZE,
      count: validCatalog.length,
    })
  );

  const spriteBytes = fs.statSync(SPRITE_OUT).size;
  const catalogBytes = fs.statSync(CATALOG_PATH).size;
  console.log(
    `Generated ${path.relative(ROOT, SPRITE_OUT)} (${(spriteBytes / 1024).toFixed(1)} KB), ` +
      `updated ${path.relative(ROOT, CATALOG_PATH)} (${(catalogBytes / 1024).toFixed(1)} KB)`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
