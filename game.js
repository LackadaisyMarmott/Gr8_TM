(function(){
/* ===================== RailMaze: audio game (sintesis WebAudio, tanpa berkas) =====================
   Sesuai GDD: denting logam saat rel dipasang, deru mesin uap, peluit stasiun, sirene bahaya,
   detak jantung saat Slowing (di simulasi), BGM per tema wilayah, dan ambien kabut/alam. */
var GA=(function(){
  var ctx=null,sb=null,bb=null,mus=null,amb=null,eng=null,theme=null,step=0,nextT=0,nbuf=null,want=0,live=false,lastSet=0;
  var st={run:false,speed:.5,stop:false,fire:false,slow:false,duck:false,paused:false};
  var tm={seq:0,chuff:0,siren:0,amb:0};

  function A(){return window.RailMaze&&window.RailMaze.audio}
  function ready(){var a=A();if(!a)return false;ctx=a.ctx();if(!ctx)return false;sb=a.sfxBus();bb=a.bgmBus();return !!(sb&&bb)}
  function mtof(m){return 440*Math.pow(2,(m-69)/12)}
  function noiseSrc(){
    if(!nbuf||nbuf.sampleRate!==ctx.sampleRate){var len=ctx.sampleRate*2,b=ctx.createBuffer(1,len,ctx.sampleRate),d=b.getChannelData(0);for(var i=0;i<len;i++)d[i]=Math.random()*2-1;nbuf=b}
    var s=ctx.createBufferSource();s.buffer=nbuf;s.loop=true;return s;
  }
  function burst(dst,t,dur,type,fc,q,v,attack){
    var s=noiseSrc(),f=ctx.createBiquadFilter(),g=ctx.createGain();
    f.type=type;f.frequency.value=fc;f.Q.value=q||.7;
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+(attack||.004));g.gain.exponentialRampToValueAtTime(.0001,t+dur);
    s.connect(f);f.connect(g);g.connect(dst);s.start(t,Math.random()*1.5);s.stop(t+dur+.02);
  }
  function tone(dst,t,type,f0,f1,dur,v,attack){
    var o=ctx.createOscillator(),g=ctx.createGain();
    o.type=type;o.frequency.setValueAtTime(f0,t);if(f1&&f1!==f0)o.frequency.exponentialRampToValueAtTime(f1,t+dur);
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+(attack||.005));g.gain.exponentialRampToValueAtTime(.0001,t+dur);
    o.connect(g);g.connect(dst);o.start(t);o.stop(t+dur+.03);
  }

  /* ---------- efek tunggal ---------- */
  function whistle(len,vol,pitch){            /* peluit uap: dua nada + napas */
    if(!ready())return;pitch=pitch||1;var t=ctx.currentTime;
    var out=ctx.createGain();out.gain.setValueAtTime(0,t);out.gain.linearRampToValueAtTime(vol,t+.07);
    out.gain.setValueAtTime(vol,t+len*.62);out.gain.exponentialRampToValueAtTime(.0001,t+len);out.connect(sb);
    var bp=ctx.createBiquadFilter();bp.type='bandpass';bp.frequency.value=1100*pitch;bp.Q.value=1.3;bp.connect(out);
    var vib=ctx.createOscillator(),vg=ctx.createGain();vib.frequency.value=5.5;vg.gain.value=7*pitch;vib.connect(vg);
    [[587,.55],[740,.45]].forEach(function(n){
      var o=ctx.createOscillator(),g=ctx.createGain();o.type='sawtooth';
      o.frequency.setValueAtTime(n[0]*pitch*.93,t);o.frequency.linearRampToValueAtTime(n[0]*pitch,t+.12);
      vg.connect(o.frequency);g.gain.value=n[1];o.connect(g);g.connect(bp);o.start(t);o.stop(t+len+.05);
    });
    vib.start(t);vib.stop(t+len+.05);
    var ns=noiseSrc(),nf=ctx.createBiquadFilter(),ng=ctx.createGain();nf.type='bandpass';nf.frequency.value=3000*pitch;nf.Q.value=.8;ng.gain.value=.22;
    ns.connect(nf);nf.connect(ng);ng.connect(out);ns.start(t);ns.stop(t+len+.05);
  }
  function hiss(dur,vol){if(ready())burst(sb,ctx.currentTime,dur,'highpass',4200,.5,vol,.03)}
  function clink(vol){                         /* denting logam rel dipasang */
    if(!ready())return;var t=ctx.currentTime;
    [[1860,1],[2790,.6],[4180,.35],[5350,.2]].forEach(function(p){
      tone(sb,t,'sine',p[0]*(1+Math.random()*.012),0,.3*(1.25-p[1]*.4),vol*p[1],.002);
    });
    tone(sb,t,'sine',170,70,.12,vol*1.6,.003);
  }
  function siren(){                            /* sirene bahaya: dua sapuan naik-turun */
    if(!ready())return;var t=ctx.currentTime,lp=ctx.createBiquadFilter();lp.type='lowpass';lp.frequency.value=1900;lp.connect(sb);
    tone(lp,t,'sawtooth',560,880,.5,.055,.03);tone(lp,t+.5,'sawtooth',880,560,.5,.055,.03);
  }
  function fanfare(){
    if(!ready())return;var t=ctx.currentTime;whistle(.55,.16,1.25);
    [[523,0],[659,.16],[784,.32],[1046,.5],[784,.74],[1046,.9],[1318,1.08]].forEach(function(n,i){
      tone(sb,t+n[1]+.05,'triangle',n[0],0,i>=6?1:.28,.16,.01);tone(sb,t+n[1]+.05,'sawtooth',n[0]/2,0,i>=6?1:.28,.04,.01);
    });
  }

  /* ---------- mesin uap (loop) ---------- */
  function engineStart(){
    if(eng||!ready())return;
    var n=noiseSrc(),lp=ctx.createBiquadFilter(),gN=ctx.createGain(),o=ctx.createOscillator(),gS=ctx.createGain();
    lp.type='lowpass';lp.frequency.value=240;lp.Q.value=.6;gN.gain.value=0;n.connect(lp);lp.connect(gN);gN.connect(sb);n.start();
    o.type='triangle';o.frequency.value=40;gS.gain.value=0;o.connect(gS);gS.connect(sb);o.start();
    eng={n:n,lp:lp,gN:gN,o:o,gS:gS};chuff();
  }
  function engineStop(){
    if(!eng)return;var e=eng,t=ctx.currentTime;eng=null;clearTimeout(tm.chuff);
    e.gN.gain.setTargetAtTime(0,t,.1);e.gS.gain.setTargetAtTime(0,t,.1);
    setTimeout(function(){try{e.n.stop();e.o.stop()}catch(_){}},900);
  }
  function engineUpdate(){
    if(!eng)return;var t=ctx.currentTime,run=st.run&&!st.paused,mv=run&&!st.stop,sp=st.speed;
    eng.gN.gain.setTargetAtTime(mv?.05+sp*.08:(run?.02:0),t,.15);
    eng.gS.gain.setTargetAtTime(mv?.10+sp*.06:(run?.035:0),t,.15);
    eng.o.frequency.setTargetAtTime(34+sp*28,t,.2);
    eng.lp.frequency.setTargetAtTime(170+sp*300,t,.2);
  }
  function chuff(){                            /* "cuh-cuh" lokomotif, makin cepat bila kereta makin cepat */
    clearTimeout(tm.chuff);if(!eng||!ready())return;
    if(st.run&&!st.paused&&!st.stop){
      var t=ctx.currentTime;burst(sb,t,.14,'bandpass',420+Math.random()*90,.7,.11+st.speed*.07,.012);tone(sb,t,'sine',78,44,.11,.1,.004);
    }
    tm.chuff=setTimeout(chuff,1000/(2.2+st.speed*5.5));
  }

  /* ---------- ambien kabut dan alam ---------- */
  var AMB={tutorial:['chirp','bell','creak'],fog:['foghorn','owl','creak'],fire:['foghorn','creak','bell'],expert:['foghorn','creak']};
  function ambStart(name){
    if(amb||!ready())return;
    var n=noiseSrc(),bp=ctx.createBiquadFilter(),g=ctx.createGain(),l1=ctx.createOscillator(),g1=ctx.createGain(),l2=ctx.createOscillator(),g2=ctx.createGain();
    bp.type='bandpass';bp.frequency.value=420;bp.Q.value=.9;g.gain.value=0;n.connect(bp);bp.connect(g);g.connect(bb);n.start();
    l1.frequency.value=.11;g1.gain.value=170;l1.connect(g1);g1.connect(bp.frequency);l1.start();
    l2.frequency.value=.07;g2.gain.value=.012;l2.connect(g2);g2.connect(g.gain);l2.start();
    g.gain.setTargetAtTime(.04,ctx.currentTime,1.5);
    amb={n:n,g:g,l1:l1,l2:l2,list:AMB[name]||AMB.fog};ambNext();
  }
  function ambStop(){
    clearTimeout(tm.amb);if(!amb)return;var a=amb,t=ctx.currentTime;amb=null;a.g.gain.setTargetAtTime(0,t,.25);
    setTimeout(function(){try{a.n.stop();a.l1.stop();a.l2.stop()}catch(_){}},1500);
  }
  function ambNext(){clearTimeout(tm.amb);if(!amb)return;tm.amb=setTimeout(function(){if(amb&&!st.paused)ambEvent(amb.list[Math.floor(Math.random()*amb.list.length)]);ambNext()},7000+Math.random()*11000)}
  function ambEvent(k){
    if(!ready())return;var t=ctx.currentTime+.05;
    if(k==='foghorn'){var lp=ctx.createBiquadFilter();lp.type='lowpass';lp.frequency.value=380;lp.connect(bb);tone(lp,t,'sawtooth',112,98,2.4,.07,.5);tone(lp,t,'sine',56,49,2.4,.09,.5)}
    else if(k==='owl'){tone(bb,t,'sine',490,430,.3,.05,.05);tone(bb,t+.42,'sine',470,400,.55,.05,.06)}
    else if(k==='bell'){[[520,.05],[1170,.025],[1590,.015]].forEach(function(p){tone(bb,t,'sine',p[0],0,2.6,p[1],.004)})}
    else if(k==='creak'){var s=noiseSrc(),f=ctx.createBiquadFilter(),g=ctx.createGain();f.type='bandpass';f.Q.value=9;f.frequency.setValueAtTime(720,t);f.frequency.exponentialRampToValueAtTime(380,t+.7);
      g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.06,t+.1);g.gain.exponentialRampToValueAtTime(.0001,t+.75);s.connect(f);f.connect(g);g.connect(bb);s.start(t);s.stop(t+.8)}
    else if(k==='chirp'){for(var i=0;i<3;i++)tone(bb,t+i*.13,'sine',2300+i*150,3200+i*150,.09,.025,.01)}
  }

  /* ---------- musik generatif per tema ---------- */
  function pat(list){var a=[];for(var i=0;i<16;i++)a.push(list.indexOf(i)>=0?1:0);return a}
  var TH={
    tutorial:{bpm:88,padV:.05,padLP:1500,bassWave:'triangle',bassV:.16,arpWave:'triangle',arpV:.07,echo:.35,
      chords:[[48,52,55,60],[45,48,52,57],[41,45,48,53],[43,47,50,55]],
      bass:[1,0,0,0,0,0,0,0,2,0,0,0,0,0,0,0],arp:[0,2,1,2,3,2,1,2,0,2,1,2,3,2,1,-1],
      kick:pat([]),snare:pat([]),hat:pat([2,6,10,14]),hatV:.018},
    fog:{bpm:70,padV:.07,padLP:700,bassWave:'sine',bassV:.2,arpWave:'sine',arpV:.07,echo:.4,
      chords:[[45,48,52,57],[41,45,48,53],[38,41,45,50],[40,44,47,52]],
      bass:[1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],arp:[-1,-1,2,-1,-1,-1,1,-1,-1,3,-1,-1,-1,0,-1,-1],
      kick:pat([0,6]),snare:pat([]),hat:pat([]),kickV:.17},
    fire:{bpm:104,padV:.045,padLP:1100,bassWave:'sawtooth',bassV:.13,arpWave:'square',arpV:.035,
      chords:[[38,41,45,50],[34,38,41,46],[36,40,43,48],[33,37,40,45]],
      bass:[1,0,1,0,1,0,1,0,1,0,1,0,1,0,2,0],arp:[0,-1,2,-1,1,-1,3,-1,0,-1,2,-1,3,-1,1,-1],
      kick:pat([0,8,10]),snare:pat([4,12]),hat:pat([2,6,10,14]),kickV:.28,snareV:.09,hatV:.03},
    expert:{bpm:126,padV:.04,padLP:1400,bassWave:'sawtooth',bassV:.14,arpWave:'sawtooth',arpV:.03,arpOct:12,
      chords:[[40,43,47,52],[36,40,43,48],[38,42,45,50],[35,39,42,47]],
      bass:[1,0,1,1,1,0,1,0,1,0,1,1,1,0,2,0],arp:[0,1,2,3,0,1,2,3,0,1,2,3,0,1,2,3],
      kick:pat([0,4,8,12]),snare:pat([4,12]),hat:pat([2,6,10,14]),kickV:.3,snareV:.1,hatV:.035}
  };
  function themeFor(L){return L<=2?'tutorial':L<=5?'fog':L<=8?'fire':'expert'}

  function vPad(d,ch,t,dur){
    var lp=ctx.createBiquadFilter();lp.type='lowpass';lp.frequency.value=theme.padLP;lp.connect(d);
    for(var i=1;i<ch.length;i++)[-7,7].forEach(function(dt){
      var o=ctx.createOscillator(),g=ctx.createGain();o.type='sawtooth';o.frequency.value=mtof(ch[i]);o.detune.value=dt;
      g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(theme.padV/2,t+.7);g.gain.setValueAtTime(theme.padV/2,t+dur-.5);g.gain.linearRampToValueAtTime(0,t+dur+.2);
      o.connect(g);g.connect(lp);o.start(t);o.stop(t+dur+.25);
    });
  }
  function vBass(d,f,t,dur){
    var o=ctx.createOscillator(),lp=ctx.createBiquadFilter(),g=ctx.createGain();o.type=theme.bassWave;o.frequency.value=f;lp.type='lowpass';lp.frequency.value=520;
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(theme.bassV,t+.01);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
    o.connect(lp);lp.connect(g);g.connect(d);o.start(t);o.stop(t+dur+.03);
  }
  function vArp(d,f,t,dur){
    var lp=ctx.createBiquadFilter();lp.type='lowpass';lp.frequency.value=2600;lp.connect(d);
    tone(lp,t,theme.arpWave,f,0,dur,theme.arpV,.004);
    if(theme.echo)tone(lp,t+60/theme.bpm*.75,theme.arpWave,f,0,dur,theme.arpV*theme.echo,.004);
  }
  function sched(s,t){
    var T=theme,d=mus.inn,k=s&15,ch=T.chords[(s>>4)&3],spb=60/T.bpm/4;
    if(k===0)vPad(d,ch,t,spb*16);
    if(T.bass[k])vBass(d,mtof(ch[0]+(T.bass[k]===2?12:0)),t,spb*1.7);
    if(T.arp[k]>=0)vArp(d,mtof(ch[T.arp[k]%ch.length]+12+(T.arpOct||0)),t,spb*1.9);
    if(T.kick[k]){tone(d,t,'sine',125,42,.2,T.kickV||.2,.003);burst(d,t,.02,'highpass',3000,.5,.03)}
    if(T.snare[k]){burst(d,t,.14,'bandpass',1900,.7,T.snareV||.08);tone(d,t,'triangle',190,120,.08,(T.snareV||.08)*.5,.002)}
    if(T.hat[k])burst(d,t,.04,'bandpass',9000,.8,(T.hatV||.025)*(k%4===2?1:.6));
  }
  function seqTick(){
    if(!mus||!ready())return;var now=ctx.currentTime;if(nextT<now-.2)nextT=now+.05;
    while(nextT<now+.35){sched(step,nextT);nextT+=60/theme.bpm/4;step++}
  }
  function musicStart(name){
    musicOff(true);if(!ready())return;theme=TH[name]||TH.fog;step=0;nextT=ctx.currentTime+.15;
    var inn=ctx.createGain(),lp=ctx.createBiquadFilter(),out=ctx.createGain();
    inn.gain.value=.6;lp.type='lowpass';lp.frequency.value=14000;lp.Q.value=.5;out.gain.value=0;
    inn.connect(lp);lp.connect(out);out.connect(bb);out.gain.setTargetAtTime(1,ctx.currentTime,.8);
    mus={inn:inn,lp:lp,out:out};tm.seq=setInterval(seqTick,100);seqTick();
  }
  function musicOff(fast){
    clearInterval(tm.seq);if(!mus||!ctx)return;var m=mus,t=ctx.currentTime;mus=null;
    m.out.gain.cancelScheduledValues(t);m.out.gain.setTargetAtTime(0,t,fast?.05:.4);
    setTimeout(function(){try{m.out.disconnect()}catch(_){}},fast?500:3000);
  }

  /* ---------- kendali dari game ---------- */
  function start(L){
    want=L;var a=A();
    if(!ready()){return}
    live=true;a.setDrone&&a.setDrone(false);
    var th=themeFor(L);musicStart(th);ambStart(th);engineStart();
  }
  function stop(){
    want=0;live=false;musicOff();ambStop();engineStop();clearTimeout(tm.siren);tm.siren=0;
    var a=A();a&&a.setDrone&&a.setDrone(true);
  }
  function sirenLoop(){
    tm.siren=0;if(!live||!st.fire||!st.run||st.paused)return;siren();tm.siren=setTimeout(sirenLoop,1700);
  }
  function set(o){
    for(var k in o)st[k]=o[k];
    if(want&&!live)start(want);                      /* konteks audio baru terbuka: mulai sekarang */
    if(!live||!ctx)return;
    var t=ctx.currentTime;if(t-lastSet<.08)return;lastSet=t;
    engineUpdate();
    if(mus){
      mus.lp.frequency.setTargetAtTime(st.slow?650:14000,t,.15);
      mus.inn.gain.setTargetAtTime(st.paused?.15:st.duck?.3:.6,t,.2);
    }
    if(amb)amb.g.gain.setTargetAtTime(st.paused?.012:.04,t,.3);
    if(st.fire&&st.run&&!st.paused&&!tm.siren)sirenLoop();
  }
  return {whistle:whistle,hiss:hiss,clink:clink,siren:siren,fanfare:fanfare,start:start,stop:stop,set:set,musicOff:function(){musicOff()},themeFor:themeFor};
})();

