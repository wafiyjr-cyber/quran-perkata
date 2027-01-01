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
  h += '<span class="w" data-k="' + w[2] + '"' + (w[5] ? ' data-f="' + esc(w[5]) + '"' : '') + '><span class="a">' + esc(w[0]) + '</span><span class="m">' + esc(w[1]) + '</span></span>';
  if (w[4]) {
    h += '<button class="end' + (marked.has(w[2]) ? ' bm' : '') + '" data-k="' + w[2] + '" title="Ayat ' + w[2] + ': ketik untuk tanda" aria-label="Ayat ' + w[2] + ', ketik untuk tanda">\u06DD' + arNum(w[4]) + '</button>';
    if (meta.sajdah.includes(w[2])) h += '<span class="sajdah">Sajdah</span>';
  }
  return h;
}
const arNum = n => String(n).replace(/[0-9]/g, d => String.fromCharCode(0x660 + +d));

function render(p, rows) {
  const marked = new Set(store.get(BM_KEY, []).filter(b => b.k).map(b => b.k));
  let html = '';
  for (const r of rows) {
    if (r.h) {
      const c = chapter(r.h);
      html += '<div class="row surah"><div class="sn">' + esc(c.ar) + '</div><div class="sm">' + esc(c.name) + ' · ' + esc(c.ms) + ' · ' + c.verses + ' ayat</div></div>';
    } else if (r.b) {
      html += '<div class="row ln bism">' + meta.bismillah.map(x => '<span class="w"><span class="a">' + esc(x[0]) + '</span><span class="m">' + esc(x[1]) + '</span></span>').join('') + '</div>';
    } else {
      html += '<div class="row ln" data-l="' + r.n + '">' + r.w.map(w => wordHtml(w, marked)).join('') + '</div>';
    }
  }
  $('text').innerHTML = html;
  $('text').classList.toggle('opening', p <= 2);
  const ss = [...new Set(rows.flatMap(r => r.w ? r.w.map(w => sOf(w[2])) : []))];
  const c0 = chapter(ss[0]);
  $('hSurah').innerHTML = esc(ss.map(s => chapter(s).name).join(' · ')) + ' <span class="har">' + esc(c0.ar) + '</span>';
  $('hJuz').textContent = "Juz' " + meta.page_juz[p];
  $('pno').textContent = p;
  $('pinfo').textContent = 'Muka surat ' + p + ' / 604';
  $('prev').disabled = p <= 1; $('next').disabled = p >= 604;
  updateMarkBtn();
}

// Keep every mushaf line on one row, and every Malay meaning on one line under its word.
// One Arabic size per page; a meaning shrinks to fit its word, and only widens the word when it would go below a floor.
const MAXFS = 34, MINFS = 14, PAD = .04;
const baseM = fs => Math.min(11, Math.max(7, fs * .36));
function fit() {
  const t = $('text'); if (!t || $('page').hidden) return;
  const AV = t.clientWidth; if (!AV) return;
  const lines = [...t.querySelectorAll('.ln')];
  t.classList.remove('wrap');
  t.style.setProperty('--fs', MAXFS + 'px');
  const data = lines.map(l => {
    const items = [];
    for (const c of l.children) {
      if (c.classList.contains('w')) {
        const a = c.firstElementChild, m = c.lastElementChild;
        c.style.width = ''; m.style.fontSize = '10px';
        items.push({ el: c, m, a: a.getBoundingClientRect().width / MAXFS, t: Math.max(1, m.getBoundingClientRect().width) / 10 });
      } else {
        const w = c.getBoundingClientRect().width, fixed = c.classList.contains('sajdah');
        items.push({ x: true, per: fixed ? 0 : w / MAXFS, fixed: fixed ? w + 4 : 0 });
      }
    }
    return { l, items };
  });
  const box = (it, fs, minm) => Math.max(it.a * fs + 2 * PAD * fs, it.t * Math.min(minm, baseM(fs)) + 2);
  const lineW = (d, fs, minm) => d.items.reduce((s, it) => s + (it.x ? it.per * fs + it.fixed : box(it, fs, minm)), 0);
  const solve = minm => {
    let fs = MAXFS, need = 0;
    for (let i = 0; i < 10; i++) {
      need = 0; for (const d of data) need = Math.max(need, lineW(d, fs, minm));
      if (need <= AV + .5) break;
      fs = Math.max(MINFS, fs * AV / need);
    }
    return [fs, need];
  };
  const thr = Math.max(16, .85 * solve(0)[0]);
  let fs = MAXFS, need = 0, minm = 0;
  for (minm of [11, 10, 9, 8, 7.5, 7, 6.5, 6, 5.5, 5, 4.5]) { [fs, need] = solve(minm); if (fs >= thr - .01 && need <= AV + .5) break; }
  t.style.setProperty('--fs', fs + 'px');
  const bm = baseM(fs); let over = false;
  for (const d of data) {
    let s = 0;
    for (const it of d.items) {
      if (it.x) { s += it.per * fs + it.fixed; continue; }
      const b = box(it, fs, minm);
      it.el.style.width = b + 'px';
      it.m.style.fontSize = Math.min(bm, (b - 2) / it.t) + 'px';
      s += b;
    }
    if (s > AV + .5) over = true;
    d.l.classList.toggle('short', s < AV * .72 || t.classList.contains('opening') || d.l.classList.contains('bism'));
  }
  t.classList.toggle('wrap', over);
}
let fitTimer = null;
function refit() { clearTimeout(fitTimer); fitTimer = setTimeout(fit, 60); }
addEventListener('resize', refit);
try { document.fonts && document.fonts.ready.then(refit); } catch (e) {}

