// Captures the built demo's first frame as a 1200×630 PNG, the image link
// previews (LinkedIn, Slack, X) show.
//
//   node capture.cjs <web dir> <output png> <screen, e.g. 932x932>
//
// Serves <web dir> at the path its <base href> names, lays the demo out on
// the screen given, in CSS pixels, in Chrome as an Android device, waits for
// Flutter's first frame and for the network to go quiet, then keeps the top
// of the screen: its full width and as much of its height as 1200×630 allows.
// The demo renders at the pixel ratio that makes that 1200 pixels wide.
// Requires `playwright` (no browser of its own: it drives the runner's Chrome).

'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');
const { chromium, devices } = require('playwright');

const OUT_WIDTH = 1200;
const OUT_HEIGHT = 630;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.wasm': 'application/wasm',
  '.json': 'application/json',
  '.css': 'text/css',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.otf': 'font/otf',
  '.ttf': 'font/ttf',
};

// The file under root that a request for `url` names, or null: only files
// inside root, and only for paths under basePath.
function resolveFile(root, basePath, url) {
  const { pathname } = new URL(url, 'http://localhost');
  if (!pathname.startsWith(basePath)) return null;
  let rel;
  try {
    rel = decodeURIComponent(pathname.slice(basePath.length));
  } catch {
    return null;
  }
  if (rel.includes('\0')) return null;
  if (rel === '' || rel.endsWith('/')) rel += 'index.html';
  const file = path.join(root, rel);
  return file.startsWith(root + path.sep) ? file : null;
}

function serve(root, basePath) {
  const server = http.createServer((req, res) => {
    const file = resolveFile(root, basePath, req.url);
    if (file === null) {
      res.writeHead(404).end();
      return;
    }
    fs.readFile(file, (err, body) => {
      if (err) {
        res.writeHead(404).end();
        return;
      }
      const type = MIME[path.extname(file)] ?? 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': type }).end(body);
    });
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

// Counts the page's requests in flight from now on. The function it returns
// resolves once none has been in flight for `quietMs`.
function trackRequests(page) {
  let inFlight = 0;
  const listeners = new Set();
  const changed = () => listeners.forEach((listener) => listener());
  page.on('request', () => {
    inFlight++;
    changed();
  });
  for (const event of ['requestfinished', 'requestfailed']) {
    page.on(event, () => {
      inFlight--;
      changed();
    });
  }
  return (quietMs = 750, timeoutMs = 20000) =>
    new Promise((resolve, reject) => {
      let timer;
      const finish = (settle) => {
        clearTimeout(timer);
        clearTimeout(deadline);
        listeners.delete(check);
        settle();
      };
      const deadline = setTimeout(
        () => finish(() => reject(new Error('The network did not go quiet.'))),
        timeoutMs,
      );
      const check = () => {
        clearTimeout(timer);
        if (inFlight === 0) timer = setTimeout(() => finish(resolve), quietMs);
      };
      listeners.add(check);
      check();
    });
}

async function main() {
  const [webDir, outFile, screenArg] = process.argv.slice(2);
  const match = /^(\d+)x(\d+)$/.exec(screenArg ?? '');
  if (!webDir || !outFile || !match) {
    throw new Error('Usage: node capture.cjs <web dir> <output png> <WxH>');
  }
  const screen = { width: Number(match[1]), height: Number(match[2]) };
  const crop = {
    x: 0,
    y: 0,
    width: screen.width,
    height: (screen.width * OUT_HEIGHT) / OUT_WIDTH,
  };
  if (crop.height > screen.height) {
    throw new Error(`A ${screenArg} screen is too short for ${OUT_WIDTH}×${OUT_HEIGHT}.`);
  }

  const root = path.resolve(webDir);
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const basePath = /<base href="([^"]*)"/.exec(html)?.[1] ?? '/';

  const server = await serve(root, basePath);
  const url = `http://127.0.0.1:${server.address().port}${basePath}`;
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const context = await browser.newContext({
      ...devices['Pixel 7'],
      viewport: screen,
      screen,
      deviceScaleFactor: OUT_WIDTH / screen.width,
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') console.log(`console: ${message.text()}`);
    });
    await page.addInitScript(() => {
      window.addEventListener('flutter-first-frame', () => {
        window.ogFirstFrame = true;
      });
    });

    const networkQuiet = trackRequests(page);
    await page.goto(url);
    await page.waitForFunction(() => window.ogFirstFrame === true, null, {
      timeout: 60000,
    });
    await networkQuiet();
    // Two more frames, for anything the last response changed.
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
    if (errors.length) throw new Error(`The demo threw: ${errors.join('\n')}`);
    await page.screenshot({ path: outFile, clip: crop });
  } finally {
    await browser.close();
    server.close();
  }

  const png = fs.readFileSync(outFile);
  const [width, height] = [png.readUInt32BE(16), png.readUInt32BE(20)];
  if (width !== OUT_WIDTH || height !== OUT_HEIGHT) {
    throw new Error(`Wrote ${width}×${height}, not ${OUT_WIDTH}×${OUT_HEIGHT}.`);
  }
  console.log(
    `Wrote ${outFile}: ${width}×${height}, the top of a ${screenArg} screen ` +
      `(${(png.length / 1024).toFixed(0)} KiB).`,
  );
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
