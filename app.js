{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const BM_KEY = 'qpk-bookmarks-v1', LAST_KEY = 'qpk-last-v1';
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
};
let meta = null, cur = 1, hiKey = null;
const files = {};

function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2200); }
const chapter = n => meta.chapters[n - 1];
const sOf = k => +k.split(':')[0];

async function loadFile(n) {
  if (!files[n]) files[n] = getJSON('data/juz' + String(n).padStart(2, '0') + '.json');
  return files[n];
}

function wordHtml(w, marked) {
  // w = [arabic, malay (short), verseKey, prefix mark or '', ayah number or 0, full malay if shortened]
  let h = '';
  if (w[3]) h += '<span class="div" aria-hidden="true">' + esc(w[3]) + '</span>';
  h += '<span class="w" data-k="' + w[2] + '" data-f="' + esc(w[5] || w[1]) + '"><span class="a">' + esc(w[0]) + '</span><span class="m">' + esc(meaning(w[1], w[5])) + '</span></span>';
  if (w[4]) {
    h += '<button class="end' + (marked.has(w[2]) ? ' bm' : '') + '" data-k="' + w[2] + '" title="Ayat ' + w[2] + ': ketik untuk tanda" aria-label="Ayat ' + w[2] + ', ketik untuk tanda">\u06DD' + arNum(w[4]) + '</button>';
    if (meta.sajdah.includes(w[2])) h += '<span class="sajdah">Sajdah</span>';
  }
  return h;
}
// Malay wording: 'full' = the meaning as written, 'short' = the shortened meaning (default),
// 'shorter' = the shortened meaning with Wafi's extra rules (numbers for doubled words, common
// abbreviations, everyday words). "Yang" with a capital (as in Yang Maha Pemurah) is left as it is.
const SHORTER = [
  [/\b([A-Za-z]+)-\1\b/g, '$12'], [/\bdan lain-lain\b/g, 'dll'], [/\blebih kurang\b/g, 'lbh krg'],
  [/\bbagaimana\b/g, 'mcm mana'], [/\bmacam mana\b/g, 'mcm mana'], [/\bkenapa\b/g, 'knp'],
  [/\bdengan\b/g, 'dgn'], [/\byang\b/g, 'yg'], [/\buntuk\b/g, 'utk'], [/\bkepada\b/g, 'kpd'], [/\bdaripada\b/g, 'drpd'],
  [/\bdalam\b/g, 'dlm'], [/\bjangan\b/g, 'jgn'], [/\bjanganlah\b/g, 'jgnlah'], [/\bboleh\b/g, 'blh'], [/\bsahaja\b/g, 'je'],
  [/\bsudah\b/g, 'dah'], [/\btelah\b/g, 'dah'], [/\btlh\b/g, 'dah'], [/\bhendak\b/g, 'nak'], [/\btidak\b/g, 'tak'],
  [/\bcontoh\b/g, 'cth'], [/\bnombor\b/g, 'no'], [/\bmereka\b/g, 'mrk'], [/\borang2\b/g, 'org2'], [/\borang\b/g, 'org']
];
function meaning(short, full) {
  const m = settings.wording;
  if (m === 'full') return full || short;
  if (m !== 'shorter') return short;
  let t = short;
  for (const [re, to] of SHORTER) t = t.replace(re, to);
  return t;
}
const arNum = n => String(n).replace(/[0-9]/g, d => String.fromCharCode(0x660 + +d));

