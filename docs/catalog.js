const knownSources = [
  ['ComixTopia', 'comixtopia.in.ua'],
  ['DGManga', 'dgmanga.app'],
  ['Faust', 'faust-web.com'],
  ['HoneyManga', 'honey-manga.com.ua'],
  ['MANGA/in/UA', 'manga.in.ua'],
  ['Mangarama', 'mangarama.com.ua'],
  ['UAManga', 'uamanga.com'],
  ['Zenko', 'zenko.online'],
].map(([name, domain]) => ({ name, home: new URL(`https://${domain}`) }));

function searchKey(value) {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

function httpsUrl(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password) throw Error('Unsafe URL');
  return url;
}

function repoFile(value, directory) {
  return typeof value === 'string' && value.startsWith(directory) &&
    /^[\w-][\w.-]*$/.test(value.slice(directory.length));
}

async function loadSources(address) {
  const index = httpsUrl(address);
  const base = new URL('.', index).href;
  const signal = AbortSignal.timeout(8000);
  const [meta, pb] = await Promise.all([
    fetch(base + 'index.json', { signal, redirect: 'error' }),
    fetch(index, { method: 'HEAD', signal, redirect: 'error' }),
  ]);
  if (!meta.ok || !pb.ok) throw Error('Missing index');

  const feed = await meta.json();
  const extensions = feed.extensionList?.extensions;
  if (typeof feed.signingKey !== 'string' || !/^[a-f0-9]{64}$/i.test(feed.signingKey) ||
      !Array.isArray(extensions) || !extensions.length) throw Error('Invalid index');

  return extensions.flatMap(({ resources, sources, versionName }) => {
    if (!repoFile(resources?.apkUrl, base + 'apk/') || !Array.isArray(sources) || !sources.length) {
      throw Error('Invalid extension');
    }
    const icon = repoFile(resources.iconUrl, base + 'icon/') ? resources.iconUrl : null;
    const version = typeof versionName === 'string' ? versionName.trim() : '';
    return sources.map(({ name, language, homeUrl }) => {
      if (language !== 'uk' || typeof name !== 'string' || !name.trim() || typeof homeUrl !== 'string') {
        throw Error('Invalid source');
      }
      return { name: name.trim(), home: httpsUrl(homeUrl), icon, version };
    });
  });
}

export function initCatalog() {
  const byId = id => document.getElementById(id);
  const address = byId('index').value;
  const template = byId('source-template').content.firstElementChild;
  const cards = byId('cards');
  const search = byId('search');
  const clear = byId('clear-search');
  const empty = byId('empty');
  const status = byId('feed-state');
  const retry = byId('retry');
  const open = byId('open');

  function makeCard({ name, home, icon, version }) {
    const card = template.cloneNode(true);
    card.href = home.href;
    card.querySelector('h3').textContent = name;
    card.querySelector('.domain').textContent = home.hostname;
    card.querySelector('.version').textContent = version ? `v${version}` : '';
    card.querySelector('.source-icon > span').textContent = name.slice(0, 2).toUpperCase();
    const img = card.querySelector('.source-icon > img');
    if (icon) {
      img.addEventListener('error', () => img.remove(), { once: true });
      img.src = icon;
    } else {
      img.remove();
    }
    // A space cannot occur in a search key, so matches stay within one field.
    card.dataset.search = `${searchKey(name)} ${searchKey(home.hostname)}`;
    return card;
  }

  function update() {
    const en = document.documentElement.lang === 'en';
    const query = search.value.trim().toLowerCase();
    const url = query.match(/^https?:\/\/([^/?#]+)/);
    const key = searchKey(url ? url[1] : query);
    const total = cards.childElementCount;
    let matches = 0;
    for (const card of cards.children) {
      card.hidden = query !== '' && (!key || !card.dataset.search.includes(key));
      if (!card.hidden) matches++;
    }
    clear.hidden = !search.value;
    empty.hidden = matches !== 0;
    const secret = !matches && ['борщ', 'borshch', 'borscht'].includes(query);
    byId('secret-link').hidden = !secret;
    if (!matches) {
      empty.querySelector('p').textContent = secret
        ? (en ? 'No borshch in the catalog.' : 'У каталозі борщу немає.')
        : (en ? 'No matches. Try another name or domain.' : 'Нічого не знайдено. Спробуй іншу назву або домен.');
    }

    const found = en ? `Found: ${matches} of ${total}` : `Знайдено: ${matches} із ${total}`;
    const state = status.dataset.state;
    if (state === 'ready') {
      status.textContent = query ? found : (en ? `Published: ${total}` : `Опубліковано: ${total}`);
    } else {
      const message = state === 'checking'
        ? (en ? 'Checking index…' : 'Перевіряємо індекс…')
        : (en ? 'Index unavailable' : 'Індекс недоступний');
      status.textContent = query ? `${message} · ${found}` : message;
    }
  }

  function setState(state) {
    status.dataset.state = state;
    retry.hidden = state !== 'waiting';
    byId('copy').disabled = state !== 'ready';
    open.hidden = state !== 'ready';
    if (state === 'ready') {
      open.href = 'tachiyomi://add-repo?url=' + encodeURIComponent(address);
      byId('count').textContent = String(cards.childElementCount).padStart(2, '0');
    }
    update();
  }

  async function checkFeed() {
    setState('checking');
    let sources;
    try {
      sources = await loadSources(address);
    } catch {
      setState('waiting');
      return;
    }
    cards.replaceChildren(...sources.map(makeCard));
    setState('ready');
  }

  search.addEventListener('input', update);
  clear.addEventListener('click', () => {
    search.value = '';
    update();
    search.focus();
  });
  retry.addEventListener('click', checkFeed);
  cards.replaceChildren(...knownSources.map(makeCard));
  checkFeed();
  return update;
}
