(function(){
var $=function(i){return document.getElementById(i)},ls=$('list'),S=$('settings');
var NAT=!!window.Android;
/* In the Android app the audio is played natively (MediaPlayer); this object mimics <audio>. */
function makeNativeAudio(){
  var o={paused:true,duration:NaN,onplay:null,onpause:null,onended:null,onloadedmetadata:null,ontimeupdate:null,onseeked:null},t=0,tw=0,meta=false,lock=0;
  Object.defineProperty(o,'src',{set:function(u){
    if(!o.paused){o.paused=true;if(o.onpause)o.onpause()}
    lock=performance.now()+900;t=0;meta=false;o.duration=NaN;
    Android.pLoad(parseInt(String(u).split('/').pop(),10),false);
  }});
  Object.defineProperty(o,'currentTime',{get:function(){return o.paused?t:t+Math.min(.4,(performance.now()-tw)/1000)},set:function(v){t=v;tw=performance.now();Android.pSeek(Math.round(v*1000))}});
  o.play=function(){lock=performance.now()+700;Android.pPlay();if(o.paused){o.paused=false;if(o.onplay)o.onplay()}return Promise.resolve()};
  o.pause=function(){lock=performance.now()+700;Android.pPause();if(!o.paused){o.paused=true;if(o.onpause)o.onpause()}};
  setInterval(function(){
    var st=String(Android.pState()).split('|'),pl=st[0]==='1',dur=+st[2]||0;
    t=(+st[1]||0)/1000;tw=performance.now();
    if(dur>0&&!meta){meta=true;o.duration=dur/1000;if(o.onloadedmetadata)o.onloadedmetadata()}
    if(performance.now()>=lock&&pl===o.paused){o.paused=!pl;if(pl){if(o.onplay)o.onplay()}else if(o.onpause)o.onpause()}
    if(o.ontimeupdate)o.ontimeupdate();
  },250);
  window.__np=function(e){
    if(e==='ended'){o.paused=true;if(o.onended)o.onended()}
    else if(e==='seeked'){if(o.onseeked)o.onseeked()}
  };
  return o;
}
var au=NAT?makeNativeAudio():$('a');
var tracks=[],idx=-1,shuffle=false,repeat=false,seen={};
var P_={covers:true,web:true,repl:true,mode:'auto',acc:null,dim:55,shape:'circle',txt:null,cs:100,tz:100,az:100,ft:0,fa:0,ly:true,glass:true,gm:25,snow:true,sn:60,side:true,bshape:'circle'};
try{var sv=JSON.parse(localStorage.getItem('prefs')||'{}');for(var k in sv)P_[k]=sv[k]}catch(e){}
function save(){try{localStorage.setItem('prefs',JSON.stringify(P_))}catch(e){}}
var PLAY='M8 5v14l11-7z',PAUSE='M6 5h4v14H6zM14 5h4v14h-4z';
var cvSet={};try{cvSet=JSON.parse(localStorage.getItem('cvlist')||'{}')}catch(e){}
function saveCv(){try{localStorage.setItem('cvlist',JSON.stringify(cvSet))}catch(e){}}
function custom(t){if(!cvSet[t.key])return null;try{return localStorage.getItem('cv:'+t.key)}catch(e){return null}}
function gcov(){try{return localStorage.getItem('gcover')}catch(e){return null}}
var curCover='',mediaTimer=0;
function toThumb(src,cb){
  var im=new Image();im.crossOrigin='anonymous';
  im.onload=function(){
    try{var c=document.createElement('canvas');c.width=c.height=320;var x=c.getContext('2d'),m=Math.min(im.width,im.height);
    x.drawImage(im,(im.width-m)/2,(im.height-m)/2,m,m,0,0,320,320);cb(c.toDataURL('image/jpeg',.8))}catch(e){cb('')}
  };
  im.onerror=function(){cb('')};im.src=src;
}
function pushMedia(){
  lyBg();
  if(!NAT)return;
  clearTimeout(mediaTimer);
  mediaTimer=setTimeout(function(){
    var t=tracks[idx];if(!t)return;
    var send=function(art){try{Android.updateMedia(t.name,t.artist||'',!au.paused,Math.round((au.currentTime||0)*1000),Math.round((au.duration||0)*1000),art||'')}catch(e){}};
    if(!curCover)send('');else toThumb(curCover,send);
  },150);
}
var SITE='com|ru|net|org|me|fm|su|ua|by|kz|biz|info|xyz|cc|to|io|pro|top|club|online|site|tv|ws';
var RX1=new RegExp('[\\[(][^\\])]*(\\.('+SITE+')\\b|www\\.|https?:|mp3|скач|download|official|lyrics|клип|video)[^\\])]*[\\])]','gi');
var RX2=new RegExp('(https?:\\/\\/)?(www\\.)?[a-z0-9-]+\\.('+SITE+')\\b\\S*','gi');
function cl(s){
  s=(s||'').replace(RX1,' ').replace(RX2,' ').replace(/_/g,' ').replace(/^\s*\d{1,3}\s*[-._)]\s+/,'');
  return s.replace(/\s+/g,' ').replace(/\s+(скачать|download)(\s+(бесплатно|free))?(\s+(на|с|on|from))?\s*$/i,'').replace(/^[\s\-\u2013\u2014|:]+|[\s\-\u2013\u2014|:]+$/g,'').trim();
}
function tidy(name,artist){
  var n=cl(name),a=cl(artist),m=n.match(/^(.+?)\s+[-\u2013\u2014]\s+(.+)$/);
  if(m){
    if(!a){a=m[1].trim();n=m[2].trim()}
    else if(m[1].trim().toLowerCase()===a.toLowerCase())n=m[2].trim();
  }
  return {name:n||cl(name)||name||'',artist:a};
}
function fmt(s){if(!isFinite(s))return'0:00';s=Math.floor(s);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
function clean(n){return n.replace(/\.[^.]+$/,'').replace(/_/g,' ')}
function empty(m){ls.innerHTML='<div class="empty">'+m+'</div>'}
function render(){
  if(!tracks.length){empty(NAT?'Загрузка музыки…':'Откройте настройки<br>и добавьте музыку');return}
  ls.innerHTML='';
  tracks.forEach(function(t,i){
    var b=document.createElement('div');b.className='item'+(i===idx?' cur':'');
    var n=document.createElement('span');n.className='ix';n.textContent=i+1;
    var s=document.createElement('span');s.className='nm';
    var tt=document.createElement('span');tt.className='tt';tt.textContent=t.name;s.appendChild(tt);
    if(t.artist){var ar=document.createElement('span');ar.className='ar';ar.textContent=t.artist;s.appendChild(ar)}
    var ib=document.createElement('button');ib.className='rowib'+(cvSet[t.key]?' on':'');ib.setAttribute('aria-label','Обложка трека');
    ib.innerHTML='<svg viewBox="0 0 24 24"><path d="M21 19V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2zM8.5 13.5l2.5 3 3.5-4.5 4.5 6H5l3.5-4.5z"/></svg>';
    ib.onclick=function(e){e.stopPropagation();openCv(t)};
    b.appendChild(n);b.appendChild(s);b.appendChild(ib);b.onclick=function(){load(i,true)};ls.appendChild(b);
  });
}
/* ---------- covers ---------- */
function showCover(){
  var t=tracks[idx],d=$('disc');
  d.style.backgroundImage='';d.classList.remove('cov');curCover='';
  if(!t){pushMedia();return}
  if(!P_.covers){
    var gc=gcov();
    if(gc){d.style.backgroundImage='url("'+gc+'")';d.classList.add('cov');curCover=gc}
    pushMedia();return;
  }
  var enc=encodeURIComponent;
  var w=function(l){return 'https://app.local/web?t='+enc(t.name)+'&a='+enc(t.artist||'')+(l?'&l=1':'')};
  var s=[],cu=custom(t);
  if(cu)s.push(cu);
  else if(NAT&&P_.web){
    if(P_.repl){s.push(w(0));if(t.cover)s.push(t.cover)}else{if(t.cover)s.push(t.cover);s.push(w(0))}
    s.push(w(1));
  }else if(t.cover)s.push(t.cover);
  (function next(i){
    if(i>=s.length){pushMedia();return}
    var im=new Image();
    im.onload=function(){if(tracks[idx]===t&&P_.covers){d.style.backgroundImage='url("'+s[i]+'")';d.classList.add('cov');curCover=s[i];pushMedia()}};
    im.onerror=function(){next(i+1)};
    im.src=s[i];
  })(0);
}
function meta(){
  var t=tracks[idx];if(!t)return;
  lyTrack();
  $('title').textContent=t.name;
  $('sub').textContent=t.artist||('Трек '+(idx+1)+' из '+tracks.length);
  showCover();
  if('mediaSession' in navigator){try{navigator.mediaSession.metadata=new MediaMetadata({title:t.name,artist:t.artist||'Плеер',artwork:t.cover?[{src:t.cover}]:[]})}catch(e){}}
}
function load(i,go){
  if(i<0||i>=tracks.length)return;
  idx=i;var t=tracks[i];au.src=t.url;
  meta();render();
  if(!t.tagged){t.tagged=true;readTag(t.file).then(function(r){
    if(!r)return;
    var q=tidy(r.title||t.name,r.artist||t.artist);t.name=q.name;t.artist=q.artist;
    if(r.cover)t.cover=r.cover;
    if(tracks[idx]===t){meta();render()}
  })}
  if(go)au.play().catch(function(){});
}
function next(auto){
  if(!tracks.length)return;
  if(auto&&repeat){au.currentTime=0;au.play();return}
  if(auto&&!shuffle&&idx===tracks.length-1){load(0,false);return}
  var n=(idx+1)%tracks.length;
  if(shuffle&&tracks.length>1){do{n=Math.floor(Math.random()*tracks.length)}while(n===idx)}
  load(n,true);
}
function prev(){
  if(!tracks.length)return;
  if(au.currentTime>3){au.currentTime=0;return}
  load((idx-1+tracks.length)%tracks.length,true);
}
/* ---------- ID3 ---------- */
function dec(d,enc){
  var l=['windows-1251','utf-16','utf-16be','utf-8'][enc]||'utf-8';
  try{return new TextDecoder(l).decode(d).replace(/\u0000/g,'').trim()}catch(e){return''}
}
function txt(d){return d.length>1?dec(d.subarray(1),d[0]):''}
function pic(d,v2){
  var enc=d[0],p=1,mime;
  if(v2){mime='image/'+String.fromCharCode.apply(null,d.subarray(1,4)).toLowerCase();p=4}
  else{while(p<d.length&&d[p]!==0)p++;mime=String.fromCharCode.apply(null,d.subarray(1,p)).toLowerCase();p++}
  if(!mime||mime==='image/jpg'||mime==='image/')mime='image/jpeg';
  p++;
  if(enc===1||enc===2){while(p+1<d.length&&!(d[p]===0&&d[p+1]===0))p+=2;p+=2}
  else{while(p<d.length&&d[p]!==0)p++;p++}
  if(p>=d.length)return null;
  return URL.createObjectURL(new Blob([d.slice(p)],{type:mime}));
}
function frames(u,ver){
  var out={},p=0,il=ver===2?3:4,hl=ver===2?6:10;
  while(p+hl<=u.length){
    var id=String.fromCharCode.apply(null,u.subarray(p,p+il));
    if(!/^[A-Z0-9]+$/.test(id))break;
    var sz;
    if(ver===2)sz=(u[p+3]<<16)|(u[p+4]<<8)|u[p+5];
    else if(ver===4)sz=(u[p+4]<<21)|(u[p+5]<<14)|(u[p+6]<<7)|u[p+7];
    else sz=u[p+4]*16777216+(u[p+5]<<16)+(u[p+6]<<8)+u[p+7];
    var d=u.subarray(p+hl,p+hl+sz);p+=hl+sz;
    if(!sz)continue;
    if(id==='TIT2'||id==='TT2')out.title=txt(d);
    else if(id==='TPE1'||id==='TP1')out.artist=txt(d);
    else if((id==='APIC'||id==='PIC')&&!out.cover)out.cover=pic(d,ver===2);
  }
  return out;
}
function readTag(file){
  if(!file)return Promise.resolve(null);
  return file.slice(0,10).arrayBuffer().then(function(h){
    var v=new DataView(h);
    if(v.byteLength<10||String.fromCharCode(v.getUint8(0),v.getUint8(1),v.getUint8(2))!=='ID3')return null;
    var ver=v.getUint8(3);
    var size=((v.getUint8(6)&127)<<21)|((v.getUint8(7)&127)<<14)|((v.getUint8(8)&127)<<7)|(v.getUint8(9)&127);
    size=Math.min(size,10*1024*1024);
    return file.slice(10,10+size).arrayBuffer().then(function(b){return frames(new Uint8Array(b),ver)});
  }).catch(function(){return null});
}
/* ---------- adding music (browser version) ---------- */
function addFiles(files){
  files.sort(function(x,y){return x.name.localeCompare(y.name,'ru')});
  var first=tracks.length,n=0;
  files.forEach(function(f){
    var k=f.name+'|'+f.size;if(seen[k])return;seen[k]=1;n++;
    var q=tidy(clean(f.name),'');tracks.push({name:q.name,artist:q.artist,file:f,key:k,url:URL.createObjectURL(f)});
  });
  if(!n){$('sub').textContent='Эти треки уже добавлены';return}
  S.classList.remove('open');
  if(idx<0)load(first,false);else{render();$('sub').textContent='Добавлено треков: '+n}
}
$('add').onclick=function(){$('file').click()};
$('file').onchange=function(e){
  var fs=Array.prototype.slice.call(e.target.files);e.target.value='';
  if(fs.length)addFiles(fs);
};
async function walk(dir,out,depth){
  for await(var e of dir.values()){
    if(e.kind==='file'){if(/\.mp3$/i.test(e.name))out.push(await e.getFile())}
    else if(depth<4)await walk(e,out,depth+1);
  }
}
$('folder').onclick=async function(){
  if(window.showDirectoryPicker){
    try{
      var d=await window.showDirectoryPicker(),out=[];await walk(d,out,0);
      if(!out.length){$('sub').textContent='В этой папке нет mp3';return}
      addFiles(out);
    }catch(e){if(e.name!=='AbortError')$('sub').textContent='Не удалось открыть папку'}
  }else $('dir').click();
};
$('dir').onchange=function(e){
  var fs=Array.prototype.slice.call(e.target.files).filter(function(f){return /\.mp3$/i.test(f.name)});
  e.target.value='';
  if(!fs.length){$('sub').textContent='В этой папке нет mp3';return}
  addFiles(fs);
};
/* ---------- controls ---------- */
$('play').onclick=function(){
  if(idx<0){if(tracks.length)load(0,true);return}
  if(au.paused)au.play().catch(function(){});else au.pause();
};
$('next').onclick=function(){next(false)};
$('prev').onclick=prev;
$('shuf').onclick=function(){shuffle=!shuffle;this.classList.toggle('on',shuffle)};
$('rep').onclick=function(){repeat=!repeat;this.classList.toggle('on',repeat)};
au.onplay=function(){document.body.classList.add('playing');$('pi').setAttribute('d',PAUSE);$('lyPi').setAttribute('d',PAUSE);pushMedia()};
au.onpause=function(){document.body.classList.remove('playing');$('pi').setAttribute('d',PLAY);$('lyPi').setAttribute('d',PLAY);pushMedia()};
au.onseeked=pushMedia;
au.onended=function(){next(true)};
au.onloadedmetadata=function(){$('dur').textContent=fmt(au.duration);pushMedia();var lt=tracks[idx];if(lt)loadLyrics(lt)};
var dragging=false,sk=$('seek');
au.ontimeupdate=function(){
  $('cur').textContent=fmt(au.currentTime);
  if(!dragging&&au.duration){var v=au.currentTime/au.duration*1000;sk.value=v;sk.style.setProperty('--p',v/10+'%')}
};
sk.oninput=function(){dragging=true;sk.style.setProperty('--p',sk.value/10+'%');if(au.duration)$('cur').textContent=fmt(sk.value/1000*au.duration)};
sk.onchange=function(){if(au.duration)au.currentTime=sk.value/1000*au.duration;dragging=false};
if('mediaSession' in navigator){
  var m=navigator.mediaSession;
  try{m.setActionHandler('play',function(){au.play()});m.setActionHandler('pause',function(){au.pause()});
  m.setActionHandler('previoustrack',prev);m.setActionHandler('nexttrack',function(){next(false)})}catch(e){}
}
/* ---------- animated track list (sheet) ---------- */
var SP=0,anim=0,g=null,justDragged=false;
function range(){return $('disc').offsetWidth+20+68}
function setSP(v){
  SP=v;document.body.style.setProperty('--sp',v);
  document.body.classList.toggle('exp',v>.5);
  ls.style.touchAction=v>=.999?'pan-y':'none';
}
function animTo(t,dur){
  cancelAnimationFrame(anim);
  var s=SP,t0=performance.now();
  (function f(n){
    var k=Math.min(1,(n-t0)/dur),e=1-Math.pow(1-k,3);
    setSP(s+(t-s)*e);
    if(k<1)anim=requestAnimationFrame(f);
  })(t0);
}
function gStart(e,fromList){
  if(e.target.closest&&e.target.closest('input[type=range]')){g=null;return}
  var t=e.touches[0];
  cancelAnimationFrame(anim);justDragged=false;
  g={x0:t.clientX,y0:t.clientY,p0:SP,ly:t.clientY,lt:e.timeStamp,v:0,fromList:fromList,drag:false,st:ls.scrollTop};
}
function gMove(e){
  if(!g)return;
  var t=e.touches[0],dy=t.clientY-g.y0;
  if(!g.drag){
    if(Math.abs(dy)<8)return;
    if(!g.fromList){if(Math.abs(t.clientX-g.x0)>Math.abs(dy)){g=null;return}g.drag=true}
    else if(dy<0&&SP<.999)g.drag=true;
    else if(dy>0&&SP>.001&&g.st<=0&&ls.scrollTop<=0)g.drag=true;
    else{g=null;return}
    g.y0=t.clientY;g.p0=SP;g.ly=t.clientY;g.lt=e.timeStamp;
  }
  if(e.cancelable)e.preventDefault();
  setSP(Math.max(0,Math.min(1,g.p0-(t.clientY-g.y0)/range())));
  var dt=e.timeStamp-g.lt;
  if(dt>0)g.v=.6*g.v+.4*((t.clientY-g.ly)/dt);
  g.ly=t.clientY;g.lt=e.timeStamp;
}
function gEnd(){
  if(!g)return;
  var d=g.drag,v=g.v;g=null;
  if(!d)return;
  justDragged=true;
  var tg=Math.abs(v)>.25?(v<0?1:0):(SP>.5?1:0);
  var dist=Math.abs(tg-SP)*range();
  animTo(tg,Math.max(140,Math.min(650,dist/Math.max(Math.abs(v),.3))));
}
var hd=$('handle');
hd.addEventListener('touchstart',function(e){gStart(e,false)},{passive:true});
hd.addEventListener('touchmove',gMove,{passive:false});
hd.addEventListener('touchend',gEnd,{passive:true});
hd.addEventListener('touchcancel',gEnd,{passive:true});
hd.addEventListener('click',function(){if(justDragged){justDragged=false;return}animTo(SP>.5?0:1,380)});
[document.querySelector('.now'),document.querySelector('header')].forEach(function(el){
  el.addEventListener('touchstart',function(e){gStart(e,false)},{passive:true});
  el.addEventListener('touchmove',gMove,{passive:false});
  el.addEventListener('touchend',gEnd,{passive:true});
  el.addEventListener('touchcancel',gEnd,{passive:true});
});
ls.addEventListener('touchstart',function(e){gStart(e,true)},{passive:true});
ls.addEventListener('touchmove',gMove,{passive:false});
ls.addEventListener('touchend',gEnd,{passive:true});
ls.addEventListener('touchcancel',gEnd,{passive:true});
setSP(0);
/* ---------- settings ---------- */
$('gear').onclick=function(){S.classList.add('open')};
$('sclose').onclick=function(){S.classList.remove('open')};
window.onBack=function(){
  if(S.classList.contains('open')){S.classList.remove('open');return 1}
  if($('srp').classList.contains('open')){$('srp').classList.remove('open');return 1}
  if($('lyp').classList.contains('open')){lyClose();return 1}
  if(SP>.5){animTo(0,380);return 1}
  return 0;
};
function row(label,key,host){
  var b=document.createElement('button');b.className='trow';b.innerHTML='<span>'+label+'</span><i></i>';
  var u=function(){b.classList.toggle('on',!!P_[key])};
  b.onclick=function(){P_[key]=!P_[key];save();u();showCover();applyLook()};
  u();(host||$('tg')).appendChild(b);
}
row('Показывать обложки','covers');
row('Показывать кнопку субтитров (текст песен)','ly',$('tg2'));
row('Жидкое стекло на кнопках','glass',$('tg3'));
row('Кнопки перемешивания и повтора','side',$('tg3'));
row('Падающий снег','snow',$('tg4'));
if(NAT){row('Искать обложки в сети','web');row('Заменять неподходящие обложки','repl');$('hint').style.display='';$('secMusic').style.display='none'}
/* theme */
function hex2hsl(h){
  var r=parseInt(h.slice(1,3),16)/255,g2=parseInt(h.slice(3,5),16)/255,b=parseInt(h.slice(5,7),16)/255;
  var mx=Math.max(r,g2,b),mn=Math.min(r,g2,b),l=(mx+mn)/2,s=0,hh=0,d=mx-mn;
  if(d){s=d/(1-Math.abs(2*l-1));hh=mx===r?((g2-b)/d)%6:mx===g2?(b-r)/d+2:(r-g2)/d+4;hh=(hh*60+360)%360}
  return [hh,s*100,l*100];
}
function hsl2hex(h,s,l){
  s/=100;l/=100;
  var aa=s*Math.min(l,1-l);
  var f=function(n){var k=(n+h/30)%12;var v=l-aa*Math.max(-1,Math.min(k-3,9-k,1));return Math.round(255*v).toString(16).padStart(2,'0')};
  return '#'+f(0)+f(8)+f(4);
}
function lum(h){return(.299*parseInt(h.slice(1,3),16)+.587*parseInt(h.slice(3,5),16)+.114*parseInt(h.slice(5,7),16))/255}
function applyTheme(){
  var r=document.documentElement,st=r.style;
  ['--bg','--fg','--mute','--line','--acc','--accfg'].forEach(function(k){st.removeProperty(k)});
  if(P_.mode==='auto')r.removeAttribute('data-theme');else r.setAttribute('data-theme',P_.mode);
  Array.prototype.forEach.call($('mode').children,function(b){b.classList.toggle('on',b.getAttribute('data-m')===P_.mode)});
  var dark=P_.mode==='dark'||(P_.mode==='auto'&&matchMedia('(prefers-color-scheme: dark)').matches);
  if(NAT){try{Android.setBars(dark)}catch(e){}}
  if(!P_.acc)return;
  var H=Math.round(hex2hsl(P_.acc)[0]);
  st.setProperty('--acc',P_.acc);
  st.setProperty('--accfg',lum(P_.acc)>.55?'#111':'#fff');
  if(dark){
    st.setProperty('--bg','hsl('+H+',35%,8%)');st.setProperty('--fg','hsl('+H+',25%,92%)');
    st.setProperty('--mute','hsl('+H+',12%,60%)');st.setProperty('--line','hsl('+H+',20%,20%)');
  }else{
    st.setProperty('--bg','hsl('+H+',45%,95%)');st.setProperty('--fg','hsl('+H+',30%,12%)');
    st.setProperty('--mute','hsl('+H+',10%,40%)');st.setProperty('--line','hsl('+H+',25%,82%)');
  }
}
function applyLook(){
  var st=document.body.style;
  ['--tt','--ts','--ti'].forEach(function(k){st.removeProperty(k)});
  document.body.classList.toggle('tc',!!P_.txt);
  if(P_.txt){st.setProperty('--tt',P_.txt);st.setProperty('--ts',P_.txt);st.setProperty('--ti',P_.txt)}
  st.setProperty('--cr',{circle:'50%',round:'22%',square:'0'}[P_.shape]||'50%');
  st.setProperty('--cs',P_.cs/100);st.setProperty('--tz',P_.tz/100);st.setProperty('--az',P_.az/100);
  if(P_.ft)st.setProperty('--ft',FONTS[P_.ft][1]);else st.removeProperty('--ft');
  if(P_.fa)st.setProperty('--fa',FONTS[P_.fa][1]);else st.removeProperty('--fa');
  st.setProperty('--br',{circle:'50%',round:'28%',square:'8px'}[P_.bshape]||'50%');
  Array.prototype.forEach.call($('bshape').children,function(b){b.classList.toggle('on',b.getAttribute('data-s')===P_.bshape)});
  $('lyBtn').style.display=P_.ly?'':'none';
  if(!P_.ly)lyClose();
  document.body.classList.toggle('glass',!!P_.glass);
  st.setProperty('--gb',(P_.gm*.2)+'px');st.setProperty('--ga',(P_.gm*.0018).toFixed(3));
  document.body.classList.toggle('noside',!P_.side);
  fxApply();
  Array.prototype.forEach.call($('shape').children,function(b){b.classList.toggle('on',b.getAttribute('data-s')===P_.shape)});
  [['fgt','ft'],['fga','fa']].forEach(function(x){Array.prototype.forEach.call($(x[0]).children,function(b,i){b.classList.toggle('on',i===P_[x[1]])})});
}
var COLORS=['#ffffff','#bdbdbd','#101010','#e53935','#fb8c00','#fdd835','#43a047','#00acc1','#1e88e5','#5e35b1','#d81b60','#8d6e63'];
function picker(host,key,fn){
  host.innerHTML='<div class="swt"></div><input type="range" class="big hue" min="0" max="360" value="210"><p class="lb">Яркость</p><input type="range" class="big" min="15" max="90" value="50"><div class="row2"><button class="add">Стандартный цвет</button></div>';
  var sw=host.children[0],hue=host.children[1],lig=host.children[3],rb=host.children[4].firstChild;
  function mark(){
    Array.prototype.forEach.call(sw.children,function(b){b.classList.toggle('on',b.getAttribute('data-c')===P_[key])});
    if(P_[key]){var h=hex2hsl(P_[key]);hue.value=h[0];lig.value=Math.max(15,Math.min(90,h[2]))}
  }
  function set(v){P_[key]=v;save();fn();mark()}
  COLORS.forEach(function(c){var b=document.createElement('button');b.style.background=c;b.setAttribute('data-c',c);b.setAttribute('aria-label',c);b.onclick=function(){set(c)};sw.appendChild(b)});
  hue.oninput=lig.oninput=function(){P_[key]=hsl2hex(+hue.value,70,+lig.value);save();fn();Array.prototype.forEach.call(sw.children,function(b){b.classList.remove('on')})};
  rb.onclick=function(){set(null)};
  mark();
}
Array.prototype.forEach.call($('mode').children,function(b){b.onclick=function(){P_.mode=b.getAttribute('data-m');save();applyTheme()}});
Array.prototype.forEach.call($('shape').children,function(b){b.onclick=function(){P_.shape=b.getAttribute('data-s');save();applyLook()}});
Array.prototype.forEach.call($('bshape').children,function(b){b.onclick=function(){P_.bshape=b.getAttribute('data-s');save();applyLook()}});
picker($('pkTheme'),'acc',applyTheme);
picker($('pkText'),'txt',applyLook);
var FONTS=[['Системный','system-ui,-apple-system,"Segoe UI",Roboto,sans-serif'],['Узкий','sans-serif-condensed,Roboto,sans-serif'],['Лёгкий','sans-serif-light,Roboto,sans-serif'],['Жирный','sans-serif-black,Roboto,sans-serif'],['С засечками','serif'],['Моно','monospace'],['Рукописный','cursive,sans-serif'],['Casual','casual,sans-serif']];
function fontGrid(id,key){
  FONTS.forEach(function(f,i){
    var b=document.createElement('button');b.textContent=f[0];b.style.fontFamily=f[1];
    b.onclick=function(){P_[key]=i;save();applyLook()};$(id).appendChild(b);
  });
}
fontGrid('fgt','ft');fontGrid('fga','fa');
function slider(id,lid,key,label,unit){
  var s=$(id),l=$(lid);s.value=P_[key];
  var u=function(){l.textContent=label+': '+P_[key]+(unit||'%')};u();
  s.oninput=function(){P_[key]=+s.value;u();applyLook()};
  s.onchange=save;
}
slider('scs','lcs','cs','Размер обложки');
slider('stz','ltz','tz','Размер названия трека');
slider('saz','laz','az','Размер исполнителя');
slider('sgm','lgm','gm','Матовость стекла');
slider('ssn','lsn','sn','Количество снежинок',' шт.');
/* one cover for all tracks */
$('gpick').onclick=function(){$('gimg').click()};
$('gclr').onclick=function(){try{localStorage.removeItem('gcover')}catch(e){}showCover()};
$('gimg').onchange=function(e){
  var f=e.target.files[0];e.target.value='';if(!f)return;
  var u=URL.createObjectURL(f),im=new Image();
  im.onload=function(){
    var m=Math.min(im.width,im.height),c=document.createElement('canvas');c.width=c.height=640;
    c.getContext('2d').drawImage(im,(im.width-m)/2,(im.height-m)/2,m,m,0,0,640,640);URL.revokeObjectURL(u);
    try{localStorage.setItem('gcover',c.toDataURL('image/jpeg',.82))}catch(x){}
    showCover();
  };
  im.src=u;
};
try{matchMedia('(prefers-color-scheme: dark)').addEventListener('change',applyTheme)}catch(e){}
applyTheme();applyLook();
/* ---------- lyrics (subtitles) ---------- */
var lyOn=false,lyLines=[],lyCur=-1,lyUserT=0,lyRaf=0;
function lyBg(){$('lybg').style.backgroundImage=curCover?'url("'+curCover+'")':''}
function parseLrc(s){
  var out=[],re=/\[(\d+):(\d+(?:\.\d+)?)\]/g;
  String(s||'').split(/\r?\n/).forEach(function(l){
    var st=[],m,last=0;re.lastIndex=0;
    while((m=re.exec(l))){st.push(+m[1]*60+ +m[2]);last=re.lastIndex}
    var tx=l.slice(last).trim();
    if(!st.length||!tx)return;
    st.forEach(function(t){out.push({t:t,text:tx})});
  });
  out.sort(function(a,b){return a.t-b.t});
  out.forEach(function(L){
    if(!/<\d+:\d+(\.\d+)?>/.test(L.text))return;
    var p=L.text.split(/<(\d+):(\d+(?:\.\d+)?)>/),ws=[];
    if(p[0].trim())ws.push({w:p[0].trim(),t:L.t});
    for(var k=1;k<p.length;k+=3){var w=(p[k+2]||'').trim();if(w)ws.push({w:w,t:+p[k]*60+ +p[k+1]})}
    if(ws.length){L.ws=ws;L.text=ws.map(function(x){return x.w}).join(' ')}
  });
  return out;
}
function lyNorm(j){
  if(!j)return {st:'none'};
  var lines=parseLrc(j.synced||j.syncedLyrics||''),pl=j.plain||j.plainLyrics||'';
  if(lines.length)return {st:'ok',lines:lines};
  if(pl)return {st:'plain',plain:pl};
  return {st:'none'};
}
function loadLyrics(t){
  if(!P_.ly||t.lyReq)return;
  t.lyReq=true;t.lyr={st:'load'};
  var enc=encodeURIComponent,d=Math.round(au.duration||0);
  var fin=function(j){t.lyr=lyNorm(j);if(tracks[idx]===t)lyUi()};
  var get=function(u){return fetch(u).then(function(r){if(!r.ok)throw 0;return r.json()})};
  if(NAT){
    get('https://app.local/lyrics?t='+enc(t.name)+'&a='+enc(t.artist||'')+'&d='+d).then(fin,function(){t.lyReq=false;fin(null)});
    return;
  }
  var q=function(){return get('https://lrclib.net/api/search?q='+enc((t.artist?t.artist+' ':'')+t.name)).then(function(a){return a.filter(function(x){return x.syncedLyrics})[0]||a[0]||null})};
  (t.artist&&d?get('https://lrclib.net/api/get?artist_name='+enc(t.artist)+'&track_name='+enc(t.name)+'&duration='+d).catch(q):q()).then(fin,function(){fin(null)});
}
function lyUi(){
  var t=tracks[idx];
  $('lyBtn').classList.toggle('none',!!(t&&t.lyr&&t.lyr.st==='none'));
  if(lyOn)lyRender();
}
function lyTrack(){
  var t=tracks[idx];
  $('lyBtn').classList.toggle('none',!!(t&&t.lyr&&t.lyr.st==='none'));
  if(lyOn){lyRender();if(t)loadLyrics(t)}
}
function lyRender(){
  var t=tracks[idx],b=$('lyb');
  b.innerHTML='';lyLines=[];lyCur=-1;
  $('lyT').textContent=t?t.name:'';$('lyA').textContent=(t&&t.artist)||'';
  var L=t&&t.lyr;
  var msg=function(x){var d=document.createElement('div');d.className='lymsg';d.textContent=x;b.appendChild(d)};
  if(!t)return msg('Трек не выбран');
  if(!L||L.st==='load')return msg('Загрузка текста…');
  if(L.st==='none')return msg('Текст для этого трека не найден');
  if(L.st==='plain'){var p=document.createElement('div');p.className='plain';p.textContent=L.plain;b.appendChild(p);return}
  L.lines.forEach(function(ln){
    var d=document.createElement('div');d.className='ln';
    var ws=ln.ws||ln.text.split(/\s+/).map(function(w){return{w:w}});ln.ws=ws;
    ws.forEach(function(w){var s=document.createElement('span');s.className='w';s.textContent=w.w+' ';d.appendChild(s);w.el=s;w.on=false});
    d.onclick=function(){au.currentTime=ln.t};
    b.appendChild(d);ln.el=d;
  });
  lyLines=L.lines;
  lyTick(true);
}
function lyScroll(el,snap){
  if(!snap&&performance.now()<lyUserT)return;
  var b=$('lyb');
  b.scrollTo({top:el.offsetTop-b.clientHeight*.36+el.offsetHeight/2,behavior:snap?'auto':'smooth'});
}
function lyTick(snap){
  if(!lyLines.length)return;
  var ct=au.currentTime+.12,lo=0,hi=lyLines.length-1,i=-1;
  while(lo<=hi){var m=(lo+hi)>>1;if(lyLines[m].t<=ct){i=m;lo=m+1}else hi=m-1}
  if(i!==lyCur){
    var o=lyLines[lyCur];
    if(o){o.el.classList.remove('act');o.ws.forEach(function(w){w.on=false;w.el.classList.remove('on')})}
    lyCur=i;
    var n=lyLines[i];
    if(n){n.el.classList.add('act');lyScroll(n.el,snap)}
  }
  var ln=lyLines[i];if(!ln)return;
  if(ln.ws[0].t===undefined){
    var end=i+1<lyLines.length?lyLines[i+1].t:ln.t+5,dur=Math.max(.6,Math.min(end-ln.t-.15,12)),tot=0,acc=0;
    ln.ws.forEach(function(w){tot+=w.w.length+1});
    ln.ws.forEach(function(w){w.t=ln.t+dur*acc/tot;acc+=w.w.length+1});
  }
  ln.ws.forEach(function(w){var on=ct>=w.t;if(on!==w.on){w.on=on;w.el.classList.toggle('on',on)}});
}
function lyLoop(){if(!lyOn)return;lyTick();lyRaf=requestAnimationFrame(lyLoop)}
function lyOpen(){
  if(!P_.ly)return;
  var t=tracks[idx];lyOn=true;
  var p=$('lyp');p.style.transform='';p.style.transitionDuration='';p.classList.add('open');
  if(t)loadLyrics(t);
  lyRender();lyBg();
  cancelAnimationFrame(lyRaf);lyLoop();
}
function lyClose(){
  lyOn=false;cancelAnimationFrame(lyRaf);
  var p=$('lyp');p.classList.remove('open');p.style.transform='';p.style.transitionDuration='';
}
$('lyBtn').onclick=lyOpen;
$('lyback').onclick=lyClose;
$('lyPrev').onclick=prev;
$('lyNext').onclick=function(){next(false)};
$('lyPlay').onclick=function(){$('play').onclick()};
$('lyb').addEventListener('touchstart',function(){lyUserT=performance.now()+3500},{passive:true});
$('lyb').addEventListener('wheel',function(){lyUserT=performance.now()+3500},{passive:true});
var lyp=$('lyp'),dx0=null,dy0=0,dm=0,dt0=0,dxl=0,lv=0;
lyp.addEventListener('touchstart',function(e){var t=e.touches[0];dx0=t.clientX;dy0=t.clientY;dm=0;dxl=0;dt0=e.timeStamp;lv=0},{passive:true});
lyp.addEventListener('touchmove',function(e){
  if(dx0===null)return;
  var t=e.touches[0],dx=t.clientX-dx0,dy=t.clientY-dy0;
  if(!dm){if(Math.abs(dx)<10&&Math.abs(dy)<10)return;dm=(dx>0&&dx>Math.abs(dy)*1.2)?1:2}
  if(dm!==1)return;
  if(e.cancelable)e.preventDefault();
  lyp.style.transition='none';
  lyp.style.transform='translateX('+Math.max(0,dx)+'px)';
  var dt=e.timeStamp-dt0;if(dt>0)lv=.6*lv+.4*((dx-dxl)/dt);
  dxl=dx;dt0=e.timeStamp;
},{passive:false});
function lyEnd(){
  var was=dm===1;dx0=null;
  if(!was)return;
  var w=lyp.offsetWidth,close=dxl>w*.3||lv>.6;
  lyp.style.transition='';
  var dist=Math.abs((close?w:0)-dxl),dur=Math.max(160,Math.min(420,dist/Math.max(lv,.5)));
  lyp.style.transitionDuration=dur+'ms';
  if(close){lyp.style.transform='translateX(100%)';setTimeout(lyClose,dur)}
  else lyp.style.transform='';
}
lyp.addEventListener('touchend',lyEnd,{passive:true});
lyp.addEventListener('touchcancel',lyEnd,{passive:true});
/* ---------- effects: snow ---------- */
var fx=$('fx'),fc=fx.getContext('2d'),flakes=[],fxRaf=0,fxW=0,fxH=0,fxT=0;
function fxSize(){
  var d=Math.min(window.devicePixelRatio||1,2);
  fxW=window.innerWidth;fxH=window.innerHeight;
  fx.width=Math.round(fxW*d);fx.height=Math.round(fxH*d);fc.setTransform(d,0,0,d,0,0);
}
function flake(init){return{x:Math.random()*fxW,y:init?Math.random()*fxH:-12,r:1+Math.random()*2.6,v:28+Math.random()*48,p:Math.random()*6.28,a:.4+Math.random()*.5,sw:8+Math.random()*22}}
function fxLoop(t){
  fxRaf=requestAnimationFrame(fxLoop);
  var dt=Math.min(.05,(t-fxT)/1000)||.016;fxT=t;
  fc.clearRect(0,0,fxW,fxH);
  fc.shadowColor='rgba(110,130,170,.55)';fc.shadowBlur=3;
  while(flakes.length<P_.sn)flakes.push(flake(true));
  if(flakes.length>P_.sn)flakes.length=P_.sn;
  for(var i=0;i<flakes.length;i++){
    var f=flakes[i];
    f.y+=f.v*dt*(.5+f.r/4);f.p+=dt*.9;
    if(f.y>fxH+12){flakes[i]=flake(false);continue}
    fc.globalAlpha=f.a;fc.beginPath();fc.arc(f.x+Math.sin(f.p)*f.sw,f.y,f.r,0,6.2832);fc.fillStyle='#fff';fc.fill();
  }
  fc.globalAlpha=1;
}
function fxApply(){
  if(!fc)return;
  cancelAnimationFrame(fxRaf);fxRaf=0;
  fx.style.display=P_.snow?'block':'none';
  if(P_.snow&&!document.hidden){fxSize();fxT=performance.now();fxRaf=requestAnimationFrame(fxLoop)}
  else if(fxW)fc.clearRect(0,0,fxW,fxH);
}
window.addEventListener('resize',function(){if(P_.snow&&fxRaf)fxSize()});
document.addEventListener('visibilitychange',fxApply);
fxApply();
/* ---------- free music search (Openverse, Creative Commons) ---------- */
var srp=$('srp');
$('srBtn').onclick=function(){srp.classList.add('open');setTimeout(function(){$('srq').focus()},330)};
$('srClose').onclick=function(){srp.classList.remove('open')};
function srMsg(t){var l=$('srl');l.innerHTML='';var d=document.createElement('div');d.className='empty';d.textContent=t;l.appendChild(d)}
function srShow(a){
  var l=$('srl');l.innerHTML='';
  if(!a.length)return srMsg('Ничего не найдено. Попробуйте другой запрос.');
  a.forEach(function(it){
    var r=document.createElement('div');r.className='sri';
    var m=document.createElement('div');m.className='m';
    var b=document.createElement('b');b.textContent=it.title||'Без названия';
    var s=document.createElement('span');
    s.textContent=[it.artist,it.dur?fmt(it.dur):'',it.license?'CC '+it.license:''].filter(Boolean).join(' · ');
    m.appendChild(b);m.appendChild(s);
    var btn=document.createElement('button');btn.className='add';btn.textContent=NAT?'Скачать':'Открыть';
    btn.onclick=function(){
      if(NAT){Android.download(it.url,it.title||'track',it.artist||'',it.type||'');btn.textContent='Скачивается…';btn.disabled=true}
      else window.open(it.url,'_blank');
    };
    r.appendChild(m);r.appendChild(btn);l.appendChild(r);
  });
}
function srSearch(){
  var q=$('srq').value.trim();if(!q)return;
  srMsg('Ищу…');
  var url=NAT?'https://app.local/search?q='+encodeURIComponent(q):'https://api.openverse.org/v1/audio/?page_size=20&q='+encodeURIComponent(q);
  fetch(url).then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(j){
    var a=NAT?j.items:(j.results||[]).map(function(x){return{title:x.title,artist:x.creator,url:x.url,type:x.filetype,license:((x.license||'')+' '+(x.license_version||'')).trim().toUpperCase(),dur:Math.round((x.duration||0)/1000)}});
    srShow(a||[]);
  }).catch(function(){srMsg('Не удалось выполнить поиск. Проверьте интернет и попробуйте позже.')});
}
$('srGo').onclick=srSearch;
$('srq').addEventListener('keydown',function(e){if(e.key==='Enter')srSearch()});
window.__dl=function(err){
  if(err){srMsg('Не удалось начать загрузку.');return}
  Array.prototype.forEach.call(document.querySelectorAll('#srl button[disabled]'),function(b){b.textContent='Сохранено'});
  setTimeout(function(){if(window.loadNative)window.loadNative()},2500);
};
/* custom cover per track */
var cvT=null;
function openCv(t){cvT=t;$('cvt').textContent=t.name;$('cvClr').style.display=cvSet[t.key]?'':'none';$('cvm').classList.add('open')}
$('cvX').onclick=function(){$('cvm').classList.remove('open')};
$('cvm').onclick=function(e){if(e.target===this)this.classList.remove('open')};
$('cvPick').onclick=function(){$('cvm').classList.remove('open');$('cvimg').click()};
$('cvClr').onclick=function(){
  $('cvm').classList.remove('open');
  try{localStorage.removeItem('cv:'+cvT.key)}catch(e){}
  delete cvSet[cvT.key];saveCv();render();if(tracks[idx]===cvT)showCover();
};
$('cvimg').onchange=function(e){
  var f=e.target.files[0];e.target.value='';if(!f||!cvT)return;
  var t=cvT,u=URL.createObjectURL(f),im=new Image();
  im.onload=function(){
    var m=Math.min(im.width,im.height),c=document.createElement('canvas');c.width=c.height=480;
    c.getContext('2d').drawImage(im,(im.width-m)/2,(im.height-m)/2,m,m,0,0,480,480);URL.revokeObjectURL(u);
    try{localStorage.setItem('cv:'+t.key,c.toDataURL('image/jpeg',.8));cvSet[t.key]=1;saveCv()}
    catch(x){$('sub').textContent='Не удалось сохранить обложку (нет места)'}
    render();if(tracks[idx]===t)showCover();
  };
  im.src=u;
};
/* background photo */
function applyBg(){
  var d=null;try{d=localStorage.getItem('bg')}catch(e){}
  $('bgimg').style.display=$('bgdim').style.display=d?'block':'none';
  if(d){$('bgimg').style.backgroundImage='url("'+d+'")';$('bgdim').style.opacity=P_.dim/100}
}
$('dim').value=P_.dim;
$('dim').oninput=function(){P_.dim=+this.value;$('bgdim').style.opacity=P_.dim/100};
$('dim').onchange=save;
$('pick').onclick=function(){$('img').click()};
$('unpick').onclick=function(){try{localStorage.removeItem('bg')}catch(e){}applyBg()};
$('img').onchange=function(e){
  var f=e.target.files[0];e.target.value='';if(!f)return;
  var u=URL.createObjectURL(f),im=new Image();
  im.onload=function(){
    var s=Math.min(1,1280/Math.max(im.width,im.height)),c=document.createElement('canvas');
    c.width=Math.round(im.width*s);c.height=Math.round(im.height*s);
    c.getContext('2d').drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);
    try{localStorage.setItem('bg',c.toDataURL('image/jpeg',.82))}catch(x){}
    applyBg();
  };
  im.src=u;
};
applyBg();
/* ---------- device library (Android app) ---------- */
if(NAT){
  window.nativeCmd=function(c){
    if(c==='next')next(false);else if(c==='prev')prev();
    else if(c==='play')au.play().catch(function(){});else if(c==='pause')au.pause();
    else if(c.indexOf('seek:')===0)au.currentTime=parseFloat(c.slice(5))/1000;
  };
  window.loadNative=function(){
    try{
      if(!Android.hasPermission()){empty('Разрешите доступ к музыке<br>в настройках приложения');return}
      var list=JSON.parse(Android.getTracks()),wasEmpty=idx<0,ck=idx>=0&&tracks[idx]?tracks[idx].key:null;
      tracks=[];
      list.forEach(function(t){var q=tidy(t.title||'Без названия',t.artist||'');tracks.push({name:q.name,key:'n'+t.id,artist:q.artist,url:'https://app.local/audio/'+t.id,cover:'https://app.local/art/'+t.id,tagged:true})});
      if(!tracks.length){empty('На устройстве не найдено музыки');return}
      if(wasEmpty)load(0,false);
      else{for(var k=0;k<tracks.length;k++)if(tracks[k].key===ck){idx=k;break}render()}
    }catch(e){}
  };
  if(Android.hasPermission())window.loadNative();else Android.requestPermission();
}else render();
})();