function pageEl(p, rows) {
  const marked = new Set(store.get(BM_KEY, []).filter(b => b.k).map(b => b.k));
  let html = '';
  for (const r of rows) {
    if (r.h) {
      const c = chapter(r.h);
      html += '<div class="row surah"><div class="sn">' + esc(c.ar) + '</div><div class="sm">' + esc(c.name) + ' · ' + esc(c.ms) + ' · ' + c.verses + ' ayat</div></div>';
    } else if (r.b) {
      html += '<div class="row ln bism">' + meta.bismillah.map(x => '<span class="w" data-f="' + esc(x[1]) + '"><span class="a">' + esc(x[0]) + '</span><span class="m">' + esc(meaning(x[1], null)) + '</span></span>').join('') + '</div>';
    } else {
      html += '<div class="row ln" data-l="' + r.n + '">' + r.w.map(w => wordHtml(w, marked)).join('') + '</div>';
    }
  }
  const ss = [...new Set(rows.flatMap(r => r.w ? r.w.map(w => sOf(w[2])) : []))];
  const c0 = chapter(ss[0]);
  const el = document.createElement('article');
  el.className = 'page'; el.dataset.p = p;
  el.innerHTML = '<div class="pagehead"><span class="hj"><b class="pnl">' + p + '</b>Juz\' ' + meta.page_juz[p] + '</span><span class="ptop">' + p + '</span><span class="hs">' + esc(ss.map(s => chapter(s).name).join(' · ')) + ' <bdi class="har">' + esc(c0.ar) + '</bdi><b class="pnr">' + p + '</b></span></div>' +
    '<div class="text' + (p <= 2 ? ' opening' : '') + '" dir="rtl" lang="ar">' + html + '</div><div class="pagefoot"><span class="pno">' + p + '</span></div>';
  return el;
}
async function buildPage(p) { const f = await loadFile(meta.page_file[p]); return pageEl(p, f[p] || []); }
const textOf = el => el.querySelector('.text');
function setCur(p) {
  cur = p;
  $('pinfo').textContent = 'Muka surat ' + p + ' / 604';
  $('prev').disabled = p <= 1; $('next').disabled = p >= 604;
  updateMarkBtn();
  store.set(LAST_KEY, { p, t: Date.now() });
  const h = '#muka-' + p;
  try { if (location.hash !== h) history.replaceState(null, '', h); } catch (e) {}
}

// Keep every mushaf line on one row, and every Malay meaning on one line under its word.
// One Arabic size per page, set by the Arabic alone. Each word gets an equal share of the spare width, and its Malay shrinks (to a floor) to fit that share.
const MINFS = 8, PAD = .04, MINM = 4.5;
const baseM = fs => Math.min(11, Math.max(7, fs * .36));
// One size per screen: 8px on wide screens such as iPad landscape (Wafi's choice), smaller on narrow ones.
const malaySize = av => Math.min(8, Math.max(MINM, av / 78));
function fit(t) {
  if (!t || !t.isConnected) return;
  const AV = t.clientWidth; if (!AV) return;
  const lines = [...t.querySelectorAll('.ln')];
  t.classList.remove('wrap'); t.classList.add('measure');
  const MAXFS = settings.arMax;
  t.style.setProperty('--fs', MAXFS + 'px');
  const data = lines.map(l => {
    const items = [];
    for (const c of l.children) {
      if (c.classList.contains('w')) {
        const a = c.firstElementChild, m = c.lastElementChild;
        c.style.width = ''; m.style.fontSize = '10px';
        items.push({ el: c, m, a: a.getBoundingClientRect().width / MAXFS, t: Math.max(1, m.getBoundingClientRect().width) / 10 });
      } else {
        c.style.width = '';
        const w = c.getBoundingClientRect().width, fixed = c.classList.contains('sajdah');
        items.push({ x: true, el: c, per: fixed ? 0 : w / MAXFS, fixed: fixed ? w + 4 : 0 });
      }
    }
    return { l, items };
  });
  t.classList.remove('measure');
  // Arabic alone sets the size and the spacing; the Malay fits inside each word's share of the line.
  const nat = (it, fs) => it.x ? it.per * fs + it.fixed : it.a * fs + 2 * PAD * fs;
  const lineW = (d, fs) => d.items.reduce((s, it) => s + nat(it, fs), 0);
  const target = AV * .985;   // a little slack for rounding in real text layout
  let fs = MAXFS;
  for (let i = 0; i < 10; i++) {
    let need = 0; for (const d of data) need = Math.max(need, lineW(d, fs));
    if (need <= target) break;
    fs = Math.max(MINFS, fs * target / need);
  }
  const bm = () => baseM(fs), opening = t.classList.contains('opening');
  const layout = () => {
    t.style.setProperty('--fs', fs + 'px');
    for (const d of data) {
      const n = lineW(d, fs), short = n < AV * .72 || opening;
      const spare = Math.max(0, (target - n) / d.items.length);
      const extra = short ? Math.min(fs * .3, spare) : spare;
      for (const it of d.items) {
        const w = nat(it, fs) + extra;
        it.el.style.width = w + 'px';
        if (it.x) continue;
      }
      d.l.classList.toggle('short', short);
    }
  };
  // Lay out, then check what the browser really drew. If any line is wider than the page
  // (a font that measures differently, rounding), shrink the Arabic and lay out again.
  for (let i = 0; i < 4; i++) {
    layout();
    let worst = 0;
    for (const d of data) worst = Math.max(worst, d.l.scrollWidth);
    if (worst <= AV + .5 || fs <= MINFS) break;
    fs = Math.max(MINFS, fs * (AV / worst) * .99);
  }
  // One Malay size for the whole screen (Wafi's choice): the same on every word and every page.
  // A meaning that doesn't fit its word ends in "…"; a long press shows it in full.
  const ms = (settings.ms === 'auto' ? malaySize(AV) : settings.ms) + 'px';
  for (const d of data) for (const it of d.items) if (!it.x) it.m.style.fontSize = ms;
}
// Re-fit every page on screen, keeping the page at the top of the view where it was.
function fitAll() {
  const pages = [...$('pages').children]; if (!pages.length) return;
  const top = $('bar').getBoundingClientRect().bottom;
  const anchor = pages.find(el => el.getBoundingClientRect().bottom > top) || pages[0];
  const y0 = anchor.getBoundingClientRect().top;
  pages.forEach(el => fit(textOf(el)));
  if (settings.mode === 'cont') window.scrollBy(0, anchor.getBoundingClientRect().top - y0);
}
let fitTimer = null;
function refit() { clearTimeout(fitTimer); fitTimer = setTimeout(fitAll, 60); }
addEventListener('resize', refit);
try { if (document.fonts) { document.fonts.ready.then(refit); document.fonts.addEventListener('loadingdone', refit); document.fonts.load('34px "KFGQPC Hafs"').then(refit, () => {}); } } catch (e) {}

