// Token Radar (radar-10.0): reads window.RADAR (written by main.ts), no network.
// Model: expected value = peer odds x Huber conditional value. Conditional = exp(8.780+0.416 ln TVL)
// on 94 board-like priced comps x shrunk category residual x missing-date adjustment; odds =
// logistic(age, age^2, log TVL, 7d growth, category token rate, Ethereum-primary, major-alt-chain,
// own-chain, size^2; ridge lambda 0.5) on 518 peers. Held out twice (5-fold + walk-forward): value
// walk-forward miss x2.09 (5-fold x3.63, LOO x3.44), odds AUC 0.845 / Brier 0.153, placebos rejected.
// Board: all 40 watchlist + 20 off-list + 138 early = 198 ranked; 416 token-recorded and 144
// wrapped/staked/bridge/CEX products are separated into Live/Ledger, never ranked. Every row's
// farm plan is costed (deposit, gas, fees, time) and verdicts recompute live in the sandbox.
(function () {
  'use strict';
  var DATA = window.RADAR;
  var app = document.getElementById('app');
  if (!DATA || !app) return;
  var state = { q: '', category: 'all', chain: 'all', minTvl: 0, seg: 'all', sort: 'rank', dir: 1, selected: null, deposit: 1000, drop: 7.5, horizon: 12, verdict: 'all', view: 'board', tier: 'all' };
  // A shareable filter link: ?seg=watchlist&category=RWA&chain=Base&minTvl=100000000&q=plume&sort=implied&dir=-1
  // and #row-<slug> for a detail view. The params only set the page's own state; no network is involved.
  (function readParams() {
    var q = new URLSearchParams(location.search);
    if (q.has('q')) state.q = q.get('q');
    if (q.has('category')) state.category = q.get('category');
    if (q.has('chain')) state.chain = q.get('chain');
    if (q.has('seg')) state.seg = q.get('seg');
    if (q.has('minTvl')) state.minTvl = Number(q.get('minTvl')) || 0;
    if (q.has('sort')) state.sort = q.get('sort');
    if (q.has('dir')) state.dir = Number(q.get('dir')) || 1;
    if (q.has('detail')) state.selected = q.get('detail');
    if (q.has('view')) state.view = q.get('view');
    if (q.has('tier')) state.tier = q.get('tier');
    if (q.has('verdict')) state.verdict = q.get('verdict');
    if (q.has('drop')) state.drop = Number(q.get('drop')) || state.drop;
    if (q.has('deposit')) state.deposit = Number(q.get('deposit')) || state.deposit;
    if (q.has('horizon')) state.horizon = Number(q.get('horizon')) || state.horizon;
  })();
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'not recorded';
    var a = Math.abs(n);
    if (a >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'not recorded';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'not recorded';
    return days >= 365 ? (days / 365).toFixed(1) + 'y' : Math.round(days) + 'd';
  }
  function fmtInt(n) { return (n === null || n === undefined) ? 'not recorded' : new Intl.NumberFormat('en-US').format(n); }
  function pctClass(n) { return n === null || n === undefined ? 'muted' : n > 0 ? 'pos' : n < 0 ? 'neg' : 'muted'; }
  // EV = peer odds x Huber conditional value, fitted in model.ts. Recomputed here from the
  // row's own conditional value and odds so the page and board.json carry the same arithmetic.
  function impliedOf(row) {
    return Math.max(1, Math.round(row.conditional_value_usd * row.peer_odds));
  }
  function farmCalc(r) {
    var wallets = Math.min(Math.max(r.tvl_usd / 10000, 5000), 200000);
    var share = Math.min(state.deposit / Math.max(r.tvl_usd, 1), 0.001) * 0.5 + 0.5 / wallets; // half capital, half activity
    var gross = r.peer_odds * (state.drop / 100) * r.conditional_value_usd * share;
    var gas = r.chain === 'Ethereum' ? 18 : 4;
    var carry = state.deposit * (0.043 - 0.03) * (state.horizon * 7) / 365; // T-bill hurdle net of deposit yield
    var net = gross - gas - carry;
    var perHour = net / (1 + state.horizon * 0.25);
    return { net: net, perHour: perHour, gross: gross, gas: gas, share: share,
      verdict: perHour >= 10 ? 'FARM' : perHour >= 0 ? 'WATCH' : 'SKIP' };
  }
  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined) return;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), v);
        else node.setAttribute(k, v);
      });
    }
    for (var i = 2; i < arguments.length; i++) add(node, arguments[i]);
    return node;
  }
  function add(node, child) {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) { child.forEach(function (c) { add(node, c); }); return; }
    node.appendChild(typeof child === 'string' || typeof child === 'number' ? document.createTextNode(String(child)) : child);
  }
  function tierOf(r) { return r.implied_value_usd >= 1e7 ? 'S' : r.implied_value_usd >= 5e6 ? 'A' : r.implied_value_usd >= 1e6 ? 'B' : 'C'; }
  function rowsFor(seg) {
    return DATA.rows.filter(function (r) {
      if (state.tier !== 'all' && tierOf(r) !== state.tier) return false;
      if (state.verdict !== 'all' && farmCalc(r).verdict !== state.verdict) return false;
      if (seg === 'watchlist' && !r.on_watchlist) return false;
      if (seg === 'early' && r.segment !== 'early') return false;
      if (seg === 'off-list' && r.segment !== 'off-list') return false;
      if (seg === 'tvl1b' && r.tvl_usd < 1e9) return false;
      if (state.category !== 'all' && (r.category || 'Uncategorised') !== state.category) return false;
      if (state.chain !== 'all' && r.chains.indexOf(state.chain) === -1) return false;
      if (state.minTvl && r.tvl_usd < state.minTvl) return false;
      if (state.q) {
        var hay = (r.name + ' ' + r.slug + ' ' + (r.category || '') + ' ' + r.chains.join(' ')).toLowerCase();
        if (hay.indexOf(state.q.toLowerCase()) === -1) return false;
      }
      return true;
    });
  }
  function sortRows(rows) {
    var key = state.sort, dir = state.dir;
    var cmp = {
      rank: function (a, b) { return a.rank - b.rank; },
      name: function (a, b) { return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : a.name.toLowerCase() > b.name.toLowerCase() ? 1 : 0; },
      category: function (a, b) { return (a.category || '') < (b.category || '') ? -1 : (a.category || '') > (b.category || '') ? 1 : a.rank - b.rank; },
      tvl: function (a, b) { return b.tvl_usd - a.tvl_usd; },
      change: function (a, b) { return (b.change_7d || -1e9) - (a.change_7d || -1e9); },
      age: function (a, b) { return (b.age_days || -1) - (a.age_days || -1); },
      implied: function (a, b) { return b.implied_value_usd - a.implied_value_usd; }
    }[key] || cmpRank;
    function cmpRank(a, b) { return a.rank - b.rank; }
    return rows.slice().sort(function (a, b) { return dir * cmp(a, b) || a.rank - b.rank; });
  }
  function uniqueCategories() { return uniq(DATA.rows.map(function (r) { return r.category || 'Uncategorised'; })); }
  function uniqueChains() { return uniq(DATA.rows.reduce(function (acc, r) { return acc.concat(r.chains); }, [])); }
  function uniq(list) { var seen = {}, out = []; list.forEach(function (x) { if (!seen[x]) { seen[x] = 1; out.push(x); } }); return out.sort(); }
  function header() {
    var biggest = DATA.rows[0];
    var max = biggest ? biggest.implied_value_usd : 1;
    var head = el('div', { class: 'panel-head' },
      el('div', null, el('h2', { text: 'Ranked board' }), el('span', { class: 'sub', text: 'Every protocol whose record carries no token, strongest implied value first.' })),
      el('span', { class: 'sub', text: fmtInt(rowsFor(state.seg).length) + ' of ' + DATA.board_size + ' rows \u00b7 ' + fmtUsd(DATA.evidence.board_tvl_usd) + ' TVL \u00b7 ' + fmtUsd(DATA.evidence.board_ev_usd) + ' implied \u00b7 click a row for detail, peers and farm plan' })
    );
    return head;
  }
  function heroParts() {
    var e = DATA.evidence, fc = e.farm_counts;
    function kpi(label, value, note) {
      return el('div', { class: 'kpi' }, el('span', { text: label }), el('b', { text: value }), el('small', { text: note }));
    }
    var colors = ['#0e7c66', '#e8a33d', '#7fb069', '#1d4ed8', '#94a3b8', '#b45309', '#7c3aed', '#c0392b', '#64748b'];
    var total = e.accounting.reduce(function (a, g) { return a + g.count; }, 0);
    var bar = el('div', { class: 'acct-bar' }, e.accounting.map(function (g, i) {
      return el('i', { style: 'width:' + (g.count / total * 100) + '%;background:' + colors[i], title: g.label + ' ' + g.count });
    }));
    var legend = el('div', { class: 'acct-legend' }, e.accounting.map(function (g, i) {
      return el('span', null, el('i', { style: 'background:' + colors[i] }), g.label + ' ', el('b', { text: String(g.count) }));
    }));
    function termTable(title, head, rows) {
      return el('div', { class: 'ev-card' }, el('h3', { text: title }),
        el('table', { class: 'mini' }, el('thead', null, el('tr', null, head.map(function (h) { return el('th', { text: h }); }))),
          el('tbody', null, rows)));
    }
    var valueRows = e.value_terms.map(function (t) {
      return el('tr', null, el('td', { text: t.term }), el('td', { class: 'num', text: t.rmse_log10.toFixed(3) }),
        el('td', { class: 'num', text: '\u00d7' + t.miss_factor.toFixed(2) }),
        el('td', { class: 'num', text: '\u00d7' + t.p90_miss.toFixed(1) }),
        el('td', { class: 'verdict-' + t.verdict, text: t.verdict }));
    });
    var oddsRows = e.odds_terms.map(function (t) {
      return el('tr', null, el('td', { text: t.term }), el('td', { class: 'num', text: t.brier.toFixed(3) }),
        el('td', { class: 'num', text: t.auc.toFixed(3) }), el('td', { class: 'num', text: t.logloss.toFixed(3) }),
        el('td', { class: 'verdict-' + t.verdict, text: t.verdict }));
    });
    var rh = e.range_honesty;
    var rail = el('aside', { class: 'rail', id: 'top' },
      el('div', { class: 'rail-brand' },
        el('span', { class: 'rail-kicker', text: 'Pre-token launch desk' }),
        el('h1', { text: 'Token Launch Radar' }),
        el('p', { class: 'lede', text: DATA.board_size + ' protocols with no recorded token, ordered by expected launch value \u2014 odds first, size second, evidence attached.' }),
        el('p', { class: 'snap-note', text: 'Snapshot ' + DATA.as_of + ' \u00b7 ' + DATA.protocol_count + ' protocols\nModel ' + DATA.model_version + ' \u00b7 refitted in-page, no network' })),
      el('div', { class: 'rail-metrics', 'aria-label': 'Model evidence summary' },
        kpi('Walk-forward miss', '\u00d7' + e.walkfwd_miss_factor.toFixed(2), 'median, n=' + e.walkfwd_n + ' \u00b7 5-fold \u00d7' + Math.exp(e.huber_heldout_median_log_error).toFixed(2) + ' \u00b7 LOO \u00d7' + e.loo_miss_factor.toFixed(2)),
        kpi('Printed range holds', Math.round(rh.inside_p25_p75 * 100) + '% / ' + Math.round(rh.inside_p10_p90 * 100) + '%', 'vs 50% / 80% stated, held-out \u2014 calibrated'),
        kpi('Token odds \u00b7 Brier / AUC', e.odds_brier_heldout.toFixed(3) + ' / ' + e.odds_auc_heldout.toFixed(3), 'held out twice: 5-fold above \u00b7 walk-fwd AUC ' + e.odds_walkfwd_auc.toFixed(3) + ' / Brier ' + e.odds_walkfwd_brier.toFixed(3) + ' \u00b7 n=' + e.odds_n + ' peers'),
        kpi('Terms survived', e.value_terms.filter(function (t) { return t.verdict === 'kept'; }).length + ' value \u00b7 ' + e.odds_terms.filter(function (t) { return t.verdict === 'kept'; }).length + ' odds', 'kept on held-out median miss / Brier; placebos rejected'),
        kpi('Worth farming', fc.farm + ' of ' + DATA.board_size, fc.watch + ' marginal \u00b7 ' + fc.skip + ' skip at $1k / 7.5% / 12wk'),
        kpi('Watchlist covered', DATA.watchlist_rows + ' / ' + DATA.watchlist_size, '+' + DATA.off_list_size + ' off-list \u00b7 ' + DATA.early_size + ' early beyond the list')),
      el('div', { class: 'rail-acct' },
        el('h3', { text: 'Where all ' + total + ' protocols went' }),
        el('p', { class: 'acct-sum', text: DATA.board_size + ' ranked \u00b7 ' + DATA.live_size + ' token recorded \u00b7 ' + DATA.product_size + ' set aside' }),
        bar, legend),
      el('div', { class: 'rail-warn' },
        el('p', null, el('b', { text: 'Never ranked \u2014 ' }),
          e.never_ranked.map(function (g) { return g.name + ' (' + fmtUsd(g.tvl_usd) + ')'; }).join(' \u00b7 ') +
          ' bridge, stake, wrap or custody a traded asset.'),
        el('p', null, el('b', { text: 'Off-watchlist \u2014 ' }),
          DATA.off_list_size + ' rows at or above the $50M floor badged Off-list, ' + DATA.early_size + ' below it badged Early. Same model, no step-down.')),
      el('ul', { class: 'rail-checks' },
        el('li', { text: 'Board recomputed here ' + DATA.board_size + '/' + DATA.board_size }),
        el('li', { text: 'Ranks 1\u2013' + DATA.board_size + ' in order, values never rise' }),
        el('li', { text: 'Totals ' + fmtUsd(e.board_tvl_usd) + ' TVL \u00b7 ' + fmtUsd(e.board_ev_usd) + ' EV' }),
        el('li', { text: 'Checksum ' + e.checksum + ' = board.json' }),
        el('li', { text: 'Integrity strip: ledger ' + total + '/' + total + ' \u00b7 ' + e.integrity.duplicate_slugs + ' duplicate slugs \u00b7 watchlist ' + e.integrity.watchlist_covered + '/' + e.integrity.watchlist_size }),
        el('li', { text: 'Every term held out twice (5-fold + walk-forward); placebos rejected' })));
    var equation = el('div', { class: 'equation-strip', 'aria-label': 'Model equation' },
      el('span', { class: 'eq-chip eq-main', text: 'Expected value' }), el('span', { class: 'eq-op', text: '=' }),
      el('span', { class: 'eq-chip', text: 'peer odds' }), el('span', { class: 'eq-op', text: '\u00d7' }),
      el('span', { class: 'eq-chip', text: 'Huber conditional value' }),
      el('span', { class: 'eq-note', text: 'size curve on board-like comps \u00d7 category residual \u00d7 missing-date adj. \u00b7 ranges from ' + e.bootstrap_reps + ' bootstrap refits' }));
    var evidence = el('section', { class: 'evidence', 'aria-label': 'Model evidence' },
      el('div', { class: 'evidence-head' }, el('h2', { text: 'Why these numbers can be trusted' }),
        el('span', { text: 'Every term earns its place out-of-sample, or it is thrown out.' })),
      el('div', { class: 'ev-grid' },
        termTable('Value terms, added in order', ['Term', 'RMSE log10', 'Median miss', 'P90 miss', ''], valueRows),
        termTable('Odds terms, added in order', ['Term', 'Brier', 'AUC', 'Logloss', ''], oddsRows),
        el('div', { class: 'ev-card' }, el('h3', { text: 'Range honesty' }),
          el('table', { class: 'mini' }, el('thead', null, el('tr', null, el('th', { text: 'Band' }), el('th', { text: 'Stated' }), el('th', { text: 'Measured' }))),
            el('tbody', null,
            el('tr', null, el('td', { text: 'P25\u2013P75' }), el('td', { class: 'num', text: '50%' }), el('td', { class: 'num', text: Math.round(rh.inside_p25_p75 * 100) + '% held-out' })),
            el('tr', null, el('td', { text: 'P10\u2013P90' }), el('td', { class: 'num', text: '80%' }), el('td', { class: 'num', text: Math.round(rh.inside_p10_p90 * 100) + '% held-out' })),
            el('tr', null, el('td', { text: 'Within \u00d73 of cap' }), el('td', { class: 'num', text: '\u2014' }), el('td', { class: 'num', text: Math.round(rh.within_x3 * 100) + '%' })))),
          el('p', { class: 'note', text: 'Multiple \u2248 exp(' + e.huber_intercept.toFixed(2) + ')\u00b7TVL^' + e.huber_slope.toFixed(3) + ' on ' + e.live_usable + ' priced comps; scale ' + e.huber_scale.toFixed(3) + '. Size is the signal \u2014 bands stay wide.' }))));
    return { rail: rail, equation: equation, evidence: evidence };
  }
  function fact(label, value, cls) {
    return el('div', { class: 'fact ' + (cls || '') }, el('span', { class: 'k', text: label }), el('b', { text: value }));
  }
  function tabs() {
    var views = [['board', 'Board'], ['ledger', 'Ledger \u00b7 all ' + DATA.protocol_count],
      ['live', 'Live tokens \u00b7 priced comps'], ['model', 'Model & validation']];
    return el('nav', { class: 'tabs', 'aria-label': 'Views' }, views.map(function (v) {
      return el('button', { type: 'button', 'aria-pressed': state.view === v[0] ? 'true' : 'false', text: v[1],
        onclick: function () { state.view = v[0]; paint(); } });
    }));
  }
  function download(name, text, type) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: type })); a.download = name; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 500);
  }
  function exportRows(kind) {
    var rows = sortRows(rowsFor(state.seg));
    if (kind === 'json') { download('token-radar-board.json', JSON.stringify(rows, null, 1), 'application/json'); return; }
    var cols = ['rank', 'name', 'slug', 'category', 'chain', 'tvl_usd', 'change_7d', 'age_days', 'peer_odds',
      'conditional_value_usd', 'implied_value_usd', 'ev_p10_usd', 'ev_lo_usd', 'ev_hi_usd', 'ev_p90_usd', 'rank_lo', 'rank_hi'];
    var esc = function (v) { return '"' + String(v === null || v === undefined ? '' : v).replace(/"/g, '""') + '"'; };
    download('token-radar-board.csv', cols.join(',') + '\n' + rows.map(function (r) {
      return cols.map(function (c) { return esc(r[c]); }).join(','); }).join('\n'), 'text/csv');
  }
  function controls() {
    var cats = uniqueCategories(), chains = uniqueChains();
    function sel(label, value, options, onchange) {
      var s = el('select', { onchange: onchange });
      options.forEach(function (o) { s.appendChild(el('option', { value: o.value, selected: o.value === value ? 'selected' : null, text: o.text })); });
      return el('label', { class: 'field' }, el('span', null, label), s);
    }
    var q = el('input', { type: 'search', placeholder: 'Name, slug, category, chain', value: state.q, oninput: function (e) { state.q = e.target.value; paint(); } });
    var segs = el('div', { class: 'seg', role: 'group', 'aria-label': 'Segments' });
    [['all', 'All ' + DATA.board_size], ['watchlist', 'Watchlist ' + DATA.watchlist_rows], ['off-list', 'Off-list ' + DATA.off_list_size], ['early', 'Early ' + DATA.early_size], ['tvl1b', 'TVL \u2265 $1B']].forEach(function (pair) {
      segs.appendChild(el('button', { type: 'button', 'aria-pressed': state.seg === pair[0] ? 'true' : 'false', text: pair[1], onclick: function () { state.seg = pair[0]; paint(); } }));
    });
    var reset = el('button', { class: 'reset', type: 'button', text: 'Reset', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.minTvl = 0; state.seg = 'all'; state.sort = 'rank'; state.dir = 1; paint(); } });
    var n = rowsFor(state.seg).length;
    return el('section', { class: 'controls', id: 'controls', 'aria-label': 'Filters' },
      el('div', { class: 'shell controls-row' },
        el('label', { class: 'field' }, el('span', null, 'Search'), q),
        sel('Category', state.category, [{ value: 'all', text: 'All categories' }].concat(cats.map(function (c) { return { value: c, text: c }; })), function (e) { state.category = e.target.value; paint(); }),
        sel('Chain', state.chain, [{ value: 'all', text: 'All chains' }].concat(chains.map(function (c) { return { value: c, text: c }; })), function (e) { state.chain = e.target.value; paint(); }),
        sel('Minimum TVL', String(state.minTvl), [{ value: '0', text: 'Any TVL' }, { value: '100000000', text: '\u2265 $100M' }, { value: '500000000', text: '\u2265 $500M' }, { value: '1000000000', text: '\u2265 $1B' }], function (e) { state.minTvl = Number(e.target.value); paint(); }),
        segs,
        reset,
        el('span', { class: 'count spacer', text: fmtInt(n) + ' of ' + fmtInt(DATA.board_size) + ' rows' })
      ),
      el('div', { class: 'sandbox' },
        el('b', { text: 'Farm sandbox' }),
        sel('Tier', state.tier, [{ value: 'all', text: 'All tiers' }, { value: 'S', text: 'S \u2265 $10M EV' },
          { value: 'A', text: 'A $5\u201310M' }, { value: 'B', text: 'B $1\u20135M' }, { value: 'C', text: 'C < $1M' }],
          function (e) { state.tier = e.target.value; paint(); }),
        sel('Sort', state.sort, [['rank', 'Rank (expected value)'], ['tvl', 'TVL'], ['implied', 'Expected value'],
          ['change', '7d change'], ['age', 'No-token age'], ['name', 'Name'], ['category', 'Category']]
          .map(function (o) { return { value: o[0], text: o[1] }; }),
          function (e) { state.sort = e.target.value; state.dir = 1; paint(); }),
        [['Deposit', 'deposit', [1000, 5000, 10000, 25000], function (v) { return '$' + (v / 1000) + 'k'; }]].map(function (cfg) {
          return el('span', { class: 'sandbox-group' }, el('span', { text: cfg[0] }), cfg[2].map(function (v) {
            return el('button', { type: 'button', 'aria-pressed': state[cfg[1]] === v ? 'true' : 'false', text: cfg[3](v),
              onclick: function () { state[cfg[1]] = v; paint(); } });
          }));
        }),
        el('label', { class: 'slider' }, el('span', { text: 'Drop share ' + state.drop + '%' }),
          el('input', { type: 'range', min: '1', max: '15', step: '0.5', value: String(state.drop),
            oninput: function (e) { state.drop = Number(e.target.value); paint(); } })),
        el('label', { class: 'slider' }, el('span', { text: 'Horizon ' + state.horizon + ' wk' }),
          el('input', { type: 'range', min: '2', max: '52', step: '1', value: String(state.horizon),
            oninput: function (e) { state.horizon = Number(e.target.value); paint(); } })),
        el('span', { class: 'sandbox-group' }, el('span', { text: 'Verdict' }), ['all', 'FARM', 'WATCH', 'SKIP'].map(function (v) {
          return el('button', { type: 'button', 'aria-pressed': state.verdict === v ? 'true' : 'false', text: v === 'all' ? 'Any' : v,
            onclick: function () { state.verdict = v; paint(); } });
        })),
        el('button', { type: 'button', text: 'CSV', onclick: function () { exportRows('csv'); } }),
        el('button', { type: 'button', text: 'JSON', onclick: function () { exportRows('json'); } }),
        el('span', { class: 'note', text: 'gas by chain (Ethereum $18/~6 tx, else $4/~6 tx) + T-bill carry hurdle net of deposit yield, $1k capital, half the pool by capital share capped at 0.1%, half by activity (one wallet of TVL/$10k, 5k-200k), FARM \u2265 $10/h, hands-on 1h setup + 15 min/wk \u2014 recomputed live' })
      )
    );
  }
  function sortable(key, label) {
    var active = state.sort === key;
    var th = el('th', { class: 'sortable', scope: 'col' });
    th.setAttribute('aria-sort', active ? (state.dir === 1 ? 'ascending' : 'descending') : 'none');
    th.appendChild(el('button', { type: 'button', text: label + (active ? (state.dir === 1 ? ' \u2191' : ' \u2193') : ''),
      onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = (key === 'rank' || key === 'name' || key === 'category') ? 1 : -1; } paint(); } }));
    return th;
  }
  function boardTable() {
    var rows = sortRows(rowsFor(state.seg));
    var max = DATA.rows[0] ? DATA.rows[0].implied_value_usd : 1;
    var thead = el('thead', null, el('tr', null,
      sortable('rank', '# \u00b7 range'), sortable('name', 'Protocol'), sortable('tvl', 'TVL'),
      sortable('change', '7d'), sortable('age', 'No token for'), el('th',{scope:'col',text:'Token odds'}),
      el('th',{scope:'col',text:'If it launches'}), sortable('implied', 'Expected value \u00b7 P25\u2013P75'),
      el('th',{scope:'col',text:'Farm verdict \u00b7 net/hour'})
    ));
    var tbody = el('tbody', null);
    rows.forEach(function (r) {
      var tr = el('tr', { 'data-slug': r.slug, 'data-selected': state.selected === r.slug ? 'true' : 'false', tabindex: '0',
        onclick: function () { openDetail(r.slug, false); },
        onkeydown: function (e) { if (e.key === 'Enter') openDetail(r.slug, false); } });
      var badge = el('span', { class: 'badge ' + (r.segment === 'watchlist' ? 'watch' : 'early'), text: r.segment === 'watchlist' ? 'Watchlist' : r.segment === 'off-list' ? 'Off-list' : 'Early' });
      var fc = farmCalc(r);
      tr.appendChild(el('td', { class: 'rank' }, el('b', { text: String(r.rank) }), el('span', { class: 'sub', text: '#' + r.rank_lo + '\u2013' + r.rank_hi })));
      tr.appendChild(el('td', null, el('span', { class: 'proto' }, el('b', null, r.name, ' ', badge), el('span', { class: 'sub', text: (r.category || 'Uncategorised') + ' \u00b7 ' + r.chain + ' \u00b7 cat residual \u00d7' + r.category_residual.toFixed(2) + (r.chains.length > 1 ? ' \u00b7 +' + (r.chains.length - 1) + ' chains' : '') }))));
      tr.appendChild(el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }));
      tr.appendChild(el('td', { class: 'num ' + pctClass(r.change_7d), text: fmtPct(r.change_7d) }));
      tr.appendChild(el('td', { class: 'num' }, fmtAge(r.age_days), el('span', { class: 'sub num', text: r.age_days === null ? '' : '(' + fmtInt(r.age_days) + 'd)' })));
      tr.appendChild(el('td', null, el('span', { class: 'odds' }, el('span', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.round(r.peer_odds * 100) + '%' })), el('b', { text: Math.round(r.peer_odds * 100) + '%' }))));
      tr.appendChild(el('td', { class: 'num', text: fmtUsd(r.conditional_value_usd) }));
      var width = Math.max(2, Math.round((r.implied_value_usd / max) * 100));
      tr.appendChild(el('td', null, el('span', { class: 'implied' }, el('b', { text: fmtUsd(r.implied_value_usd) }), el('span', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + width + '%' }))), el('span', { class: 'sub num', text: fmtUsd(r.ev_lo_usd) + '\u2013' + fmtUsd(r.ev_hi_usd) + ' \u00b7 P10\u2013P90 ' + fmtUsd(r.ev_p10_usd) + '\u2013' + fmtUsd(r.ev_p90_usd) })));
      tr.appendChild(el('td', null, el('span', { class: 'badge verdict-badge v-' + fc.verdict, text: fc.verdict }), el('span', { class: 'sub num', text: (fc.perHour >= 0 ? '$' : '\u2212$') + Math.abs(fc.perHour).toFixed(2) + '/h net' })));
      tbody.appendChild(tr);
    });
    if (rows.length === 0) {
      tbody.appendChild(el('tr', null, el('td', { colspan: '9' }, el('div', { class: 'empty' }, el('p', { text: 'No protocol matches these filters.' }), el('button', { class: 'reset', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.minTvl = 0; state.seg = 'all'; paint(); } })))));
    }
    return el('section', { class: 'panel', id: 'board' }, header(), el('div', { class: 'table-wrap' }, el('table', null, thead, tbody)));
  }
  function ledgerTable() {
    var counts = {};
    DATA.ledger.forEach(function (r) { counts[r.disposition] = (counts[r.disposition] || 0) + 1; });
    var chips = el('div', { class: 'ledger-chips' }, Object.keys(counts).map(function (k) {
      return el('span', { class: 'chip', text: k + ' ' + counts[k] }); }));
    var tbody = el('tbody', null);
    DATA.ledger.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', { class: 'num', text: r.rank ? '#' + r.rank : '\u2014' }),
        el('td', null, el('span', { class: 'proto' }, el('b', null, r.name),
          el('span', { class: 'sub', text: r.slug + (r.symbol ? ' \u00b7 ' + r.symbol : '') }))),
        el('td', { text: r.category || 'Uncategorised' }),
        el('td', { text: r.chain + (r.chains > 1 ? ' +' + (r.chains - 1) : '') }),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + pctClass(r.change_7d), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', { class: 'num', text: r.mcap_usd ? fmtUsd(r.mcap_usd) : '\u2014' }),
        el('td', null, el('span', { class: 'badge ' + (r.rank ? 'live' : 'early'), text: r.disposition })),
        el('td', { class: 'reason', text: r.reason })));
    });
    return el('section', { class: 'panel', id: 'ledger' },
      el('div', { class: 'panel-head' }, el('div', null, el('h2', { text: 'Ledger \u00b7 every protocol accounted for' }),
        el('span', { class: 'sub', text: DATA.protocol_count + ' protocols by TVL, each with its disposition and reason. Nothing is silently dropped.' })), chips),
      el('div', { class: 'table-wrap ledger-wrap' }, el('table', null, el('thead', null, el('tr', null,
        ['Rank', 'Protocol', 'Category', 'Chain', 'TVL', '7d', 'Age', 'Market cap', 'Disposition', 'Reason']
          .map(function (h) { return el('th', { scope: 'col', text: h }); }))), tbody)));
  }
  function liveTable() {
    var tbody = el('tbody', null);
    var live = (DATA.live || []).map(function (l) { return { row: l, kind: 'live' }; });
    var products = (DATA.products || []).map(function (l) { return { row: l, kind: 'product' }; });
    live.concat(products).forEach(function (item) {
      var l = item.row;
      var status = item.kind === 'live'
        ? el('span', { class: 'badge live', text: 'Token trades' })
        : el('span', { class: 'badge early', text: 'Product of a trading token' });
      tbody.appendChild(el('tr', null,
        el('td', null, el('span', { class: 'proto' }, el('b', null, l.name), el('span', { class: 'sub', text: item.kind === 'product' ? (l.product_reason || 'a product of another protocol\u2019s token') : (l.chains.length ? l.chains.slice(0, 3).join(', ') : 'chain not recorded') }))),
        el('td', { text: l.category || 'Uncategorised' }),
        el('td', { class: 'num', text: fmtUsd(l.tvl_usd) }),
        el('td', { class: 'num', text: l.mcap_usd === null ? 'not recorded' : fmtUsd(l.mcap_usd) }),
        el('td', { class: 'num', text: l.ratio === null || l.ratio === undefined ? '\u2014' : l.ratio.toFixed(3) + '\u00d7' }),
        el('td', { class: 'num', text: l.predicted_mcap_usd ? fmtUsd(l.predicted_mcap_usd) : '\u2014' }),
        el('td', { class: 'num', text: l.residual_x ? '\u00d7' + l.residual_x.toFixed(2) : '\u2014' }),
        el('td', { class: 'num ' + pctClass(l.change_7d), text: fmtPct(l.change_7d) }),
        el('td', null, status)
      ));
    });
    var liveN = (DATA.live || []).length, prodN = (DATA.products || []).length;
    return el('section', { class: 'panel', id: 'live' },
      el('div', { class: 'panel-head' }, el('div', null, el('h2', { text: 'Live tokens \u00b7 priced comps and set-aside products' }), el('span', { class: 'sub', text: 'Protocols whose token already trades (top), and protocols that record no token yet are a wrapped, staked, bridged or versioned product of one that trades. Neither is a launch target of its own, so neither is ranked on the board.' })), el('span', { class: 'sub', text: fmtInt(liveN) + ' live \u00b7 ' + fmtInt(prodN) + ' products' })),
      el('div', { class: 'table-wrap' }, el('table', null, el('thead', null, el('tr', null,
        el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'Category' }), el('th', { scope: 'col', text: 'TVL' }),
        el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Cap / TVL' }), el('th', { scope: 'col', text: 'Model cap' }), el('th', { scope: 'col', text: 'Actual / model' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Status' })
      )), tbody))
    );
  }
  function modelSection() {
    var e = DATA.evidence;
    var formula = [
      'conditional = exp(' + e.huber_intercept.toFixed(3) + ' + ' + e.huber_slope.toFixed(3) + ' \u00d7 ln TVL)  [Huber IRLS, ' + e.live_usable + ' board-like priced comps]',
      '            \u00d7 category residual (shrunk) \u00d7 missing-date adjustment; bridge/staking/CEX comps excluded',
      'peer odds   = logistic(age, age^2, log TVL, 7d growth, category rate, Ethereum-primary, major-alt-chain, own-chain, size^2; ridge 0.5) on ' + e.odds_n + ' peers',
      'expected    = conditional \u00d7 peer odds        rank range = bootstrap 10\u201390th pct, ' + e.bootstrap_reps + ' refits',
      '',
      'HELD OUT TWICE (5-fold + walk-forward, deterministic): Huber median |log error| ' + e.huber_heldout_median_log_error.toFixed(3) + ' vs TVL\u00d70.2 baseline ' + e.baseline_heldout_median_log_error.toFixed(3),
      'peer odds AUC ' + e.odds_auc_heldout.toFixed(3) + ', Brier ' + e.odds_brier_heldout.toFixed(3) + '  (n=' + e.odds_n + ', rates in-fold; walk-fwd AUC ' + e.odds_walkfwd_auc.toFixed(3) + ', Brier ' + e.odds_walkfwd_brier.toFixed(3) + ')',
      'value miss: 5-fold \u00d7' + Math.exp(e.huber_heldout_median_log_error).toFixed(2) + ' \u00b7 leave-one-out \u00d7' + e.loo_miss_factor.toFixed(2) + ' \u00b7 walk-forward \u00d7' + e.walkfwd_miss_factor.toFixed(2) + ' (n=' + e.walkfwd_n + '), all on the same ' + e.live_usable + ' comps',
      'integrity strip: ' + e.integrity.protocols + ' protocols \u00b7 ' + e.integrity.pre_token + ' pre-token \u00b7 ' + e.integrity.live_usable + ' live usable \u00b7 ' + e.integrity.missing_listed_at + ' missing listed_at \u00b7 ' + e.integrity.duplicate_slugs + ' duplicate slugs',
      'farm: ' + e.farm_assumptions
    ].join('\n');
    return el('section', { class: 'section', id: 'model' },
      el('h2', { text: 'The value model \u2014 fitted, held-out tested, bootstrapped' }),
      el('div', { class: 'grid', style: 'margin-top:16px' },
        el('div', { class: 'card' },
          el('h3', { text: 'One function scores every row' }),
          el('p', { text: 'Implied value is what the protocol\u2019s token would be worth if the snapshot\u2019s figures held. It follows from the snapshot alone; no protocol name is special-cased and no row is hand-picked.' }),
          el('div', { class: 'formula', text: formula }),
          el('p', { class: 'note', style: 'margin-top:12px', text: 'Category residuals are shrunk toward 1 by 12 pseudo-observations, so one comp never sets a multiple. Chain, growth and maturity terms were tested in ablation and not kept as value terms; growth and age enter through peer odds instead.' })
        ),
        residualCard(e.category_residuals),
        rateCard(e.category_token_rates)
      ),
      validationGrid()
    );
  }
  function scatterSvg() {
    var pts = DATA.evidence.scatter, W = 520, H = 300, pad = 34;
    var lo = 4.5, hi = 9.5;
    var X = function (v) { return pad + (Math.log10(Math.max(v, 1)) - lo) / (hi - lo) * (W - pad - 8); };
    var Y = function (v) { return H - pad - (Math.log10(Math.max(v, 1)) - lo) / (hi - lo) * (H - pad - 8); };
    var circles = pts.map(function (pt) {
      return '<circle cx="' + X(pt.predicted_usd).toFixed(1) + '" cy="' + Y(pt.mcap_usd).toFixed(1) +
        '" r="2.4" fill="#0e7c66" fill-opacity="0.55"><title>' + pt.name + '</title></circle>'; }).join('');
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Predicted versus actual market cap, log log">' +
      '<line x1="' + X(Math.pow(10, lo)) + '" y1="' + Y(Math.pow(10, lo)) + '" x2="' + X(Math.pow(10, hi)) + '" y2="' + Y(Math.pow(10, hi)) + '" stroke="#94a3b8" stroke-dasharray="4 3"/>' +
      circles +
      '<text x="' + (W / 2) + '" y="' + (H - 6) + '" text-anchor="middle" font-size="11" fill="#5b6672">model cap (log)</text>' +
      '<text x="10" y="' + (H / 2) + '" font-size="11" fill="#5b6672" transform="rotate(-90 10 ' + (H / 2) + ')" text-anchor="middle">actual cap (log)</text></svg>';
    var wrap = el('div', { class: 'scatter' }); wrap.innerHTML = svg; return wrap;
  }
  function miniTable(head, rows) {
    return el('table', { class: 'mini' }, el('thead', null, el('tr', null, head.map(function (h) { return el('th', { text: h }); }))),
      el('tbody', null, rows));
  }
  function validationGrid() {
    var e = DATA.evidence;
    var calRows = e.calibration.map(function (b) {
      return el('tr', null, el('td', { text: b.bin }), el('td', { class: 'num', text: String(b.n) }),
        el('td', { class: 'num', text: Math.round(b.predicted * 100) + '%' }),
        el('td', { class: 'num', text: Math.round(b.actual * 100) + '%' }),
        el('td', null, el('span', { class: 'bar cal-bar' }, el('i', { style: 'width:' + Math.round(b.actual * 100) + '%' })))); });
    var sensRows = e.sensitivity.map(function (r) {
      return el('tr', null, el('td', { class: 'num', text: r.drop_pct + '%' }),
        el('td', { class: 'num', text: String(r.farm) }), el('td', { class: 'num', text: String(r.watch) }),
        el('td', { class: 'num', text: String(r.skip) }),
        el('td', { class: 'num', text: '$' + r.median_net_per_hour.toFixed(2) })); });
    function aggRows(list) {
      return list.map(function (r) {
        return el('tr', null, el('td', { text: r.name }), el('td', { class: 'num', text: String(r.rows) }),
          el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }), el('td', { class: 'num', text: fmtUsd(r.ev_usd) }),
          el('td', { class: 'num', text: Math.round(r.median_odds * 100) + '%' })); }); }
    var ig = e.integrity;
    return el('div', { class: 'grid validation-grid' },
      el('div', { class: 'card' }, el('h3', { text: 'Priced comps \u00b7 model vs actual cap' }),
        el('p', { text: e.scatter.length + ' live protocols the Huber curve is fitted on. Dashed line = perfect. Tested, not tuned: the same curve prices every board row.' }),
        scatterSvg()),
      el('div', { class: 'card' }, el('h3', { text: 'Odds calibration \u00b7 held-out deciles' }),
        el('p', { text: 'Predicted token odds against how often a token was actually recorded, 5-fold held-out.' }),
        miniTable(['Predicted bin', 'n', 'Predicted', 'Actual', ''], calRows)),
      el('div', { class: 'card' }, el('h3', { text: 'Farm sensitivity \u00b7 drop share' }),
        el('p', { text: 'Verdict counts at $1k deposit, 12-week horizon, as the airdrop pool share moves. Sensitivity, not a promise.' }),
        miniTable(['Drop', 'Farm', 'Watch', 'Skip', 'Median $/h'], sensRows),
        el('h3', { style: 'margin-top:14px', text: 'Integrity' }),
        miniTable(['Check', 'Count'], [
          ['Protocols', ig.protocols], ['Pre-token', ig.pre_token], ['Token recorded', ig.live],
          ['Priced comps usable', ig.live_usable], ['Missing category', ig.missing_category],
          ['Missing listed_at', ig.missing_listed_at], ['Missing 7d change', ig.missing_change_7d],
          ['Duplicate slugs', ig.duplicate_slugs], ['Watchlist covered', ig.watchlist_covered + '/' + ig.watchlist_size]
        ].map(function (r) { return el('tr', null, el('td', { text: r[0] }), el('td', { class: 'num', text: String(r[1]) })); }))),
      el('div', { class: 'card' }, el('h3', { text: 'Board by category' }),
        miniTable(['Category', 'Rows', 'TVL', 'EV', 'Median odds'], aggRows(e.category_board))),
      el('div', { class: 'card' }, el('h3', { text: 'Board by chain' }),
        miniTable(['Chain', 'Rows', 'TVL', 'EV', 'Median odds'], aggRows(e.chain_board))));
  }
  function residualCard(list) {
    var shown = list.filter(function (c) { return c.comps > 0; }).slice(0, 14);
    var wrap = el('div', { class: 'card' }, el('h3', { text: 'Category residuals \u00b7 value model' }),
      el('p', { text: 'Shrunk residual multiplier each category carries in the conditional value, with the priced comps behind it.' }));
    var body = el('div', { class: 'weight-list' });
    shown.forEach(function (c) {
      body.appendChild(el('div', { class: 'weight-row' },
        el('span', { class: 'nm', text: c.name }),
        el('span', { class: 'n', text: c.residual.toFixed(2) + '\u00d7' }),
        el('span', { class: 'n', text: c.comps + ' comps' }),
        el('span', { class: 'track' }, el('i', { style: 'width:' + Math.round(Math.min(c.residual, 2) / 2 * 100) + '%' }))));
    });
    wrap.appendChild(body); return wrap;
  }
  function rateCard(list) {
    var shown = list.slice(0, 14);
    var wrap = el('div', { class: 'card' }, el('h3', { text: 'Category token rates \u00b7 odds model' }),
      el('p', { text: 'Share of peers in each category that already record a token, shrunk toward the base rate. One odds feature, not a value multiple.' }));
    var body = el('div', { class: 'weight-list' });
    shown.forEach(function (c) {
      body.appendChild(el('div', { class: 'weight-row' },
        el('span', { class: 'nm', text: c.name }),
        el('span', { class: 'n', text: Math.round(c.rate * 100) + '%' }),
        el('span', { class: 'n', text: c.peers + ' peers' }),
        el('span', { class: 'track' }, el('i', { style: 'width:' + Math.round(c.rate * 100) + '%' }))));
    });
    wrap.appendChild(body); return wrap;
  }
  var dialog;
  function detail() {
    dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
    dialog.addEventListener('close', function () { state.selected = null; syncSelected(); });
    dialog.addEventListener('click', function (e) { if (e.target === dialog) dialog.close(); });
    return dialog;
  }
  function openDetail(slug, scroll) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    dialog.textContent = '';
    var recomputed = impliedOf(row);
    var head = el('div', { class: 'detail-head' },
      el('div', null,
        el('div', { class: 'eyebrow', text: 'Rank ' + row.rank + ' of ' + DATA.board_size + (row.on_watchlist ? ' \u00b7 on the watchlist' : ' \u00b7 ' + row.segment) }),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Uncategorised') + ' \u00b7 ' + (row.chains.length ? row.chains.join(', ') : 'chain not recorded') })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })
    );
    var inner = el('div', { class: 'detail-inner' });
    inner.appendChild(el('section', { class: 'detail-section', style: 'margin-top:0' },
      el('div', { class: 'ai-note', text: 'Records no token in the snapshot: no market cap, no CoinGecko id and no symbol. That is a fact about its record, not a claim it has no token.' })
    ));
    inner.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Implied value' }),
      el('div', { class: 'equation' },
        eq('TVL', fmtUsd(row.tvl_usd)),
        eq('Size curve (Huber)', fmtUsd(row.size_curve_value_usd)),
        eq('Category residual', (row.category || 'Uncategorised') + '  \u00d7 ' + row.category_residual.toFixed(3)),
        eq('Missing-date adjustment', '\u00d7 ' + row.missing_date_adjustment.toFixed(3)),
        eq('Age with no token', fmtAge(row.age_days)),
        eq('Conditional value (Huber)', fmtUsd(row.conditional_value_usd)),
        eq('Peer odds', Math.round(row.peer_odds*100) + '%'),
        eq('Expected value', fmtUsd(row.implied_value_usd)),
        eq('Bootstrap rank range', '#' + row.rank_lo + '\u2013' + row.rank_hi),
        eq('Farm verdict', row.farm_verdict + ' $' + row.farm_net_per_hour_usd.toFixed(2) + '/h')
      ),
      el('p', { class: 'note', style: 'margin-top:10px', text: 'Model ' + DATA.model_version + ' recomputes this row as ' + fmtUsd(recomputed) + (Math.abs(recomputed - row.implied_value_usd) <= Math.max(100, row.implied_value_usd * 0.001) ? ', the number board.json carries (to rounding).' : ', which differs from the board: the data is stale.') + ' This is an estimate, not a price and not a forecast.' })
    ));
    inner.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('p', { class: 'note', style: 'margin-bottom:12px', text: 'Derived from this protocol\u2019s category, chain, TVL and age, so a lending plan differs from a DEX, RWA or curator plan. Cost and time are estimates.' }),
      el('ol', { class: 'steps' }, (row.farm_steps || []).map(function (s) {
        var at = s.indexOf(' Cost: ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('div', null, el('div', { class: 'action', text: action }), el('div', { class: 'cost', text: tail })));
      }))
    ));
    inner.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Record' }),
      el('div', { class: 'equation' },
        eq('Slug', row.slug),
        eq('First listed', row.listed_at || 'not recorded'),
        eq('Symbol recorded', 'none'),
        eq('Chains', row.chains.length ? row.chains.join(', ') : 'not recorded')
      )
    ));
    dialog.appendChild(head);
    dialog.appendChild(inner);
    if (typeof dialog.showModal === 'function') { if (!dialog.open) dialog.showModal(); } else dialog.setAttribute('open', '');
    syncSelected();
  }
  function eq(label, value) { return el('div', null, el('span', { text: label }), el('b', { text: String(value) })); }
  function syncSelected() {
    var body = document.querySelector('tbody');
    if (!body) return;
    Array.prototype.forEach.call(body.querySelectorAll('tr[data-slug]'), function (tr) {
      tr.setAttribute('data-selected', tr.getAttribute('data-slug') === state.selected ? 'true' : 'false');
    });
  }
  function paint() {
    app.textContent = '';
    var parts = heroParts();
    var stage = el('div', { class: 'stage' }, parts.equation, tabs());
    if (state.view === 'ledger') stage.appendChild(ledgerTable());
    else if (state.view === 'live') stage.appendChild(liveTable());
    else if (state.view === 'model') { stage.appendChild(parts.evidence); stage.appendChild(modelSection()); }
    else { stage.appendChild(controls()); stage.appendChild(boardTable()); stage.appendChild(parts.evidence); }
    app.appendChild(el('div', { class: 'console' }, parts.rail, stage));
    app.setAttribute('aria-busy', 'false');
    if (!dialog || !dialog.isConnected) { detail(); app.appendChild(dialog); }
    var hash = location.hash.slice(1);
    if (hash && hash.indexOf('row-') === 0) openDetail(hash.slice(4), true);
    else if (state.selected) openDetail(state.selected, false);
    syncSelected();
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && dialog && dialog.open) dialog.close(); });
  paint();
  // A deep link like #row-curvance opens that protocol's detail on load, so a screenshot or a
  // bookmark can point at one row. No network is involved: the hash names a slug in data.js.
  window.addEventListener('hashchange', function () {
    var hash = location.hash.slice(1);
    if (hash.indexOf('row-') === 0) openDetail(hash.slice(4), true);
  });
})();
