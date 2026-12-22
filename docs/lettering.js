const targets = document.querySelectorAll('[data-en]:not(title, .sr, .skip), #lang, #comic-setup, #comic-punch, #comic-next span, #empty p, #feed-state');
const graphemes = Intl.Segmenter && new Intl.Segmenter('uk', { granularity: 'grapheme' });
const printing = new Map();

function restore(node) {
  const copy = printing.get(node);
  if (copy?.parentNode === node) node.replaceChildren(copy.firstChild);
  printing.delete(node);
}

export function finishPrinting() {
  for (const node of printing.keys()) restore(node);
}

// A closed disclosure can keep layout boxes but suspend its animation events.
document.addEventListener('toggle', event => {
  if (event.target.matches('details:not([open])')) {
    for (const node of printing.keys()) {
      if (event.target.contains(node)) restore(node);
    }
  }
}, true);

function makeRun(text, reverse) {
  const run = document.createElement('span');
  run.className = 'ink-run';
  run.setAttribute('aria-hidden', 'true');
  const letters = graphemes ? Array.from(graphemes.segment(text), part => part.segment) : Array.from(text);
  const last = Math.max(1, letters.length - 1);
  for (const [index, letter] of letters.entries()) {
    const glyph = document.createElement('span');
    glyph.dataset.glyph = letter;
    glyph.style.setProperty('--beat', (reverse ? last - index : index) / last);
    run.append(glyph);
  }
  return run;
}

function print(node, previous, reverse) {
  // Screen readers get one intact label, not a sequence of isolated letters.
  const copy = document.createElement('span');
  const headline = node.parentElement.id === 'headline';
  copy.className = headline ? 'ink-copy' : 'sr';
  const incoming = makeRun(node.textContent, reverse);
  copy.append(node.firstChild);
  printing.set(node, copy);
  node.append(copy);
  if (headline) {
    const outgoing = makeRun(previous, reverse);
    outgoing.classList.add('ink-out');
    node.append(outgoing);
  }
  node.append(incoming);
  const last = reverse ? incoming.firstChild : incoming.lastChild;
  const done = () => {
    if (printing.get(node) === copy) restore(node);
  };
  last.addEventListener('animationend', done, { once: true });
  last.addEventListener('animationcancel', done, { once: true });
}

export function printTranslation(update) {
  finishPrinting();
  const previous = Array.from(targets, node => node.textContent);
  update();
  const visible = [];
  targets.forEach((node, index) => {
    if (!node.textContent || node.textContent === previous[index]) return;
    if (node.closest('[inert], details:not([open]) > p')) return;
    const box = node.getBoundingClientRect();
    if (box.width && box.bottom > 0 && box.top < innerHeight) visible.push(index);
  });
  const reverse = document.documentElement.lang === 'uk';
  for (const index of visible) print(targets[index], previous[index], reverse);
}