async function show(p, key) {
  p = Math.max(1, Math.min(604, p | 0)); cur = p; hiKey = key || null;
  $('loading').hidden = false;
  try {
    const f = await loadFile(meta.page_file[p]);
    if (cur !== p) return;
    render(p, f[p] || []);
    $('page').hidden = false; $('loading').hidden = true;
    fit();
    store.set(LAST_KEY, { p, t: Date.now() });
    const h = '#muka-' + p;
    try { if (location.hash !== h) history.replaceState(null, '', h); } catch (e) {}
    if (hiKey) {
      const els = $('text').querySelectorAll('[data-k="' + hiKey + '"]');
      els.forEach(e => e.classList.add('hi'));
      if (els[0]) els[0].scrollIntoView({ block: 'center' });
    } else window.scrollTo(0, 0);
  } catch (e) { delete files[meta.page_file[p]]; fail('Muka surat ' + p + ' tidak dapat dimuatkan.', () => show(p, key)); }
}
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
  $('text').querySelectorAll('.end[data-k="' + k + '"]').forEach(e => e.classList.toggle('bm', i < 0));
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
function showSurahs() {
  openPanel('Surah', '<ul>' + meta.chapters.map(c => '<li><button class="go" data-p="' + c.page + '" data-k="' + c.id + ':1"><span>' + c.id + '. ' + esc(c.name) + ' <span class="sub">' + esc(c.ms) + '</span></span><span class="ar">' + esc(c.ar) + '</span></button></li>').join('') + '</ul>');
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
$('closePanel').addEventListener('click', closePanel);
$('panelBody').addEventListener('click', e => {
  const d = e.target.closest('.del');
  if (d) { const list = bms(); list.splice(+d.dataset.i, 1); store.set(BM_KEY, list); showBookmarks(); updateMarkBtn(); return; }
  const b = e.target.closest('button.go'); if (b) go(+b.dataset.p, b.dataset.k);
});
// Tap the page: full-screen reading view (page only). Tap again: controls back.
// Long-press a word: its full Malay meaning. Tap an ayah number (controls showing): bookmark it.
let pressTimer = null, pressed = false, px = 0, py = 0;
$('text').addEventListener('pointerdown', e => {
  const w = e.target.closest('.w'); pressed = false; px = e.clientX; py = e.clientY;
  clearTimeout(pressTimer);
  if (w && w.querySelector('.m')) pressTimer = setTimeout(() => { pressed = true; toast(w.dataset.f || w.querySelector('.m').textContent); }, 450);
});
$('text').addEventListener('pointermove', e => { if (Math.abs(e.clientX - px) + Math.abs(e.clientY - py) > 10) clearTimeout(pressTimer); });
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) $('text').addEventListener(ev, () => clearTimeout(pressTimer));
$('text').addEventListener('contextmenu', e => e.preventDefault());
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
$('page').addEventListener('click', e => {
  if (pressed) { pressed = false; return; }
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
$('main').addEventListener('touchend', e => { if (tx == null || !meta) return; const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty; tx = ty = null; if (Math.abs(dx) > 70 && Math.abs(dx) > 2 * Math.abs(dy)) show(cur + (dx > 0 ? 1 : -1)); }, { passive: true });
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
try { if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) {}
}
