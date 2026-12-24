// Run with Node 20+, npm ci, npx playwright install chromium, then npm test.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const playwright = require('playwright');

const engine = process.env.BROWSER || 'chromium';
const types = { html: 'text/html', js: 'text/javascript', webmanifest: 'application/manifest+json',
  png: 'image/png', css: 'text/css', svg: 'image/svg+xml' };
let browser, url, pageStatus = 200;
const server = createServer((req, res) => {
  const file = req.url.slice('/play-garden/'.length) || 'index.html';
  if (!/^(index\.html|sw\.js|manifest\.webmanifest|garden\.(js|css|svg)|[\w-]+\.png)$/.test(file)) {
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
  await page.locator('[data-go=garden]').tap();
  await page.locator('#gardenView').waitFor();
  // A starter seed plus one for the maze completed before upgrading.
  assert.match(await page.locator('#seedBag').textContent(), /2 seeds/);
  await page.locator('[data-plot="0"]').tap();
  assert.match(await page.locator('#seedBag').textContent(), /1 seed$/);
  await page.locator('[data-go=home]').tap();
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
  assert.equal(rya.garden.seeds, 2);
  assert.deepEqual(rya.garden.beds[0], { kind: 0, bloom: true });
  await page.locator('[data-go=garden]').tap();
  await page.locator('.friend.butterfly').waitFor();
  assert.equal(await page.locator('.friend.bee').count(), 0);
});

test('garden milestones, repeat wins and a full album keep working after the upgrade', async t => {
  const page = await open(t, { rya: {
    stickers: Array.from({length: 30}, (_, i) => i), plays: { animals: 15, music: 15 }
  } });
  await page.locator('[data-go=garden]').tap();
  for (const first of [0, 3]) {
    for (let i = first; i < first + 3; i++) await page.locator('[data-plot="' + i + '"]').tap();
    await page.locator('[data-go=home]').tap();
    await page.locator('[data-id=garden]').tap();
    await page.locator('#game').waitFor();
    // Enter the shared win path from Color Garden, which has its own route.
    await page.evaluate(() => finish(0));
    await page.locator('#pGarden').tap();
    await page.locator('.friend.bee').waitFor();
    assert.equal(await page.locator('.friend.bird').count(), first === 3 ? 1 : 0);
  }
  await page.locator('[data-plot="0"]').tap();
  const { rya } = await readProgress(page);
  assert.equal(rya.stickers.length, 30);
  assert.equal(rya.plays.garden, 2);
  assert.equal(rya.garden.seeds, 31 - 6 + 2 - 1);
  assert.equal(rya.garden.beds[0].kind, 1);
  assert.ok(rya.garden.beds.every(b => b.bloom));
  for (const friend of ['munchPal','bunnyPal','bird']) {
    await page.locator('.friend.' + friend).tap();
    assert.match(await page.locator('#gardenHint').textContent(), /Munch|Bunny|Tweet/);
  }
});

test('children can decorate, move and put back their own stickers by tapping', async t => {
  const page = await open(t, { rya: profile });
  await page.locator('[data-go=garden]').tap();
  await page.locator('#decorate').tap();
  await page.locator('#stickerTray [data-sticker="2"]').tap();
  await page.locator('#placeSticker').tap({ position: { x: 72, y: 80 } });
  await page.reload();
  await page.locator('.decal').waitFor();
  await page.locator('#gardenPlayers [data-k=zeyn]').tap();
  assert.equal(await page.locator('.decal').count(), 0);
  await page.locator('[data-plot="1"]').tap();
  await page.locator('[data-plot="2"]').tap();
  await page.locator('#decorate').tap();
  assert.equal(await page.locator('#stickerTray button').count(), 0);
  await page.locator('#gardenPlayers [data-k=rya]').tap();
  assert.equal(await page.locator('#placeSticker').isHidden(), true);
  await page.locator('#decorate').tap();
  await page.locator('.decal').tap();
  await page.locator('#placeSticker').tap({ position: { x: 800, y: 200 } });
  const { rya, zeyn } = await readProgress(page);
  assert.ok(rya.garden.decorations[2][0] > 70);
  assert.equal(rya.garden.seeds, 2);
  assert.equal(zeyn.garden.seeds, 0);
  assert.equal(zeyn.garden.beds.filter(Boolean).length, 1);
  assert.deepEqual(zeyn.garden.decorations, {});
  await page.locator('.decal').tap();
  await page.locator('#putBack').tap();
  assert.equal(await page.locator('.decal').count(), 0);
  assert.deepEqual((await readProgress(page)).rya.stickers, [2]);
});

test('the garden controls fit above navigation when decorating in either orientation', async t => {
  const page = await open(t, { rya: profile });
  await page.locator('[data-go=garden]').tap();
  await page.locator('#decorate').tap();
  await page.locator('#stickerTray button').tap();
  await page.locator('#placeSticker').tap({ position: { x: 14, y: 14 } });
  await page.locator('.decal').tap();
  for (const [width, height] of [[1024,768],[768,1024],[390,844],[844,390],[320,568],[568,320]]) {
    await page.setViewportSize({ width, height });
    // WebKit updates the dynamic viewport height and fixed bar on separate frames.
    await page.waitForFunction(([w,h]) => {
      const rect = e => e.getBoundingClientRect();
      const nav = rect(document.querySelector('.nav'));
      const meadow = rect(document.querySelector('#meadow'));
      if (innerWidth !== w || innerHeight !== h || Math.abs(nav.bottom - h) > 1) return false;
      return [...document.querySelectorAll('#gardenTools, #stickerTray, #putBack, #decorate, .decal')]
        .every(el => {
          const r = rect(el);
          return r.width && r.left >= 0 && r.right <= w + 1 && r.bottom <= nav.top + 1 &&
            (!el.matches('.decal') || (r.left >= meadow.left && r.top >= meadow.top));
        });
    }, [width, height]);
  }
});

test('mute persists and a reward reset keeps plants, seeds, tracing and the other player intact', async t => {
  const garden = { beds: [{kind: 0, bloom: true}, ...Array(5).fill(null)], seeds: 1, decorations: {2: [33, 20]} };
  const page = await open(t, { rya: { ...profile, garden }, zeyn: profile });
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
  assert.deepEqual(data.rya, {
    stickers: [], plays: {}, trace: profile.trace, garden: { ...garden, decorations: {} }
  });
  assert.deepEqual(data.zeyn, profile);
});

test('an interrupted upgrade leaves games playable and credits the garden on recovery', async t => {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  t.after(() => page.close());
  page.setDefaultTimeout(6000);
  await page.route('**/garden.js', route => route.abort());
  await page.goto(url + '#/garden');
  assert.equal(await page.locator('[data-go=garden]').isHidden(), true);
  await page.locator('[data-id=animals]').click();
  await page.locator('#whoBtns [data-k=zeyn]').click();
  await page.locator('#game').waitFor();
  await page.evaluate(() => finish(0));
  await page.locator('#pHome').click();
  await page.locator('#game').waitFor({ state: 'hidden' });
  await page.unroute('**/garden.js');
  await page.reload();
  await page.locator('#gardenView').waitFor();
  assert.match(await page.locator('#seedBag').textContent(), /2 seeds/);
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
    await page.locator('#gBack').tap();
    await page.locator('[data-go=garden]').tap();
    await page.locator('[data-plot="0"]').tap();
    await page.evaluate(async () => {
      const scene = new Image();
      scene.src = 'garden.svg';
      await scene.decode();
    });
    assert.equal((await readProgress(page)).rya.garden.seeds, 0);
    await page.reload();
    await page.locator('[aria-label="pink sprout, spot 1"]').waitFor();
  } finally {
    pageStatus = 200;
  }
});