/* ===================== RailMaze: data & level generator ===================== */
var DX=[0,1,0,-1], DY=[-1,0,1,0];            // arah 0=N 1=E 2=S 3=W
function B(d){return 1<<d}
function opp(d){return (d+2)&3}
function rotMask(m){return ((m<<1)&15)|(m>>3)}
function popc(m){return (m&1)+((m>>1)&1)+((m>>2)&1)+((m>>3)&1)}
var PIECES={S:5,C:3,T:11,X:15};
var PNAME={S:'Lurus',C:'Belok',T:'Wesel',X:'Persimpangan'};
var SPEEDS=[0.35,0.375,0.425,0.45,0.475,0.525,0.55,0.575,0.65,0.7];   // petak per detik
var BEST_KEY='railmaze.best';

var CARDS={
  begal:{name:'Kena Begal',good:false,desc:'Kehilangan 50% penumpang dan 1 kontainer'},
  fire:{name:'Kebakaran Gerbong',good:false,desc:'Kehilangan 1 kontainer tiap 10 langkah'},
  mech:{name:'Kerusakan Mekanis',good:false,desc:'Langsung kehilangan 1 kontainer'},
  apar:{name:'APAR Portable',good:true,desc:'Memadamkan kebakaran otomatis (1x pakai)'},
  anti:{name:'Anti-Begal',good:true,desc:'Menggagalkan Kena Begal (1x pakai)'},
  repair:{name:'Repairment Portable',good:true,desc:'Mencegah Kerusakan Mekanis (1x pakai)'},
  surge:{name:'Lonjakan Penumpang',good:true,desc:'+10 penumpang'},
  extra:{name:'Ekstra Kontainer',good:true,desc:'+1 kontainer'}
};

function cfgFor(L){
  L=Math.max(1,Math.min(10,L|0));
  var i=L-1;
  return {
    level:L, grid:L<=2?12:L<=5?15:L<=8?18:20, speed:SPEEDS[i],
    fog:L<=2?'thin':'thick',
    stations:[1,1,2,2,2,2,2,2,3,4][i],
    required:[0,0,0,0,0,0,0,0,2,3][i],
    saves:[0,0,1,1,1,2,2,2,2,2][i],
    challenges:[0,0,2,2,3,3,3,3,3,4][i],
    braid:[0,0,.04,.04,.06,.12,.12,.14,.16,.18][i],
    bad:L<6?['mech']:['mech','fire','begal']
  };
}

