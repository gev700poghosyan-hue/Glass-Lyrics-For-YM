(() => {
  const stage = document.createElement('div');
  stage.id = 'glass-lyrics-stage';
  stage.setAttribute('aria-hidden','true');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const random = (min, max) => min + Math.random() * (max - min);
  // Soften the glyph silhouette, then light the curved surface.
  const svgNS = 'http://www.w3.org/2000/svg';
  function node(tag, props, parent) {
    const n = document.createElementNS(svgNS, tag);
    for (const [key,value] of Object.entries(props)) n.setAttribute(key,value);
    parent?.append(n);
    return n;
  }
  const defs = node('svg',{width:0,height:0});
  defs.style.position='absolute';
  const lens = node('filter',{id:'glass-lyrics-lens', 'color-interpolation-filters':'sRGB',x:'-20%',y:'-40%',width:'140%',height:'180%'},defs);
  node('feGaussianBlur',{in:'SourceAlpha',stdDeviation:1.15},lens);
  node('feColorMatrix',{type:'matrix',values:'0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 6 -2.6',result:'shape'},lens);
  // Keep the background visible through the strokes. Only shade outside.
  node('feGaussianBlur',{in:'shape',stdDeviation:1.6},lens);
  node('feOffset',{dy:1,result:'soft'},lens);
  node('feComposite',{in:'soft',in2:'shape',operator:'out',result:'outside'},lens);
  node('feFlood',{'flood-color':'#130d25','flood-opacity':.8},lens);
  node('feComposite',{in2:'outside',operator:'in',result:'shadow'},lens);
  node('feFlood',{'flood-color':'#ffffff','flood-opacity':.39},lens);
  node('feComposite',{in2:'shape',operator:'in',result:'body'},lens);
  function reflection(dx,dy,blur,amount,name) {
    node('feOffset',{in:'shape',dx,dy},lens);
    node('feGaussianBlur',{stdDeviation:blur,result:'inset'},lens);
    node('feComposite',{in:'shape',in2:'inset',operator:'out'},lens);
    node('feComponentTransfer',{result:name},lens).append(node('feFuncA',{type:'linear',slope:amount}));
  }
  reflection(.65,1.4,.85,1.15,'shine');
  reflection(-.6,-.85,.45,.65,'bounce');
  const merge=node('feMerge',{},lens);
  for(const name of ['shadow','body','shine','bounce']) node('feMergeNode',{in:name},merge);
  stage.append(defs);
  let phrase;
  let source, active, text, timer, next, index, words, interval;
  let started, previousCount, pace = 385, pausedAt;
  function clear() {
    clearTimeout(timer);
    phrase = null;
    stage.replaceChildren(defs);
    stage.remove();
    source = active = started = pausedAt = null;
  }
  function fitStage() {
    let edge = innerWidth * .48;
    for (const cover of document.querySelectorAll('[class*="FullscreenPlayerDesktopPoster_cover__"], [class*="FullscreenPlayer"] img')) {
      const box = cover.getBoundingClientRect();
      if (box.width < 100 || box.height < 100 || box.right <= 0 ||
          box.bottom <= 0 || box.top >= innerHeight || getComputedStyle(cover).visibility === 'hidden') continue;
      edge = Math.min(edge, innerWidth - box.right - 24);
    }
    const width = Math.max(0, Math.floor(edge)) + 'px';
    if (stage.style.width !== width) stage.style.width = width;
  }
  function prepareLine() {
    if (phrase) {
      for (const pending of phrase.querySelectorAll('[hidden]')) pending.remove();
      if (![...phrase.children].some(child => child.style.visibility !== 'hidden')) phrase.remove();
    }
    phrase = document.createElement('div');
    phrase.style.marginLeft = random(15, 23) + '%';
    for (const word of words) {
      const el = document.createElement('span');
      const glass = document.createElement('b');
      glass.textContent = word;
      el.append(glass);
      // Keep variation fixed across animation frames and window resizes.
      const angle = Math.min(4, 24 / word.length);
      el.style.rotate = (Math.random() < .5 ? -1 : 1) * random(.35, 1) * angle + 'deg';
      el.style.translate = '0 ' + random(-.1, .1) + 'em';
      el.style.marginRight = random(0, .16) + 'em';
      el.style.fontSize = random(.92, 1.07) + 'em';
      // Reserve each landing point before the first impact.
      el.hidden = true;
      phrase.append(el);
    }
    stage.append(phrase);
  }
  function drop(el) {
    const row = el.parentElement;
    el.hidden = false;

    const fall=Math.min(340,interval*.95);
    const life=fall+2050;
    const frames=reduced.matches ? [{opacity:0},{opacity:1,offset:.1},{opacity:0}] : [
      {transform:'scale(4.5)',opacity:0,filter:'blur(12px)',easing:'ease-in'},
      {offset:fall*.45/life,transform:'scale(2.65)',opacity:.48,filter:'blur(5px)',easing:'cubic-bezier(.35,0,.65,.5)'},
      {offset:fall/life,transform:'scale(.91)',opacity:1,filter:'blur(0)',easing:'ease-out'},
      {offset:(fall+80)/life,transform:'scale(1.045)'},
      {offset:(fall+155)/life,transform:'scale(1)',opacity:1},
      {offset:(fall+450)/life,transform:'scale(1)',opacity:1},
      {transform:'scale(1)',opacity:0}
    ];
    el.animate(frames,{duration:life,fill:'both'}).onfinish=()=>{
      el.style.visibility='hidden';
      if (![...row.children].some(child => child.style.visibility !== 'hidden')) row.remove();
    };
  }
  function emit() {
    if(pausedAt || index>=words.length) return;
    drop(phrase.children[index++]);
    next=performance.now()+interval;
    if(index<words.length) timer=setTimeout(emit,interval);
  }
  function sync() {
    const line=document.querySelector('[class*="SyncLyricsScroller_line_active__"]');
    const content=line?.querySelector('[class*="SyncLyricsLine_root__"]') || line;
    const root=line?.closest('[class*="SyncLyricsScroller_root__"]') || line;
    const value=content?.textContent.trim();
    if(!value || !root.getClientRects().length || getComputedStyle(root).visibility==='hidden') {
      if(source) clear();
      return;
    }
    if(root!==source) clear();
    fitStage();
    const now=performance.now();
    if(navigator.mediaSession?.playbackState==='paused') {
      if(!pausedAt) {
        pausedAt=now;
        clearTimeout(timer);
        stage.getAnimations({subtree:true}).forEach(a=>a.pause());
      }
      return;
    }
    if(pausedAt) {
      if(started) started+=now-pausedAt;
      stage.getAnimations({subtree:true}).forEach(a=>a.play());
      if(active) timer=setTimeout(emit,Math.max(0,next-pausedAt));
      pausedAt=null;
    }
    const host=document.fullscreenElement || document.body;
    if(stage.parentElement!==host) host.append(stage);
    if(line===active && value===text) return;
    clearTimeout(timer);
    if(started) {
      const observed=(now-started)/previousCount;
      if(observed>90 && observed<950) pace=.45*pace+.55*observed;
    }
    source=root;
    active=line;
    text=value;
    words=value.split(/\s+/u);
    previousCount=words.length;
    started=now;
    interval=Math.max(105,Math.min(520,pace*.86,3450/words.length));
    prepareLine();
    index=0;
    emit();
  }
  setInterval(sync,75);

  sync();
})();