const S_KEY = 'qpk-settings-v1';
const DEFAULTS = { mode: 'page', tw: 100, pno: 'bottom', pnoPos: 'center', ms: 'auto', arMax: 34, wording: 'short', showMs: true, rules: true };
const settings = Object.assign({}, DEFAULTS, store.get(S_KEY, {}));
if (settings.layout === 'margin' && !store.get(S_KEY, {}).tw) settings.tw = 61;   // older "Bermargin" choice
delete settings.layout;
const STEPS = { ms: ['auto', 5, 6, 7, 8, 9, 10, 11, 12, 14], arMax: [24, 28, 30, 32, 34, 36, 38, 40, 44, 48], tw: [50, 55, 61, 65, 70, 75, 80, 85, 90, 95, 100] };
function applyBody() {
  document.body.classList.toggle('cont', settings.mode === 'cont');
  const b = document.body, side = (100 - settings.tw) / 2;
  b.classList.toggle('margin', settings.tw < 100);
  b.style.setProperty('--side', side + '%');
  b.style.setProperty('--hside', Math.max(3, side * .54) + '%');
  b.classList.toggle('no-ms', !settings.showMs);
  b.classList.toggle('no-rules', !settings.rules);
  ['left', 'center', 'right'].forEach(x => b.classList.toggle('pnopos-' + x, settings.pnoPos === x));
  document.body.classList.toggle('pno-top', settings.pno === 'top');
  document.body.classList.toggle('pno-both', settings.pno === 'both');
}
applyBody();
let token = 0, first = 0, last = 0, busy = false;
function show(p, key) { return settings.mode === 'cont' ? showCont(p, key) : showPage(p, key); }
function highlight(key, scroll) {
  hiKey = key || null;
  document.querySelectorAll('.hi').forEach(e => e.classList.remove('hi'));
  if (!hiKey) return false;
  const els = $('pages').querySelectorAll('[data-k="' + hiKey + '"]');
  els.forEach(e => e.classList.add('hi'));
  if (els[0] && scroll) els[0].scrollIntoView({ block: 'center' });
  return !!els[0];
}
async function showPage(p, key) {
  p = Math.max(1, Math.min(604, p | 0)); const tok = ++token; cur = p;
  $('loading').hidden = false;
  try {
    const el = await buildPage(p);
    if (tok !== token) return;
    $('pages').replaceChildren(el); first = last = p;
    $('loading').hidden = true;
    fit(textOf(el)); setCur(p);
    if (!highlight(key, true)) window.scrollTo(0, 0);
  } catch (e) { delete files[meta.page_file[p]]; fail('Muka surat ' + p + ' tidak dapat dimuatkan.', () => show(p, key)); }
}
// Continuous reading: a window of pages around the reader, added and removed as they scroll.
async function showCont(p, key) {
  p = Math.max(1, Math.min(604, p | 0)); const tok = ++token; cur = p; busy = true;
  $('loading').hidden = false;
  try {
    const el = await buildPage(p);
    if (tok !== token) return;
    $('pages').replaceChildren(el); first = last = p;
    $('loading').hidden = true;
    fit(textOf(el)); setCur(p);
    if (!highlight(key, true)) window.scrollTo(0, el.getBoundingClientRect().top + scrollY - $('bar').getBoundingClientRect().bottom);
    if (p > 1) await addAbove(tok);
    while (tok === token && last < 604 && document.documentElement.scrollHeight - (scrollY + innerHeight) < 2 * innerHeight) await addBelow(tok);
  } catch (e) { delete files[meta.page_file[p]]; fail('Muka surat ' + p + ' tidak dapat dimuatkan.', () => show(p, key)); }
  if (tok === token) busy = false;
}
async function addBelow(tok) {
  const el = await buildPage(last + 1); if (tok !== token) return;
  $('pages').append(el); fit(textOf(el)); last++;
}
async function addAbove(tok) {
  const el = await buildPage(first - 1); if (tok !== token) return;
  const box = $('pages'), old = box.firstElementChild, y0 = old.getBoundingClientRect().top;
  box.prepend(el); fit(textOf(el)); first--;
  window.scrollBy(0, old.getBoundingClientRect().top - y0);
}
function dropFar() {
  const box = $('pages');
  while (last - first > 8) {
    if (cur - first > last - cur) {
      const old = box.children[1], y0 = old.getBoundingClientRect().top;
      box.firstElementChild.remove(); first++;
      window.scrollBy(0, old.getBoundingClientRect().top - y0);
    } else { box.lastElementChild.remove(); last--; }
  }
}
let ticking = false;
addEventListener('scroll', () => {
  if (settings.mode !== 'cont' || ticking || !meta) return;
  ticking = true;
  requestAnimationFrame(async () => {
    ticking = false;
    const line = $('bar').getBoundingClientRect().bottom + innerHeight * .3;
    for (const el of $('pages').children) { const r = el.getBoundingClientRect(); if (r.top <= line && r.bottom > line) { if (+el.dataset.p !== cur) setCur(+el.dataset.p); break; } }
    if (busy) return;
    const tok = token; busy = true;
    try {
      if (last < 604 && document.documentElement.scrollHeight - (scrollY + innerHeight) < 1.5 * innerHeight) await addBelow(tok);
      else if (first > 1 && scrollY < innerHeight) await addAbove(tok);
      if (tok === token) dropFar();
    } catch (e) {}
    if (tok === token) busy = false;
  });
}, { passive: true });

