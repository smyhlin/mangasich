'use strict';
const base = 'https://raw.githubusercontent.com/smyhlin/mangasich/repo/';
const en = {skip:'Skip to content',catalog:'Sources',install:'Installation',kicker:'▰  Open reading room / 01',hero1:'Manga.',hero2:'In Ukrainian.',intro:'Ukrainian sources for Mihon in one repository. Pick your sites and keep reading in the app you know.',how:'Add to Mihon',browse:'Browse sources',collection:'01 / Collection',checking:'Checking the index…',searchLabel:'Search sources',empty:'Nothing found. Try a different name or domain.',setup:'02 / Installation',setupTitle:'One link for every source',step1:'In Mihon, open the extension repository settings.',step2:'Add the MangaSich repository URL.',step3:'Install only the extensions you want to use.',indexLabel:'Repository URL',copy:'Copy',open:'Open in Mihon',switch:'Switching from another repository?',backup:'Back up Mihon first. Android cannot update an installed package using an APK signed by a different key.',independent:'An independent project. We do not host manga or represent Mihon or Keiyoushi.',issues:'Report a problem'};
Object.assign(en, {
  posterStamp: "READERS’ SICH EDITION",
  comicKicker: "03 / Afterword",
  comicTitle: "One more chapter. Then bed.",
  comicIntro: "Three little scenes about manga, manhwa, and a promise no reader has ever kept.",
  secretTitle: "Volume No. 0",
  secretBody: "Easter egg! Borshch buff: +10 stamina. Does not protect against Mondays.",
  comicLabel: "Readers’ Sich",
  comicDirection: "Like manga: right to left."
});
const comics = {
  uk: [
    ["Ще один розділ. І спати.", "Ти це казав на початку арки."],
    ["Там далеко до наступної панелі?", "То манхва. Ще дві зупинки вниз."],
    ["Я переродився в іншому світі. Яке моє перше завдання?", "Знайди, де тут перемкнути мову на українську."]
  ],
  en: [
    ["One more chapter. Then bed.", "You said that at the start of the arc."],
    ["How far to the next panel?", "It’s manhwa. Two more stops down."],
    ["I woke up in another world. What’s my first quest?", "Find the Ukrainian language setting."]
  ]
};
let comicIndex = 0;
const uk = Object.fromEntries([...document.querySelectorAll('[data-i]')].map(e => [e.dataset.i,e.textContent]));
const planned = [['ComixTopia','comixtopia.in.ua'],['DGManga','dgmanga.app'],['Faust','faust-web.com'],['HoneyManga','honey-manga.com.ua'],['MANGA/in/UA','manga.in.ua'],['Mangarama','mangarama.com.ua'],['UAManga','uamanga.com'],['Zenko','zenko.online']].map(([name,domain]) => ({name,homeUrl:'https://'+domain}));
const q = s => document.querySelector(s);
let locale = new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'uk';
let rows = planned, state = 'checking';
const normalize = s => s.toLowerCase().trim().replace(/\s+/gu,' ');
function web(s){try{const u = new URL(s);return u.protocol==='https:'&&!u.username&&!u.password?u:null;}catch{return null;}}
function render(){
  const root=q('#cards'), needle=normalize(q('#search').value);
  root.replaceChildren();
  for(const row of rows){
    const home=web(row.homeUrl);
    if(!home || !normalize(row.name+' '+home.hostname).includes(needle)) continue;
    const card=document.createElement('article'), mark=document.createElement('span'), title=document.createElement('h3'), link=document.createElement('a'), info=document.createElement('div');
    card.className='card';mark.className='mark';mark.setAttribute('aria-hidden','true');
    mark.textContent=row.name.slice(0,2).toUpperCase();title.textContent=row.name;link.textContent=home.hostname;link.href=home.href;
    if(row.icon?.startsWith(base+'icon/')){
      const img=document.createElement('img');img.alt='';img.loading='lazy';img.src=row.icon;img.addEventListener('error',()=>img.remove(),{once:true});mark.append(img);
    }
    info.append(title,link);card.append(mark,info);root.append(card);
  }
  const empty=q('#empty');
  empty.hidden=root.childElementCount!==0;
  const secretTerm=['борщ','borshch','borscht'].includes(needle);
  empty.textContent=secretTerm
    ? (locale==='uk'?'У каталозі борщу нема. Перевір Том №0.':'No borshch in the catalog. Check Volume No. 0.')
    : (locale==='uk'?uk.empty:en.empty);
  q('#feed-state').textContent=state==='ready'?(locale==='uk'?rows.length+' українських джерел опубліковано':rows.length+' Ukrainian sources published'):state==='waiting'?(locale==='uk'?'Публічний індекс поки недоступний':'The public feed is not available yet'):(locale==='uk'?uk.checking:en.checking);
}
function renderComic(){
  const [setup,punch] = comics[locale][comicIndex];
  q('#comic-setup').textContent=setup;
  q('#comic-punch').textContent=punch;
  q('#comic-count').textContent=String(comicIndex+1).padStart(2,'0')+' / 03';
  q('#comic-panel').dataset.panel=String(comicIndex+1);
  const last=comicIndex===comics[locale].length-1;
  q('#comic-next').textContent=locale==='uk'?(last?'↺ Спочатку':'← Далі'):(last?'↺ Back to start':'← Next panel');
}
function language(){
  document.documentElement.lang=locale;document.title=locale==='uk'?'МанґаСіч · Українські джерела для Mihon':'MangaSich · Ukrainian sources for Mihon';
  for(const node of document.querySelectorAll('[data-i]')){
    if(node.id!=='feed-state')node.textContent=(locale==='uk'?uk:en)[node.dataset.i];
  }
  q('#lang').textContent=locale==='uk'?'EN':'УКР';q('#lang').setAttribute('aria-label',locale==='uk'?'Read in English':'Читати українською');q('#search').placeholder=locale==='uk'?'Назва або домен':'Extension name or domain';q('#copy-state').textContent='';render();renderComic();
}
q('#lang').addEventListener('click',()=>{locale=locale==='uk'?'en':'uk';const url=new URL(location.href);if(locale==='en')url.searchParams.set('lang','en');else url.searchParams.delete('lang');history.replaceState(null,'',url);language();});
q('#search').addEventListener('input',render);
q('#copy').addEventListener('click',async()=>{
  try{await navigator.clipboard.writeText(base+'index.pb');q('#copy-state').textContent=locale==='uk'?'Адресу скопійовано.':'Repository URL copied.';}
  catch{q('#index').focus();q('#index').select();q('#copy-state').textContent=locale==='uk'?'Адресу виділено. Скопіюй її вручну.':'URL selected. Copy it manually.';}
});
q('#comic-next').hidden=false;
q('#comic-next').addEventListener('click',()=>{
  comicIndex=(comicIndex+1)%comics[locale].length;
  renderComic();
});
language();
(async()=>{
  const timeout=AbortSignal.timeout(8000);
  try{
    const [meta,pb]=await Promise.all([fetch(base+'index.json',{signal:timeout}),fetch(base+'index.pb',{method:'HEAD',signal:timeout})]);
    if(!meta.ok||!pb.ok)throw Error('Missing feed');
    const obj=await meta.json();
    const entries=obj.extensionList?.extensions ?? [];
    if(!/^[a-f0-9]{64}$/i.test(obj.signingKey) || !entries.length || !entries.every(e=>e.resources?.apkUrl?.startsWith(base+'apk/') && e.sources?.length && e.sources.every(s=>s.language==='uk' && typeof s.name==='string' && web(s.homeUrl))))throw Error('Bad feed');
    rows=entries.flatMap(e=>e.sources.map(s=>({name:s.name,homeUrl:s.homeUrl,icon:e.resources.iconUrl})));
    state='ready';q('#copy').disabled=false;q('#open').hidden=false;q('#open').href='tachiyomi://add-repo?url='+encodeURIComponent(base+'index.pb');
  }catch{state='waiting';}
  render();
})();
