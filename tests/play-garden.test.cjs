// Run with Node 20+, npm ci, npx playwright install chromium, then npm test.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const playwright = require('playwright');

const engine = process.env.BROWSER || 'chromium';
const types = { html: 'text/html', js: 'text/javascript', webmanifest: 'application/manifest+json',
  png: 'image/png', css: 'text/css', svg: 'image/svg+xml', webp: 'image/webp', woff2: 'font/woff2' };
let browser, url, pageStatus = 200;
const server = createServer((req, res) => {
  const file = req.url.split('?')[0].slice('/play-garden/'.length) || 'index.html';
  if (!/^(index\.html|sw\.js|manifest\.webmanifest|garden\.(js|css|svg)|activities\.(js|css)|storybook\.css|art\/\w+\.(webp|woff2)|[\w-]+\.png)$/.test(file)) {
    return res.writeHead(404).end();
  }
  if (pageStatus === 'disconnected') return req.socket.destroy();
  if (file === 'index.html' && pageStatus !== 200) return res.writeHead(pageStatus).end('Unavailable');
  res.setHeader('Content-Type', types[file.split('.')[1]] + '; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  // All styles and fonts must work locally.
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
  page.setDefaultTimeout(10000);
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
      if (document.querySelectorAll('.tile').length !== 12 ||
          document.querySelector('.tile:last-child').getBoundingClientRect().bottom > top) errors.push('home');
      for (const el of document.querySelectorAll('.tile h3, .nav button, .top button, .brand')) {
        const r = el.getBoundingClientRect();
        if (r.width && (r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 ||
            (el.matches('.tile h3, .nav button') && el.scrollWidth > el.clientWidth + 1))) errors.push(el.textContent.trim());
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

test('completed rounds adjust just one game for one child and survive a reload', async t => {
  const page = await open(t);
  await page.locator('[data-id=animals]').tap();
  await page.locator('.choices').waitFor();
  // Start a fresh game after each first round, without waiting for a sticker.
  const play = retries => page.evaluate(retries => {
    const sizes = [];
    for (const retry of retries) {
      startGame('animals');
      const buttons = [...document.querySelectorAll('.choices .card')];
      sizes.push(buttons.length);
      const right = buttons.find(b => b.getAttribute('aria-label') === G.item);
      const wrong = buttons.find(b => b !== right);
      if (retry) for (let i=0; i<6; i++) wrong.click();
      right.click();
      right.click();
    }
    return sizes;
  }, retries);
  assert.deepEqual(await play([false,true,false,false,false]), [3,3,3,3,3]);
  await page.reload();
  assert.equal(await page.locator('.choices .card').count(), 4);
  assert.deepEqual(await play([true,true,true,true,true,true,false]), [4,4,4,3,3,3,2]);
  const { rya,zeyn } = await readProgress(page);
  assert.equal(zeyn.learning, undefined);
  assert.deepEqual(Object.keys(rya.learning), ['animals']);
  assert.deepEqual(rya.plays, {});
  assert.equal(rya.learning.animals.level, 0);
  const items = Object.values(rya.learning.animals.items);
  assert.equal(items.reduce((n,i) => n+i.count, 0), 12);
  assert.equal(items.reduce((n,i) => n+i.helped, 0), 7);
  await page.evaluate(() => startGame('shapes'));
  assert.equal(await page.locator('.choices .card').count(), 3);
});

test('guided pops, number matching and free play record only meaningful completions', async t => {
  const page = await open(t);
  await page.evaluate(() => {
    startGame('music');
    document.querySelector('.bar').dispatchEvent(new PointerEvent('pointerdown'));
    for (let i=0; i<6; i++) {
      startGame('bubbles');
      document.querySelectorAll('.bubble').forEach(b => b.click());
    }
  });
  const buttons=page.locator('.numberPick');
  await buttons.first().waitFor();
  const { rya }=await readProgress(page);
  assert.equal(rya.learning.music,undefined);
  assert.equal(rya.learning.bubbles.level,1);
  assert.equal(await buttons.count(),2);
  const n=await page.locator('.counter i').count();
  const right=page.getByRole('button',{name:String(n),exact:true});
  await buttons.filter({hasNotText:String(n)}).tap();
  await right.tap();
  const saved=(await readProgress(page)).rya.learning.bubbles;
  assert.equal(saved.items[n].matches,1);
  assert.equal(saved.items[n].helped,1);
  assert.equal(Object.values(saved.items).reduce((sum,item)=>sum+item.count,0),6);
});

test('all nine trails can be completed using adjacent hops', async t => {
  const page=await open(t);
  const solved=await page.evaluate(()=>{
    const lengths=[];
    for(const [level,trails] of TRAILS.entries()){
      progress.rya.learning={maze:{level,items:{},recent:[]}};
      startGame('maze');
      for(const map of trails){
        const i=map.findIndex(row=>row.includes('B'));
        const paths=[[i,map[i].indexOf('B'),[]]],seen=new Set();
        while(paths.length){
          const [r,c,path]=paths.shift(), tile=map[r]?.[c],key=r+','+c;
          if(!tile||tile==='#'||seen.has(key))continue;
          seen.add(key);
          if(tile==='C'){
            lengths.push(path.length);
            break;
          }
          for(const [dr,dc] of [[0,1],[1,0],[0,-1],[-1,0]]){
            paths.push([r+dr,c+dc,path.concat([[r+dr,c+dc]])]);
          }
        }
      }
    }
    return lengths;
  });
  assert.equal(solved.length,9);
  assert.ok(Math.max(...solved.slice(0,3))<=Math.min(...solved.slice(3)));
});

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
  assert.equal(rya.learning.letters.items.J.count, 1);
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

test('learning controls are gated, persist for one child and leave the active player unchanged', async t => {
  const animals={ level:2, recent:[], items:{cow:{count:5,helped:1,review:true}} };
  const page=await open(t,{ zeyn:{...profile,learning:{animals}},rya:profile });
  await page.locator('#navGrown').tap();
  assert.ok(await page.locator('#learningTab').isHidden());
  await page.locator('#holdBtn').hover();
  await page.mouse.down();
  await page.locator('#gset').waitFor();
  await page.mouse.up();
  await page.locator('#learningTab').tap();
  const row=page.locator('[data-skill=animals]');
  assert.match(await row.innerText(),/Ready to play/);
  await page.locator('#learnPlayers [data-k=zeyn]').tap();
  await row.locator('summary').tap();
  assert.match(await row.innerText(),/4 choices/);
  assert.match(await row.innerText(),/4 of 5 completed/);
  await page.locator('#adaptive').tap();
  assert.match(await row.innerText(),/3 choices/);
  await page.locator('#closeGrown').tap();
  await page.reload();
  assert.equal(await page.locator('#homePlayers .on').getAttribute('data-k'),'rya');
  await page.locator('#homePlayers [data-k=zeyn]').tap();
  await page.locator('[data-id=animals]').tap();
  assert.equal(await page.locator('.choices .card').count(),3);
  assert.deepEqual((await readProgress(page)).rya,profile);
  assert.deepEqual((await readProgress(page)).zeyn.learning.animals,animals);
});

test('mute persists and a reward reset keeps plants, seeds, learning, tracing and the other player intact', async t => {
  const garden = { beds: [{kind: 0, bloom: true}, ...Array(5).fill(null)], seeds: 1, decorations: {2: [33, 20]} };
  const learning = { shapes: { level: 1, recent: [false], items: { star: { count: 1, helped: 0, review: false } } } };
  const page = await open(t, { rya: { ...profile, garden, learning }, zeyn: profile });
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
    stickers: [], plays: {}, trace: profile.trace, learning, garden: { ...garden, decorations: {} }
  });
  assert.deepEqual(data.zeyn, profile);
});

test('sound and pattern games reward the last round once and keep retry history', async t => {
  const page = await open(t);
  await page.clock.install();
  await page.locator('#soundToggle').tap();
  await page.locator('[data-id=phonics]').tap();
  await page.locator('.soundCue').waitFor();
  assert.equal(await page.locator('.listen:visible').count(), 0);
  for (let i=0; i<4; i++) {
    const word = await page.locator('.soundWord').textContent();
    const buttons = page.locator('.wordPick');
    const words = await buttons.evaluateAll(list => list.map(el => el.getAttribute('aria-label')));
    const sound = w => w[0]==='c'?'k':w[0];
    assert.equal(words.filter(w => sound(w)===sound(word)).length, 1);
    assert.ok(!words.includes(word));
    if (!i) await buttons.nth(words.findIndex(w => w[0]!==word[0])).tap();
    await buttons.nth(words.findIndex(w => w[0]===word[0])).tap();
    if (i<3) await page.clock.fastForward(3300);
  }
  await page.locator('#gBack').tap();
  await page.locator('[data-id=patterns]').tap();
  await page.locator('.missingCargo').waitFor();
  for (let i=0; i<4; i++) {
    const items=await page.locator('.wagon[aria-label]').evaluateAll(list=>list.map(el=>el.getAttribute('aria-label')));
    // Infer the next object from the sequence shown to the child.
    const period=[2,3].find(n => items.every((v,j)=>v===items[j%n]));
    assert.ok(period);
    const next=items[items.length%period];
    await page.getByRole('button',{name:next,exact:true}).tap();
    await page.clock.fastForward(2600);
  }
  await page.locator('#party').waitFor();
  const {rya}=await readProgress(page);
  assert.deepEqual(rya.plays,{phonics:1,patterns:1});
  assert.equal(rya.garden.seeds,3);
  assert.equal(rya.stickers.length,2);
  assert.deepEqual(rya.learning.phonics.recent,[true,false,false,false]);
  assert.deepEqual(rya.learning.patterns.recent,[false,false,false,false]);
});

test('memory cards ignore repeat taps and give one reward per finished board', async t => {
  const page=await open(t);
  await page.clock.install();
  await page.locator('[data-id=memory]').tap();
  await page.locator('.pairCard').first().waitFor();
  assert.equal(await page.locator('.pairCard').count(),6);
  const flip = i => page.locator('.pairCard').nth(i).evaluate(b=>{b.click();return b.textContent});
  const unmatched=new Map();
  for(let i=0; i<6; i++){
    const picture=await flip(i);
    await flip(i);
    assert.equal(await page.locator('.faceUp:not(.matched)').count(),1);
    if(unmatched.has(picture)){
      await flip(unmatched.get(picture));
      unmatched.delete(picture);
    }else{
      unmatched.set(picture,i);
      // Turn over another card to close this pair, or keep a lucky match.
      const other=await flip(i+1);
      if(other===picture){unmatched.delete(picture);i++}
      else{
        assert.equal(await page.locator('.faceUp:not(.matched)').count(),2);
        await page.clock.fastForward(1300);
      }
    }
  }
  assert.equal(await page.locator('.matched').count(),6);
  const {rya}=await readProgress(page);
  assert.equal(rya.learning.memory.items['3 pairs'].count,1);
  assert.equal(rya.garden.seeds,2);
  assert.equal(rya.plays.memory,1);
});

test('each child can finish their own name without changing alphabet progress', async t => {
  const page=await open(t,{rya:profile});
  const trace=async letter=>{
    assert.equal(await page.locator('.nameStrip .on').textContent(),letter);
    await page.evaluate(()=>{
      const svg=document.querySelector('.traceSvg');
      for(const path of svg.querySelectorAll('.ink')){
        for(let j=0;j<=44;j++){
          const pt=path.getPointAtLength(path.getTotalLength()*j/44).matrixTransform(path.getScreenCTM());
          svg.dispatchEvent(new PointerEvent(j?'pointermove':'pointerdown',{clientX:pt.x,clientY:pt.y}));
        }
        svg.dispatchEvent(new PointerEvent('pointerup'));
      }
    });
  };
  await page.locator('[data-id=name]').tap();
  await trace('R');
  assert.equal((await readProgress(page)).rya.nameTrace.next,1);
  await page.reload();
  await page.locator('.nameStrip .on').waitFor();
  assert.equal(await page.locator('.nameStrip .on').textContent(),'y');
  await page.locator('#gBack').tap();
  await page.locator('#homePlayers [data-k=zeyn]').tap();
  await page.clock.install();
  for(const name of ['Zeyn','Rya']){
    await page.locator('[data-id=name]').tap();
    await page.locator('.nameStrip').waitFor();
    assert.equal(await page.locator('.nameStrip').textContent(),name);
    for(const letter of name==='Rya'?'ya':name){
      await trace(letter);
      await page.clock.fastForward(1500);
    }
    // Leave through the celebration instead of racing its delayed appearance.
    await page.clock.fastForward(1000);
    assert.equal(await page.locator('#pTitle').textContent(), 'You did it, ' + name + '!');
    await page.locator('#pHome').tap();
    await page.locator('#homePlayers [data-k=rya]').tap();
  }
  const {rya,zeyn}=await readProgress(page);
  assert.deepEqual(rya.trace,profile.trace);
  assert.equal(zeyn.trace,undefined);
  for(const p of [rya,zeyn]){
    assert.deepEqual(p.nameTrace,{next:0,count:1});
    assert.equal(p.plays.name,1);
  }
  assert.equal(rya.learning.name.items.a.count,1);
  assert.equal(zeyn.learning.name.items.e.count,1);
});


test('an interrupted upgrade leaves games playable and credits the garden on recovery', async t => {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  t.after(() => page.close());
  page.setDefaultTimeout(6000);
  await page.route('**/garden.js*', route => route.abort());
  await page.goto(url + '#/garden');
  assert.equal(await page.locator('[data-go=garden]').isHidden(), true);
  await page.locator('[data-id=animals]').click();
  await page.locator('#whoBtns [data-k=zeyn]').click();
  await page.locator('#game').waitFor();
  await page.evaluate(() => finish(0));
  await page.locator('#pHome').click();
  await page.locator('#game').waitFor({ state: 'hidden' });
  await page.unroute('**/garden.js*');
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
    assert.equal(await page.locator('.tile').count(), 12);
    // Close the actual HTTP connection. WebKit can abort the navigation before
    // it reaches the service worker when using Playwright's offline switch.
    pageStatus = 'disconnected';
    if (engine === 'chromium') await page.context().setOffline(true);
    await page.goto(url);
    assert.equal(await page.locator('.tile').count(), 12);
    await page.locator('[data-id=phonics]').tap();
    await page.locator('.soundCue').waitFor();
    assert.equal(await page.locator('.wordPick').count(),3);
    await page.locator('#gBack').tap();
    await page.locator('[data-id=monster]').tap();
    assert.equal(await page.locator('.foods .card').count(), 3);
    await page.locator('#gBack').tap();
    await page.locator('[data-go=garden]').tap();
    await page.locator('[data-plot="0"]').tap();
    await page.evaluate(async () => {
      await document.fonts.ready;
      if (!document.documentElement.matches('.hasPals.hasBlooms')) throw Error('Characters unavailable offline');
      if (![...document.fonts].some(f => f.family === 'Fredoka' && f.status === 'loaded')) throw Error('Font unavailable offline');
      // Request the actual bytes from the worker, independently of the page's decoded images.
      for (const name of ['field', 'pals', 'blooms', 'icons', 'cover1', 'cover2', 'cover3']) {
        const response = await fetch('art/' + name + '.webp');
        if (!response.ok) throw Error(name + ' unavailable offline');
        const bitmap = await createImageBitmap(await response.blob());
        if (!bitmap.width || !bitmap.height) throw Error(name + ' failed to decode');
        bitmap.close();
      }
    });
    assert.equal((await readProgress(page)).rya.garden.seeds, 0);
    await page.reload();
    await page.locator('[aria-label="pink sprout, spot 1"]').waitFor();
  } finally {
    pageStatus = 200;
  }
});
