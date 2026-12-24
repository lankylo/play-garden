'use strict';

// Extend the existing game registry only when the matching layout is available.
(() => {
  if (!$('link[href="activities.css"]').sheet) return;

  // Keep the first sound the same within each group. Use complete spoken
  // words since speech engines usually read a lone consonant as a letter name.
  const sounds = {
    a: [['🍎','apple'],['🐜','ant']],
    b: [['🐻','bear'],['⚽','ball'],['🚌','bus']],
    c: [['🐱','cat'],['🚗','car'],['🐄','cow']],
    d: [['🐶','dog'],['🦆','duck'],['🚪','door']],
    e: [['🥚','egg'],['🐘','elephant']],
    f: [['🐟','fish'],['🦊','fox'],['🔥','fire']],
    g: [['🐐','goat'],['🎁','gift'],['🦍','gorilla']],
    h: [['🎩','hat'],['🏠','house'],['🐴','horse']],
    i: [['🐛','insect'],['🖋️','ink']],
    j: [['🧃','juice'],['🫙','jar'],['👖','jeans']],
    k: [['🪁','kite'],['🔑','key']],
    l: [['🦁','lion'],['🍋','lemon'],['🍃','leaf']],
    m: [['🌙','moon'],['🐭','mouse'],['🐵','monkey']],
    n: [['👃','nose'],['🪺','nest'],['🥜','nut']],
    o: [['🐙','octopus'],['🦦','otter']],
    p: [['🐷','pig'],['🍐','pear'],['🐧','penguin']],
    r: [['🐰','rabbit'],['🌈','rainbow'],['🌹','rose']],
    s: [['☀️','sun'],['🧦','sock'],['🦭','seal']],
    t: [['🐯','tiger'],['🐢','turtle'],['🍅','tomato']],
    u: [['☂️','umbrella'],['⬆️','up']],
    v: [['🎻','violin'],['🌋','volcano']],
    w: [['🐺','wolf'],['🪱','worm'],['⌚','watch']],
    y: [['🪀','yo-yo'],['🧶','yarn']],
    z: [['🦓','zebra'],['🤐','zipper']]
  };
  const wordLabel = word => `<strong>${word[0]}</strong>${word.slice(1)}`;

  function phonics(){
    const letters=Object.keys(sounds);
    const rounds=practiceSet(letters,4);
    let i=0;
    function round(){
      G.lock=false;
      dots(i,rounds.length);fb('');
      const letter=rounds[i],level=beginTask(letter);
      const [[picture,word],match]=shuffle(sounds[letter]);
      // All the C words here start with /k/. Never offer a second valid answer.
      const initial=k=>k==='c'?'k':k;
      const others=shuffle(letters.filter(k=>initial(k)!==initial(letter))).slice(0,level+1);
      const options=shuffle([match,...others.map(k=>pick(sounds[k]))]);
      const question='Which word starts like '+word+'?';
      ask(`What starts like <span class="soundWord">${wordLabel(word)}</span>?`,
          question+' '+options.map(o=>o[1]).join('. ')+'.');
      board.innerHTML=`<div class="soundTask">
        <div class="soundCue"><span>${picture}</span><b>${letter.toUpperCase()}${letter}</b></div>
        <div class="soundOptions">${options.map(([icon,label])=>`
          <div class="soundOption">
            <button class="wordPick" aria-label="${label}"><span>${icon}</span><span>${wordLabel(label)}</span></button>
            <button class="listen" aria-label="Hear ${label}" ${spk.disabled?'hidden':''}>🔊</button>
          </div>`).join('')}</div></div>`;
      $$('.soundOption',board).forEach((option,j)=>{
        const choice=options[j],label=choice[1],button=$('.wordPick',option);
        $('.listen',option).onclick=()=>{if(!G.lock)say(label)};
        button.onclick=()=>{
          if(G.lock)return;
          if(choice!==match){
            nope(button);
            fb(`${label} starts with ${label[0].toUpperCase()}. Try again 💛`,'oops');
            say(`${label}. Listen again. ${word}. ${question}`);
            return;
          }
          button.classList.add('right');
          sfx.good();fb(`${letter.toUpperCase()} is for ${word} and ${label}! 🎉`);
          say(`${word}. ${label}. Same first sound!`);
          roundDone(++i,rounds.length,round,3100);
        };
      });
    }
    round();
  }

  const cargo=[['🍎','apple'],['🌻','sunflower'],['🫐','berries'],['🍌','banana'],
    ['🥕','carrot'],['🍇','grapes'],['🍉','watermelon'],['🍐','pear']];
  const engine=`<svg viewBox="0 0 116 98" aria-hidden="true">
    <path d="M22 59V22H38V59" fill="#385580"/><rect x="16" y="15" width="28" height="10" rx="4" fill="#ef694d"/>
    <rect x="54" y="15" width="52" height="65" rx="6" fill="#ffb734"/>
    <rect x="49" y="8" width="62" height="12" rx="6" fill="#ec5949"/>
    <rect x="66" y="27" width="28" height="26" rx="6" fill="#fff9cf"/>
    <rect x="10" y="42" width="55" height="36" rx="14" fill="#26b9b3"/>
    <circle cx="24" cy="55" r="4" fill="#273c54"/><path d="M22 65Q30 72 37 63" fill="none" stroke="#273c54" stroke-width="3" stroke-linecap="round"/>
    <rect x="4" y="71" width="111" height="10" rx="5" fill="#ec5949"/>
    <g fill="#f9eee2" stroke="#3d5474" stroke-width="7"><circle cx="28" cy="83" r="11"/><circle cx="83" cy="80" r="14"/></g>
  </svg>`;

  function patterns(){
    let i=0;
    const total=4;
    function round(){
      G.lock=false;
      fb('');dots(i,total);
      const level=levelFor(progress[player],'patterns');
      const rule=pick([['AB'],['AB','AAB','ABB'],['ABC','ABA','AAB','ABB']][level]);
      beginTask(rule);
      const options=shuffle(cargo).slice(0,level+2);
      const train=Array.from(rule.repeat(3),ch=>options['ABC'.indexOf(ch)]);
      const n=rule.length*2+pick([0,1]);
      const sequence=train.slice(0,n),answer=train[n];
      ask('What comes next?',sequence.map(item=>item[1]).join(', ')+'. What comes next?');
      board.innerHTML=`<div class="trainScene"><div class="train">${engine}
          ${sequence.map(([icon,name])=>`<span class="wagon" role="img" aria-label="${name}">${icon}</span>`).join('')}
          <span class="wagon missingCargo">?</span>
        </div></div>
        <div class="cargoOptions">${shuffle(options).map(([icon,name])=>`<button class="cargo" aria-label="${name}">${icon}</button>`).join('')}</div>`;
      $$('.cargo',board).forEach(b=>b.onclick=()=>{
        if(G.lock)return;
        if(b.getAttribute('aria-label')!==answer[1]){
          nope(b);fb('Look for the part that repeats 💛','oops');
          say('Look again. '+G.prompt);
          return;
        }
        b.classList.add('right');
        const last=$('.missingCargo',board);last.textContent=answer[0];last.classList.remove('missingCargo');
        sfx.good();fb('All aboard! 🚂');say(`Yes! ${answer[1]} comes next!`);
        roundDone(++i,total,round,2300);
      });
    }
    round();
  }

  const friends=[['🐸','frog'],['🦋','butterfly'],['🐞','ladybug'],['🐰','bunny'],
    ['🐌','snail'],['🦔','hedgehog'],['🐝','bee'],['🐦','bird'],['🐿️','squirrel']];
  function memory(){
    const pairs=levelFor(progress[player],'memory')+2;
    const chosen=shuffle(friends).slice(0,pairs);
    const deck=shuffle([...chosen,...chosen]);
    beginTask(pairs+' pairs');
    let first=null,found=0,misses=0;
    dots(0,pairs);
    ask('Find the matching pairs!','Tap two cards to find the same animal.');
    board.innerHTML=`<div class="meadowCards" style="--pairs:${pairs}">${deck.map((_,i)=>
      `<button class="pairCard" aria-label="Card ${i+1}"></button>`).join('')}</div>`;
    const cards=$$('.pairCard',board);
    function reveal(i,show){
      cards[i].classList.toggle('faceUp',show);
      cards[i].textContent=show?deck[i][0]:'';
      cards[i].setAttribute('aria-label',show?deck[i][1]:'Card '+(i+1));
    }
    cards.forEach((card,i)=>card.onclick=()=>{
      if(G.lock||card.classList.contains('faceUp'))return;
      fb('');sfx.tap();reveal(i,true);
      if(first===null){first=i;say(deck[i][1]);return}
      const other=first;first=null;
      if(deck[other]!==deck[i]){
        G.lock=true;
        misses++;
        fb('Try another pair 💛','oops');
        say(deck[i][1]);
        later(()=>{reveal(i,false);reveal(other,false);fb('');G.lock=false},1200);
        return;
      }
      for(const k of [i,other]){
        cards[k].classList.add('matched');
        cards[k].disabled=true;
      }
      dots(++found,pairs);
      fb('A pair! '+deck[i][0]+' '+deck[i][0]);sfx.good();say('A matching pair! '+deck[i][1]+' and '+deck[i][1]+'!');
      if(found===pairs){
        // Allow time to discover the hidden pictures. Score only a complete board.
        G.retry=misses>pairs;
        recordTask();
        finish(1750);
      }
    });
  }


  const bloom=`<g fill="#ff94a6">${ring(0,0,24,8,12,['#ff94a6','#ff768d'])}
    <circle r="17" fill="#ffe073"/><circle cx="-6" cy="-2" r="2.5" fill="#714140"/>
    <circle cx="6" cy="-2" r="2.5" fill="#714140"/>
    <path d="M-4 5Q0 9 4 5" stroke="#714140" stroke-width="2.5" stroke-linecap="round" fill="none"/></g>`;
  Object.assign(ART,{
    phonics:svgArt(`${shadowEl(114,175,76)}
      <g class="a-bob"><path d="M22 39H184Q199 39 199 54V132Q199 147 184 147H88L56 169L60 147H33Q18 147 18 132V54Q18 39 33 39" fill="#fffdf4"/>
      <text x="36" y="120" fill="#3d699e" font-size="76" font-weight="700">Ss</text></g>
      <g transform="translate(168 58)"><g class="a-sway">${ring(0,0,38,12,7,['#ffac2c','#ffbe31'])}
      <circle r="32" fill="#ffdd55"/><g fill="#684339"><circle cx="-11" cy="-4" r="4"/><circle cx="11" cy="-4" r="4"/></g>
      <path d="M-8 8Q0 18 8 8" stroke="#684339" stroke-width="4" fill="none" stroke-linecap="round"/></g></g>
      <path d="M143 102q10 10 0 20m13-26q16 16 0 32m13-38q22 22 0 44" fill="none" stroke="#54b5b2" stroke-width="6" stroke-linecap="round"/>`),
    name:svgArt(`${shadowEl(114,170,78)}
      <g transform="rotate(-7 112 100)"><rect x="18" y="44" width="182" height="116" rx="20" fill="#df9660"/>
      <rect x="18" y="38" width="182" height="116" rx="20" fill="#fffdf7"/>
      <path d="M27 62H188M27 130H188" stroke="#bae1ed" stroke-width="3"/>
      <path d="M27 96H188" stroke="#bae1ed" stroke-width="3" stroke-dasharray="5 5"/>
      <path d="M42 72L62 101L84 72M62 101V121" stroke="#ee6e87" stroke-width="11" stroke-linecap="round" fill="none"/>
      <path d="M99 93L111 114L123 93M111 114L103 136" fill="none" stroke="#9dbee0" stroke-width="6" stroke-linecap="round" stroke-dasharray="1 10"/></g>
      <g class="a-bob"><g transform="translate(139 113) rotate(31)">
      <path d="M-14-7V-90Q-14-99 0-99T14-90V-7Z" fill="#fb9265"/><path d="M-14-7V-76H14V-7Z" fill="#ffcd37"/><path d="M-14-76H14" stroke="#5480ac" stroke-width="10"/>
      <path d="M-14-7H14L0 15Z" fill="#edb27d"/><path d="M-6 6H6L0 15Z" fill="#344661"/></g></g>`),
    patterns:svgArt(`${shadowEl(115,166,84)}<g class="a-bob" fill="white">
      <circle cx="70" cy="51" r="13"/><circle cx="97" cy="36" r="18"/><circle cx="132" cy="28" r="13"/></g>
      <svg x="5" y="56" width="138" height="111">${engine}</svg>
      <rect x="140" y="105" rx="10" width="70" height="45" fill="#5786cf"/><circle cx="155" cy="154" r="10" fill="#395474"/><circle cx="195" cy="154" r="10" fill="#395474"/>
      <g transform="translate(174 82) scale(.78)">${bloom}</g>`),
    memory:svgArt(`${shadowEl(111,172,79)}${[-1,1].map(side=>`
      <g transform="translate(${112+side*44} 99) rotate(${side*13})"><g class="a-bob ${side===1?'d1':''}">
        <rect x="-47" y="-58" width="94" height="122" rx="16" fill="#91bdb1"/>
        <rect x="-47" y="-62" width="94" height="122" rx="16" fill="#fffef8"/>
        ${bloom}</g></g>`).join('')}`)
  });
  Object.assign(GAMES,{
    phonics:{title:'Sound Safari',icon:'🔤',desc:'Match the first sounds in words',bg:'linear-gradient(#dcf3ff,#a6dbff)',start:phonics},
    name:{title:'Trace My Name',icon:'🖍️',desc:'Write your own name',bg:'linear-gradient(#fff0cf,#fed799)',start:GAMES.letters.start},
    patterns:{title:'Pattern Train',icon:'🚂',desc:'Complete a repeating pattern',bg:'linear-gradient(#d2f1ff 0 65%,#bce89a 65%)',start:patterns},
    memory:{title:'Memory Meadow',icon:'🌼',desc:'Find pairs of garden friends',bg:'linear-gradient(#d5f5e4,#a3e6c3)',start:memory}
  });
  Object.assign(ACCENT,{phonics:'#438bd4',name:'#ec8654',patterns:'#ef6059',memory:'#38ae86'});
  Object.assign(challenge,{
    phonics:choices,name:challenge.letters,patterns:['AB patterns','2 objects','2–3 objects'],
    memory:['2 pairs','3 pairs','4 pairs']
  });
  ORDER.splice(4,0,'phonics','name','patterns','memory');
})();
