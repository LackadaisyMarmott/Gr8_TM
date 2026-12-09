(function(){
  'use strict';
  var $=function(s,r){return (r||document).querySelector(s)};
  var $$=function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))};

  /* ---------- storage ---------- */
  var KEY_S='railmaze.settings', KEY_P='railmaze.progress';
  function load(k,def){try{var v=JSON.parse(localStorage.getItem(k));return v&&typeof v==='object'?v:def}catch(e){return def}}
  function save(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
  var settings=Object.assign({bgm:50,sfx:80,mute:false},load(KEY_S,{}));
  var progress=Object.assign({stars:{}},load(KEY_P,{}));

  /* ---------- audio (synth, no files) ---------- */
  var A=(function(){
    var ctx,master,sfxBus,bgmBus,droneGain,noiseGain,started=false,lastTick=0,droneOn=true;
    function init(){
      if(ctx)return;
      var AC=window.AudioContext||window.webkitAudioContext; if(!AC)return;
      try{ctx=new AC()}catch(e){return}
      master=ctx.createGain(); master.gain.value=1; master.connect(ctx.destination);
      sfxBus=ctx.createGain(); sfxBus.connect(master);
      bgmBus=ctx.createGain(); bgmBus.connect(master);
      droneGain=ctx.createGain(); droneGain.gain.value=0; droneGain.connect(master);
      noiseGain=ctx.createGain(); noiseGain.gain.value=0; noiseGain.connect(master);
      apply();
    }
    function startDrone(){
      if(!ctx||started)return; started=true;
      var lp=ctx.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=220; lp.Q.value=.7; lp.connect(droneGain);
      [[55,'sawtooth',.5],[55.45,'sawtooth',.5],[110,'sine',.35],[82.4,'sine',.25]].forEach(function(o){
        var osc=ctx.createOscillator(); osc.type=o[1]; osc.frequency.value=o[0];
        var g=ctx.createGain(); g.gain.value=o[2]; osc.connect(g); g.connect(lp); osc.start();
      });
      var lfo=ctx.createOscillator(); lfo.frequency.value=.07;
      var lg=ctx.createGain(); lg.gain.value=70; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
      var len=ctx.sampleRate*2, buf=ctx.createBuffer(1,len,ctx.sampleRate), d=buf.getChannelData(0);
      for(var i=0;i<len;i++)d[i]=Math.random()*2-1;
      var n=ctx.createBufferSource(); n.buffer=buf; n.loop=true;
      var bp=ctx.createBiquadFilter(); bp.type='bandpass'; bp.frequency.value=650; bp.Q.value=.5;
      n.connect(bp); bp.connect(noiseGain); n.start();
    }
    function apply(){
      if(!ctx)return; var t=ctx.currentTime, m=settings.mute;
      sfxBus.gain.setTargetAtTime(m?0:settings.sfx/100,t,.03);
      bgmBus.gain.setTargetAtTime(m?0:settings.bgm/100,t,.05);
      droneGain.gain.setTargetAtTime(m||!droneOn?0:settings.bgm/100*.16,t,.2);
      noiseGain.gain.setTargetAtTime(m||!droneOn?0:settings.bgm/100*.035,t,.2);
    }
    function env(type,f0,f1,dur,vol){
      if(!ctx)return; var t=ctx.currentTime, o=ctx.createOscillator(), g=ctx.createGain();
      o.type=type; o.frequency.setValueAtTime(f0,t); if(f1)o.frequency.exponentialRampToValueAtTime(f1,t+dur);
      g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(vol,t+.005); g.gain.exponentialRampToValueAtTime(.0001,t+dur);
      o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t+dur+.02);
    }
    return {
      unlock:function(){init(); if(ctx){ctx.resume&&ctx.resume(); startDrone(); apply();}},
      apply:apply,
      ctx:function(){return ctx},
      sfxBus:function(){return sfxBus},
      bgmBus:function(){return bgmBus},
      setDrone:function(v){droneOn=!!v;apply()},
      env:env,
      noise:function(dur,vol,fc,q){
        if(!ctx)return; var len=Math.max(1,Math.floor(ctx.sampleRate*dur)),buf=ctx.createBuffer(1,len,ctx.sampleRate),d=buf.getChannelData(0);
        for(var i=0;i<len;i++)d[i]=Math.random()*2-1;
        var s=ctx.createBufferSource();s.buffer=buf;var f=ctx.createBiquadFilter();f.type='bandpass';f.frequency.value=fc||800;f.Q.value=q||.8;
        var g=ctx.createGain(),t=ctx.currentTime;g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
        s.connect(f);f.connect(g);g.connect(sfxBus);s.start(t);
      },
      tick:function(){var n=Date.now(); if(n-lastTick<70)return; lastTick=n; env('sine',1500,1100,.05,.05)},
      click:function(){env('triangle',620,360,.16,.2); env('sine',1240,1000,.22,.07)},
      open:function(){env('triangle',420,640,.18,.16)},
      back:function(){env('triangle',560,330,.16,.14)},
      deny:function(){env('square',180,140,.14,.08)},
      start:function(){env('sawtooth',160,420,.35,.12); env('triangle',640,960,.3,.1)}
    };
  })();
  ['pointerdown','touchstart','touchend','click','keydown'].forEach(function(ev){
    document.addEventListener(ev,function(){
      var c=A.ctx();
      if(!c||c.state==='suspended')A.unlock();
    },true);
  });

  /* ---------- toast ---------- */
  var toastEl=$('#toast'), toastT;
  function toast(msg){toastEl.textContent=msg;toastEl.classList.add('show');clearTimeout(toastT);toastT=setTimeout(function(){toastEl.classList.remove('show')},3600)}

  /* ---------- overlays ---------- */
  var stack=[], lastFocus=null;
  function focusables(el){return $$('button:not([disabled]):not([tabindex="-1"]),input,[href]',el).filter(function(n){return !n.closest('[hidden]')})}
  function openPanel(id){
    var el=document.getElementById(id); if(!el)return;
    lastFocus=document.activeElement;
    el.hidden=false; stack.push(el);
    var f=focusables(el); var target=$('[data-close],.btn.primary',el)||f[0]; (el.id==='p-howto'?$('.tab[aria-selected="true"]',el):target||f[0]).focus();
  }
  function closeTop(){
    var el=stack.pop(); if(!el)return; el.hidden=true;
    if(lastFocus&&document.contains(lastFocus)&&lastFocus.offsetParent!==null&&!(window.RailMaze&&window.RailMaze.inGame)){try{lastFocus.focus()}catch(e){}}
  }
  document.addEventListener('click',function(e){
    var c=e.target.closest('[data-close]'); if(c){A.back();closeTop();return}
    var ov=e.target.classList&&e.target.classList.contains('overlay')&&e.target.id!=='p-bye'?e.target:null;
    if(ov&&stack[stack.length-1]===ov){A.back();closeTop()}
  });

  /* ---------- curtain ---------- */
  var curtain=$('#curtain'), curtainBtn=$('#curtain-open'), curtainOpen=false;
  function openCurtain(){
    if(curtainOpen||!curtain)return;
    curtainOpen=true;
    curtain.classList.add('is-open');
    curtain.setAttribute('aria-hidden','true');
    A.open();
    setTimeout(function(){
      if(!curtainOpen)return;
      var p=$('.menu-main');
      if(p&&p.offsetParent!==null){try{p.focus()}catch(e){}}
    },450);
  }
  function closeCurtain(){
    if(!curtain)return;
    stack.slice().forEach(function(){closeTop()});
    curtainOpen=false;
    curtain.removeAttribute('aria-hidden');
    curtain.classList.remove('is-open');
    setTimeout(function(){
      if(!curtainOpen&&curtainBtn){try{curtainBtn.focus()}catch(e){}}
    },920);
  }
  if(curtainBtn){
    curtainBtn.addEventListener('click',openCurtain);
    curtainBtn.addEventListener('pointerenter',function(e){if(e.pointerType==='mouse')A.tick()});
    try{curtainBtn.focus()}catch(e){}
  }

  /* ---------- main actions ---------- */
  var actions={
    play:function(){renderLevels();openPanel('p-play')},
    howto:function(){openPanel('p-howto')},
    settings:function(){openPanel('p-settings')},
    exit:function(){closeCurtain()}
  };
  document.addEventListener('click',function(e){
    var b=e.target.closest('[data-action]'); if(!b)return;
    A.click(); (actions[b.getAttribute('data-action')]||function(){})();
  });
  $$('.hot,.menu-main,.fallback .btn').forEach(function(b){b.addEventListener('pointerenter',function(e){if(e.pointerType==='mouse')A.tick()})});

  $('#exit-yes').addEventListener('click',function(){A.click();closeCurtain()});
  $('#bye-back').addEventListener('click',function(){A.open();closeTop();var p=$('.menu-main');if(p)p.focus()});

  /* ---------- keyboard ---------- */
  document.addEventListener('keydown',function(e){
    if(window.RailMaze&&window.RailMaze.inGame)return;
    if(!curtainOpen)return;
    var top=stack[stack.length-1];
    if(e.key==='Escape'){ if(top&&top.id!=='p-bye'){e.preventDefault();A.back();closeTop()} return }
    if(top){
      if(e.key==='Tab'){
        var f=focusables(top); if(!f.length)return;
        var first=f[0], last=f[f.length-1];
        if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
        else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
      }
      return;
    }
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      var items=$$('.menu-main'); if(!items.length||items[0].offsetParent===null)return;
      e.preventDefault();
      var i=items.indexOf(document.activeElement);
      if(i<0)i=e.key==='ArrowDown'?-1:0;
      i=(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length;
      items[i].focus(); A.tick();
    }
  });

  /* ---------- level select ---------- */
  var PHASES=[
    {name:'Tutorial Dasar',from:1,to:2,grid:12,note:'Jeda 5 detik, pasang rel, tombol Slowing, dan 1 stasiun.'},
    {name:'Awal: Kabut & Bahaya',from:3,to:5,grid:15,note:'Kabut penuh aktif. Challenge Area dengan kartu Kerusakan dan kartu baik, serta Save Point.'},
    {name:'Menengah: Api & Begal',from:6,to:8,grid:18,note:'Kartu Kebakaran dan Kena Begal muncul. Labirin lebih bercabang.'},
    {name:'Akhir: Expert',from:9,to:10,grid:20,note:'Singgah di 2 sampai 3 stasiun sebelum finis terbuka. Kereta melaju lebih cepat.'}
  ];
  function starsOf(n){return Math.max(0,Math.min(3,progress.stars[n]|0))}
  function unlocked(n){return n===1||starsOf(n-1)>=1}
  var LOCK='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  function renderLevels(){
    var root=$('#levelList'); root.innerHTML='';
    PHASES.forEach(function(ph){
      var sec=document.createElement('div'); sec.className='phase';
      sec.innerHTML='<div class="phase-head"><h3>'+ph.name+'</h3><span class="meta">Level '+ph.from+(ph.to>ph.from?'&ndash;'+ph.to:'')+' &middot; Grid '+ph.grid+' &times; '+ph.grid+'</span></div><p class="note">'+ph.note+'</p>';
      var g=document.createElement('div'); g.className='grid';
      for(var n=ph.from;n<=ph.to;n++){
        var open=unlocked(n), s=starsOf(n), b=document.createElement('button');
        b.className='lvl'; b.setAttribute('data-level',n); b.setAttribute('data-grid',ph.grid);
        if(!open)b.setAttribute('aria-disabled','true');
        b.setAttribute('aria-label','Level '+n+', grid '+ph.grid+' kali '+ph.grid+(open?', '+s+' dari 3 bintang':', terkunci'));
        b.innerHTML='<span class="n">'+n+'</span><span class="g">'+ph.grid+' &times; '+ph.grid+'</span>'+
          (open?'<span class="s" aria-hidden="true">'+'&#9733;'.repeat(s)+'<span class="off">'+'&#9733;'.repeat(3-s)+'</span></span>':LOCK);
        if(open){var bs=load('railmaze.best',{})[n]|0;if(bs){var hs=document.createElement('span');hs.className='hs';hs.textContent=bs.toLocaleString('id-ID');b.appendChild(hs)}} g.appendChild(b);
      }
      sec.appendChild(g); root.appendChild(sec);
    });
  }
  $('#levelList').addEventListener('click',function(e){
    var b=e.target.closest('.lvl'); if(!b)return;
    var n=+b.getAttribute('data-level'), grid=+b.getAttribute('data-grid');
    if(b.getAttribute('aria-disabled')==='true'){A.deny();toast('Raih minimal 1 bintang di Level '+(n-1)+' untuk membuka Level '+n+'.');return}
    A.start();
    var detail={level:n,grid:grid,stars:starsOf(n)};
    var ev=new CustomEvent('railmaze:start',{detail:detail,cancelable:true});
    var handled=!document.dispatchEvent(ev);
    if(typeof RailMaze.onStartLevel==='function'){RailMaze.onStartLevel(detail);handled=true}
    stack.slice().forEach(function(){closeTop()});
    if(!handled)toast('Level '+n+' dipilih ('+grid+' × '+grid+'). Scene game belum terhubung ke menu.');
  });

  /* ---------- how to play tabs ---------- */
  var tabs=$$('.tab');
  function selectTab(i,focus){
    tabs.forEach(function(t,j){
      var on=i===j; t.setAttribute('aria-selected',on); t.tabIndex=on?0:-1;
      document.getElementById(t.getAttribute('aria-controls')).hidden=!on;
    });
    if(focus)tabs[i].focus();
  }
  tabs.forEach(function(t,i){
    t.addEventListener('click',function(){A.tick();selectTab(i)});
    t.addEventListener('keydown',function(e){
      var k=e.key, n=tabs.length;
      if(k==='ArrowRight'){e.preventDefault();selectTab((i+1)%n,true)}
      else if(k==='ArrowLeft'){e.preventDefault();selectTab((i-1+n)%n,true)}
      else if(k==='Home'){e.preventDefault();selectTab(0,true)}
      else if(k==='End'){e.preventDefault();selectTab(n-1,true)}
    });
  });

  /* ---------- settings ---------- */
  var bgm=$('#bgm'), sfx=$('#sfx'), mute=$('#mute');
  function paintRange(r,o){r.style.setProperty('--v',r.value+'%');$(o).textContent=r.value+'%'}
  function syncSettings(){
    bgm.value=settings.bgm; sfx.value=settings.sfx;
    paintRange(bgm,'#bgm-o'); paintRange(sfx,'#sfx-o');
    mute.setAttribute('aria-checked',String(!!settings.mute));
  }
  bgm.addEventListener('input',function(){settings.bgm=+bgm.value;paintRange(bgm,'#bgm-o');A.apply();save(KEY_S,settings)});
  sfx.addEventListener('input',function(){settings.sfx=+sfx.value;paintRange(sfx,'#sfx-o');A.apply();save(KEY_S,settings)});
  sfx.addEventListener('change',function(){A.click()});
  mute.addEventListener('click',function(){settings.mute=!settings.mute;mute.setAttribute('aria-checked',String(settings.mute));A.apply();save(KEY_S,settings);if(!settings.mute)A.click()});
  syncSettings();

  /* ---------- ember particles over the lanterns and headlight ---------- */
  (function(){
    if(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    var cv=$('#fx'), c=cv.getContext('2d'), W=0,H=0,dpr=1, ps=[];
    var src=[{x:.70,y:.56,r:.016},{x:.904,y:.35,r:.012},{x:.93,y:.645,r:.01}];
    function size(){var r=cv.getBoundingClientRect();dpr=Math.min(window.devicePixelRatio||1,2);W=cv.width=Math.max(1,Math.round(r.width*dpr));H=cv.height=Math.max(1,Math.round(r.height*dpr))}
    function spawn(){
      var s=src[Math.random()*src.length|0];
      ps.push({x:(s.x+(Math.random()-.5)*s.r*2)*W,y:(s.y+(Math.random()-.5)*s.r*2)*H,vx:(Math.random()-.5)*.2*dpr,vy:-(.18+Math.random()*.4)*dpr,t:0,max:140+Math.random()*180,r:(.7+Math.random()*1.5)*dpr,ph:Math.random()*6.28});
    }
    function frame(){
      c.clearRect(0,0,W,H);
      if(ps.length<55&&Math.random()<.3)spawn();
      for(var i=ps.length-1;i>=0;i--){
        var p=ps[i]; p.t++; p.x+=p.vx+Math.sin(p.t*.03+p.ph)*.18*dpr; p.y+=p.vy;
        var a=Math.sin(Math.PI*p.t/p.max)*.85;
        if(p.t>=p.max){ps.splice(i,1);continue}
        c.fillStyle='rgba(255,170,70,'+(a*.25).toFixed(3)+')'; c.beginPath(); c.arc(p.x,p.y,p.r*2.6,0,6.283); c.fill();
        c.fillStyle='rgba(255,214,140,'+a.toFixed(3)+')'; c.beginPath(); c.arc(p.x,p.y,p.r,0,6.283); c.fill();
      }
      requestAnimationFrame(frame);
    }
    size(); if(window.ResizeObserver)new ResizeObserver(size).observe(cv); else addEventListener('resize',size);
    requestAnimationFrame(frame);
  })();

  /* ---------- public hooks for the game scene ---------- */
  var RailMaze=window.RailMaze={
    onStartLevel:null,inGame:false,audio:A,openLevels:function(){actions.play()},                       // function({level,grid,stars})
    setStars:function(level,n){progress.stars[level]=Math.max(0,Math.min(3,n|0));save(KEY_P,progress);renderLevels()},
    getProgress:function(){return JSON.parse(JSON.stringify(progress))},
    getSettings:function(){return JSON.parse(JSON.stringify(settings))},
    openMenu:function(){stack.slice().forEach(function(){closeTop()})}
  };
})();