function fail(msg, retry) {
  const el = $('loading'); el.hidden = false; el.textContent = msg + ' ';
  if (retry) { const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Cuba lagi'; b.addEventListener('click', retry); el.append(document.createElement('br'), b); }
}
function getJSON(u) {
  return new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('timeout')), 25000);
    fetch(u).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(j => { clearTimeout(t); res(j); }, e => { clearTimeout(t); rej(e); });
  });
}
window.addEventListener('error', e => { if (!meta) fail('Laman gagal dimulakan (' + (e.message || 'ralat') + ').', () => location.reload()); });

// ---------- bookmarks ----------
function bms() { return store.get(BM_KEY, []); }
function labelFor(b) {
  if (b.k) { const c = chapter(sOf(b.k)); return c.name + ' ' + b.k + ' · muka surat ' + b.p; }
  return 'Muka surat ' + b.p + ' · Juz ' + meta.page_juz[b.p];
}
function updateMarkBtn() {
  const on = bms().some(b => !b.k && b.p === cur);
  $('markBtn').textContent = on ? '★' : '☆';
  $('markBtn').classList.toggle('on', on);
  $('markBtn').setAttribute('aria-label', on ? 'Buang tanda muka surat ini' : 'Tanda muka surat ini');
}
function togglePage() {
  let list = bms(); const i = list.findIndex(b => !b.k && b.p === cur);
  if (i >= 0) { list.splice(i, 1); toast('Tanda muka surat ' + cur + ' dibuang'); }
  else { list.unshift({ p: cur, t: Date.now() }); toast('Muka surat ' + cur + ' ditanda'); }
  if (!store.set(BM_KEY, list)) toast('Pelayar ini tidak membenarkan simpanan');
  updateMarkBtn();
}
function toggleAyah(k) {
  let list = bms(); const i = list.findIndex(b => b.k === k);
  if (i >= 0) { list.splice(i, 1); toast('Tanda ayat ' + k + ' dibuang'); }
  else { list.unshift({ p: meta.verse_page[k], k, t: Date.now() }); toast('Ayat ' + k + ' ditanda'); }
  if (!store.set(BM_KEY, list)) toast('Pelayar ini tidak membenarkan simpanan');
  $('pages').querySelectorAll('.end[data-k="' + k + '"]').forEach(e => e.classList.toggle('bm', i < 0));
}
function openPanel(title, html) { $('panelTitle').textContent = title; $('panelBody').innerHTML = html; $('panel').hidden = false; $('closePanel').focus(); }
function closePanel() { $('panel').hidden = true; }
function showBookmarks() {
  const list = bms(); const last = store.get(LAST_KEY, null);
  let h = '';
  if (last) h += '<ul><li><button class="go" data-p="' + last.p + '"><span>Terakhir dibaca</span><span class="sub">Muka surat ' + last.p + '</span></button></li></ul>';
  if (!list.length) h += '<p class="empty">Belum ada tanda. Ketik ☆ untuk menanda muka surat, atau ketik nombor ayat untuk menanda ayat.</p>';
  else h += '<ul>' + list.map((b, i) => '<li><button class="go" data-p="' + b.p + '"' + (b.k ? ' data-k="' + b.k + '"' : '') + '><span>' + esc(labelFor(b)) + '</span><span class="sub">' + new Date(b.t).toLocaleDateString('ms-MY') + '</span></button><button class="del" data-i="' + i + '" aria-label="Buang tanda">✕</button></li>').join('') + '</ul>';
  openPanel('Tanda', h);
}
function showSettings() {
  const seg = (k, opts) => '<div class="seg" role="group">' + opts.map(([v, t]) => '<button type="button" data-set="' + k + '" data-v="' + v + '" aria-pressed="' + (String(settings[k]) === String(v)) + '">' + t + '</button>').join('') + '</div>';
  const step = (k, label) => '<div class="stepper"><button type="button" data-step="' + k + '" data-d="-1" aria-label="Kurang">−</button><span id="val-' + k + '">' + label() + '</span><button type="button" data-step="' + k + '" data-d="1" aria-label="Tambah">+</button></div>';
  openPanel('Tetapan', '<div class="opts">' +
    '<h3>Cara membaca</h3>' + seg('mode', [['page', 'Muka surat'], ['cont', 'Bersambung']]) +
    '<h3>Lebar teks</h3>' + step('tw', twLabel) + '<p class="sub">Penuh, atau kecilkan untuk ruang kosong di kiri dan kanan (61% sama seperti contoh mushaf).</p>' +
    '<h3>Saiz makna Melayu</h3>' + step('ms', msLabel) + '<p class="sub">Satu saiz untuk semua kalimah. Auto memilih saiz ikut lebar skrin.</p>' +
    '<h3>Saiz maksimum tulisan Arab</h3>' + step('arMax', () => settings.arMax + 'px') + '<p class="sub">Tulisan Arab dikecilkan sendiri jika baris tidak muat.</p>' +
    '<h3>Singkatan makna Melayu</h3>' + seg('wording', [['full', 'Penuh'], ['short', 'Ringkas'], ['shorter', 'Ringkas lagi']]) +
    '<p class="sub">Ringkas lagi: kata ganda jadi angka 2, dgn, yg, utk, kpd, drpd, dlm, tak, dah, nak, je dan lain-lain. Tekan lama kalimah untuk makna penuh.</p>' +
    '<h3>Tunjuk makna Melayu</h3>' + seg('showMs', [['true', 'Ya'], ['false', 'Tidak']]) +
    '<h3>Garisan antara baris</h3>' + seg('rules', [['true', 'Ada'], ['false', 'Tiada']]) +
    '<h3>Nombor muka surat</h3>' + seg('pno', [['bottom', 'Bawah'], ['top', 'Atas'], ['both', 'Atas & bawah']]) +
    seg('pnoPos', [['left', 'Kiri'], ['center', 'Tengah'], ['right', 'Kanan']]) +
    '<p><button type="button" class="reset" data-reset="1">Kembali ke tetapan asal</button></p></div>' + offlineHtml());
  checkOffline();
}
const twLabel = () => settings.tw >= 100 ? 'Penuh' : settings.tw + '%';
const msLabel = () => settings.ms === 'auto' ? 'Auto' : settings.ms + 'px';
function saveSettings(what) {
  store.set(S_KEY, settings); applyBody();
  if (what === 'render') show(cur); else refit();
}
function setOption(k, v) {
  if (v === 'true') v = true; else if (v === 'false') v = false;
  if (settings[k] === v) return;
  settings[k] = v;
  $('panelBody').querySelectorAll('[data-set="' + k + '"]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === String(v)));
  saveSettings(k === 'mode' || k === 'wording' ? 'render' : 'fit');
}
function stepOption(k, d) {
  const list = STEPS[k], i = Math.max(0, list.indexOf(settings[k]));
  const j = Math.max(0, Math.min(list.length - 1, i + d));
  if (j === i && list.indexOf(settings[k]) >= 0) return;
  settings[k] = list[j];
  $('val-' + k).textContent = k === 'tw' ? twLabel() : k === 'ms' ? msLabel() : settings[k] + 'px';
  saveSettings('fit');
}
function showSurahs() {
  openPanel('Surah', offlineHtml() + '<ul>' + meta.chapters.map(c => '<li><button class="go" data-p="' + c.page + '" data-k="' + c.id + ':1"><span>' + c.id + '. ' + esc(c.name) + ' <span class="sub">' + esc(c.ms) + '</span></span><span class="ar">' + esc(c.ar) + '</span></button></li>').join('') + '</ul>');
  checkOffline();
}

// ---------- offline: save every page on this device ----------
const CACHE = 'qpk-v1', OFF_KEY = 'qpk-offline-v1', OFF_SIZE = '4.8 MB';
const FILES = ['./', 'index.html', 'style.css?v=13', 'app.js?v=13', 'manifest.webmanifest', 'data/meta.json',
  ...Array.from({ length: 30 }, (_, i) => 'data/juz' + String(i + 1).padStart(2, '0') + '.json'),
  'fonts/UthmanicHafs-v-3.0.ttf', 'fonts/roboto-condensed-latin-400-normal.woff2',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png'];
let swOK = false, dlBusy = false;
function offlineHtml() {
  if (!swOK) return '';
  const done = store.get(OFF_KEY, null);
  return '<div class="offline"><button id="dlAll" class="dl" type="button">' + (done ? 'Sedia luar talian ✓' : 'Muat turun semua (' + OFF_SIZE + ')') +
    '</button><p class="sub" id="dlMsg">' + (done ? 'Semua 604 muka surat disimpan dalam peranti ini. Ketik untuk muat turun semula.' : 'Simpan semua 604 muka surat supaya boleh dibaca tanpa internet.') + '</p></div>';
}
function checkOffline() {
  if (!swOK || dlBusy || !store.get(OFF_KEY, null)) return;
  caches.open(CACHE).then(c => Promise.all(FILES.map(f => c.match(f)))).then(rs => {
    if (rs.every(Boolean)) return;
    store.set(OFF_KEY, null);
    const b = $('dlAll'), m = $('dlMsg');
    if (b) b.textContent = 'Muat turun semua (' + OFF_SIZE + ')';
    if (m) m.textContent = 'Sebahagian simpanan telah dibuang oleh peranti. Ketik untuk muat turun semula.';
  }).catch(() => {});
}
async function downloadAll() {
  const b = $('dlAll'), m = $('dlMsg'); if (!b || dlBusy) return;
  dlBusy = true; b.disabled = true;
  try {
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    const c = await caches.open(CACHE);
    for (let i = 0; i < FILES.length; i++) {
      const r = await fetch(FILES[i], { cache: 'reload' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      await c.put(FILES[i], r);
      b.textContent = 'Memuat turun… ' + Math.round((i + 1) * 100 / FILES.length) + '%';
    }
    store.set(OFF_KEY, { t: Date.now(), v: CACHE });
    b.textContent = 'Sedia luar talian ✓';
    m.textContent = 'Semua 604 muka surat disimpan dalam peranti ini.';
  } catch (e) {
    b.textContent = 'Muat turun semua (' + OFF_SIZE + ')';
    m.textContent = 'Muat turun terhenti (' + e.message + '). Cuba lagi bila ada internet.';
  }
  dlBusy = false; b.disabled = false;
}

// ---------- search ----------
const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
const stripAl = s => s.replace(/^(al|an|ar|as|at|ad|adh|az|ash)(?=[a-z])/, '');
function search(q) {
  q = q.trim(); const out = [];
  if (!q) return out;
  let m;
  if ((m = q.match(/^(\d{1,3})$/))) {
    const n = +m[1];
    if (n >= 1 && n <= 604) out.push({ p: n, t: 'Muka surat ' + n, s: 'Juz ' + meta.page_juz[n] });
    if (n >= 1 && n <= 114) out.push({ p: chapter(n).page, k: n + ':1', t: 'Surah ' + n + ': ' + chapter(n).name, s: chapter(n).ms });
    if (!out.length) out.push({ hint: 'Muka surat 1 hingga 604, atau surah 1 hingga 114.' });
    return out;
  }
  if ((m = q.match(/^(\d{1,3})\s*[:.\/\s-]\s*(\d{1,3})$/))) {
    const s = +m[1], a = +m[2], c = meta.chapters[s - 1];
    if (!c) return [{ hint: 'Surah ' + s + ' tiada. Nombor surah 1 hingga 114.' }];
    if (a < 1 || a > c.verses) return [{ hint: c.name + ' ada ' + c.verses + ' ayat sahaja.' }];
    const k = s + ':' + a;
    return [{ p: meta.verse_page[k], k, t: c.name + ' ayat ' + a, s: 'Muka surat ' + meta.verse_page[k] }];
  }
  m = q.match(/^(.*?)[\s:]*(\d{1,3})?$/);
  const name = stripAl(norm(m[1] || '')), ay = m[2] ? +m[2] : null;
  if (!name) return [{ hint: 'Taip nombor muka surat, surah:ayat, atau nama surah.' }];
  for (const c of meta.chapters) {
    const a = stripAl(norm(c.name)), b = norm(c.ms);
    if (a.includes(name) || b.includes(name) || name.includes(a)) {
      if (ay && ay >= 1 && ay <= c.verses) { const k = c.id + ':' + ay; out.push({ p: meta.verse_page[k], k, t: c.name + ' ayat ' + ay, s: 'Muka surat ' + meta.verse_page[k] }); }
      else out.push({ p: c.page, k: c.id + ':1', t: c.id + '. ' + c.name, s: c.ms + ' · ' + c.verses + ' ayat · muka surat ' + c.page });
    }
  }
  return out.length ? out.slice(0, 20) : [{ hint: 'Tiada padanan untuk "' + q + '".' }];
}
function showResults(list) {
  const r = $('results');
  if (!list.length) { r.hidden = true; r.innerHTML = ''; return; }
  r.innerHTML = list.map(x => x.hint ? '<p class="hint">' + esc(x.hint) + '</p>' : '<button data-p="' + x.p + '"' + (x.k ? ' data-k="' + x.k + '"' : '') + '><span>' + esc(x.t) + '</span><span class="sub">' + esc(x.s || '') + '</span></button>').join('');
  r.hidden = false;
}

// ---------- events ----------
$('q').addEventListener('input', e => showResults(search(e.target.value)));
$('find').addEventListener('submit', e => { e.preventDefault(); const r = search($('q').value).find(x => !x.hint); if (r) { go(r.p, r.k); } });
$('results').addEventListener('click', e => { const b = e.target.closest('button[data-p]'); if (b) go(+b.dataset.p, b.dataset.k); });
function go(p, k) { $('results').hidden = true; $('q').value = ''; $('q').blur(); closePanel(); show(p, k); }
$('next').addEventListener('click', () => show(cur + 1));
$('prev').addEventListener('click', () => show(cur - 1));
$('markBtn').addEventListener('click', togglePage);
$('listBtn').addEventListener('click', showBookmarks);
$('menuBtn').addEventListener('click', showSurahs);
$('setBtn').addEventListener('click', showSettings);
$('closePanel').addEventListener('click', closePanel);
$('panelBody').addEventListener('click', e => {
  if (e.target.closest('#dlAll')) { downloadAll(); return; }
  const st = e.target.closest('[data-set]');
  if (st) { setOption(st.dataset.set, st.dataset.v); return; }
  const sp = e.target.closest('[data-step]');
  if (sp) { stepOption(sp.dataset.step, +sp.dataset.d); return; }
  if (e.target.closest('[data-reset]')) { Object.assign(settings, DEFAULTS); saveSettings('render'); showSettings(); return; }
  const d = e.target.closest('.del');
  if (d) { const list = bms(); list.splice(+d.dataset.i, 1); store.set(BM_KEY, list); showBookmarks(); updateMarkBtn(); return; }
  const b = e.target.closest('button.go'); if (b) go(+b.dataset.p, b.dataset.k);
});
// Tap the page: full-screen reading view (page only). Tap again: controls back.
// Long-press a word: its full Malay meaning. Tap an ayah number (controls showing): bookmark it.
let pressTimer = null, pressed = false, px = 0, py = 0;
$('pages').addEventListener('pointerdown', e => {
  const w = e.target.closest('.w'); pressed = false; px = e.clientX; py = e.clientY;
  clearTimeout(pressTimer);
  if (w && w.querySelector('.m')) pressTimer = setTimeout(() => { pressed = true; toast(w.dataset.f || w.querySelector('.m').textContent); }, 450);
});
$('pages').addEventListener('pointermove', e => { if (Math.abs(e.clientX - px) + Math.abs(e.clientY - py) > 10) clearTimeout(pressTimer); });
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) $('pages').addEventListener(ev, () => clearTimeout(pressTimer));
$('pages').addEventListener('contextmenu', e => e.preventDefault());
function setImmersive(on) {
  document.body.classList.toggle('immersive', on);
  try {
    const d = document, el = d.documentElement;
    if (on && el.requestFullscreen && !d.fullscreenElement) el.requestFullscreen().catch(() => {});
    if (!on && d.fullscreenElement && d.exitFullscreen) d.exitFullscreen().catch(() => {});
  } catch (e) {}
  refit();
}
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && document.body.classList.contains('immersive')) { document.body.classList.remove('immersive'); refit(); } });
$('pages').addEventListener('click', e => {
  if (pressed) { pressed = false; return; }
  if (!e.target.closest('.page')) return;
  const imm = document.body.classList.contains('immersive');
  const b = e.target.closest('.end');
  if (b && !imm) { toggleAyah(b.dataset.k); return; }
  setImmersive(!imm);
});
document.addEventListener('keydown', e => {
  if (e.target.matches('input,textarea')) { if (e.key === 'Escape') { $('results').hidden = true; e.target.blur(); } return; }
  if (e.key === 'Escape') closePanel();
  if (e.key === 'ArrowLeft') show(cur + 1);   // mushaf opens right to left
  if (e.key === 'ArrowRight') show(cur - 1);
});
let tx = null, ty = null;
$('main').addEventListener('touchstart', e => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
$('main').addEventListener('touchend', e => { if (tx == null || !meta || settings.mode === 'cont') return; const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty; tx = ty = null; if (Math.abs(dx) > 70 && Math.abs(dx) > 2 * Math.abs(dy)) show(cur + (dx > 0 ? 1 : -1)); }, { passive: true });
function fromHash() { const m = location.hash.match(/^#muka-(\d{1,3})$/); return m ? +m[1] : null; }
addEventListener('hashchange', () => { const p = fromHash(); if (p && p !== cur) show(p); });

function start() {
  $('loading').hidden = false; $('loading').textContent = 'Memuatkan muka surat…';
  getJSON('data/meta.json').then(m => {
    meta = m;
    const last = store.get(LAST_KEY, null);
    show(fromHash() || (last && last.p) || 1);
  }).catch(e => fail('Data tidak dapat dimuatkan (' + e.message + ').', start));
}
start();
try { if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').then(() => { swOK = 'caches' in window; }).catch(() => {}); } catch (e) {}
}
