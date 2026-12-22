import { initCatalog } from './catalog.js?v=ink-1';

const page = document.documentElement;
const find = id => document.getElementById(id);
const systemTheme = matchMedia('(prefers-color-scheme: dark)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const menuToggle = find('menu-toggle');
const language = find('lang');
const address = find('index');
const translations = Array.from(document.querySelectorAll('[data-en]'), node => ({
  node, uk: node.textContent, en: node.dataset.en,
}));
const panels = [
  {
    image: 'bed',
    uk: ['Ще один розділ. І спати.', 'Ти це казала ще на початку арки.'],
    en: ['One more chapter. Then bed.', 'You said that at the start of the arc.'],
  },
  {
    image: 'tram',
    uk: ['Далеко ще до наступного кадру?', 'Це манхва. Ще дві зупинки вниз.'],
    en: ['How far to the next panel?', 'It’s manhwa. Two more stops down.'],
  },
  {
    image: 'quest',
    uk: ['Я в іншому світі! Яке моє перше завдання?', 'Знайди, де тут перемкнути мову на українську.'],
    en: ['I woke up in another world! What’s my first quest?', 'Find the Ukrainian language setting.'],
  },
];
let panel = 0;

function showPanel() {
  const { image, [page.lang]: [setup, punch] } = panels[panel];
  const last = panel === panels.length - 1;
  const labels = page.lang === 'uk' ? ['Далі', 'Спочатку'] : ['Next', 'Restart'];
  const scene = find('scene');
  scene.srcset = `./art/${image}-small.webp 736w, ./art/${image}.webp 1568w`;
  scene.src = `./art/${image}.webp`;
  find('comic-setup').textContent = setup;
  find('comic-punch').textContent = punch;
  find('comic-count').textContent = [panel + 1, panels.length].map(n => String(n).padStart(2, '0')).join(' / ');
  find('comic-next').querySelector('span').textContent = last ? labels[1] : labels[0];
}

function setLanguage(locale) {
  const english = locale === 'en';
  page.lang = locale;
  for (const translation of translations) translation.node.textContent = translation[locale];
  language.textContent = english ? 'УКР' : 'EN';
  language.lang = english ? 'uk' : 'en';
  language.setAttribute('aria-label', english ? 'Читати українською' : 'Read in English');
  find('search').placeholder = english ? 'Source name or domain' : 'Назва або домен';
  find('copy-state').textContent = '';
  find('qr').src = english ? './art/install-en.png' : './art/install.png';
  find('qr').alt = english ? 'Installation page QR code' : 'QR-код сторінки встановлення';
  showPanel();
}

function setTheme(dark) {
  page.dataset.theme = dark ? 'dark' : 'light';
  find('theme').setAttribute('aria-pressed', String(dark));
  find('night-cover').media = dark ? 'all' : 'not all';
  document.querySelector('meta[name="theme-color"]').content = dark ? '#0c1019' : '#fffdf6';
}

function setMenu(open) {
  menuToggle.setAttribute('aria-expanded', String(open));
  find('main').inert = open;
  find('comic').inert = open;
  if (open) find('menu').querySelector('a').focus();
}

setTheme(systemTheme.matches);
setLanguage(new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'uk');
const translateCatalog = initCatalog();

const links = [...find('menu').querySelectorAll('a')];
let activeLink;
function markSection() {
  const next = links.findLast(link => document.querySelector(link.hash).getBoundingClientRect().top <= innerHeight / 3);
  if (next === activeLink) return;
  activeLink?.removeAttribute('aria-current');
  next?.setAttribute('aria-current', 'location');
  activeLink = next;
}

markSection();
window.addEventListener('scroll', markSection);
window.addEventListener('resize', markSection);

language.addEventListener('click', () => {
  const url = new URL(location.href);
  const english = page.lang !== 'en';
  if (english) url.searchParams.set('lang', 'en');
  else url.searchParams.delete('lang');
  history.replaceState(null, '', url);
  setLanguage(english ? 'en' : 'uk');
  translateCatalog();
});

function toggleTheme() {
  setTheme(page.dataset.theme !== 'dark');
}

function turnPage() {
  const cover = document.querySelector('.hero__bg');
  // Firefox can reject decode() while <picture> switches to a cached source.
  return new Promise(resolve => {
    function finish() {
      cover.removeEventListener('load', finish);
      cover.removeEventListener('error', finish);
      resolve();
    }
    cover.addEventListener('load', finish);
    cover.addEventListener('error', finish);
    toggleTheme();
  });
}

systemTheme.addEventListener('change', event => setTheme(event.matches));
find('theme').addEventListener('click', () => {
  if (reducedMotion.matches || !document.startViewTransition) {
    toggleTheme();
    return;
  }
  document.startViewTransition(turnPage);
});

menuToggle.addEventListener('click', () => setMenu(menuToggle.getAttribute('aria-expanded') !== 'true'));
document.querySelector('.nav').addEventListener('click', event => {
  if (event.target.closest('a')) setMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') {
    setMenu(false);
    menuToggle.focus();
  }
});
matchMedia('(max-width: 950px)').addEventListener('change', () => setMenu(false));

address.addEventListener('click', () => address.select());
find('copy').addEventListener('click', async () => {
  const status = find('copy-state');
  try {
    await navigator.clipboard.writeText(address.value);
    status.textContent = page.lang === 'uk' ? 'Адресу скопійовано.' : 'Repository URL copied.';
  } catch {
    address.focus();
    address.select();
    status.textContent = page.lang === 'uk' ? 'Адресу виділено. Скопіюй її вручну.' : 'URL selected. Copy it manually.';
  }
});

for (const [id, direction] of [['comic-next', 1], ['comic-prev', -1]]) {
  find(id).hidden = false;
  find(id).addEventListener('click', () => {
    panel = (panel + direction + panels.length) % panels.length;
    showPanel();
  });
}
find('secret-link').addEventListener('click', () => { find('secret').open = true; });
