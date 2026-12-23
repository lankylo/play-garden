// Run with Node 20+, npm ci, npx playwright install chromium, then npm test.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const playwright = require('playwright');

const engine = process.env.BROWSER || 'chromium';
const types = { html: 'text/html', js: 'text/javascript', webmanifest: 'application/manifest+json', png: 'image/png' };
let browser, url, pageStatus = 200;
const server = createServer((req, res) => {
  const file = req.url.slice('/play-garden/'.length) || 'index.html';
  if (!/^(index\.html|sw\.js|manifest\.webmanifest|[\w-]+\.png)$/.test(file)) {
    return res.writeHead(404).end();
  }
  if (pageStatus === 'disconnected') return req.socket.destroy();
  if (file === 'index.html' && pageStatus !== 200) return res.writeHead(pageStatus).end('Unavailable');
  res.setHeader('Content-Type', types[file.split('.')[1]] + '; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  // Exercise fallback typography without requiring internet access.
  res.setHeader('Content-Security-Policy', "style-src 'self' 'unsafe-inline'");
  res.end(readFileSync(join(__dirname, '..', file)));
});

before(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  url = 'http://127.0.0.1:' + server.address().port + '/play-garden/';
  browser = await playwright[engine].launch({ executablePath: process.env.BROWSER_PATH });
});
after(async () => {
  await browser?.close();
  server.close();
});

async function open(t, progress) {
  const page = await browser.newPage({
    viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce'
  });
  t.after(() => page.close());
  page.setDefaultTimeout(6000);
  await page.goto(url);
  if (progress) {
    await page.evaluate(data => localStorage.setItem('zrplay.progress', JSON.stringify(data)), progress);
    await page.reload();
  }
  await page.locator('#homePlayers [data-k=rya]').tap();
  return page;
}

test('games keep the prompt, choices and feedback on screen after rotation', async t => {
  const page = await open(t);
  await page.addStyleTag({ content: '* { animation: none !important; transition: none !important }' });
  for (const [width, height] of [[1024,768],[768,1024],[1024,600],[390,844],[844,390],[360,720],[320,568],[568,320]]) {
    await page.setViewportSize({ width, height });
    const failures = await page.evaluate(() => {
      const errors = [];
      exitGame();
      const top = document.querySelector('.nav').getBoundingClientRect().top;
      if (innerWidth >= 768 || innerHeight >= 840) {
        if (document.querySelectorAll('.tile').length !== 8 ||
            document.querySelector('.tile:last-child').getBoundingClientRect().bottom > top) errors.push('home');
      }
      for (const id of ORDER) {
        startGame(id);
        // Model the largest pond, irrespective of which number was drawn.
        if (id === 'bubbles') {
          const pond = document.querySelector('.pond');
          while (pond.childElementCount < 8) pond.append(pond.firstChild.cloneNode(true));
          for (const b of pond.children) b.style.setProperty('--s', '111px');
        }
        if (id === 'music') document.querySelector('[data-song=twinkle]').click();
        for (const el of document.querySelectorAll('#game button, #gQ, #gFb, .scene, .traceSvg, #gBoard .monster')) {
          const r = el.getBoundingClientRect();
          if (r.width < 1 || r.top < -1 || r.left < -1 || r.right > innerWidth+1 || r.bottom > innerHeight+1) {
            errors.push(id + ' ' + (el.id || el.getAttribute('class')));
          }
        }
        if (['monster', 'shapes'].includes(id) && innerHeight <= 390) {
          const picture = document.querySelector('#gBoard .monster, .scene').getBoundingClientRect();
          if (picture.right > document.querySelector('.choices').getBoundingClientRect().left) errors.push(id + ' columns');
        }
      }
      return errors;
    });
    assert.deepEqual(failures, [], width + ' × ' + height + ': ' + failures.join(', '));
  }
});

const readProgress = page => page.evaluate(() => JSON.parse(localStorage.getItem('zrplay.progress')));
const profile = { stickers: [2], plays: { maze: 1 }, trace: { count: 8, next: 9, done: [...'ABCDEFGH'] } };

test('the ninth trace survives leaving before the celebration and only awards once', async t => {
  const page = await open(t, { rya: profile });
  await page.locator('[data-id=letters]').tap();
  const points = await page.locator('.ink').evaluate(path =>
    Array.from({ length: 15 }, (_, i) => {
      const pt = path.getPointAtLength(path.getTotalLength()*i/14).matrixTransform(path.getScreenCTM());
      return [pt.x, pt.y];
    }));
  await page.mouse.move(...points[0]);
  await page.mouse.down();
  for (const p of points.slice(1)) await page.mouse.move(...p);
  await page.mouse.up();
  assert.equal(await page.locator('#party').isHidden(), true);
  await page.locator('#gBack').tap();
  await page.locator('#game').waitFor({ state: 'hidden' });
  await page.reload();
  const { rya } = await readProgress(page);
  assert.equal(rya.trace.count, 9);
  assert.equal(rya.trace.next, 10);
  assert.equal(rya.stickers.length, 2);
  assert.equal(rya.plays.letters, 1);
});

test('mute persists and a reward reset keeps tracing and the other player intact', async t => {
  const page = await open(t, { rya: profile, zeyn: profile });
  await page.locator('#soundToggle').tap();
  await page.locator('[data-id=animals]').tap();
  assert.equal(await page.locator('#gSpeak').isDisabled(), true);
  await page.locator('#gSpeak').tap({ force: true });
  await page.locator('#gBack').tap();
  await page.locator('#navGrown').tap();
  await page.locator('#holdBtn').hover();
  await page.mouse.down();
  await page.locator('#gset').waitFor();
  await page.mouse.up();
  assert.equal(await page.locator('#testVoice').isDisabled(), true);
  page.once('dialog', d => d.accept());
  await page.locator('[data-reset=rya]').tap();
  await page.reload();
  assert.equal(await page.locator('#soundToggle').getAttribute('aria-label'), 'Sound is off');
  const data = await readProgress(page);
  assert.deepEqual(data.rya, { stickers: [], plays: {}, trace: profile.trace });
  assert.deepEqual(data.zeyn, profile);
});

test('a failed navigation cannot replace the offline game', async t => {
  const page = await open(t);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  try {
    pageStatus = 503;
    await page.goto(url + 'index.html');
    assert.equal(await page.locator('.tile').count(), 8);
    // Close the actual HTTP connection. WebKit can abort the navigation before
    // it reaches the service worker when using Playwright's offline switch.
    pageStatus = 'disconnected';
    if (engine === 'chromium') await page.context().setOffline(true);
    await page.goto(url);
    assert.equal(await page.locator('.tile').count(), 8);
    await page.locator('[data-id=monster]').tap();
    assert.equal(await page.locator('.foods .card').count(), 3);
  } finally {
    pageStatus = 200;
  }
});
