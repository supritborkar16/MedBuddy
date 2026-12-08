// Builds index.html and app.html from their .src files and screens.html.
//   <!--@id-->                  the screen between <!--screen:id--> and <!--/id--> in screens.html
//   <tok c="#hex" f="tablet" s="sm|lg">   a dose token: the form's glyph on the colour picked for that medicine
//   <!--nav:home|medicines|timeline:labels|bubble|crimson|dock-->   the nav bar with that tab on, in that look
//   <!--gen:heat-->             the 15-week heat map of doses taken
import { readFileSync, writeFileSync } from 'node:fs';
const read = f => readFileSync(new URL(f, import.meta.url), 'utf8');

const tok = (attrs) => {
  const a = Object.fromEntries([...attrs.matchAll(/(\w+)(?:="([^"]*)")?/g)].map(m => [m[1], m[2] ?? true]));
  const cls = ['mb-tok', a.s && `mb-tok--${a.s}`].filter(Boolean).join(' ');
  return `<span class="${cls}" style="--t:${a.c || '#d63a4a'}"><svg viewBox="8 8 24 24" aria-hidden="true"><use class="g" href="#g-${a.f || 'tablet'}"/></svg></span>`;
};

const ICON = {
  home: '<path d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z"/>',
  medicines: '<rect x="6.5" y="3.5" width="11" height="3.5" rx="1"/><path d="M7.5 7h9v12a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2z"/><path d="M12 11.5v5M9.5 14h5"/>',
  timeline: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8.5 3v4M15.5 3v4"/><path d="M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01" stroke-width="2.4"/>',
};
const LABEL = { home: 'Home', medicines: 'Medicines', timeline: 'Timeline' };
const nav = (on, look) => `<div class="mb-nav mb-nav--${look}">` +
  Object.keys(ICON).map(k => `<span class="mb-navi${k === on ? ' is-on' : ''}"><svg viewBox="0 0 24 24">${ICON[k]}</svg><b>${LABEL[k]}</b></span>`).join('') + '</div>';

// 15 weeks, Monday rows first; today is Monday 7 December, the last column's top cell
const heat = () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  const days = ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'];
  let out = '';
  for (let r = 0; r < 7; r++) {
    out += `<b>${days[r]}</b>`;
    for (let c = 0; c < 15; c++) {
      if (c === 14 && r > 0) { out += '<i class="fu"></i>'; continue; }
      const x = rnd();
      let l = x < .62 ? 4 : x < .82 ? 3 : x < .92 ? 2 : x < .97 ? 1 : 0;
      if (c === 14 && r === 0) l = 3;              // today, 3 of 4 so far
      const sel = c === 13 && r === 3 ? ' is-sel' : '';  // Thursday 3 December, shown in the tip
      if (sel) l = 3;
      out += `<i class="l${l}${sel}"></i>`;
    }
  }
  return `<div class="mb-heat" aria-hidden="true">${out}</div>`;
};

const expand = s => s
  .replace(/<tok\s*([^>]*)>/g, (m, a) => tok(a))
  .replace(/<!--nav:(\w+):(\w+)-->/g, (m, on, look) => nav(on, look))
  .replace(/<!--gen:heat-->/g, heat);

const src = read('screens.html');
const screens = Object.fromEntries([...src.matchAll(/<!--screen:(\w+)-->([\s\S]*?)<!--\/\1-->/g)].map(m => [m[1], expand(m[2].trim())]));
for (const [from, to] of [['index.src.html', 'index.html'], ['app.src.html', 'app.html']]) {
  const html = read(from);
  const out = expand(html.replace(/<!--@(\w+)-->/g, (m, id) => {
    if (!screens[id]) throw new Error(`${from}: no screen "${id}"`);
    return screens[id];
  }));
  if (/<tok\b|<!--(nav|gen):/.test(out)) throw new Error(`${to}: a shorthand was left unexpanded`);
  writeFileSync(new URL(to, import.meta.url), out);
  console.log(`${to}: ${[...html.matchAll(/<!--@(\w+)-->/g)].length} screens`);
}
