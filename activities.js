'use strict';

// Extend the existing game registry only when the matching layout is available.
(() => {
  if (!$('#activitiesStyles').sheet) return;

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

  Object.assign(GAMES,{
    phonics:{title:'Sound Safari',icon:'🔤',desc:'Match the first sounds in words',bg:'linear-gradient(#dcf3ff,#a6dbff)',start:phonics},
    name:{title:'Trace My Name',icon:'🖍️',desc:'Write your own name',bg:'linear-gradient(#fff0cf,#fed799)',start:GAMES.letters.start},
    patterns:{title:'Pattern Train',icon:'🚂',desc:'Complete a repeating pattern',bg:'linear-gradient(#d2f1ff 0 65%,#bce89a 65%)',start:patterns},
    memory:{title:'Memory Meadow',icon:'🌼',desc:'Find pairs of garden friends',bg:'linear-gradient(#d5f5e4,#a3e6c3)',start:memory}
  });
  Object.assign(challenge,{
    phonics:choices,name:challenge.letters,patterns:['AB patterns','2 objects','2–3 objects'],
    memory:['2 pairs','3 pairs','4 pairs']
  });
  ORDER.splice(4,0,'phonics','name','patterns','memory');
})();
