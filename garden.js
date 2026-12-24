'use strict';

// The garden belongs to the same local profile as stars, stickers and tracing.
const MyGarden = (() => {
  const view = $('#gardenView');
  const meadow = $('#meadow');
  const hint = $('#gardenHint');
  const tray = $('#stickerTray');
  const layer = $('#placeSticker');
  const colors = [
    ['pink', '#ff759d', '#e7447b'], ['yellow', '#ffdd48', '#f69b24'],
    ['blue', '#70c4ff', '#3885e2'], ['purple', '#ba94ff', '#9052df'],
    ['orange', '#ffa649', '#ea692d'], ['red', '#ff6b5b', '#e43f4e']
  ];
  let editing = false;
  let selected = null;

  function message(text, speak = true) {
    hint.textContent = text;
    if (speak) say(text);
  }

  function instruction(g) {
    if (g.seeds && g.beds.includes(null)) return 'Tap a plus to plant a seed!';
    if (g.beds.some(b => b && !b.bloom)) return 'Finish a game to grow your sprouts!';
    if (!g.seeds) return 'Finish a game to earn a seed!';
    return 'Tap a flower to change its color with a seed!';
  }

  const bunny = `<svg viewBox="0 0 140 160" aria-hidden="true">
    <ellipse cx="70" cy="149" rx="58" ry="9" fill="#347d5b38"/>
    <g fill="#fffbf4" stroke="#eadede" stroke-width="2">
      <circle cx="114" cy="120" r="15"/><ellipse cx="70" cy="111" rx="43" ry="39"/>
      <ellipse cx="43" cy="142" rx="21" ry="12"/><ellipse cx="95" cy="142" rx="21" ry="12"/>
      <g transform="rotate(-12 46 54)"><ellipse cx="46" cy="39" rx="16" ry="36"/>
        <ellipse cx="46" cy="38" rx="8" ry="25" fill="#ffb0bc" stroke="none"/></g>
      <g transform="rotate(16 89 54)"><ellipse cx="89" cy="39" rx="16" ry="36"/>
        <ellipse cx="89" cy="38" rx="8" ry="25" fill="#ffb0bc" stroke="none"/></g>
      <path d="M16 81Q16 43 69 43Q121 43 123 81Q128 116 70 116Q10 116 16 81"/>
    </g>
    <g fill="#293a50"><ellipse cx="46" cy="80" rx="6" ry="8"/><ellipse cx="92" cy="80" rx="6" ry="8"/></g>
    <g fill="white"><circle cx="48" cy="77" r="2"/><circle cx="94" cy="77" r="2"/></g>
    <g fill="#ff99ad"><ellipse cx="34" cy="91" rx="9" ry="5"/><ellipse cx="104" cy="91" rx="9" ry="5"/><path d="M63 85Q69 81 75 85Q69 96 63 85"/></g>
    <path d="M60 93Q65 99 69 92Q73 99 78 93" fill="none" stroke="#7f585c" stroke-linecap="round" stroke-width="3"/>
    <g transform="translate(86 116) rotate(63)">
      <path d="M0 0Q-30-21-13-25L-4-14Q-9-36 1-35Q11-35 6-12Q22-35 23-21Q22-12 0 0" fill="#349257"/>
      <path d="M-15 5Q-12-9 8-6Q21-5 10 15L3 50Q-1 57-5 47Z" fill="#ff8b26"/>
      <path d="M-11 10H0M0 27H7" fill="none" stroke="#e76825" stroke-width="4" stroke-linecap="round"/>
    </g>
    <g fill="#fffaf3" stroke="#eadede" stroke-width="2"><ellipse cx="43" cy="124" rx="13" ry="10"/><ellipse cx="95" cy="119" rx="13" ry="10"/></g>
  </svg>`;

  function plantArt(plant, canPlant) {
    let top = '';
    if (!plant && canPlant) {
      top = `<g class="plantPlus"><circle cx="70" cy="102" r="23" fill="#fff8d9" stroke="#fff" stroke-width="4"/>
        <path d="M70 91V113M59 102H81" stroke="#8c522d" stroke-width="7" stroke-linecap="round"/></g>`;
    } else if (plant) {
      const [,light,dark] = colors[plant.kind];
      const petals = Array.from({length:8},(_,i)=>
        `<ellipse cy="-28" rx="16" ry="21" transform="rotate(${i*45})" fill="${light}" stroke="${dark}" stroke-width="2"/>`
      ).join('');
      top = `<g class="stalk">
        <path d="M70 119Q74 92 68 ${plant.bloom ? 52 : 82}" stroke="#267d45" stroke-width="8" stroke-linecap="round" fill="none"/>
        <path d="M70 108Q37 117 26 82Q65 75 70 108" fill="#30a05b"/>
        <path d="M70 107Q50 87 26 82Q65 75 70 107" fill="#6acb50"/>
        <path d="M71 100Q103 111 115 74Q83 68 71 100" fill="#329c50"/>
        <path d="M71 100Q89 79 115 74Q83 68 71 100" fill="#88d94c"/>
        ${plant.bloom ? `<g transform="translate(68 50)">${petals}
          <circle r="24" fill="#fff3a3" stroke="#ffbf39" stroke-width="3"/>
          <circle cx="-9" cy="-3" r="3" fill="#713e35"/><circle cx="9" cy="-3" r="3" fill="#713e35"/>
          <path d="M-5 5Q0 11 5 5" stroke="#713e35" stroke-width="3" stroke-linecap="round" fill="none"/>
        </g>` : `<path d="M68 85Q48 80 58 55L68 62L78 55Q90 79 68 85" fill="${light}" stroke="${dark}" stroke-width="3"/>`}
      </g>`;
    }
    return `<svg viewBox="0 0 140 148" aria-hidden="true">
      <ellipse cx="70" cy="123" rx="66" ry="23" fill="#67b05b"/>
      <ellipse cx="70" cy="120" rx="62" ry="22" fill="#994e32"/>
      <ellipse cx="70" cy="114" rx="62" ry="21" fill="#c97c49"/>
      <ellipse cx="70" cy="114" rx="49" ry="14" fill="#ad603c"/>
      <path d="M24 107Q33 101 45 101M103 121L110 119" stroke="#e9995b" stroke-width="5" stroke-linecap="round"/>
      <circle cx="43" cy="119" r="3" fill="#874d32"/><circle cx="96" cy="110" r="4" fill="#874d32"/>
      ${top}</svg>`;
  }

  function renderBeds(g) {
    const full = bloomCount(g) === g.beds.length;
    $('#seedBag').textContent = '🌱 ' + g.seeds + (g.seeds === 1 ? ' seed' : ' seeds');
    $('#plots').innerHTML = g.beds.map((plant, index) => {
      const what = plant ? colors[plant.kind][0] + (plant.bloom ? ' flower' : ' sprout') : 'empty patch';
      const action = !plant && g.seeds ? 'Plant a seed' : full && g.seeds ? 'Change flower color' : what;
      const picture = plant?.bloom ? ` data-bloom="${colors[plant.kind][0]}"` : '';
      return `<button class="plot"${picture} data-plot="${index}" aria-label="${action}, spot ${index+1}">${plantArt(plant,g.seeds)}</button>`;
    }).join('');
  }

  function tend(index) {
    const g = gardenFor(progress[player]);
    const plant = g.beds[index];
    let text;
    if (!plant && g.seeds) {
      const kind = colors.findIndex((_,i) => !g.beds.some(b => b && b.kind === i));
      g.beds[index] = {kind, bloom:false};
      g.seeds--;
      text = 'A little sprout! Finish a game to make it bloom.';
    } else if (plant && g.seeds && bloomCount(g) === g.beds.length) {
      plant.kind = (plant.kind + 1) % colors.length;
      g.seeds--;
      text = 'A ' + colors[plant.kind][0] + ' flower!';
    } else {
      text = plant && plant.bloom ? 'Hello, ' + colors[plant.kind][0] + ' flower!' : instruction(g);
    }
    saveProgress();
    renderBeds(g);
    const spot = $('[data-plot="'+index+'"]');
    spot.classList.add('growing');
    spot.focus({preventScroll:true});
    sfx.boing();
    message(text);
  }

  function renderFriends(g) {
    const guests = GARDEN_VISITORS.filter(v => bloomCount(g) >= v.at);
    $('#friends').innerHTML = `<button class="friend munchPal" aria-label="Play with Munch">${MONSTER}</button>
      <button class="friend bunnyPal" aria-label="Play with Bunny">${bunny}</button>` +
      guests.map(v => `<button class="friend ${v.name}" aria-label="Play with the ${v.name}">${v.icon}</button>`).join('');
    const greetings = ['Hello! I’m Munch. Can you find Bunny?', 'Hop, hop! I’m Bunny. Where’s Munch?', ...guests.map(v => v.greeting)];
    $$('.friend',view).forEach((button, i) => button.onclick = () => {
      button.classList.remove('playing');
      void button.offsetWidth;
      button.classList.add('playing');
      const munch = $('.monster',button);
      if (munch) munch.classList.add('happy');
      button.onanimationend = e => {
        if (e.target !== button) return;
        button.classList.remove('playing');
        if (munch) munch.classList.remove('happy');
      };
      if (i === 0) sfx.boing();
      else if (i === 1) sfx.hop();
      else sfx.good();
      message(greetings[i]);
    });
  }

  // Store percentages, not screen pixels, so stickers stay in place after rotation.
  function drawStickers() {
    const profile = progress[player];
    const placed = gardenFor(profile).decorations;
    const owned = profile.stickers.filter(i => STICKERS[i]);
    $('#decorations').innerHTML = owned.filter(i => placed[i]).map(i => {
      const [x,y] = placed[i];
      return `<button class="decal" data-sticker="${i}" aria-label="Move ${STICKERS[i][1]}" style="--x:${Number(x)}%;--y:${Number(y)}%" ${editing?'':'disabled'}>${STICKERS[i][0]}</button>`;
    }).join('');
    tray.innerHTML = owned.map(i => `<button data-sticker="${i}" aria-label="${STICKERS[i][1]}" class="${placed[i]?'placed':''}">${STICKERS[i][0]}</button>`).join('');
    select(null,false);
  }

  function select(id, speak = true) {
    selected = id;
    $$('[data-sticker]',view).forEach(b => b.setAttribute('aria-pressed',String(+b.dataset.sticker === id)));
    $('#putBack').hidden = !editing || id === null || !gardenFor(progress[player]).decorations[id];
    if (!editing) return;
    const none = !progress[player].stickers.length;
    if (none) message('Finish a game to earn a sticker!',speak);
    else if (id === null) message('Pick a sticker to decorate!',speak);
    else message('Tap a spot for your ' + STICKERS[id][1] + '!',speak);
  }

  function setEditing(on) {
    editing = on;
    view.classList.toggle('editing',on);
    $('#decorate').textContent = on ? '✓ Done' : '🎨 Decorate';
    $('#seedBag').hidden = on;
    tray.hidden = !on || !progress[player].stickers.length;
    layer.hidden = !on;
    $('#plots').inert = $('#friends').inert = on;
    drawStickers();
    if (!on) message(instruction(gardenFor(progress[player])),false);
    else say(hint.textContent);
  }

  function open() {
    const g = gardenFor(progress[player]);
    $('#gardenTitle').textContent = PLAYERS[player].name + '’s garden';
    playerButtons($('#gardenPlayers'),key => {
      setPlayer(key);
      sfx.tap();
      open();
    });
    renderBeds(g);
    renderFriends(g);
    setEditing(false);
    say($('#gardenTitle').textContent + '. ' + hint.textContent);
  }

  function leave() {
    if (view.hidden) return;
    hush();
    selected = null;
    editing = false;
  }

  $('#plots').onclick = e => {
    const button = e.target.closest('[data-plot]');
    if (button && !editing) tend(+button.dataset.plot);
  };
  $('#decorate').onclick = () => { sfx.tap(); setEditing(!editing); };
  tray.onclick = $('#decorations').onclick = e => {
    const b = e.target.closest('[data-sticker]');
    if (b && editing) { sfx.tap(); select(+b.dataset.sticker); }
  };
  layer.onclick = e => {
    if (selected === null) { select(null); return; }
    const bounds = meadow.getBoundingClientRect();
    const percent = (coordinate, size) => 100 * coordinate / size;
    const x = e.detail ? percent(e.clientX-bounds.left,bounds.width) : 50;
    const y = e.detail ? percent(e.clientY-bounds.top,bounds.height) : 50;
    gardenFor(progress[player]).decorations[selected] = [x,y];
    saveProgress();
    sfx.pop();
    drawStickers();
    message('Lovely! Tap a sticker to move it.',false);
  };
  $('#putBack').onclick = () => {
    if (selected === null) return;
    delete gardenFor(progress[player]).decorations[selected];
    saveProgress();
    sfx.tap();
    drawStickers();
    message('Back in your sticker book!',false);
  };

  return { open, leave };
})();