function mulberry(a){return function(){a|=0;a=a+0x6D2B79F5|0;var t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function shuffle(arr,r){for(var i=arr.length-1;i>0;i--){var j=Math.floor(r()*(i+1)),t=arr[i];arr[i]=arr[j];arr[j]=t}return arr}
function dirBetween(a,b,n){var dx=(b%n)-(a%n),dy=((b/n)|0)-((a/n)|0);return dx===1?1:dx===-1?3:dy===1?2:0}

/* Labirin: sel kasar di koordinat ganjil, penghubung di koordinat genap (DFS), lalu "braid" untuk jalur bercabang. */
function buildLevel(L){
  var cfg=cfgFor(L), n=cfg.grid, r=mulberry(L*7919+104729), c=Math.floor((n-1)/2);
  var wall=new Uint8Array(n*n); for(var q=0;q<n*n;q++)wall[q]=1;
  function ci(i,j){return (2*j+1)*n+(2*i+1)}
  var seen=new Uint8Array(c*c), stack=[[0,0]]; seen[0]=1; wall[ci(0,0)]=0;
  while(stack.length){
    var t=stack[stack.length-1], opts=[];
    for(var d=0;d<4;d++){var ni=t[0]+DX[d],nj=t[1]+DY[d]; if(ni>=0&&nj>=0&&ni<c&&nj<c&&!seen[nj*c+ni])opts.push(d)}
    if(!opts.length){stack.pop();continue}
    var pd=opts[Math.floor(r()*opts.length)], mi=t[0]+DX[pd], mj=t[1]+DY[pd];
    wall[(2*t[1]+1+DY[pd])*n+(2*t[0]+1+DX[pd])]=0; wall[ci(mi,mj)]=0; seen[mj*c+mi]=1; stack.push([mi,mj]);
  }
  for(var j=0;j<c;j++)for(var i=0;i<c;i++)for(var e=1;e<=2;e++){
    var ai=i+DX[e],aj=j+DY[e]; if(ai>=c||aj>=c)continue;
    var wi=(2*j+1+DY[e])*n+(2*i+1+DX[e]); if(wall[wi]&&r()<cfg.braid)wall[wi]=0;
  }
  // BFS dari start
  var start=1*n+1, dist=new Int16Array(n*n), par=new Int32Array(n*n), qu=[start];
  for(q=0;q<n*n;q++){dist[q]=-1;par[q]=-1} dist[start]=0;
  for(var h=0;h<qu.length;h++){
    var cur=qu[h],cx=cur%n,cy=(cur/n)|0;
    for(d=0;d<4;d++){var x=cx+DX[d],y=cy+DY[d]; if(x<0||y<0||x>=n||y>=n)continue; var ni2=y*n+x; if(wall[ni2]||dist[ni2]>=0)continue; dist[ni2]=dist[cur]+1;par[ni2]=cur;qu.push(ni2)}
  }
  var fin=start,fd=-1;
  for(j=0;j<c;j++)for(i=0;i<c;i++){var k=ci(i,j); if(dist[k]>fd||(dist[k]===fd&&r()<.5)){fd=dist[k];fin=k}}
  var path=[]; for(var p=fin;p>=0;p=par[p])path.push(p); path.reverse();
  var d0=dirBetween(path[0],path[1],n);
  var rail=new Uint8Array(n*n), beac=[]; for(q=0;q<n*n;q++)beac.push(null);
  function axis(dir){return (dir&1)?10:5}
  rail[path[0]]=axis(d0); rail[path[1]]=axis(d0);
  // beacon di petak penghubung lurus pada rute terpendek
  var cands=[]; for(i=3;i<path.length-2;i++){var px=path[i]%n,py=(path[i]/n)|0; if(((px&1)===0)!==((py&1)===0))cands.push(i)}
  var types=[]; for(i=0;i<cfg.stations;i++)types.push('station');
  var rest=[]; for(i=0;i<cfg.saves;i++)rest.push('save'); for(i=0;i<cfg.challenges;i++)rest.push('challenge');
  shuffle(rest,r); var maxB=Math.max(cfg.stations,Math.floor(cands.length*.75));
  types=shuffle(types.concat(rest).slice(0,maxB),r);
  var used={}, m=types.length;
  for(var b=0;b<m;b++){
    var ti=Math.round((b+.5)/m*cands.length-.5); ti=Math.max(0,Math.min(cands.length-1,ti));
    while(used[ti]&&ti<cands.length-1)ti++; while(used[ti]&&ti>0)ti--; used[ti]=1;
    var pi=path[cands[ti]], bx=pi%n;
    beac[pi]={type:types[b]}; rail[pi]=(bx&1)===0?10:5;
  }
  var nSt=0; for(i=0;i<types.length;i++)if(types[i]==='station')nSt++;
  // hitung kebutuhan rel dan susun dek
  var nS=0,nC=0;
  for(i=0;i<path.length-1;i++){
    if(rail[path[i]])continue;
    var din=dirBetween(path[i-1],path[i],n), dout=dirBetween(path[i],path[i+1],n);
    if(din===dout)nS++; else nC++;
  }
  var deck=[], cs=Math.ceil(nS*1.3)+3, cc=Math.ceil(nC*1.3)+3, ct=2+((L/3)|0);
  for(i=0;i<cs;i++)deck.push('S'); for(i=0;i<cc;i++)deck.push('C'); for(i=0;i<ct;i++)deck.push('T'); deck.push('X','X');
  shuffle(deck,r);
  var iS=deck.indexOf('S'), iC=deck.indexOf('C'); var tmp=deck[0];deck[0]=deck[iS];deck[iS]=tmp; tmp=deck[1];deck[1]=deck[iC];deck[iC]=tmp;
  var maxLeft=deck.length-(nS+nC), base=(2+nSt)*500+nSt*750;
  function r50(v){return Math.round(v/50)*50}
  var starT=[r50(base*.4), r50(base*.7+maxLeft*8), r50(base*.95+maxLeft*18)];
  return {cfg:cfg,n:n,wall:wall,rail:rail,beac:beac,path:path,start:start,fin:fin,d0:d0,deck:deck,need:nS+nC,starT:starT};
}

/* ===================== RailMaze: simulasi & aturan ===================== */
var S=null, G={tscale:1};

function newGame(L){
  var lvl=buildLevel(L), n=lvl.n, sx=lvl.start%n, sy=(lvl.start/n)|0;
  S={
    lvl:lvl,cfg:lvl.cfg,n:n,L:L,
    wall:lvl.wall,rail:Uint8Array.from(lvl.rail),sw:new Uint8Array(n*n),
    beac:lvl.beac.map(function(b,i){return b?{type:b.type,used:false,ph:(i*37)%7}:null}),
    explored:new Uint8Array(n*n),known:new Uint8Array(n*n),
    phase:'preview',t:0,pv:0,cd:5,paused:false,endT:0,reason:'',final:null,
    loco:{x:sx,y:sy,tx:sx,ty:sy,dir:lvl.d0,p:0,moving:false,checked:false,stop:0},
    trail:[{x:sx,y:sy}],
    containers:2,passengers:0,energy:100,hold:false,slowing:false,fast:false,
    fire:false,fireSteps:0,items:{apar:false,anti:false,repair:false},
    stationsVisited:0,steps:0,
    deck:lvl.deck.slice(),slots:[null,null,null],sel:0,placed:0,mine:{},visited:{},erase:false,
    rou:null,cam:{x:lvl.fin%n+.5,y:((lvl.fin/n)|0)+.5},hover:null,
    panX:0,panY:0,panHold:0,panning:false,zoomMul:1,
    flash:{}, uiDirty:true
  };
  S.visited[sy*n+sx]=1;
  refill();
  return S;
}
/* Isi slot kosong dari dek. Agar pemain tidak pernah buntu, tiga antrean selalu memuat minimal
   satu rel lurus dan satu rel belok selama dek masih punya (urutan lain tetap acak). */
function refill(){
  for(var i=0;i<3;i++)if(!S.slots[i]&&S.deck.length){
    var hasS=false,hasC=false;
    for(var j=0;j<3;j++){var o=S.slots[j];if(o){if(o.t==='S')hasS=true;else if(o.t==='C')hasC=true}}
    var want=!hasS?'S':!hasC?'C':null,k=want?S.deck.indexOf(want):-1;
    var t=S.deck.splice(k>=0?k:0,1)[0]; S.slots[i]={t:t,m:PIECES[t]};
  }
  S.uiDirty=true;
}
function deckLeft(){var c=S.deck.length;for(var i=0;i<3;i++)if(S.slots[i])c++;return c}
function liveScore(){return Math.max(0,S.containers*500+S.passengers*100+deckLeft()*50)}
function locoPos(){var L=S.loco;return {x:L.x+(L.tx-L.x)*L.p+.5,y:L.y+(L.ty-L.y)*L.p+.5}}

function exitDir(m,head,sw){
  var entry=opp(head),ex=[];
  for(var d=0;d<4;d++)if((m&B(d))&&d!==entry)ex.push(d);
  if(!ex.length)return -1;
  if(popc(m)===4)return head;
  if(ex.length===1)return ex[0];
  var order=[]; if(ex.indexOf(head)>=0)order.push(head);
  for(var k=0;k<ex.length;k++)if(ex[k]!==head)order.push(ex[k]);
  return order[sw%order.length];
}

/* ---------- input aksi ---------- */
function canAct(){return S&&!S.paused&&(S.phase==='countdown'||S.phase==='running')}
function selectSlot(i){if(S&&S.slots[i]){S.sel=i;S.erase=false;S.uiDirty=true;sfx('tick')}}
function toggleErase(v){if(!S)return;S.erase=v==null?!S.erase:!!v;S.uiDirty=true;sfx('tick')}
function toggleFast(v){
  if(!S||S.paused)return;
  if(S.phase!=='preview'&&S.phase!=='countdown'&&S.phase!=='running')return;
  S.fast=v==null?!S.fast:!!v;S.uiDirty=true;sfx('tick');
}
function rotateSlot(i){
  if(!S)return; if(i==null)i=S.sel; var s=S.slots[i]; if(!s)return;
  s.m=rotMask(s.m); S.uiDirty=true; sfx('rotate');
}
function haptic(p){try{if(navigator.vibrate)navigator.vibrate(p)}catch(_){}}
function placeAt(x,y){
  if(!canAct())return 'x';
  var n=S.n; if(x<0||y<0||x>=n||y>=n)return 'x';
  var i=y*n+x, L=S.loco;
  if(S.rail[i]&&popc(S.rail[i])===3){S.sw[i]^=1;sfx('switch');haptic(10);S.flash[i]=.35;return 'switch'}
  if(S.rail[i]||S.beac[i]||i===S.lvl.fin||(x===L.x&&y===L.y))return 'x';
  var sl=S.slots[S.sel]; if(!sl){sfx('deny');haptic(25);return 'x'}
  if(S.wall[i]){
    S.slots[S.sel]=null; S.known[i]=1; S.flash[i]=.5; refill();
    sfx('deny'); haptic(35); burst(x+.5,y+.5,'dust'); popText(x+.5,y+.5,'Dinding! Rel terbuang','#e5705d'); return 'wall';
  }
  S.rail[i]=sl.m; S.mine[i]=sl.t; S.slots[S.sel]=null; S.placed++; S.flash[i]=.3; refill();
  for(var k=0;k<3;k++){var j=(S.sel+k)%3; if(S.slots[j]){S.sel=j;break}}
  sfx('place'); haptic(10); burst(x+.5,y+.5,'spark'); return 'placed';
}
/* Batalkan rel yang dipasang pemain: kepingan kembali ke dek (sisa rel tetap terhitung di skor).
   Tidak berlaku untuk rel awal, rel yang pernah dilewati kereta, atau petak yang sedang dilewati. */
function eraseAt(x,y){
  if(!canAct())return 'x';
  var n=S.n; if(x<0||y<0||x>=n||y>=n)return 'x';
  var i=y*n+x,L=S.loco,t=S.mine[i];
  if(!t){ if(S.rail[i]){sfx('deny');haptic(25);popText(x+.5,y+.5,'Rel awal tidak bisa dibatalkan','#e5705d');return 'fixed'} return 'x' }
  if(S.visited[i]||(x===L.x&&y===L.y)||(L.moving&&x===L.tx&&y===L.ty)){sfx('deny');haptic(25);popText(x+.5,y+.5,'Sedang dilewati kereta','#e5705d');return 'busy'}
  S.rail[i]=0; S.sw[i]=0; delete S.mine[i]; S.placed--; S.flash[i]=.3;
  S.deck.unshift(t); refill();
  sfx('undo'); haptic(12); burst(x+.5,y+.5,'dust'); popText(x+.5,y+.5,'Rel dibatalkan','#f6d78a'); return 'erased';
}

/* ---------- gerak kereta ---------- */
function crash(reason,x,y){
  if(S.phase==='crash')return false;
  var p=locoPos(); S.phase='crash'; S.reason=reason; S.endT=1.25; S.slowing=false; S.fast=false;
  if(x!=null&&S.wall[y*S.n+x])S.known[y*S.n+x]=1;
  burst(p.x,p.y,'boom'); shake(.5); sfx('crash'); haptic([40,30,60]); return false;
}
function loseGame(reason){
  if(S.phase==='crash')return;
  var p=locoPos(); S.phase='crash'; S.reason=reason; S.endT=1.0; S.slowing=false; S.fast=false; burst(p.x,p.y,'boom'); shake(.35); sfx('crash'); haptic([40,30,60]);
}
function validate(){
  var L=S.loco,x=L.tx,y=L.ty,n=S.n;
  if(x<0||y<0||x>=n||y>=n||S.wall[y*n+x])return crash('wall',x,y);
  var i=y*n+x;
  if(i===S.lvl.fin){ if(S.stationsVisited<S.cfg.required)return crash('gate'); return true }
  var m=S.rail[i];
  if(!m)return crash('norail');
  if(!(m&B(opp(L.dir))))return crash('derail');
  var t=S.trail;
  for(var k=1;k<=S.containers&&k<t.length;k++){var q=t[t.length-1-k];if(q.x===x&&q.y===y)return crash('self')}
  return true;
}
function beginMove(){
  var L=S.loco; L.tx=L.x+DX[L.dir]; L.ty=L.y+DY[L.dir]; L.p=0; L.moving=true; L.checked=false;
}
function loseContainer(txt){
  S.containers--;
  var p=locoPos(); popText(p.x,p.y-.4,txt||'-1 kontainer','#e5705d'); burst(p.x,p.y,'debris'); sfx('loss'); S.uiDirty=true;
}
function arrive(){
  var L=S.loco,n=S.n; L.x=L.tx; L.y=L.ty; L.moving=false; L.p=0;
  S.trail.push({x:L.x,y:L.y}); if(S.trail.length>60)S.trail.shift();
  S.steps++; sfx('chug');
  var i=L.y*n+L.x; S.visited[i]=1;
  if(S.fire){S.fireSteps++; if(S.fireSteps>=10){S.fireSteps=0;loseContainer('Terbakar! -1 kontainer')}}
  if(S.containers<0){loseGame('minus');return}
  if(i===S.lvl.fin){winGame();return}
  var ex=exitDir(S.rail[i],L.dir,S.sw[i]);
  if(ex<0){crash('derail');return}
  L.dir=ex;
  var b=S.beac[i];
  if(b&&!b.used){
    b.used=true; var cx=L.x+.5,cy=L.y+.5;
    if(b.type==='station'){
      var add=5+Math.floor(Math.random()*6); S.containers++; S.passengers+=add; S.stationsVisited++; L.stop=1.5;
      popText(cx,cy-.5,'+1 kontainer  +'+add+' penumpang','#4aa8ff'); burst(cx,cy,'steam'); sfx('station');
      if(S.cfg.required&&S.stationsVisited===S.cfg.required)popText(cx,cy-1.1,'Gerbang finis terbuka!','#f6d78a');
    }else if(b.type==='save'){
      var had=S.fire||S.items.apar||S.items.anti||S.items.repair;
      S.fire=false;S.fireSteps=0;S.items.apar=S.items.anti=S.items.repair=false;
      popText(cx,cy-.5,had?'Semua status dihapus':'Save Point: bersih','#58d68d'); burst(cx,cy,'pulse'); sfx('save');
    }else if(b.type==='challenge')startRoulette();
    S.uiDirty=true;
  }
}
function moveLoco(dt){
  var L=S.loco;
  if(L.stop>0){L.stop-=dt;return}
  var adv=S.cfg.speed*(S.fast?2:1)*(S.slowing?.5:1)*dt, guard=0;
  while(adv>0&&S.phase==='running'&&guard++<8){
    if(!L.moving)beginMove();
    if(!L.checked&&L.p>=.5){if(!validate())return; L.checked=true}
    if(!L.checked&&L.p+adv>=.5){adv-=.5-L.p;L.p=.5;continue}
    if(L.p+adv>=1){adv-=1-L.p;L.p=1;arrive();if(L.stop>0||S.phase!=='running')return;continue}
    L.p+=adv;adv=0;
  }
}

/* ---------- kartu acak ---------- */
function startRoulette(){
  var pool=['apar','anti','repair','surge','extra'].concat(S.cfg.bad), card=pool[Math.floor(Math.random()*pool.length)];
  S.phase='roulette'; S.rou={t:0,card:card,shown:null,done:false,msg:'',tick:0}; sfx('roulette');
}
function applyCard(k){
  var it=S.items,p=locoPos();
  if(k==='begal'){
    if(it.anti){it.anti=false;return 'Anti-Begal menggagalkan perampokan!'}
    var lost=Math.floor(S.passengers*.5); S.passengers-=lost; S.containers--; return '-'+lost+' penumpang, -1 kontainer';
  }
  if(k==='fire'){ if(it.apar){it.apar=false;return 'APAR memadamkan api!'} S.fire=true;S.fireSteps=0; return 'Gerbong terbakar! -1 kontainer tiap 10 langkah'}
  if(k==='mech'){ if(it.repair){it.repair=false;return 'Repairment mencegah kerusakan!'} S.containers--; return '-1 kontainer'}
  if(k==='apar'){it.apar=true;return 'APAR siap dipakai'}
  if(k==='anti'){it.anti=true;return 'Pengawal siap berjaga'}
  if(k==='repair'){it.repair=true;return 'Alat perbaikan siap'}
  if(k==='surge'){S.passengers+=10;return '+10 penumpang'}
  if(k==='extra'){S.containers++;return '+1 kontainer'}
  return '';
}
function updateRoulette(dt){
  var r=S.rou; r.t+=dt;
  if(!r.done){
    r.tick-=dt;
    if(r.tick<=0){var ks=Object.keys(CARDS); r.shown=ks[Math.floor(Math.random()*ks.length)]; r.tick=.09+r.t*.06; sfx('tick')}
    if(r.t>=1.5){r.done=true;r.shown=r.card;r.msg=applyCard(r.card);S.uiDirty=true;sfx(CARDS[r.card].good?'good':'bad');
      if(r.card==='fire'&&S.fire)sfx('siren')}
  }else if(r.t>=2.7){
    S.phase='running'; S.rou=null;
    if(S.containers<0)loseGame('minus');
  }
}

/* ---------- menang ---------- */
function winGame(){
  S.phase='won'; S.endT=1.1; S.slowing=false; S.fast=false;
  var dl=deckLeft(), total=Math.max(0,S.containers*500)+S.passengers*100+dl*50, st=S.lvl.starT;
  var stars=total>=st[2]?3:total>=st[1]?2:1;
  S.final={cont:S.containers,pass:S.passengers,deck:dl,total:total,stars:stars,st:st};
  var p=locoPos(); burst(p.x,p.y,'confetti'); sfx('win');
}

/* ---------- loop simulasi ---------- */
function update(dt){
  if(!S||S.paused)return;
  dt*=G.tscale; S.t+=dt;
  var ph=S.phase;
  for(var k in S.flash){S.flash[k]-=dt;if(S.flash[k]<=0)delete S.flash[k]}
  if(ph==='preview'){S.pv+=dt/2.4;if(S.pv>=1)beginCountdown();return}
  if(ph==='countdown'){
    var a=Math.ceil(S.cd); S.cd-=dt; var b=Math.ceil(S.cd);
    if(b!==a&&b>0)sfx('beep');
    if(S.cd<=0){S.phase='running';sfx('go');S.uiDirty=true}
  }
  if(S.phase==='countdown'||S.phase==='running'){
    var eff=S.hold&&S.energy>0&&S.phase==='running';
    if(eff&&!S.slowing)sfx('slowOn');
    S.slowing=eff;
    S.energy=eff?Math.max(0,S.energy-20*dt):Math.min(100,S.energy+(S.hold?0:12)*dt);
    if(S.slowing){S.hb=(S.hb||0)-dt;if(S.hb<=0){S.hb=.75;sfx('heart')}}
  }
  if(S.phase==='running')moveLoco(dt);
  else if(S.phase==='roulette')updateRoulette(dt);
  else if(S.phase==='crash'){S.endT-=dt;if(S.endT<=0&&!S.ended){S.ended=true;endGame(false)}}
  else if(S.phase==='won'){S.endT-=dt;if(S.endT<=0&&!S.ended){S.ended=true;endGame(true)}}
}
function beginCountdown(){S.phase='countdown';S.pv=1;S.cd=5;S.uiDirty=true}
function skipPreview(){if(S&&S.phase==='preview')beginCountdown()}

/* ===================== RailMaze: audio, partikel, render ===================== */
var AU=window.RailMaze.audio;
function seq(l){l.forEach(function(n){setTimeout(function(){try{AU.env(n[0],n[1],n[2],n[3],n[4])}catch(e){}},n[5]||0)})}
function sfx(n){
  try{
    switch(n){
      case 'tick':AU.tick();break;
      case 'rotate':AU.env('triangle',900,700,.05,.1);break;
      case 'place':GA.clink(.085);AU.noise(.05,.16,3200,2);break;
      case 'undo':GA.clink(.045);AU.env('triangle',760,420,.12,.1);AU.noise(.05,.1,1400,2);break;
      case 'switch':seq([['square',520,380,.06,.1,0],['square',380,560,.07,.1,60]]);break;
      case 'deny':AU.env('square',210,110,.18,.1);break;
      case 'beep':AU.env('sine',660,660,.14,.16);break;
      case 'go':GA.whistle(.8,.2,1.12);AU.env('sine',990,990,.3,.1);break;
      case 'chug':AU.noise(.035,.07,2300,3);AU.env('square',190,120,.035,.025);break;   /* sambungan rel */
      case 'station':GA.whistle(1.3,.22,1);GA.hiss(1.1,.12);break;
      case 'save':seq([['sine',660,660,.18,.12,0],['sine',880,880,.18,.12,90],['sine',1320,1320,.3,.12,180]]);break;
      case 'siren':seq([['sawtooth',620,620,.2,.07,0],['sawtooth',820,820,.2,.07,220],['sawtooth',620,620,.2,.07,440],['sawtooth',820,820,.2,.07,660]]);break;
      case 'roulette':AU.env('triangle',300,600,.3,.1);break;
      case 'good':seq([['triangle',523,523,.2,.14,0],['triangle',659,659,.2,.14,100],['triangle',784,784,.35,.14,200]]);break;
      case 'bad':seq([['sawtooth',300,300,.22,.1,0],['sawtooth',225,225,.4,.1,150]]);break;
      case 'crash':GA.musicOff();AU.noise(.7,.5,220,.5);AU.env('sawtooth',190,38,.65,.22);GA.hiss(1.2,.14);break;
      case 'loss':AU.env('square',300,90,.25,.1);AU.noise(.25,.2,500,1);break;
      case 'win':GA.musicOff();GA.fanfare();break;
      case 'heart':AU.env('sine',58,40,.14,.32);setTimeout(function(){AU.env('sine',52,38,.16,.26)},170);break;
      case 'slowOn':AU.env('sine',320,110,.35,.14);break;
    }
  }catch(e){}
}

var cv=null,g=null,dpr=1,CW=0,CH=0,P=[],TX=[],fogPat=null,fogOff=0;
function shake(a){if(S)S.shake=Math.max(S.shake||0,a)}
function popText(x,y,t,c){TX.push({x:x,y:y,t:t,c:c,l:2.4})}
function burst(x,y,k){
  var i,a,s;
  function add(o){o.l=o.m;P.push(o)}
  if(k==='spark')for(i=0;i<12;i++){a=Math.random()*6.28;s=1+Math.random()*2.2;add({x:x,y:y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,m:.35+Math.random()*.3,r:.035,c:'255,190,90',add:1,g:3})}
  else if(k==='dust')for(i=0;i<10;i++){a=Math.random()*6.28;s=.4+Math.random()*.9;add({x:x,y:y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,m:.7,r:.1,c:'150,155,170',gr:.25,al:.5})}
  else if(k==='boom'){
    for(i=0;i<34;i++){a=Math.random()*6.28;s=.8+Math.random()*3;add({x:x,y:y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,m:.6+Math.random()*.7,r:.08+Math.random()*.1,c:Math.random()<.6?'255,140,50':'230,70,50',add:1,gr:.2})}
    for(i=0;i<14;i++){a=Math.random()*6.28;s=.4+Math.random()*1.2;add({x:x,y:y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,m:1.4,r:.16,c:'70,72,82',gr:.5,al:.6})}
  }
  else if(k==='debris')for(i=0;i<9;i++){a=Math.random()*6.28;s=1+Math.random()*1.8;add({x:x,y:y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-1,m:.9,r:.06,c:'170,90,50',g:4,sq:1})}
  else if(k==='steam')for(i=0;i<14;i++){add({x:x+(Math.random()-.5)*.5,y:y+(Math.random()-.5)*.3,vx:(Math.random()-.5)*.5,vy:-.3-Math.random()*.5,m:1.4,r:.12,c:'225,230,240',gr:.35,al:.5})}
  else if(k==='pulse')add({x:x,y:y,vx:0,vy:0,m:.9,r:.2,c:'88,214,141',ring:1,gr:2.4});
  else if(k==='confetti')for(i=0;i<46;i++){a=-Math.PI/2+(Math.random()-.5)*2.6;s=2+Math.random()*3.4;add({x:x,y:y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,m:1.7+Math.random(),r:.05,c:['246,215,138','74,168,255','88,214,141','229,112,93','167,139,250'][i%5],g:4,sq:1})}
}
function stepParticles(dt){
  for(var i=P.length-1;i>=0;i--){
    var q=P[i]; q.l-=dt; if(q.l<=0){P.splice(i,1);continue}
    q.x+=q.vx*dt;q.y+=q.vy*dt; if(q.g)q.vy+=q.g*dt; if(q.gr)q.r+=q.gr*dt; if(!q.g){q.vx*=1-1.2*dt;q.vy*=1-1.2*dt}
  }
  for(i=TX.length-1;i>=0;i--){TX[i].l-=dt;TX[i].y-=.28*dt;if(TX[i].l<=0)TX.splice(i,1)}
}
var smokeT=0,fireT=0;
function ambient(dt){
  if(!S||S.phase==='crash'||S.phase==='won'&&0)return;
  var p=locoPos(),L=S.loco;
  smokeT-=dt; if(smokeT<=0){smokeT=S.phase==='running'&&!L.stop?.16:.34;
    P.push({x:p.x+DX[L.dir]*.18,y:p.y+DY[L.dir]*.18-.1,vx:.12+(Math.random()-.5)*.1,vy:-.34,m:1.7,l:1.7,r:.07,c:'190,196,210',gr:.22,al:.32})}
  if(S.fire){fireT-=dt;if(fireT<=0){fireT=.05;var k=Math.floor(Math.random()*Math.max(1,S.containers)),q=carPos(k+1);
    P.push({x:q.x+(Math.random()-.5)*.4,y:q.y+(Math.random()-.5)*.4,vx:(Math.random()-.5)*.2,vy:-.7-Math.random()*.5,m:.55,l:.55,r:.09,c:Math.random()<.5?'255,150,40':'255,90,30',add:1,gr:-.12})}}
}

/* ---------- jalur kereta (polyline) ---------- */
var TRK=[];
function buildTrack(){
  var L=S.loco,hp=locoPos(); TRK=[{x:hp.x,y:hp.y}];
  for(var i=S.trail.length-1;i>=0;i--){var t=S.trail[i],x=t.x+.5,y=t.y+.5,l=TRK[TRK.length-1]; if(Math.abs(l.x-x)+Math.abs(l.y-y)>1e-4)TRK.push({x:x,y:y})}
  var a=TRK[TRK.length-1],b=TRK.length>1?TRK[TRK.length-2]:null,dx,dy;
  if(b){dx=a.x-b.x;dy=a.y-b.y;var m=Math.hypot(dx,dy)||1;dx/=m;dy/=m}else{dx=-DX[L.dir];dy=-DY[L.dir]}
  TRK.push({x:a.x+dx*9,y:a.y+dy*9});
}
function trackAt(s){
  if(s<0)s=0;
  for(var i=0;i<TRK.length-1;i++){
    var a=TRK[i],b=TRK[i+1],d=Math.hypot(b.x-a.x,b.y-a.y);
    if(s<=d||i===TRK.length-2){var f=d?Math.min(1,s/d):0;return {x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f}}
    s-=d;
  }
  return TRK[0];
}
function carPos(k){var s=k*.98,p=trackAt(s),f=trackAt(s-.18),b=trackAt(s+.18);p.a=Math.atan2(f.y-b.y,f.x-b.x);return p}

/* ---------- gambar rel & kartu ---------- */
function railPath(c,m,x,y){
  var cx=x+.5,cy=y+.5,pt=[[x+.5,y],[x+1,y+.5],[x+.5,y+1],[x,y+.5]],ar=[];
  for(var d=0;d<4;d++)if(m&B(d))ar.push(d);
  c.beginPath();
  if(ar.length===2){var a=ar[0],b=ar[1];c.moveTo(pt[a][0],pt[a][1]);if(b-a===2)c.lineTo(pt[b][0],pt[b][1]);else c.quadraticCurveTo(cx,cy,pt[b][0],pt[b][1])}
  else for(var k=0;k<ar.length;k++){c.moveTo(pt[ar[k]][0],pt[ar[k]][1]);c.lineTo(cx,cy)}
}
function drawRail(c,m,x,y,al){
  if(!m)return;
  c.save();c.globalAlpha=al;c.lineCap='butt';c.lineJoin='round';
  railPath(c,m,x,y);
  c.strokeStyle='#6b5036';c.lineWidth=.52;c.setLineDash([.1,.15]);c.stroke();
  c.setLineDash([]);c.strokeStyle='#b4bdd2';c.lineWidth=.34;c.stroke();
  c.strokeStyle='#2c2219';c.lineWidth=.2;c.stroke();
  if(popc(m)>2){c.fillStyle='#8a6a2e';c.beginPath();c.arc(x+.5,y+.5,.14,0,6.283);c.fill()}
  c.restore();
}
function rr(c,x,y,w,h,r){if(c.roundRect){c.beginPath();c.roundRect(x,y,w,h,r)}else{c.beginPath();c.rect(x,y,w,h)}}
function txt(c,s,x,y,size,col,al){
  c.save();c.translate(x,y);c.scale(.01,.01);c.font='700 '+(size*100)+'px Cinzel,Georgia,serif';c.textAlign='center';c.textBaseline='middle';
  if(al!=null)c.globalAlpha=al;c.fillStyle=col;c.fillText(s,0,0);c.restore();
}
var CCOL=['#a4472b','#2d7f86','#b8892c','#4a5f9a','#7b4a8c'];
function drawCar(k){
  var p=carPos(k);g.save();g.translate(p.x,p.y);g.rotate(p.a);
  g.fillStyle='#161a24';rr(g,-.44,-.27,.88,.54,.05);g.fill();
  g.fillStyle=CCOL[(k-1)%5];rr(g,-.36,-.21,.72,.42,.04);g.fill();
  g.strokeStyle='rgba(0,0,0,.35)';g.lineWidth=.025;g.beginPath();for(var i=-.24;i<=.25;i+=.12){g.moveTo(i,-.2);g.lineTo(i,.2)}g.stroke();
  g.fillStyle='rgba(255,255,255,.16)';g.fillRect(-.36,-.21,.72,.07);
  g.fillStyle='#0c0f16';g.fillRect(.4,-.03,.12,.06);
  if(S.fire){g.globalCompositeOperation='lighter';g.fillStyle='rgba(255,120,40,'+(.22+.12*Math.sin(S.t*14+k))+')';g.fillRect(-.4,-.25,.8,.5)}
  g.restore();
}
function drawLoco(){
  var p=carPos(0),L=S.loco;
  var a=p.a; if(!L.moving&&S.trail.length<2)a=L.dir*Math.PI/2-Math.PI/2;
  g.save();g.translate(p.x,p.y);g.rotate(a);
  g.fillStyle='#0f121a';rr(g,-.46,-.27,.92,.54,.06);g.fill();
  g.fillStyle='#2f3544';rr(g,-.44,-.24,.34,.48,.05);g.fill();
  g.fillStyle='#454c60';g.fillRect(-.42,-.22,.3,.07);
  g.fillStyle='#232834';rr(g,-.08,-.19,.52,.38,.14);g.fill();
  g.strokeStyle='#c9953a';g.lineWidth=.03;g.beginPath();g.moveTo(.02,-.19);g.lineTo(.02,.19);g.moveTo(.24,-.18);g.lineTo(.24,.18);g.stroke();
  g.fillStyle='#14171f';g.beginPath();g.arc(.3,0,.07,0,6.283);g.fill();g.strokeStyle='#c9953a';g.lineWidth=.025;g.stroke();
  g.fillStyle='#d8a447';g.beginPath();g.arc(.1,0,.055,0,6.283);g.fill();
  g.fillStyle='#ffe7a8';g.beginPath();g.arc(.43,0,.045,0,6.283);g.fill();
  g.restore();
  var f=Math.cos(a),h=Math.sin(a);
  g.save();g.globalCompositeOperation='lighter';
  var gr=g.createRadialGradient(p.x+f*1.3,p.y+h*1.3,.05,p.x+f*1.3,p.y+h*1.3,1.7);
  gr.addColorStop(0,'rgba(255,214,140,.30)');gr.addColorStop(1,'rgba(255,170,70,0)');
  g.fillStyle=gr;g.beginPath();g.arc(p.x+f*1.3,p.y+h*1.3,1.7,0,6.283);g.fill();g.restore();
}
var BCOL={station:'74,168,255',save:'88,214,141',challenge:'242,201,76',finish:'255,236,190'};
function drawBeacon(b,x,y,ts,al){
  var type=b.type; if(type==='challenge'&&((x+y)&1))var rgb='167,139,250'; else rgb=BCOL[type];
  var cx=x+.5,cy=y+.5,pul=.75+.25*Math.sin(ts*2.4+b.ph);
  var a=b.used?.28:1;
  g.save();g.globalCompositeOperation='lighter';
  var gr=g.createRadialGradient(cx,cy,.05,cx,cy,1.7);gr.addColorStop(0,'rgba('+rgb+','+(.55*pul*a)+')');gr.addColorStop(1,'rgba('+rgb+',0)');
  g.fillStyle=gr;g.beginPath();g.arc(cx,cy,1.7,0,6.283);g.fill();g.restore();
  g.save();g.globalAlpha=Math.max(a,.45);
  g.fillStyle='rgba(8,11,20,.9)';g.beginPath();g.arc(cx,cy,.27,0,6.283);g.fill();
  g.strokeStyle='rgb('+rgb+')';g.lineWidth=.05;g.stroke();g.fillStyle='rgb('+rgb+')';
  if(type==='station'){g.beginPath();g.moveTo(cx-.12,cy+.09);g.lineTo(cx-.12,cy-.02);g.lineTo(cx,cy-.13);g.lineTo(cx+.12,cy-.02);g.lineTo(cx+.12,cy+.09);g.closePath();g.fill()}
  else if(type==='save'){g.fillRect(cx-.04,cy-.13,.08,.26);g.fillRect(cx-.13,cy-.04,.26,.08)}
  else txt(g,'?',cx,cy+.01,.3,'rgb('+rgb+')');
  g.restore();
}
function drawFinish(x,y,ts){
  var open=S.stationsVisited>=S.cfg.required,cx=x+.5,cy=y+.5;
  g.save();g.globalCompositeOperation='lighter';
  var gr=g.createRadialGradient(cx,cy,.1,cx,cy,2.3),pul=.8+.2*Math.sin(ts*2);
  gr.addColorStop(0,open?'rgba(255,236,190,'+(.6*pul)+')':'rgba(229,112,93,'+(.45*pul)+')');gr.addColorStop(1,'rgba(255,200,120,0)');
  g.fillStyle=gr;g.beginPath();g.arc(cx,cy,2.3,0,6.283);g.fill();g.restore();
  g.fillStyle='#1a1f30';g.fillRect(x+.04,y+.04,.92,.92);
  for(var j=0;j<6;j++)for(var i=0;i<6;i++){g.fillStyle=((i+j)&1)?'#f1ead8':'#141824';g.fillRect(x+.1+i*.13,y+.1+j*.13,.13,.13)}
  g.strokeStyle='#d8a447';g.lineWidth=.06;g.strokeRect(x+.07,y+.07,.86,.86);
  if(!open){g.strokeStyle='rgba(229,112,93,.95)';g.lineWidth=.07;g.beginPath();for(var k=.25;k<1;k+=.25){g.moveTo(x+k,y+.08);g.lineTo(x+k,y+.92)}g.stroke()}
}

function resize(){
  if(!cv)return; var r=cv.getBoundingClientRect();dpr=Math.min(window.devicePixelRatio||1,2);
  CW=Math.max(1,r.width);CH=Math.max(1,r.height);cv.width=Math.round(CW*dpr);cv.height=Math.round(CH*dpr);
}
function zoomOf(){return Math.max(38,Math.min(84,Math.min(CW,CH)/8.5))}
function hash(x,y){var h=(x*374761393+y*668265263)^(x*y*1274126177);h=(h^(h>>>13))*1274126177;return ((h^(h>>>16))>>>0)%1000/1000}
function makeFog(){
  var c=document.createElement('canvas');c.width=c.height=256;var q=c.getContext('2d');
  for(var i=0;i<26;i++){var x=Math.random()*256,y=Math.random()*256,r=34+Math.random()*50;
    for(var ox=-256;ox<=256;ox+=256)for(var oy=-256;oy<=256;oy+=256){var gr=q.createRadialGradient(x+ox,y+oy,0,x+ox,y+oy,r);gr.addColorStop(0,'rgba(190,200,225,.10)');gr.addColorStop(1,'rgba(190,200,225,0)');q.fillStyle=gr;q.fillRect(0,0,256,256)}}
  return g.createPattern(c,'repeat');
}

function render(dt){
  if(!S||!g)return;
  var z=Math.max(28,Math.min(110,zoomOf()*(S.zoomMul||1))),n=S.n,L=S.loco,hp=locoPos(),vx=Math.floor(hp.x),vy=Math.floor(hp.y);
  /* kamera */
  var fx=S.lvl.fin%n+.5,fy=((S.lvl.fin/n)|0)+.5,tx,ty;
  if(S.phase==='preview'){var e=S.pv*S.pv*(3-2*S.pv);tx=fx+(hp.x-fx)*e;ty=fy+(hp.y-fy)*e;S.cam.x=tx;S.cam.y=ty}
  else{
    if(S.panHold>0){
      if(!S.panning)S.panHold=Math.max(0,S.panHold-dt);
    }else if(S.panX||S.panY){
      var pk=Math.min(1,dt*4);
      S.panX*=(1-pk); S.panY*=(1-pk);
      if(Math.abs(S.panX)<.01)S.panX=0;
      if(Math.abs(S.panY)<.01)S.panY=0;
    }
    tx=hp.x+(S.panX||0); ty=hp.y+(S.panY||0);
    var k=S.panning?1:Math.min(1,dt*5);
    S.cam.x+=(tx-S.cam.x)*k; S.cam.y+=(ty-S.cam.y)*k;
  }
  var hw=CW/2/z,hh=CH/2/z,cx=S.cam.x,cy=S.cam.y;
  cx=hw*2>=n+2?n/2:Math.max(hw-1,Math.min(n-hw+1,cx)); cy=hh*2>=n+2?n/2:Math.max(hh-1,Math.min(n-hh+1,cy));
  S.view={x:cx,y:cy,z:z};
  var sh=S.shake||0; if(sh>0){S.shake=Math.max(0,sh-dt*1.2)}
  var ox=(Math.random()-.5)*sh*14,oy=(Math.random()-.5)*sh*14;
  if(S.phase!=='preview'&&!S.paused){for(var a=-1;a<=1;a++)for(var b=-1;b<=1;b++){var qx=vx+a,qy=vy+b;if(qx>=0&&qy>=0&&qx<n&&qy<n)S.explored[qy*n+qx]=1}}
  g.setTransform(dpr,0,0,dpr,0,0);g.fillStyle='#070a12';g.fillRect(0,0,CW,CH);
  g.save();g.translate(CW/2-cx*z+ox,CH/2-cy*z+oy);g.scale(z,z);
  var x0=Math.max(0,Math.floor(cx-hw)-1),x1=Math.min(n-1,Math.ceil(cx+hw)+1),y0=Math.max(0,Math.floor(cy-hh)-1),y1=Math.min(n-1,Math.ceil(cy+hh)+1);
  var thin=S.cfg.fog==='thin',ts=S.t;
  /* dasar & kabut */
  for(var y=y0;y<=y1;y++)for(var x=x0;x<=x1;x++){
    var i=y*n+x,vis=Math.abs(x-vx)<=1&&Math.abs(y-vy)<=1,ex=S.explored[i]||S.known[i]||S.phase==='preview'&&0;
    if(!vis&&!ex&&!thin){g.fillStyle='#0a0e19';g.fillRect(x,y,1.02,1.02);continue}
    if(S.wall[i]){
      g.fillStyle='#262c42';g.fillRect(x,y,1.02,1.02);g.fillStyle='#3b4363';g.fillRect(x,y,1.02,.1);g.fillStyle='#181c2d';g.fillRect(x,y+.9,1.02,.12);
      g.strokeStyle='rgba(0,0,0,.35)';g.lineWidth=.03;g.beginPath();g.moveTo(x,y+.5);g.lineTo(x+1,y+.5);var o=((x+y)&1)?.25:.75;g.moveTo(x+o,y+.1);g.lineTo(x+o,y+.5);g.moveTo(x+1-o,y+.5);g.lineTo(x+1-o,y+.9);g.stroke();
    }else{var s=Math.floor(hash(x,y)*7);g.fillStyle='rgb('+(24+s)+','+(30+s)+','+(45+s)+')';g.fillRect(x,y,1.02,1.02);g.strokeStyle='rgba(255,255,255,.035)';g.lineWidth=.02;g.strokeRect(x,y,1,1)}
    if(!vis){g.fillStyle='rgba(6,8,16,'+(ex?(thin?.35:.58):.55)+')';g.fillRect(x,y,1.02,1.02)}
    var fl=S.flash[i];if(fl){g.fillStyle=S.wall[i]?'rgba(229,112,93,'+fl+')':'rgba(246,215,138,'+fl*.6+')';g.fillRect(x,y,1,1)}
  }
  /* rel, beacon */
  for(y=y0;y<=y1;y++)for(x=x0;x<=x1;x++){
    i=y*n+x;var m=S.rail[i];
    if(m){vis=Math.abs(x-vx)<=1&&Math.abs(y-vy)<=1;drawRail(g,m,x,y,vis?1:.85);
      if(popc(m)===3)drawSwitch(m,x,y,i);
      if(S.erase&&S.mine[i]&&!S.visited[i]){g.fillStyle='rgba(229,112,93,'+(.16+.08*Math.sin(S.t*6)).toFixed(3)+')';g.fillRect(x,y,1,1)}}
  }
  /* ghost */
  if(S.erase&&S.hover&&canAct()){
    var ex=S.hover.x,ey=S.hover.y;
    if(ex>=0&&ey>=0&&ex<n&&ey<n){var ei=ey*n+ex,ok=S.mine[ei]&&!S.visited[ei];
      g.strokeStyle=ok?'rgba(229,112,93,.95)':'rgba(180,185,200,.35)';g.lineWidth=.06;g.strokeRect(ex+.04,ey+.04,.92,.92);
      if(ok){g.beginPath();g.moveTo(ex+.3,ey+.3);g.lineTo(ex+.7,ey+.7);g.moveTo(ex+.7,ey+.3);g.lineTo(ex+.3,ey+.7);g.stroke()}}
  }else if(S.hover&&canAct()&&S.slots[S.sel]){var hx=S.hover.x,hy=S.hover.y;
    if(hx>=0&&hy>=0&&hx<n&&hy<n){var hi=hy*n+hx;if(!S.rail[hi]&&!S.beac[hi]&&hi!==S.lvl.fin){drawRail(g,S.slots[S.sel].m,hx,hy,.5);g.strokeStyle='rgba(246,215,138,.6)';g.lineWidth=.04;g.strokeRect(hx+.03,hy+.03,.94,.94)}}}
  /* kereta */
  buildTrack();
  for(var c=Math.max(0,S.containers);c>=1;c--)drawCar(c);
  drawLoco();
  /* partikel */
  for(var q=0;q<P.length;q++){
    var pt=P[q],f=Math.max(0,pt.l/pt.m),al=(pt.al!=null?pt.al:1)*f;
    g.save();if(pt.add)g.globalCompositeOperation='lighter';
    if(pt.ring){g.strokeStyle='rgba('+pt.c+','+al+')';g.lineWidth=.06;g.beginPath();g.arc(pt.x,pt.y,pt.r,0,6.283);g.stroke()}
    else{g.fillStyle='rgba('+pt.c+','+al+')';if(pt.sq)g.fillRect(pt.x-pt.r,pt.y-pt.r,pt.r*2,pt.r*2);else{g.beginPath();g.arc(pt.x,pt.y,Math.max(.01,pt.r),0,6.283);g.fill()}}
    g.restore();
  }
  for(q=0;q<TX.length;q++){var t=TX[q];txt(g,t.t,t.x,t.y,.2,t.c,Math.min(1,t.l*1.2))}
  g.restore();
  /* cahaya & kabut layar */
  var sxp=CW/2+(hp.x-cx)*z+ox,syp=CH/2+(hp.y-cy)*z+oy;
  if(S.phase==='preview'){sxp=CW/2;syp=CH/2}
  var R=Math.max(CW,CH)*.75,vg=g.createRadialGradient(sxp,syp,z*1.2,sxp,syp,R);
  vg.addColorStop(0,'rgba(4,6,12,0)');vg.addColorStop(1,'rgba(4,6,12,'+(thin?.5:.7)+')');g.fillStyle=vg;g.fillRect(0,0,CW,CH);
  if(S.phase!=='preview'){g.save();g.globalCompositeOperation='lighter';var lg=g.createRadialGradient(sxp,syp,0,sxp,syp,z*2.6);lg.addColorStop(0,'rgba(255,176,80,.2)');lg.addColorStop(1,'rgba(255,176,80,0)');g.fillStyle=lg;g.fillRect(sxp-z*3,syp-z*3,z*6,z*6);g.restore()}
  if(!fogPat)fogPat=makeFog();
  if(fogPat){fogOff+=dt*9;g.save();g.globalAlpha=thin?.5:.9;g.translate(fogOff,fogOff*.35);g.fillStyle=fogPat;g.fillRect(-fogOff,-fogOff*.35,CW,CH);g.restore()}
  /* beacon & garis finis digambar setelah kabut agar tetap terlihat menembus kabut */
  g.save();g.translate(CW/2-cx*z+ox,CH/2-cy*z+oy);g.scale(z,z);
  for(y=y0;y<=y1;y++)for(x=x0;x<=x1;x++){i=y*n+x;if(S.beac[i])drawBeacon(S.beac[i],x,y,ts,1);else if(i===S.lvl.fin)drawFinish(x,y,ts)}
  g.restore();
  if(S.phase==='won'||S.phase==='crash'){g.fillStyle='rgba(4,6,12,'+Math.min(.45,(1.2-Math.max(0,S.endT))*.4)+')';g.fillRect(0,0,CW,CH)}
}
function drawSwitch(m,x,y,i){
  var L=S.loco,head,approach=false;
  if(L.moving&&L.ty*S.n+L.tx===i){head=L.dir;approach=true}
  else{var h=-1;for(var d=0;d<4;d++)if((m&B(d))&&(m&B(opp(d)))){h=opp(d);break}head=h<0?0:h}
  var ex=exitDir(m,head,S.sw[i]);if(ex<0)return;
  var px=x+.5+DX[ex]*.3,py=y+.5+DY[ex]*.3;
  g.save();g.fillStyle=approach?'#f6d78a':'#d8a447';g.shadowColor='#f6d78a';g.shadowBlur=.25;
  g.beginPath();g.arc(px,py,.09,0,6.283);g.fill();g.restore();
}

/* ===================== RailMaze: input, HUD, layar hasil, loop ===================== */
var gameEl,H={},lastHud={},ended=false,curLevel=1,raf=0,lastT=0,goT=0,clearTouch=function(){};
function $g(id){return document.getElementById(id)}
function ldj(k,d){try{var v=JSON.parse(localStorage.getItem(k));return v&&typeof v==='object'?v:d}catch(e){return d}}
function svj(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
function fmt(v){return (v|0).toLocaleString('id-ID')}

var isTouch=!!(window.matchMedia&&matchMedia('(pointer: coarse)').matches);
var REASONS={
  wall:['Kereta menabrak dinding labirin.','Dinding tersembunyi di balik kabut. Setelah menabrak, dinding itu tampil di peta.'],
  norail:['Kereta melaju ke petak tanpa rel.',isTouch?'Pasang rel di depan lokomotif sebelum kereta tiba. Tahan tombol Slow untuk memperlambat.':'Pasang rel di depan lokomotif sebelum kereta tiba. Tahan Spasi untuk memperlambat.'],
  derail:['Rel tidak tersambung dengan arah kereta.','Putar rel sebelum dipasang agar ujungnya bertemu dengan rel sebelumnya.'],
  self:['Lokomotif menabrak rangkaian kontainernya sendiri.','Hindari jalur yang berputar kembali memotong rangkaian gerbong.'],
  minus:['Jumlah kontainer di bawah 0.','Hindari Challenge Area bila kontainer tinggal sedikit, dan singgahi stasiun untuk menambah kontainer.'],
  gate:['Garis finis masih tertutup.','Singgahi stasiun yang dibutuhkan lebih dulu. Hitungannya ada di bawah judul level.']
};
var TIPS={
  1:{countdown:isTouch?'Ketuk petak kosong di depan lokomotif untuk memasang rel. Ketuk rel di dek atau tombol putar untuk memutar.':'Klik petak kosong di depan lokomotif untuk memasang rel. Klik kanan atau tombol R memutar rel.',running:isTouch?'Pasang rel sebelum kereta tiba. Tahan tombol Slow untuk memperlambat, atau geser 1 jari untuk mengintip jalur.':'Pasang rel sebelum kereta tiba. Tahan Spasi atau tombol Slow untuk memperlambat kereta.'},
  2:{countdown:'Singgahi stasiun biru untuk menambah penumpang dan 1 kontainer.',running:isTouch?'Salah pasang rel? Ketuk tombol hapus, lalu ketuk rel yang baru dipasang untuk membatalkannya.':'Salah pasang rel? Tekan X atau tombol hapus, lalu klik rel yang baru dipasang untuk membatalkannya.'},
  3:{countdown:'Tanda tanya mengundi Random Card. Lampu hijau membersihkan semua status.',running:'Kabut hanya membuka area 3×3 di sekitar lokomotif. Ikuti cahaya beacon.'},
  6:{countdown:'Kartu Kebakaran dan Kena Begal mulai muncul. Save Point menghapus api.',running:''},
  9:{countdown:'Garis finis baru terbuka setelah singgah di beberapa stasiun.',running:''}
};

/* ---------- gambar kepingan rel (SVG) ---------- */
function pieceSVG(m){
  var pt=[[50,0],[100,50],[50,100],[0,50]],ar=[],d='';
  for(var i=0;i<4;i++)if(m&B(i))ar.push(i);
  if(ar.length===2){var a=ar[0],b=ar[1];d='M'+pt[a][0]+' '+pt[a][1]+(b-a===2?'L'+pt[b][0]+' '+pt[b][1]:'Q50 50 '+pt[b][0]+' '+pt[b][1])}
  else ar.forEach(function(k){d+='M'+pt[k][0]+' '+pt[k][1]+'L50 50'});
  return '<svg viewBox="-4 -4 108 108" aria-hidden="true"><rect x="0" y="0" width="100" height="100" rx="6" fill="#171d31"/><path d="'+d+'" fill="none" stroke="#6b5036" stroke-width="30" stroke-dasharray="8 11"/><path d="'+d+'" fill="none" stroke="#b4bdd2" stroke-width="19"/><path d="'+d+'" fill="none" stroke="#2c2219" stroke-width="10"/>'+(ar.length>2?'<circle cx="50" cy="50" r="7" fill="#d8a447"/>':'')+'</svg>';
}
var ICON_FIRE='<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.2 2-4.2.2 1.2.8 2 1.6 2.4C10.2 7 10.6 4.4 12 2z"/></svg>';
var ICON_SHIELD='<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l8 3v6c0 5-3.4 9-8 11-4.6-2-8-6-8-11V5z"/></svg>';

/* ---------- HUD ---------- */
function setT(el,k,v){if(lastHud[k]!==v){lastHud[k]=v;el.textContent=v}}
function buildSlots(){
  var h='';
  for(var i=0;i<3;i++){
    var s=S.slots[i];
    if(s)h+='<button class="slot" data-i="'+i+'" aria-pressed="'+(S.sel===i)+'" aria-label="Rel '+PNAME[s.t]+', tombol '+(i+1)+'"><span class="k">'+(i+1)+'</span>'+pieceSVG(s.m)+'</button>';
    else h+='<div class="slot empty" aria-hidden="true"></div>';
  }
  H.slots.innerHTML=h;
}
function updateHUD(force){
  if(!S)return;
  var phase=S.phase;
  setT(H.cont,'c',S.containers); H.cont.classList.toggle('low',S.containers<=0);
  setT(H.pass,'p',S.passengers);
  setT(H.score,'s',fmt(liveScore()));
  setT(H.left,'l',deckLeft());
  var cfg=S.cfg;
  setT(H.lvl,'lv','Level '+S.L+' · '+cfg.grid+'×'+cfg.grid);
  var req=cfg.required?('Stasiun '+Math.min(S.stationsVisited,cfg.required)+'/'+cfg.required+(S.stationsVisited>=cfg.required?' · Gerbang terbuka':' · Gerbang tertutup')):'Stasiun '+S.stationsVisited;
  setT(H.req,'rq',req);
  /* status tengah atas */
  var key=(phase==='preview'?'pv':phase==='countdown'?'cd'+Math.ceil(S.cd):'st'+(S.fire?'F':'')+(S.items.apar?'A':'')+(S.items.anti?'N':'')+(S.items.repair?'R':''))+(S.erase?'E':'');
  if(lastHud.stKey!==key){
    lastHud.stKey=key; var h='';
    if(phase==='preview')h='<span class="big">Pratinjau jalur · ketuk untuk mulai</span>';
    else if(phase==='countdown')h='<span class="big">Berangkat dalam '+Math.ceil(S.cd)+' detik</span>';
    else{
      if(S.fire)h+='<span class="chip fire" title="Kebakaran: -1 kontainer tiap 10 langkah">'+ICON_FIRE+'<span>'+'Api'+'</span></span>';
      if(S.items.apar)h+='<span class="chip shield" title="APAR Portable">'+ICON_SHIELD+'<span>APAR</span></span>';
      if(S.items.anti)h+='<span class="chip shield" title="Anti-Begal">'+ICON_SHIELD+'<span>Anti-Begal</span></span>';
      if(S.items.repair)h+='<span class="chip shield" title="Repairment Portable">'+ICON_SHIELD+'<span>Repair</span></span>';
    }
    if(S.erase&&phase!=='preview')h+='<span class="chip erase">'+(isTouch?'Mode hapus · ketuk rel yang dipasang':'Mode hapus · klik rel yang dipasang')+'</span>';
    H.status.innerHTML=h;
  }
  if(lastHud.er!==!!S.erase){
    lastHud.er=!!S.erase; H.erase.classList.toggle('on',lastHud.er); H.erase.setAttribute('aria-pressed',String(lastHud.er));
    cv.style.cursor=lastHud.er?'not-allowed':'crosshair';
  }
  if(lastHud.fa!==!!S.fast){
    lastHud.fa=!!S.fast; H.fast.classList.toggle('on',lastHud.fa); H.fast.setAttribute('aria-pressed',String(lastHud.fa));
    H.fast.textContent=lastHud.fa?'2×':'1×';
  }
  /* hitung mundur besar */
  var cdKey=phase==='countdown'?String(Math.ceil(S.cd)):'';
  if(lastHud.cdKey!==cdKey){
    var prev=lastHud.cdKey; lastHud.cdKey=cdKey;
    if(cdKey){H.cd.hidden=false;H.cd.className='cdbig';H.cd.textContent=cdKey;void H.cd.offsetWidth;H.cd.style.animation='none';void H.cd.offsetWidth;H.cd.style.animation=''}
    else if(prev&&phase==='running'){H.cd.hidden=false;H.cd.className='cdbig go';H.cd.textContent='Jalan!';goT=700;H.cd.style.animation='none';void H.cd.offsetWidth;H.cd.style.animation=''}
    else H.cd.hidden=true;
  }
  if(goT>0){goT-=16;if(goT<=0&&!cdKey)H.cd.hidden=true}
  /* slowing */
  var en=Math.round(S.energy);
  H.ring.style.setProperty('--off',(213.6*(1-S.energy/100)).toFixed(1));
  setT(H.en,'en',en+'%');
  H.slow.classList.toggle('on',!!S.slowing); H.slow.classList.toggle('empty',S.energy<=0.5);
  /* deck */
  if(force||S.uiDirty){buildSlots();S.uiDirty=false}
  /* kartu acak */
  var r=phase==='roulette'?S.rou:null;
  if(!r){if(!H.rou.hidden)H.rou.hidden=true}
  else{
    H.rou.hidden=false; var c=CARDS[r.shown||r.card];
    setT(H.rname,'rn',c.name); setT(H.rdesc,'rd',r.done?c.desc:''); setT(H.rmsg,'rm',r.done?r.msg:'');
    var cls='rou-card '+(r.done?(c.good?'good':'bad'):'spin'); if(H.rcard.className!==cls)H.rcard.className=cls;
  }
  /* tips */
  var tp=TIPS[S.L],txt='';
  if(tp&&!S.paused){ if(phase==='countdown')txt=tp.countdown; else if(phase==='running'&&S.steps<6)txt=tp.running }
  setT(H.tip,'tp',txt); H.tip.hidden=!txt;
}

/* ---------- aksi ---------- */
function hideOverlays(){$g('g-pause').hidden=true;$g('g-result').hidden=true;H.rou.hidden=true;H.cd.hidden=true;H.tip.hidden=true}
function fade(on,cb){H.fade.classList.toggle('on',on);if(cb)setTimeout(cb,on?300:20)}
function startLevel(L){
  L=Math.max(1,Math.min(10,L|0)); curLevel=L;
  window.RailMaze.inGame=true;
  fade(true,function(){
    var app=$g('app'),bd=document.querySelector('.backdrop'); if(app)app.hidden=true; if(bd)bd.hidden=true;
    gameEl.hidden=false; resize();
    P.length=0;TX.length=0;TRK=[]; clearTouch();
    newGame(L); ended=false; lastHud={}; goT=0; hideOverlays();
    updateHUD(true); GA.start(L); cv.focus&&cv.focus({preventScroll:true});
    fade(false);
    if(!raf){lastT=performance.now();raf=requestAnimationFrame(loop)}
  });
}
function toMenu(){
  fade(true,function(){
    clearTouch(); gameEl.hidden=true; hideOverlays(); S=null; window.RailMaze.inGame=false; GA.stop();
    var app=$g('app'),bd=document.querySelector('.backdrop'); if(app)app.hidden=false; if(bd)bd.hidden=false;
    window.dispatchEvent(new Event('resize'));
    window.RailMaze.openLevels(); fade(false);
  });
}
function setPause(p){
  if(!S||ended||S.phase==='crash'||S.phase==='won')return;
  if(p)clearTouch();
  S.paused=p; S.hold=false; S.panning=false; S.hover=null; $g('g-pause').hidden=!p; if(p)$g('gp-resume').focus();
}
function endGame(won){
  clearTouch(); ended=true; S.hold=false; S.paused=false;
  var L=curLevel,body='',foot='',title,f=S.final;
  var rb=$g('g-rbody'),rf=$g('g-rfoot');
  if(won){
    var best=ldj('railmaze.best',{}),prev=best[L]|0,rec=f.total>prev;
    if(rec){best[L]=f.total;svj('railmaze.best',best)}
    var cur=window.RailMaze.getProgress().stars[L]|0; if(f.stars>cur)window.RailMaze.setStars(L,f.stars);
    title='Level '+L+' Selesai';
    var st='';for(var i=0;i<3;i++)st+='<span class="'+(i<f.stars?'on':'')+'" style="--i:'+i+'">&#9733;</span>';
    body='<div class="res-stars" role="img" aria-label="'+f.stars+' dari 3 bintang">'+st+'</div>'+
      '<table class="res-tab"><tbody>'+
      '<tr><td>Sisa kontainer<small>'+f.cont+' &times; 500</small></td><td>'+fmt(Math.max(0,f.cont)*500)+'</td></tr>'+
      '<tr><td>Total penumpang<small>'+f.pass+' &times; 100</small></td><td>'+fmt(f.pass*100)+'</td></tr>'+
      '<tr><td>Sisa rel di dek<small>'+f.deck+' &times; 50</small></td><td>'+fmt(f.deck*50)+'</td></tr>'+
      '<tr class="tot"><td>Total skor</td><td>'+fmt(f.total)+'</td></tr></tbody></table>'+
      '<div class="res-goal"><span>&#9733; <b>'+fmt(f.st[0])+'</b></span><span>&#9733;&#9733; <b>'+fmt(f.st[1])+'</b></span><span>&#9733;&#9733;&#9733; <b>'+fmt(f.st[2])+'</b></span></div>'+
      (rec?'<p class="res-rec">Rekor baru'+(prev?'':'')+'</p>':'<p class="res-hint" style="margin:8px 0 0">Rekor: '+fmt(prev)+'</p>');
    foot=(L<10?'<button class="btn primary" data-act="next">Level Berikutnya</button>':'')+'<button class="btn'+(L<10?'':' primary')+'" data-act="retry">Ulangi</button><button class="btn" data-act="menu">Pilih Level</button>';
    if(L>=10)body+='<p class="res-hint" style="margin:10px 0 0">Semua level di Valoria Rail Network sudah diselesaikan.</p>';
  }else{
    var r=REASONS[S.reason]||REASONS.wall;
    var txt=r[0]; if(S.reason==='gate')txt='Garis finis masih tertutup. Singgahi '+(S.cfg.required-S.stationsVisited)+' stasiun lagi.';
    title=S.reason==='minus'?'Kontainer Habis':'Kereta Gagal';
    body='<p class="res-why">'+txt+'</p><p class="res-hint">'+r[1]+'</p><div class="res-stat"><span>Kontainer <b>'+S.containers+'</b></span><span>Penumpang <b>'+S.passengers+'</b></span><span>Langkah <b>'+S.steps+'</b></span></div>';
    foot='<button class="btn primary" data-act="retry">Ulangi</button><button class="btn" data-act="menu">Pilih Level</button>';
  }
  $g('g-rt').textContent=title; rb.innerHTML=body; rf.innerHTML=foot;
  $g('g-result').hidden=false; var pb=rf.querySelector('.primary'); if(pb)pb.focus();
}

/* ---------- loop ---------- */
function loop(ts){
  raf=requestAnimationFrame(loop);
  var dt=Math.min(.05,(ts-lastT)/1000||0); lastT=ts;
  if(!gameEl||gameEl.hidden||!S)return;
  if(!S.paused){update(dt);stepParticles(dt);ambient(dt)}
  if(!S)return;
  GA.set({run:S.phase==='running',speed:S.cfg.speed*(S.fast?2:1)*(S.slowing?.5:1),stop:S.loco.stop>0,fire:S.fire,slow:S.slowing,duck:S.phase==='roulette'||S.phase==='crash'||S.phase==='won',paused:S.paused});
  render(S.paused?0:dt); updateHUD();
}

/* ---------- input ---------- */
function cellAt(e){
  var v=S&&S.view; if(!v)return null; var r=cv.getBoundingClientRect();
  return {x:Math.floor((e.clientX-r.left-CW/2)/v.z+v.x),y:Math.floor((e.clientY-r.top-CH/2)/v.z+v.y)};
}
function initGame(){
  gameEl=$g('game'); cv=$g('gc'); g=cv.getContext('2d');
  H={cont:$g('h-cont'),pass:$g('h-pass'),score:$g('h-score'),status:$g('h-status'),lvl:$g('h-lvl'),req:$g('h-req'),slow:$g('h-slow'),ring:$g('h-ring'),en:$g('h-en'),slots:$g('h-slots'),left:$g('h-left'),cd:$g('g-cd'),tip:$g('g-tip'),rou:$g('g-rou'),rcard:$g('g-rcard'),rname:$g('g-rname'),rdesc:$g('g-rdesc'),rmsg:$g('g-rmsg'),fade:$g('g-fade'),erase:$g('h-erase'),fast:$g('h-fast')};
  cv.tabIndex=-1;
  var ptrs={}, ptrCount=0, tapStart=null, dragMoved=false, pinched=false, pinchDist=0, pinchZoom=1;
  clearTouch=function(){ptrs={};ptrCount=0;tapStart=null;dragMoved=false;pinched=false;if(S){S.panning=false;S.hover=null}};
  function clampPan(){
    if(!S)return;
    var hp=locoPos(), n=S.n;
    S.panX=Math.max(-hp.x,Math.min(n-hp.x,S.panX));
    S.panY=Math.max(-hp.y,Math.min(n-hp.y,S.panY));
  }
  cv.addEventListener('pointerdown',function(e){
    if(!S||S.paused)return; e.preventDefault();
    if(S.phase==='preview'){skipPreview();return}
    if(e.pointerType==='mouse'){
      if(e.button===2){rotateSlot();return}
      if(e.button!==0)return;
      var c=cellAt(e); if(!c)return;
      S.hover=c;
      if(S.erase||e.shiftKey){eraseAt(c.x,c.y);return}
      placeAt(c.x,c.y);
      return;
    }
    try{cv.setPointerCapture(e.pointerId)}catch(_){}
    ptrs[e.pointerId]={x:e.clientX,y:e.clientY};
    ptrCount=Object.keys(ptrs).length;
    if(ptrCount===1){
      tapStart={x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY};
      dragMoved=false; pinched=false;
      S.hover=cellAt(e);
    }else if(ptrCount===2){
      var ks=Object.keys(ptrs), a=ptrs[ks[0]], b=ptrs[ks[1]];
      pinchDist=Math.hypot(b.x-a.x,b.y-a.y)||1;
      pinchZoom=S.zoomMul||1;
      pinched=true; dragMoved=true; S.panning=false; S.hover=null;
    }
  });
  cv.addEventListener('pointermove',function(e){
    if(!S)return;
    if(e.pointerType==='mouse'){S.hover=cellAt(e);return}
    if(S.paused||!ptrs[e.pointerId])return;
    ptrs[e.pointerId]={x:e.clientX,y:e.clientY};
    if(ptrCount>=2){
      var ks=Object.keys(ptrs), a=ptrs[ks[0]], b=ptrs[ks[1]];
      var d=Math.hypot(b.x-a.x,b.y-a.y)||1;
      S.zoomMul=Math.max(.65,Math.min(1.65,pinchZoom*(d/pinchDist)));
      S.panHold=1.8;
      return;
    }
    if(ptrCount===1&&tapStart&&!pinched){
      var dist=Math.hypot(e.clientX-tapStart.x,e.clientY-tapStart.y);
      if(!dragMoved&&dist>14){dragMoved=true;S.hover=null;S.panning=true}
      if(dragMoved){
        var z=(S.view&&S.view.z)||zoomOf();
        S.panX-=(e.clientX-tapStart.lastX)/z;
        S.panY-=(e.clientY-tapStart.lastY)/z;
        clampPan();
        S.panHold=1.8;
      }else{
        S.hover=cellAt(e);
      }
      tapStart.lastX=e.clientX; tapStart.lastY=e.clientY;
    }
  });
  function onTouchEnd(e,cancelled){
    if(e.pointerType==='mouse')return;
    if(!ptrs[e.pointerId])return;
    delete ptrs[e.pointerId];
    ptrCount=Object.keys(ptrs).length;
    if(!cancelled&&S&&!S.paused&&ptrCount===0&&!dragMoved&&!pinched){
      var c=cellAt(e);
      if(c){
        if(S.erase)eraseAt(c.x,c.y); else placeAt(c.x,c.y);
      }
    }
    if(ptrCount===0){
      tapStart=null; dragMoved=false; pinched=false;
      if(S){S.panning=false;S.hover=null}
    }else if(ptrCount===1){
      var k=Object.keys(ptrs)[0];
      tapStart={x:ptrs[k].x,y:ptrs[k].y,lastX:ptrs[k].x,lastY:ptrs[k].y};
      dragMoved=true;
      if(S)S.panning=false;
    }
  }
  cv.addEventListener('pointerup',function(e){onTouchEnd(e,false)});
  cv.addEventListener('pointercancel',function(e){onTouchEnd(e,true)});
  cv.addEventListener('lostpointercapture',function(e){onTouchEnd(e,true)});
  cv.addEventListener('pointerleave',function(e){if(S&&e.pointerType==='mouse')S.hover=null});
  cv.addEventListener('contextmenu',function(e){e.preventDefault()});
  H.slots.addEventListener('click',function(e){
    var b=e.target.closest('.slot[data-i]'); if(!b||!S||S.paused)return; var i=+b.getAttribute('data-i');
    if(S.sel===i)rotateSlot(i); else selectSlot(i);
  });
  H.slots.addEventListener('contextmenu',function(e){var b=e.target.closest('.slot[data-i]');e.preventDefault();if(b&&S&&!S.paused)rotateSlot(+b.getAttribute('data-i'))});
  $g('h-rot').addEventListener('click',function(){if(S&&!S.paused)rotateSlot()});
  H.erase.addEventListener('click',function(){if(S&&!S.paused)toggleErase()});
  H.fast.addEventListener('click',function(){toggleFast()});
  $g('h-pause').addEventListener('click',function(){setPause(true)});
  var sl=H.slow;
  function hold(v){return function(e){if(e)e.preventDefault();if(S&&!S.paused)S.hold=v}}
  sl.addEventListener('pointerdown',function(e){hold(true)(e);try{sl.setPointerCapture(e.pointerId)}catch(_){}});
  ['pointerup','pointercancel','lostpointercapture'].forEach(function(n){sl.addEventListener(n,hold(false))});
  sl.addEventListener('contextmenu',function(e){e.preventDefault()});
  $g('gp-resume').addEventListener('click',function(){setPause(false)});
  $g('gp-retry').addEventListener('click',function(){$g('g-pause').hidden=true;startLevel(curLevel)});
  $g('gp-menu').addEventListener('click',toMenu);
  $g('g-rfoot').addEventListener('click',function(e){
    var b=e.target.closest('[data-act]'); if(!b)return; var a=b.getAttribute('data-act');
    if(a==='next')startLevel(curLevel+1); else if(a==='retry')startLevel(curLevel); else toMenu();
  });
  document.addEventListener('keydown',function(e){
    if(!window.RailMaze.inGame||gameEl.hidden||!S||e.ctrlKey||e.metaKey||e.altKey)return;
    var k=e.key;
    if(k==='Escape'||k==='p'||k==='P'){e.preventDefault();if(!$g('g-result').hidden)return;setPause(!S.paused);return}
    if(S.paused||!$g('g-result').hidden)return;
    if(k===' '||e.code==='Space'){e.preventDefault();if(!e.repeat&&S.phase==='preview')skipPreview();S.hold=true;return}
    if(k==='r'||k==='R'){e.preventDefault();rotateSlot();return}
    if(k==='f'||k==='F'){e.preventDefault();toggleFast();return}
    if(k==='x'||k==='X'||k==='e'||k==='E'){e.preventDefault();toggleErase();return}
    if((k==='Delete'||k==='Backspace')&&S.hover){e.preventDefault();eraseAt(S.hover.x,S.hover.y);return}
    if(k==='1'||k==='2'||k==='3'){selectSlot(+k-1)}
  },true);
  document.addEventListener('keyup',function(e){if(S&&(e.key===' '||e.code==='Space'))S.hold=false},true);
  document.addEventListener('visibilitychange',function(){if(document.hidden&&S&&!gameEl.hidden){clearTouch();setPause(true)}});
  window.addEventListener('blur',function(){clearTouch();if(S)S.hold=false});
  if(window.ResizeObserver)new ResizeObserver(resize).observe(cv); else window.addEventListener('resize',resize);
  window.addEventListener('orientationchange',function(){setTimeout(resize,120)});
  if(window.visualViewport)window.visualViewport.addEventListener('resize',resize);
  window.RailMaze.onStartLevel=function(d){startLevel(d.level)};
  /* kait uji (dev): dipakai skrip pengujian otomatis, tidak memengaruhi permainan */
  window.RailMaze.dev={state:function(){return S},G:G,placeAt:placeAt,selectSlot:selectSlot,skipPreview:skipPreview,eraseAt:eraseAt,toggleErase:toggleErase,toggleFast:toggleFast,GA:GA,
    lib:{B:B,opp:opp,rotMask:rotMask,exitDir:exitDir,dirBetween:dirBetween}};
}
initGame();

})();
