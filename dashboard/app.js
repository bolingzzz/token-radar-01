// Token Radar dashboard: renders window.RADAR (written by main.ts into data.js).
// No fetch, no network. State lives in the URL hash so a view can be linked:
// #detail=<slug> opens a protocol, #cat=<category> / #chain=<chain> / #watchlist=1 filter the
// board, #view=live|how switches tabs.

const D = window.RADAR;
const $ = (id) => document.getElementById(id);
const rows = D.rows;
const bySlug = new Map(rows.map((r) => [r.slug, r]));

/** $1.23B / $45.6M / $789K / $12. */
function usd(n) {
  if (n === null || n === undefined) return '—';
  const abs = Math.abs(n);
  if (abs >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
  if (abs >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
  if (abs >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
  return '$' + Math.round(n);
}

/** +12.5% / -4.0% / —, with a class for the colour. */
function pct(n) {
  if (n === null || n === undefined) return ['—', ''];
  const v = Math.round(n * 10) / 10;
  return [(v > 0 ? '+' : '') + v.toFixed(1) + '%', v > 0 ? 'up' : v < 0 ? 'down' : ''];
}

/** 128d / 2.4y / —. */
function age(a) {
  if (a === null || a === undefined) return '—';
  if (a < 365) return a + 'd';
  return (a / 365).toFixed(1) + 'y';
}

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** The confidence badge for a row. */
function tierBadge(r) {
  return '<span class="tier tier-' + r.confidence_tier.toLowerCase() + '">' + esc(r.confidence_tier) + '</span>';
}

/** A CSV field, quoted when it needs quoting. */
function csvField(v) {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

const state = { q: '', cat: '', chain: '', wl: false, sort: 'value', sel: null, view: 'board' };

function readHash() {
  // State is fully derived from the URL: a link without a parameter clears it.
  state.view = 'board';
  state.cat = '';
  state.chain = '';
  state.wl = false;
  state.sel = null;
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get('view')) state.view = h.get('view');
  if (h.get('cat')) state.cat = h.get('cat');
  if (h.get('chain')) state.chain = h.get('chain');
  if (h.get('watchlist')) state.wl = h.get('watchlist') === '1';
  if (h.get('detail')) state.sel = h.get('detail');
}

function writeHash() {
  const h = new URLSearchParams();
  if (state.view !== 'board') h.set('view', state.view);
  if (state.cat) h.set('cat', state.cat);
  if (state.chain) h.set('chain', state.chain);
  if (state.wl) h.set('watchlist', '1');
  if (state.sel) h.set('detail', state.sel);
  const s = h.toString();
  history.replaceState(null, '', s ? '#' + s : location.pathname + location.search);
}

function filtered() {
  const q = state.q.trim().toLowerCase();
  let out = rows.filter((r) => {
    if (state.wl && !r.on_watchlist) return false;
    if (state.cat && r.category !== state.cat) return false;
    if (state.chain && !r.chains.includes(state.chain)) return false;
    if (q && !(r.name.toLowerCase().includes(q) || r.slug.includes(q))) return false;
    return true;
  });
  const key = {
    value: (a, b) => b.implied_value_usd - a.implied_value_usd,
    tvl: (a, b) => b.tvl_usd - a.tvl_usd,
    growth: (a, b) => (b.change_7d ?? -1e9) - (a.change_7d ?? -1e9),
    age: (a, b) => (b.age_days ?? -1) - (a.age_days ?? -1),
  }[state.sort];
  return out.sort(key);
}

function renderMetrics() {
  const total = rows.reduce((s, r) => s + r.implied_value_usd, 0);
  const mults = rows.map((r) => r.multiple).sort((a, b) => a - b);
  const med = mults.length % 2 === 1
    ? mults[Math.floor(mults.length / 2)]
    : (mults[mults.length / 2 - 1] + mults[mults.length / 2]) / 2;
  const tiers = { High: 0, Medium: 0, Speculative: 0 };
  rows.forEach((r) => { tiers[r.confidence_tier] = (tiers[r.confidence_tier] || 0) + 1; });
  $('metrics').innerHTML =
    '<div class="stat"><b>' + usd(total) + '</b><span>total pipeline implied value</span></div>' +
    '<div class="stat"><b>' + med.toFixed(3) + '×</b><span>median multiple</span></div>' +
    '<div class="stat"><b>' + rows.length + '</b><span>ranked · ' + D.watchlist_size + ' watchlist</span></div>' +
    '<div class="stat"><b>' + tiers.High + ' / ' + tiers.Medium + ' / ' + tiers.Speculative + '</b><span>confidence High / Medium / Speculative</span></div>';
}

function renderBoard() {
  $('cat').value = state.cat;
  $('chain').value = state.chain;
  $('wl').checked = state.wl;
  $('sort').value = state.sort;
  const list = filtered();
  $('count').textContent =
    list.length + ' of ' + rows.length + ' protocols' +
    (state.wl ? ' (watchlist)' : '') +
    ' · snapshot ' + D.as_of;
  const tb = document.querySelector('#board tbody');
  tb.innerHTML = list.map((r) => {
    const [g, gc] = pct(r.change_7d);
    return '<tr data-slug="' + esc(r.slug) + '"' + (state.sel === r.slug ? ' class="sel"' : '') + '>' +
      '<td>' + r.rank + '</td>' +
      '<td><b>' + esc(r.name) + '</b>' +
      (r.on_watchlist ? '<span class="wl">watchlist</span>' : '') +
      '<span class="slug">' + esc(r.slug) + '</span></td>' +
      '<td>' + esc(r.category ?? '—') + '</td>' +
      '<td>' + esc(r.chains.slice(0, 2).join(', ') || '—') + '</td>' +
      '<td class="num">' + usd(r.tvl_usd) + '</td>' +
      '<td class="num ' + gc + '">' + g + '</td>' +
      '<td class="num">' + age(r.age_days) + '</td>' +
      '<td class="num"><b>' + usd(r.implied_value_usd) + '</b></td>' +
      '<td>' + tierBadge(r) + '</td></tr>';
  }).join('');
  tb.querySelectorAll('tr').forEach((tr) => {
    tr.addEventListener('click', () => {
      state.sel = tr.dataset.slug;
      writeHash();
      renderDetail();
      $('detail').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
}

function renderDetail() {
  const el = $('detail');
  const r = state.sel ? bySlug.get(state.sel) : null;
  if (!r) { el.hidden = true; el.innerHTML = ''; return; }
  const [g, gc] = pct(r.change_7d);
  const multNote = r.multiple_source === 'category'
    ? 'median of ' + r.multiple_peers + ' live ' + (r.category ?? '') + ' peers'
    : 'global median (too few live peers in this category)';
  const base = r.tvl_usd * r.multiple;
  el.hidden = false;
  el.innerHTML =
    '<h2>' + esc(r.name) + ' <span class="slug">#' + r.rank + ' · ' + esc(r.slug) + '</span></h2>' +
    '<div class="facts"><span>Category: <b>' + esc(r.category ?? '—') + '</b></span>' +
    '<span>Chains: <b>' + esc(r.chains.join(', ') || '—') + '</b></span>' +
    '<span>TVL: <b>' + usd(r.tvl_usd) + '</b></span>' +
    '<span>7d: <b class="' + gc + '">' + g + '</b></span>' +
    '<span>Age: <b>' + age(r.age_days) + '</b></span>' +
    '<span>Listed: <b>' + esc(r.listed_at ?? '—') + '</b></span>' +
    '<span>Token: <b>records none</b></span>' +
    '<span>Confidence: ' + tierBadge(r) + '</span></div>' +
    '<h3>Implied value: ' + usd(r.implied_value_usd) + '</h3>' +
    '<div class="modelbox">' +
    '<div><span>Base: TVL &times; multiple (' + multNote + ')</span><span>' + usd(r.tvl_usd) + ' &times; ' + r.multiple + ' = ' + usd(base) + '</span></div>' +
    '<div><span>Growth: 7-day change ' + g + '</span><span>&times; ' + r.growth_multiplier + '</span></div>' +
    '<div><span>Maturity: ' + age(r.age_days) + ' with no token recorded</span><span>&times; ' + r.maturity_multiplier + '</span></div>' +
    '<div class="total"><span>Implied launch value</span><span>' + usd(r.implied_value_usd) + '</span></div>' +
    '</div>' +
    '<p class="tier-note">Confidence ' + esc(r.confidence_tier) + ': ' + esc(r.confidence_reason.charAt(0).toUpperCase() + r.confidence_reason.slice(1)) + '.</p>' +
    '<h3>Farm plan</h3>' +
    '<ol class="steps">' + r.farm_steps.map((s) => {
      const m = s.match(/^(.*?) Cost: (.*?)\. Time: (.*?)\.$/);
      if (!m) return '<li>' + esc(s) + '</li>';
      return '<li>' + esc(m[1]) + ' <span class="ct">Cost: ' + esc(m[2]) + '. Time: ' + esc(m[3]) + '.</span></li>';
    }).join('') + '</ol>';
  document.querySelectorAll('#board tbody tr').forEach((tr) => {
    tr.classList.toggle('sel', tr.dataset.slug === r.slug);
  });
}

function renderLive() {
  const tb = document.querySelector('#live tbody');
  tb.innerHTML = D.live.map((p) => {
    const [g, gc] = pct(p.change_7d);
    return '<tr><td><b>' + esc(p.name) + '</b><span class="slug">' + esc(p.slug) + '</span></td>' +
      '<td>' + esc(p.category ?? '—') + '</td>' +
      '<td class="num">' + usd(p.tvl_usd) + '</td>' +
      '<td class="num">' + usd(p.mcap_usd) + '</td>' +
      '<td class="num">' + (p.multiple === null ? '—' : p.multiple.toFixed(2) + '×') + '</td>' +
      '<td class="num ' + gc + '">' + g + '</td></tr>';
  }).join('');
}

function renderTabs() {
  document.querySelectorAll('#tabs button').forEach((b) => {
    b.classList.toggle('on', b.dataset.view === state.view);
  });
  $('view-board').hidden = state.view !== 'board';
  $('view-live').hidden = state.view !== 'live';
  $('view-how').hidden = state.view !== 'how';
  if (state.view === 'live') renderLive();
}

function fillSelects() {
  const cats = [...new Set(rows.map((r) => r.category).filter(Boolean))].sort();
  $('cat').innerHTML = '<option value="">All categories</option>' +
    cats.map((c) => '<option>' + esc(c) + '</option>').join('');
  const chains = [...new Set(rows.flatMap((r) => r.chains))].sort();
  $('chain').innerHTML = '<option value="">All chains</option>' +
    chains.map((c) => '<option>' + esc(c) + '</option>').join('');
}

function init() {
  $('meta').innerHTML =
    '<b>' + rows.length + '</b> ranked · <b>' + D.watchlist_size + '</b> watchlist<br>' +
    'floor ' + usd(D.floor_usd) + ' · snapshot ' + D.as_of + '<br>model ' + esc(D.model_version) + ' · global multiple ' + D.global_multiple.toFixed(4);
  $('asof').textContent = D.as_of;
  $('src').textContent = D.source + '.';
  fillSelects();
  readHash();
  $('q').value = '';
  $('cat').value = state.cat;
  $('chain').value = state.chain;
  $('wl').checked = state.wl;
  $('sort').value = state.sort;
  $('q').addEventListener('input', (e) => { state.q = e.target.value; renderBoard(); });
  $('cat').addEventListener('change', (e) => { state.cat = e.target.value; writeHash(); renderBoard(); });
  $('chain').addEventListener('change', (e) => { state.chain = e.target.value; writeHash(); renderBoard(); });
  $('wl').addEventListener('change', (e) => { state.wl = e.target.checked; writeHash(); renderBoard(); });
  $('sort').addEventListener('change', (e) => { state.sort = e.target.value; renderBoard(); });
  $('copyJson').addEventListener('click', async () => {
    const btn = $('copyJson');
    const text = JSON.stringify(filtered(), null, 2);
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
      document.body.removeChild(ta);
    }
    btn.textContent = ok ? 'Copied ✓' : 'Copy failed';
    setTimeout(() => { btn.textContent = 'Copy JSON'; }, 2000);
  });
  $('dlCsv').addEventListener('click', () => {
    const head = ['rank', 'name', 'slug', 'category', 'chains', 'tvl_usd', 'change_7d', 'age_days', 'implied_value_usd', 'multiple', 'confidence_tier', 'on_watchlist'];
    const lines = [head.join(',')].concat(filtered().map((r) => [
      r.rank, r.name, r.slug, r.category ?? '', r.chains.join(' '), r.tvl_usd,
      r.change_7d ?? '', r.age_days ?? '', r.implied_value_usd, r.multiple,
      r.confidence_tier, r.on_watchlist ? '1' : '0',
    ].map(csvField).join(',')));
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'token-radar-board.csv';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  });
  document.querySelectorAll('#board thead th').forEach((th) => {
    th.addEventListener('click', () => {
      const map = { rank: 'value', name: 'value', category: 'value', chains: 'value', tvl: 'tvl', growth: 'growth', age: 'age', value: 'value' };
      state.sort = map[th.dataset.k] || 'value';
      $('sort').value = state.sort;
      renderBoard();
    });
  });
  document.querySelectorAll('#tabs button').forEach((b) => {
    b.addEventListener('click', () => {
      state.view = b.dataset.view;
      state.sel = null;
      writeHash();
      renderTabs();
      renderDetail();
    });
  });
  window.addEventListener('hashchange', () => {
    readHash();
    renderTabs();
    renderBoard();
    renderDetail();
    if (state.sel && bySlug.has(state.sel)) {
      setTimeout(() => { const el = $('detail'); if (el && !el.hidden) el.scrollIntoView(); }, 300);
    }
  });
  renderTabs();
  renderMetrics();
  renderBoard();
  renderDetail();
  if (state.sel && bySlug.has(state.sel)) {
    setTimeout(() => { const el = $('detail'); if (el && !el.hidden) el.scrollIntoView(); }, 300);
  }
}

init();
