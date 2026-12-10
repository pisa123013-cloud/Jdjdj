(function(){
var $=function(i){return document.getElementById(i)},au=$('a'),ls=$('list'),S=$('settings');
var NAT=!!window.Android;
var tracks=[],idx=-1,shuffle=false,repeat=false,seen={};
var P_={covers:true,web:true,repl:true,mode:'auto',acc:null,dim:55};
try{var sv=JSON.parse(localStorage.getItem('prefs')||'{}');for(var k in sv)P_[k]=sv[k]}catch(e){}
function save(){try{localStorage.setItem('prefs',JSON.stringify(P_))}catch(e){}}
var PLAY='M8 5v14l11-7z',PAUSE='M6 5h4v14H6zM14 5h4v14h-4z';
function fmt(s){if(!isFinite(s))return'0:00';s=Math.floor(s);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
function clean(n){return n.replace(/\.[^.]+$/,'').replace(/_/g,' ')}
function empty(m){ls.innerHTML='<div class="empty">'+m+'</div>'}
function render(){
  if(!tracks.length){empty(NAT?'Загрузка музыки…':'Откройте настройки<br>и добавьте музыку');return}
  ls.innerHTML='';
  tracks.forEach(function(t,i){
    var b=document.createElement('button');b.className='item'+(i===idx?' cur':'');
    var n=document.createElement('span');n.textContent=i+1;
    var s=document.createElement('span');s.textContent=t.name;
    b.appendChild(n);b.appendChild(s);b.onclick=function(){load(i,true)};ls.appendChild(b);
  });
}
/* ---------- covers ---------- */
function showCover(){
  var t=tracks[idx],d=$('disc');
  d.style.backgroundImage='';d.classList.remove('cov');
  if(!P_.covers||!t)return;
  var enc=encodeURIComponent;
  var w=function(l){return 'https://app.local/web?t='+enc(t.name)+'&a='+enc(t.artist||'')+(l?'&l=1':'')};
  var s=[];
  if(NAT&&P_.web){
    if(P_.repl){s.push(w(0));if(t.cover)s.push(t.cover)}else{if(t.cover)s.push(t.cover);s.push(w(0))}
    s.push(w(1));
  }else if(t.cover)s.push(t.cover);
  (function next(i){
    if(i>=s.length)return;
    var im=new Image();
    im.onload=function(){if(tracks[idx]===t&&P_.covers){d.style.backgroundImage='url("'+s[i]+'")';d.classList.add('cov')}};
    im.onerror=function(){next(i+1)};
    im.src=s[i];
  })(0);
}
function meta(){
  var t=tracks[idx];if(!t)return;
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
    if(r.title)t.name=r.title;
    if(r.artist)t.artist=r.artist;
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
    tracks.push({name:clean(f.name),file:f,url:URL.createObjectURL(f)});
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
au.onplay=function(){if(NAT)Android.setPlaying(true);document.body.classList.add('playing');$('pi').setAttribute('d',PAUSE)};
au.onpause=function(){if(NAT)Android.setPlaying(false);document.body.classList.remove('playing');$('pi').setAttribute('d',PLAY)};
au.onended=function(){next(true)};
au.onloadedmetadata=function(){$('dur').textContent=fmt(au.duration)};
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
function range(){return Math.min(innerWidth*.52,220)+28+76}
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
  var t=e.touches[0];
  cancelAnimationFrame(anim);justDragged=false;
  g={y0:t.clientY,p0:SP,ly:t.clientY,lt:e.timeStamp,v:0,fromList:fromList,drag:false,st:ls.scrollTop};
}
function gMove(e){
  if(!g)return;
  var t=e.touches[0],dy=t.clientY-g.y0;
  if(!g.drag){
    if(Math.abs(dy)<8)return;
    if(!g.fromList)g.drag=true;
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
  if(SP>.5){animTo(0,380);return 1}
  return 0;
};
function row(label,key){
  var b=document.createElement('button');b.className='trow';b.innerHTML='<span>'+label+'</span><i></i>';
  var u=function(){b.classList.toggle('on',!!P_[key])};
  b.onclick=function(){P_[key]=!P_[key];save();u();showCover()};
  u();$('tg').appendChild(b);
}
row('Показывать обложки','covers');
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
  Array.prototype.forEach.call($('swt').children,function(b){b.classList.toggle('on',b.getAttribute('data-c')===P_.acc)});
  if(!P_.acc)return;
  var H=Math.round(hex2hsl(P_.acc)[0]);
  var dark=P_.mode==='dark'||(P_.mode==='auto'&&matchMedia('(prefers-color-scheme: dark)').matches);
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
['#e53935','#fb8c00','#fdd835','#43a047','#00acc1','#1e88e5','#5e35b1','#d81b60','#8d6e63','#546e7a','#ececea','#101010'].forEach(function(c){
  var b=document.createElement('button');b.style.background=c;b.setAttribute('data-c',c);b.setAttribute('aria-label',c);
  b.onclick=function(){P_.acc=c;var h=hex2hsl(c);$('hue').value=h[0];$('lig').value=Math.max(25,Math.min(75,h[2]));save();applyTheme()};
  $('swt').appendChild(b);
});
Array.prototype.forEach.call($('mode').children,function(b){b.onclick=function(){P_.mode=b.getAttribute('data-m');save();applyTheme()}});
function fromSliders(){P_.acc=hsl2hex(+$('hue').value,70,+$('lig').value);save();applyTheme()}
$('hue').oninput=fromSliders;$('lig').oninput=fromSliders;
$('rst').onclick=function(){P_.acc=null;save();applyTheme()};
if(P_.acc){var hh0=hex2hsl(P_.acc);$('hue').value=hh0[0];$('lig').value=Math.max(25,Math.min(75,hh0[2]))}
try{matchMedia('(prefers-color-scheme: dark)').addEventListener('change',applyTheme)}catch(e){}
applyTheme();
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
  window.loadNative=function(){
    try{
      if(!Android.hasPermission()){empty('Разрешите доступ к музыке<br>в настройках приложения');return}
      var list=JSON.parse(Android.getTracks()),wasEmpty=idx<0;
      tracks=[];
      list.forEach(function(t){tracks.push({name:t.title||'Без названия',artist:t.artist,url:'https://app.local/audio/'+t.id,cover:'https://app.local/art/'+t.id,tagged:true})});
      if(!tracks.length){empty('На устройстве не найдено музыки');return}
      if(wasEmpty)load(0,false);else render();
    }catch(e){}
  };
  if(Android.hasPermission())window.loadNative();else Android.requestPermission();
}else render();
})();
