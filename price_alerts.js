/* Price alerts (added 2026-11-25; HK port 2026-11-26: HK$ prices, HK session
   dating, HK codes like 700 / 00700 / HK.00700 read as 0700.HK, own file name
   hk_price_alerts.xlsx and own browser list so US and HK alerts never mix)
   Shared by index.html (the "Alert" button on every stock card) and
   lookahead.html (section 6, "Price alerts & rotation").

   What it does
   - Tag a stock and set alert prices: BUY if the close is at or below a price,
     SELL if the close is at or above a price, for the next 1 week, 2 weeks or
     1 month, plus a CUT LOSS price (close at or below).
   - Alerts are kept in this browser (localStorage) so the card buttons and the
     Look-ahead page see them straight away, and are saved to YOUR OWN Excel file
     (hk_price_alerts.xlsx), which is the master copy: download it, keep it where you
     like, upload it again on any device. Nothing is sent to a server.
   - Status uses daily CLOSES after the day you set the alert (same rule as the
     stop-loss box: act on a close, not an intraday dip).
   - Phone alerts: save hk_price_alerts.xlsx into the HK screener folder and
     check_alerts.py (daily_refresh_all.bat) sends an ntfy push when one hits.

   Owner and friends' views keep separate lists (public.html / ?from=public).

   Public API
     PriceAlerts.button(rec)            -> HTML for the card button (rec = stock record)
     PriceAlerts.open(ticker)           -> open the editor dialog
     PriceAlerts.setSession(iso)        -> date of the latest close in the page data
     PriceAlerts.sessionFrom(generated_at)  (Malaysia-time timestamp -> HK session date)
     PriceAlerts.setLookup(fn)          -> fn(ticker) -> stock record (prefill levels)
     PriceAlerts.mountPanel(el, opts)   -> Look-ahead section (table, upload, rotation)
     PriceAlerts.list() / evaluate(a, series) / exportXlsx() / importFile(file) */
(function () {
  const PUBLIC = /public\.html$/i.test(location.pathname) || /(^|[?&])from=public\b/.test(location.search);
  const KEY = PUBLIC ? 'hkPriceAlerts_public' : 'hkPriceAlerts';
  const FILE_NAME = 'hk_price_alerts.xlsx';
  const NEAR = 0.02;                                    // within 2% of the alert price = "near"
  const HZ = {'1W': {label: '1 week', days: 7}, '2W': {label: '2 weeks', days: 14},
              '1M': {label: '1 month', months: 1}, '3M': {label: '3 months', months: 3}};
  const GRID_HZ = ['1W', '2W', '1M'];
  const TYPES = {BUY: {label: 'BUY', cond: 'close ≤', word: 'Buy'},
                 SELL: {label: 'SELL', cond: 'close ≥', word: 'Sell'},
                 CUT: {label: 'CUT LOSS', cond: 'close ≤', word: 'Cut loss'}};
  const COLS = ['Ticker', 'Company', 'Action', 'Alert price', 'Horizon', 'Set on', 'Expires',
                'Price when set', 'Note', 'Status', 'Hit on', 'Hit close'];

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
  // HK$: 3 decimals under HK$10 (HK tick sizes go down to 0.001), else 2
  const money = v => { if (v == null || !isFinite(v)) return '—'; const d = Math.abs(v) < 10 ? 3 : 2;
    return 'HK$' + (+v).toLocaleString('en-US', {minimumFractionDigits: d, maximumFractionDigits: d}); };
  // 700, 00700, HK.00700, 0700.HK -> 0700.HK (same rule as the Look-ahead upload)
  function normTicker(v) {
    let t = String(v ?? '').trim().toUpperCase().replace(/\s+/g, '');
    const hk = t.replace(/^(HK|HKEX|SEHK)[.:]/, '').replace(/\.HK$/, '');
    if (/^\d{1,5}$/.test(hk)) { const n = String(parseInt(hk, 10)); return (n.length < 4 ? n.padStart(4, '0') : n) + '.HK'; }
    return t;
  }
  const spct = v => v == null || !isFinite(v) ? '—' : (v >= 0 ? '+' : '−') + Math.abs(v * 100).toFixed(1) + '%';
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const todayIso = () => iso(new Date());
  const dshort = s => s ? new Date(s + 'T00:00:00').toLocaleDateString('en-US', {month: 'short', day: 'numeric'}) : '—';
  function addPeriod(s, h) {
    const d = new Date(s + 'T00:00:00'), p = HZ[h] || HZ['1M'];
    if (p.days) d.setDate(d.getDate() + p.days); else d.setMonth(d.getMonth() + p.months);
    return iso(d);
  }

  /* ---- session date ---- */
  let SESSION = null;
  // generated_at is written in Malaysia time (UTC+8 = Hong Kong time). The latest
  // close is the most recent weekday that has passed 4:15pm (16:00 close + auction).
  function sessionFrom(gen) {
    let ms = Date.parse(String(gen || '').replace(' ', 'T') + (/[zZ]|[+-]\d\d:?\d\d$/.test(gen || '') ? '' : '+08:00'));
    if (!isFinite(ms)) ms = Date.now();
    const parts = {};
    new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Hong_Kong', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'})
      .formatToParts(new Date(ms)).forEach(p => parts[p.type] = p.value);
    const d = new Date(+parts.year, +parts.month - 1, +parts.day);
    if ((+parts.hour % 24) * 60 + (+parts.minute) < 16 * 60 + 15) d.setDate(d.getDate() - 1);
    while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() - 1);
    return iso(d);
  }
  const session = () => SESSION || sessionFrom(null);

  /* ---- storage ---- */
  let STATE = {alerts: [], file: null, loadedAt: null};
  try { Object.assign(STATE, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  if (!Array.isArray(STATE.alerts)) STATE.alerts = [];
  const listeners = [];
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(STATE)); } catch (e) {}
    refreshButtons(); listeners.forEach(f => { try { f(); } catch (e) { console.error(e); } });
  }
  const list = () => STATE.alerts.slice();
  const forTicker = t => STATE.alerts.filter(a => a.ticker === t);

  /* ---- stock records (for prefilling levels) ---- */
  const REC = {};
  let LOOKUP = null;
  const rec = t => REC[t] || (LOOKUP && LOOKUP(t)) || null;
  function stopLine(r) {
    if (!r) return null;
    if (r.shares !== undefined && r.avg_cost && r.atr14) { const v = r.avg_cost - 3 * r.atr14; return v > 0 ? v : null; }
    return r.risk_line ?? null;
  }

  /* ---- evaluation ---- */
  // series: ascending [{d: 'YYYY-MM-DD', c: close}]. Only closes AFTER the session
  // the alert was set on count, up to and including the expiry date.
  function evaluate(a, series) {
    series = (series || []).filter(p => p && p.c != null && isFinite(p.c));
    const last = series[series.length - 1] || null;
    const out = {last: last ? last.c : (a.setPrice ?? null), lastDate: last ? last.d : null, status: 'ACTIVE', hitDate: null, hitClose: null, dist: null};
    // a hit already found earlier (on the Look-ahead page, with full history) stays a hit
    if (a.hit && a.hit.d > a.created && a.hit.d <= a.expires) { out.status = 'HIT'; out.hitDate = a.hit.d; out.hitClose = a.hit.c; return out; }
    for (const p of series) {
      if (p.d <= a.created || p.d > a.expires) continue;
      const hit = a.type === 'SELL' ? p.c >= a.price : p.c <= a.price;
      if (hit) { out.status = 'HIT'; out.hitDate = p.d; out.hitClose = p.c; return out; }
    }
    if (out.last) out.dist = a.price / out.last - 1;
    // expired once a close on/after the expiry date is in the data, or 3 days after it in any case
    const expired = (last && last.d >= a.expires) || todayIso() > addDays(a.expires, 3);
    if (expired) out.status = 'EXPIRED';
    else if (out.dist != null && Math.abs(out.dist) <= NEAR) out.status = 'NEAR';
    return out;
  }
  function addDays(s, n) { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return iso(d); }

  /* ---- CSS ---- */
  const css = `
  .pa-btn{font:600 10px 'IBM Plex Mono',monospace;letter-spacing:.03em;color:var(--ink-dim);background:var(--panel-2);
    border:1px solid var(--line);border-radius:5px;padding:2px 7px;margin-left:6px;cursor:pointer;vertical-align:1px;line-height:1.4;white-space:nowrap}
  .pa-btn:hover{color:var(--amber);border-color:var(--amber)}
  .pa-btn:focus-visible{outline:2px solid var(--amber);outline-offset:1px}
  .pa-btn.on{color:var(--amber);border-color:color-mix(in srgb,var(--amber) 60%,transparent)}
  .pa-btn.buy{color:var(--green);border-color:var(--green);background:color-mix(in srgb,var(--green) 14%,transparent)}
  .pa-btn.sell{color:var(--red);border-color:var(--red);background:color-mix(in srgb,var(--red) 14%,transparent)}
  dialog.pa-dlg{border:1px solid var(--line);border-radius:16px;background:var(--panel);color:var(--ink);padding:0;
    width:min(640px,calc(100vw - 20px));max-height:calc(100dvh - 24px);font-family:'IBM Plex Sans',system-ui,sans-serif;box-shadow:0 24px 60px rgba(0,0,0,.45)}
  dialog.pa-dlg::backdrop{background:rgba(5,9,18,.62);backdrop-filter:blur(2px)}
  .pa-in{padding:18px 18px 16px;overflow:auto;max-height:calc(100dvh - 26px)}
  .pa-hd{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}
  .pa-tk{font:700 20px 'IBM Plex Mono',monospace}
  .pa-co{font-size:13px;color:var(--ink-dim);margin-top:2px}
  .pa-x{background:var(--panel-2);border:1px solid var(--line);color:var(--ink-dim);width:34px;height:34px;border-radius:10px;font-size:18px;cursor:pointer;flex-shrink:0}
  .pa-x:hover{color:var(--amber);border-color:var(--amber)}
  .pa-h{font:600 11px 'IBM Plex Mono',monospace;letter-spacing:.06em;text-transform:uppercase;color:var(--amber);margin:16px 0 8px}
  .pa-chips{display:flex;flex-wrap:wrap;gap:6px}
  .pa-chip{font:600 11px 'IBM Plex Mono',monospace;color:var(--ink-dim);background:var(--panel-2);border:1px solid var(--line);border-radius:999px;padding:4px 10px;cursor:pointer}
  .pa-chip:hover{color:var(--amber);border-color:var(--amber)}
  .pa-chip.b{color:var(--green)} .pa-chip.s{color:var(--red)}
  .pa-grid{display:grid;grid-template-columns:minmax(92px,auto) repeat(3,1fr);gap:8px;align-items:start}
  .pa-grid .ch{font:500 10px 'IBM Plex Mono',monospace;color:var(--ink-faint);text-transform:uppercase;letter-spacing:.05em;text-align:center}
  .pa-grid .ch small{display:block;text-transform:none;letter-spacing:0;margin-top:1px}
  .pa-grid .rh{font:600 12px 'IBM Plex Sans',sans-serif;padding-top:8px}
  .pa-grid .rh small{display:block;font:500 10.5px 'IBM Plex Mono',monospace;color:var(--ink-faint)}
  .pa-grid .rh.b{color:var(--green)} .pa-grid .rh.s{color:var(--red)}
  .pa-cell input,.pa-cut input,.pa-cut select,.pa-note{font:500 14px 'IBM Plex Mono',monospace;background:var(--panel-2);color:var(--ink);
    border:1px solid var(--line);border-radius:9px;padding:7px 8px;width:100%;box-sizing:border-box;min-width:0}
  .pa-cell input:focus,.pa-cut input:focus,.pa-note:focus{outline:none;border-color:var(--amber)}
  .pa-cell .d{font:500 10.5px 'IBM Plex Mono',monospace;color:var(--ink-faint);text-align:center;margin-top:3px;min-height:13px}
  .pa-cell .d.w{color:var(--amber)}
  .pa-cut{display:grid;grid-template-columns:minmax(92px,auto) 1fr 1fr;gap:8px;align-items:start;margin-top:8px}
  .pa-cut .rh{font:600 12px 'IBM Plex Sans',sans-serif;color:var(--red);padding-top:8px}
  .pa-cut .rh small{display:block;font:500 10.5px 'IBM Plex Mono',monospace;color:var(--ink-faint)}
  .pa-note{font:400 13px 'IBM Plex Sans',sans-serif;min-height:54px;resize:vertical;margin-top:4px}
  .pa-msg{font-size:12px;color:var(--ink-dim);line-height:1.5;margin-top:10px}
  .pa-msg b{color:var(--ink)}
  .pa-acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px;justify-content:flex-end}
  .pa-b{font:600 13px 'IBM Plex Sans',sans-serif;border-radius:10px;padding:9px 14px;cursor:pointer;border:1px solid var(--line);background:var(--panel-2);color:var(--ink-dim)}
  .pa-b.pri{background:var(--amber);color:#111;border-color:var(--amber)}
  .pa-b:hover{border-color:var(--amber)}
  .pa-b.del{color:var(--red)}
  .pa-st{font:700 10px 'IBM Plex Mono',monospace;letter-spacing:.04em;border-radius:5px;padding:2px 6px;border:1px solid var(--line);color:var(--ink-dim);white-space:nowrap}
  .pa-st.HIT{color:#111;border-color:transparent} .pa-st.HIT.BUY{background:var(--green)} .pa-st.HIT.SELL,.pa-st.HIT.CUT{background:var(--red)}
  .pa-st.NEAR{color:var(--amber);border-color:var(--amber)} .pa-st.EXPIRED{color:var(--ink-faint)}
  .pa-ty{font:700 10.5px 'IBM Plex Mono',monospace} .pa-ty.BUY{color:var(--green)} .pa-ty.SELL,.pa-ty.CUT{color:var(--red)}
  .pa-tbl tr.exp td{opacity:.55}
  .pa-tbl td.l,.pa-tbl th.l{text-align:left}
  .pa-tbl .ib{font:600 11px 'IBM Plex Sans',sans-serif;background:var(--panel-2);color:var(--ink-dim);border:1px solid var(--line);border-radius:7px;padding:3px 8px;cursor:pointer;margin-left:4px}
  .pa-tbl .ib:hover{color:var(--amber);border-color:var(--amber)}
  .pa-rot{border:1px solid color-mix(in srgb,var(--amber) 45%,transparent);background:color-mix(in srgb,var(--amber) 8%,transparent);border-radius:12px;padding:12px 14px;margin-bottom:12px;font-size:13px;line-height:1.55}
  .pa-rot h3{margin:0 0 6px;font-size:14px}
  .pa-rot ul{margin:4px 0 0;padding-left:18px}
  .pa-add{display:flex;gap:6px;align-items:center}
  .pa-add input{font:500 13px 'IBM Plex Mono',monospace;background:var(--panel-2);color:var(--ink);border:1px solid var(--line);border-radius:9px;padding:7px 10px;width:130px;text-transform:uppercase}
  @media (max-width:520px){.pa-grid{grid-template-columns:72px repeat(3,1fr);gap:6px}.pa-cut{grid-template-columns:72px 1fr 1fr;gap:6px}.pa-cell input{font-size:13px;padding:7px 5px}}`;
  function injectCss() {
    if (document.getElementById('pa-css')) return;
    const s = document.createElement('style'); s.id = 'pa-css'; s.textContent = css; document.head.appendChild(s);
  }

  /* ---- card button ---- */
  function btnState(t) {
    const as = forTicker(t); if (!as.length) return {cls: '', label: '🔔 Alert'};
    const r = rec(t), series = r && r.current_price != null ? [{d: session(), c: r.current_price}] : [];
    let buy = false, sell = false;
    as.forEach(a => { const e = a.status === 'HIT' ? a : evaluate(a, series);
      if (e.status === 'HIT') { if (a.type === 'BUY') buy = true; else sell = true; } });
    const n = as.length;
    if (sell) return {cls: 'sell', label: '🔔 Hit · sell'};
    if (buy) return {cls: 'buy', label: '🔔 Hit · buy'};
    return {cls: 'on', label: `🔔 ${n} alert${n > 1 ? 's' : ''}`};
  }
  function button(r) {
    if (!r || !r.ticker) return '';
    REC[r.ticker] = r;
    const s = btnState(r.ticker);
    return `<button type="button" class="pa-btn ${s.cls}" data-pa="${esc(r.ticker)}" title="Set buy / sell / cut-loss price alerts for ${esc(r.ticker)}">${s.label}</button>`;
  }
  function refreshButtons() {
    document.querySelectorAll('.pa-btn[data-pa]').forEach(b => {
      const s = btnState(b.dataset.pa); b.className = 'pa-btn ' + s.cls; b.textContent = s.label;
    });
  }

  /* ---- editor dialog ---- */
  let dlg = null, CUR = null, lastFocus = null;
  function ensureDialog() {
    if (dlg) return dlg;
    injectCss();
    dlg = document.createElement('dialog'); dlg.className = 'pa-dlg';
    dlg.innerHTML = '<div class="pa-in" id="paBody"></div>';
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
    document.body.appendChild(dlg);
    return dlg;
  }
  function existing(t, type, h) {
    return STATE.alerts.find(a => a.ticker === t && a.type === type && (h == null || a.horizon === h));
  }
  function body(t) {
    const r = rec(t) || {ticker: t}, px = r.current_price, today = todayIso(), stop = stopLine(r);
    const levels = [
      ['EMA20', r.ema20, 'b'], ['Support', r.suggested_entry, 'b'], ['Lower BB', r.support_lower_bb, 'b'],
      ['Resistance', r.resistance_upper_bb, 's'], ['Target', r.analyst_target, 's'], ['Stop 3×ATR', stop, 's']
    ].filter(x => x[1] != null && isFinite(x[1]) && x[1] > 0);
    const chips = levels.map(([k, v, c]) => `<button type="button" class="pa-chip ${c}" data-lv="${v}" data-kind="${k}">${k} ${money(v)}</button>`).join('');
    const cell = (type, h) => {
      const a = existing(t, type, h);
      return `<div class="pa-cell"><input type="number" step="0.001" min="0" inputmode="decimal" placeholder="—" data-type="${type}" data-h="${h}" value="${a ? a.price : ''}" aria-label="${TYPES[type].word} price, ${HZ[h].label}"><div class="d"></div></div>`;
    };
    const cut = STATE.alerts.find(a => a.ticker === t && a.type === 'CUT');
    const cutH = cut ? cut.horizon : '1M';
    const head = GRID_HZ.map(h => `<div class="ch">${HZ[h].label}<small>to ${dshort(addPeriod(today, h))}</small></div>`).join('');
    const note = (forTicker(t).find(a => a.note) || {}).note || '';
    const n = forTicker(t).length;
    return `<div class="pa-hd"><div><div class="pa-tk">${esc(t)} <span style="font:500 14px 'IBM Plex Mono',monospace;color:var(--ink-dim)">${money(px)}</span></div>
        <div class="pa-co">${esc(r.company || '')}${px != null ? ` · last close ${dshort(session())}` : ''}</div></div>
      <button type="button" class="pa-x" aria-label="Close" onclick="this.closest('dialog').close()">×</button></div>
      ${chips ? `<div class="pa-h">Tap a level to fill the box you last tapped</div><div class="pa-chips">${chips}</div>` : ''}
      <div class="pa-h">Alert prices · leave a box empty for no alert</div>
      <div class="pa-grid"><div></div>${head}
        <div class="rh b">Buy<small>close ≤</small></div>${GRID_HZ.map(h => cell('BUY', h)).join('')}
        <div class="rh s">Sell<small>close ≥</small></div>${GRID_HZ.map(h => cell('SELL', h)).join('')}</div>
      <div class="pa-cut"><div class="rh">Cut loss<small>close ≤</small></div>
        <div class="pa-cell"><input type="number" step="0.001" min="0" inputmode="decimal" placeholder="${stop ? stop.toFixed(stop < 10 ? 3 : 2) : '—'}" data-type="CUT" value="${cut ? cut.price : ''}" aria-label="Cut loss price"><div class="d"></div></div>
        <select id="paCutH" aria-label="Cut-loss alert lasts">${Object.keys(HZ).map(h => `<option value="${h}"${h === cutH ? ' selected' : ''}>for ${HZ[h].label}</option>`).join('')}</select></div>
      <div class="pa-h">Note (optional)</div>
      <textarea class="pa-note" id="paNote" placeholder="e.g. rotate into this if 0700.HK hits its sell price">${esc(note)}</textarea>
      <div class="pa-msg">Alerts check the <b>daily close</b> after today, like the stop-loss box. They are kept in this browser; tap <b>Save + Excel</b> to update your own <b>${FILE_NAME}</b>. Upload that file on the Look-ahead page (section 6) on any device${PUBLIC ? '' : ', and keep a copy in the screener folder for phone alerts (check_alerts.py)'}.</div>
      <div class="pa-acts">${n ? `<button type="button" class="pa-b del" id="paDel">Delete ${n} alert${n > 1 ? 's' : ''}</button>` : ''}
        <button type="button" class="pa-b" onclick="this.closest('dialog').close()">Cancel</button>
        <button type="button" class="pa-b" id="paSave">Save</button>
        <button type="button" class="pa-b pri" id="paSaveX">Save + Excel</button></div>`;
  }
  function wire(t) {
    const B = document.getElementById('paBody'), r = rec(t) || {}, px = r.current_price;
    const ins = [...B.querySelectorAll('input[data-type]')];
    const upd = el => {
      const d = el.parentElement.querySelector('.d'), v = parseFloat(el.value);
      if (!d) return;
      if (!isFinite(v) || v <= 0 || px == null) { d.textContent = ''; d.className = 'd'; return; }
      const ch = v / px - 1, ty = el.dataset.type;
      const already = ty === 'SELL' ? v <= px : v >= px;
      d.textContent = already ? 'hits next close' : spct(ch);
      d.className = 'd' + (already ? ' w' : '');
    };
    ins.forEach(el => { upd(el); el.addEventListener('input', () => upd(el)); el.addEventListener('focus', () => lastFocus = el); });
    lastFocus = null;
    // tapping the note or the cut-loss period ends 'fill the box I last tapped'
    B.querySelectorAll('textarea,select').forEach(el => el.addEventListener('focus', () => lastFocus = null));
    B.querySelectorAll('.pa-chip').forEach(c => c.addEventListener('click', () => {
      const v = (+c.dataset.lv).toFixed(+c.dataset.lv < 10 ? 3 : 2), k = c.dataset.kind;
      let el = lastFocus;
      if (!el) {
        const ty = k === 'Stop 3×ATR' ? 'CUT' : /Resistance|Target/.test(k) ? 'SELL' : 'BUY';
        el = ins.find(i => i.dataset.type === ty && !i.value) || ins.find(i => i.dataset.type === ty);
      }
      if (el) { el.value = v; upd(el); el.focus(); }
    }));
    const collect = () => {
      const created = session(), today = todayIso(), note = document.getElementById('paNote').value.trim();
      const keep = STATE.alerts.filter(a => a.ticker !== t);
      const mk = (type, h, price) => {
        const old = existing(t, type, type === 'CUT' ? null : h);
        const same = old && +old.price === price && old.horizon === h;
        return same ? Object.assign({}, old, {note}) :
          {ticker: t, company: r.company || '', type, price, horizon: h, created, expires: addPeriod(today, h),
           setPrice: px ?? null, note};
      };
      const add = [];
      ins.forEach(el => {
        const v = parseFloat(el.value); if (!isFinite(v) || v <= 0) return;
        const ty = el.dataset.type, h = ty === 'CUT' ? document.getElementById('paCutH').value : el.dataset.h;
        add.push(mk(ty, h, Math.round(v * 100) / 100));
      });
      STATE.alerts = keep.concat(add); persist(); return add.length;
    };
    document.getElementById('paSave').addEventListener('click', () => { collect(); dlg.close(); });
    document.getElementById('paSaveX').addEventListener('click', async () => { collect(); dlg.close(); await exportXlsx(); });
    const del = document.getElementById('paDel');
    if (del) del.addEventListener('click', () => {
      if (!confirm(`Delete all alerts for ${t}?`)) return;
      STATE.alerts = STATE.alerts.filter(a => a.ticker !== t); persist(); dlg.close();
    });
  }
  function open(t) {
    t = normTicker(t); if (!t) return;
    CUR = t; ensureDialog();
    document.getElementById('paBody').innerHTML = body(t); wire(t);
    if (!dlg.open) dlg.showModal();
  }

  /* ---- Excel ---- */
  let xlsxP = null;
  function loadXlsx() {
    if (window.XLSX) return Promise.resolve();
    return xlsxP || (xlsxP = new Promise((ok, bad) => {
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
      s.onload = ok; s.onerror = () => { xlsxP = null; bad(new Error('could not load the Excel library')); };
      document.head.appendChild(s);
    }));
  }
  const STATUS_TXT = {ACTIVE: 'Active', NEAR: 'Near', HIT: 'Hit', EXPIRED: 'Expired'};
  function rowsForExport(evalFn) {
    return STATE.alerts.map(a => {
      const e = evalFn ? evalFn(a) : (a._e || {});
      return [a.ticker, a.company || '', TYPES[a.type].label, a.price, a.horizon, a.created, a.expires,
              a.setPrice ?? '', a.note || '', STATUS_TXT[e.status] || 'Active', e.hitDate || '', e.hitClose ?? ''];
    });
  }
  function buildBook(rows) {
    const ws = XLSX.utils.aoa_to_sheet([COLS].concat(rows));
    ws['!cols'] = [8, 26, 10, 11, 8, 11, 11, 13, 34, 9, 11, 10].map(w => ({wch: w}));
    const help = XLSX.utils.aoa_to_sheet([
      ['HK price alerts - your own file (HK Market Desk, prices in HK$)'],
      [''],
      ['Action', 'BUY = alert when the daily close is at or below Alert price'],
      ['', 'SELL = alert when the daily close is at or above Alert price'],
      ['', 'CUT LOSS = alert when the daily close is at or below Alert price'],
      ['Horizon', '1W, 2W, 1M or 3M. Expires is worked out from Set on + Horizon if you leave it empty'],
      ['Set on', 'Only closes AFTER this date count (YYYY-MM-DD)'],
      ['Status, Hit on, Hit close', 'Filled in when the dashboard saves the file; you do not need to type them'],
      [''],
      ['How to use', '1. Add or edit rows here, or tap the Alert button on a Market Desk card'],
      ['', '2. Upload this file on the Look-ahead page, section 6 (any device)'],
      ['', '3. For phone alerts, keep a copy named hk_price_alerts.xlsx in the HK screener folder: check_alerts.py reads it every daily run'],
    ]);
    help['!cols'] = [{wch: 24}, {wch: 100}];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Alerts');
    XLSX.utils.book_append_sheet(wb, help, 'How to use');
    return wb;
  }
  let EVAL = null;   // set by mountPanel so exports carry the full-history status
  async function saveBook(makeBook, name) {
    // Desktop Chrome / Edge: let the user pick the folder (e.g. the screener folder).
    // Elsewhere (phones, Safari, Firefox): normal download.
    let handle = null;
    if (window.showSaveFilePicker && !/Mobi|Android/i.test(navigator.userAgent)) {
      try {
        handle = await window.showSaveFilePicker({suggestedName: name,
          types: [{description: 'Excel workbook', accept: {'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx']}}]});
      } catch (e) { if (e && e.name === 'AbortError') return false; handle = null; }
    }
    await loadXlsx();
    const wb = makeBook();
    if (handle) {
      const buf = XLSX.write(wb, {bookType: 'xlsx', type: 'array'});
      const w = await handle.createWritable(); await w.write(new Blob([buf])); await w.close();
    } else XLSX.writeFile(wb, name);
    return true;
  }
  async function exportXlsx() {
    try {
      const ok = await saveBook(() => buildBook(rowsForExport(EVAL)), FILE_NAME);
      if (ok) { STATE.savedAt = new Date().toISOString(); persist(); }
    } catch (e) { alert('Could not save the Excel file: ' + e.message); }
  }
  async function templateXlsx() {
    try {
      const s = session(), today = todayIso();
      await saveBook(() => buildBook([
        ['0700.HK', 'Tencent Holdings', 'BUY', 480.00, '2W', s, addPeriod(today, '2W'), '', 'EMA20 pullback', '', '', ''],
        ['0700.HK', 'Tencent Holdings', 'SELL', 560.00, '1M', s, addPeriod(today, '1M'), '', 'Resistance', '', '', ''],
        ['0700.HK', 'Tencent Holdings', 'CUT LOSS', 430.00, '1M', s, addPeriod(today, '1M'), '', '3 x ATR stop', '', '', '']
      ]), 'hk_price_alerts_template.xlsx');
    } catch (e) { alert('Could not make the template: ' + e.message); }
  }
  function toIsoCell(v) {
    if (v == null || v === '') return null;
    if (v instanceof Date && !isNaN(v)) return iso(new Date(v.getTime() + 12 * 3600e3)); // SheetJS dates sit at local midnight
    if (typeof v === 'number' && v > 20000 && v < 80000) { const d = new Date(Math.round((v - 25569) * 864e5)); return d.toISOString().slice(0, 10); }
    const s = String(v).trim(); let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);           // d/m/yyyy (Malaysia)
    if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    const d = new Date(s); return isNaN(d) ? null : iso(d);
  }
  function normType(v) {
    const s = String(v || '').toUpperCase().replace(/[^A-Z]/g, '');
    if (s.startsWith('BUY')) return 'BUY';
    if (s.startsWith('SELL') || s === 'TP' || s.startsWith('TAKE')) return 'SELL';
    if (s.startsWith('CUT') || s.startsWith('STOP') || s === 'SL') return 'CUT';
    return null;
  }
  function normH(v) {
    const s = String(v || '').toUpperCase().replace(/\s+/g, '');
    if (/^(1W|1WEEK|1WK|7D?)$/.test(s)) return '1W';
    if (/^(2W|2WEEKS?|2WK|14D?)$/.test(s)) return '2W';
    if (/^(3M|3MONTHS?|90D?)$/.test(s)) return '3M';
    return '1M';
  }
  async function importFile(file) {
    let rows;
    if (/\.(xlsx|xls)$/i.test(file.name)) {
      await loadXlsx();
      const wb = XLSX.read(await file.arrayBuffer(), {type: 'array', cellDates: true});
      const name = wb.SheetNames.find(n => /alert/i.test(n)) || wb.SheetNames[0];
      rows = XLSX.utils.sheet_to_json(wb.Sheets[name], {defval: ''});
    } else {
      await loadXlsx();
      const wb = XLSX.read(await file.text(), {type: 'string', cellDates: true});
      rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], {defval: ''});
    }
    const key = (o, ...names) => { for (const k of Object.keys(o)) { const n = k.toLowerCase().replace(/[^a-z]/g, ''); if (names.includes(n)) return o[k]; } return ''; };
    const out = [], bad = [];
    rows.forEach((o, i) => {
      const t = normTicker(key(o, 'ticker', 'symbol', 'code'));
      const type = normType(key(o, 'action', 'type', 'alert', 'side'));
      const price = parseFloat(String(key(o, 'alertprice', 'price', 'level', 'value')).replace(/HK\$|[$,]/g, ''));
      if (!t && !type && !isFinite(price)) return;                       // empty row
      if (!t || !type || !isFinite(price) || price <= 0) { bad.push(i + 2); return; }
      const h = normH(key(o, 'horizon', 'period', 'expiry'));
      let created = toIsoCell(key(o, 'seton', 'created', 'date', 'set'));
      let expires = toIsoCell(key(o, 'expires', 'expiresdate', 'until', 'enddate'));
      if (!created) created = expires ? null : session();
      if (!expires) expires = addPeriod(created, h);
      if (!created) { const d = new Date(expires + 'T00:00:00'), p = HZ[h]; if (p.days) d.setDate(d.getDate() - p.days); else d.setMonth(d.getMonth() - p.months); created = iso(d); }
      const sp = parseFloat(String(key(o, 'pricewhenset', 'setprice')).replace(/HK\$|[$,]/g, ''));
      out.push({ticker: t, company: String(key(o, 'company', 'name')).trim() || ((rec(t) || {}).company || ''),
                type, price: Math.round(price * 100) / 100, horizon: h, created, expires,
                setPrice: isFinite(sp) ? sp : null, note: String(key(o, 'note', 'notes', 'comment')).trim()});
      const hd = toIsoCell(key(o, 'hiton', 'hitdate')), hc = parseFloat(String(key(o, 'hitclose')).replace(/HK\$|[$,]/g, ''));
      if (hd && isFinite(hc)) out[out.length - 1].hit = {d: hd, c: hc};
    });
    return {alerts: out, bad};
  }

  /* ---- Look-ahead panel ---- */
  let PANEL = null;
  function mountPanel(el, opts) {
    injectCss();
    PANEL = {el, opts: opts || {}, series: {}, pending: {}};
    if (opts && opts.session) SESSION = opts.session;
    if (opts && opts.lookup) LOOKUP = opts.lookup;
    const o = PANEL.opts, tickers = (o.tickers ? o.tickers() : []).slice().sort();
    el.innerHTML = `
      <div class="panel" style="margin-bottom:12px">
        <div class="upl">
          <input type="file" id="paFile" accept=".xlsx,.xls,.csv" hidden>
          <button type="button" class="btn" id="paUp">Upload alerts Excel</button>
          <button type="button" class="btn ghost" id="paDown">Save to my Excel</button>
          <button type="button" class="btn ghost" id="paTpl">Excel template</button>
          <span class="pa-add"><input type="text" id="paNew" list="paList" placeholder="Ticker" autocomplete="off" aria-label="Ticker to set an alert for"><datalist id="paList">${tickers.map(t => `<option value="${esc(t)}">`).join('')}</datalist>
          <button type="button" class="btn ghost" id="paNewBtn">+ Add alert</button></span>
          <button type="button" class="btn ghost" id="paClr" hidden>Clear all</button>
        </div>
        <div class="upl-status" id="paStatus"></div>
      </div>
      <div id="paRot"></div>
      <div class="tiles" id="paTiles"></div>
      <div class="panel"><div class="scroll freeze"><table class="pa-tbl" id="paTbl"></table></div>
        <p class="note">Status uses the daily <b>close</b> after the alert was set, up to the expiry date: <b>HIT</b> = a close reached the price, <b>NEAR</b> = the last close is within ${NEAR * 100}% of it, <b>EXPIRED</b> = the period ended without a hit. A hit stays a hit even if the price moves away again. Rotation: money from SELL or CUT LOSS hits on stocks you hold is the cash for the BUY hits, in the order shown.${PUBLIC ? '' : ' Phone alerts: keep <b>' + FILE_NAME + '</b> in the HK screener folder; check_alerts.py sends one ntfy push per hit on the daily run.'} The list lives in this browser until you upload a file: your Excel file is the master copy.</p></div>`;
    const $ = id => document.getElementById(id);
    $('paUp').addEventListener('click', () => $('paFile').click());
    $('paFile').addEventListener('change', async e => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      try {
        const res = await importFile(f);
        if (!res.alerts.length) { setStatus(`No alerts found in <b>${esc(f.name)}</b>. Columns needed: Ticker, Action (BUY / SELL / CUT LOSS), Alert price; optional Horizon, Set on, Expires, Note.`, true); return; }
        const before = STATE.alerts.length;
        STATE.alerts = res.alerts; STATE.file = f.name; STATE.loadedAt = new Date().toISOString(); persist();
        setStatus(`Loaded <b>${res.alerts.length}</b> alert${res.alerts.length > 1 ? 's' : ''} from <b>${esc(f.name)}</b>${before ? ` (replaced ${before} on this device)` : ''}.` +
          (res.bad.length ? ` Skipped row${res.bad.length > 1 ? 's' : ''} ${res.bad.join(', ')}: missing ticker, action or price.` : ''));
      } catch (err) { setStatus('Could not read the file: ' + esc(err.message), true); }
    });
    $('paDown').addEventListener('click', () => exportXlsx());
    $('paTpl').addEventListener('click', () => templateXlsx());
    const addNew = () => { const t = normTicker($('paNew').value); if (!t) { $('paNew').focus(); return; } $('paNew').value = ''; open(t); };
    $('paNewBtn').addEventListener('click', addNew);
    $('paNew').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addNew(); } });
    $('paClr').addEventListener('click', () => {
      if (!confirm(`Remove all ${STATE.alerts.length} alerts from this device? Your Excel file is not touched.`)) return;
      STATE.alerts = []; STATE.file = null; persist();
    });
    el.addEventListener('click', e => {
      const d = e.target.closest('[data-padel]');
      if (d) { const i = +d.dataset.padel, a = PANEL.rows[i]; if (a) { STATE.alerts = STATE.alerts.filter(x => x !== a.a); persist(); } }
    });
    EVAL = a => evalFull(a);
    listeners.push(() => renderPanel());
    renderPanel();
  }
  let statusMsg = null;
  function setStatus(html, warn) { statusMsg = {html, warn, at: Date.now()}; renderPanel(); }
  function seriesFor(t) {
    const P = PANEL; if (!P) return [];
    if (P.series[t]) return P.series[t];
    const s = P.opts.series ? P.opts.series(t) : null;
    if (Array.isArray(s)) return P.series[t] = s;
    if (s && typeof s.then === 'function') {
      if (!P.pending[t]) P.pending[t] = s.then(v => { P.series[t] = v || []; renderPanel(); }).catch(() => { P.series[t] = []; renderPanel(); });
    }
    const r = rec(t); return r && r.current_price != null ? [{d: session(), c: r.current_price}] : [];
  }
  const evalFull = a => evaluate(a, seriesFor(a.ticker));
  let rpTimer = null;
  function renderPanel() {
    if (!PANEL) return;
    clearTimeout(rpTimer); rpTimer = setTimeout(renderPanelNow, 30);
  }
  function renderPanelNow() {
    const $ = id => document.getElementById(id);
    if (!$('paTbl')) return;
    const held = PANEL.opts.holdings ? PANEL.opts.holdings() : new Map();
    const rows = STATE.alerts.map(a => ({a, e: evalFull(a), r: rec(a.ticker) || {}, h: held.get(a.ticker)}));
    // remember new hits so the card buttons on index.html show them even after the price moves away
    let newHit = false;
    rows.forEach(x => { if (x.e.status === 'HIT' && !x.a.hit) { x.a.hit = {d: x.e.hitDate, c: x.e.hitClose}; newHit = true; } });
    if (newHit) { try { localStorage.setItem(KEY, JSON.stringify(STATE)); } catch (e) {} refreshButtons(); }
    const rank = x => x.e.status === 'HIT' ? 0 : x.e.status === 'NEAR' ? 1 : x.e.status === 'ACTIVE' ? 2 : 3;
    rows.sort((x, y) => rank(x) - rank(y) || (x.e.status === 'HIT' ? (y.e.hitDate || '').localeCompare(x.e.hitDate || '') : Math.abs(x.e.dist ?? 9) - Math.abs(y.e.dist ?? 9)) || x.a.ticker.localeCompare(y.a.ticker));
    PANEL.rows = rows;
    // status line
    const n = rows.length;
    let st = n ? `<b>${n}</b> alert${n > 1 ? 's' : ''} on this device` + (STATE.file ? ` · from <b>${esc(STATE.file)}</b>${STATE.loadedAt ? ' ' + dshort(STATE.loadedAt.slice(0, 10)) : ''}` : '') +
      (STATE.savedAt ? ` · last saved to Excel ${dshort(STATE.savedAt.slice(0, 10))}` : ' · <span style="color:var(--amber)">not saved to Excel yet</span>')
      : 'No alerts yet. Tap <b>🔔 Alert</b> on any Market Desk card, type a ticker above, or upload your <b>' + FILE_NAME + '</b>.';
    if (statusMsg && Date.now() - statusMsg.at < 15000) st = `<span style="color:${statusMsg.warn ? 'var(--red)' : 'var(--green)'}">${statusMsg.html}</span><br>` + st;
    $('paStatus').innerHTML = st; $('paClr').hidden = !n;
    // tiles
    const c = k => rows.filter(k).length;
    const hitB = rows.filter(x => x.e.status === 'HIT' && x.a.type === 'BUY'), hitS = rows.filter(x => x.e.status === 'HIT' && x.a.type === 'SELL'),
          hitC = rows.filter(x => x.e.status === 'HIT' && x.a.type === 'CUT');
    const tile = (k, v, s, col) => `<div class="tile"><div class="k">${k}</div><div class="v"${col ? ` style="color:${col}"` : ''}>${v}</div><div class="s">${s}</div></div>`;
    $('paTiles').innerHTML = n ? tile('Watching', c(x => x.e.status === 'ACTIVE' || x.e.status === 'NEAR'), `${c(x => x.e.status === 'NEAR')} within ${NEAR * 100}% of the price`) +
      tile('Buy alerts hit', hitB.length, 'candidates to rotate in', hitB.length ? 'var(--green)' : '') +
      tile('Sell alerts hit', hitS.length, 'take profit / rotate out', hitS.length ? 'var(--red)' : '') +
      tile('Cut-loss hit', hitC.length, 'closed below your cut-loss price', hitC.length ? 'var(--red)' : '') +
      tile('Expired', c(x => x.e.status === 'EXPIRED'), 'period ended, no hit') : '';
    // rotation
    const outs = hitC.concat(hitS).filter((x, i, arr) => arr.findIndex(y => y.a.ticker === x.a.ticker) === i);
    const ins = hitB.filter((x, i, arr) => arr.findIndex(y => y.a.ticker === x.a.ticker) === i);
    if (outs.length || ins.length) {
      let cash = 0;
      const outLi = outs.map(x => {
        const h = x.h, v = h && h.shares ? h.shares * (x.e.last ?? h.current_price ?? 0) : null; if (v) cash += v;
        return `<li><span class="pa-ty ${x.a.type}">${x.a.type === 'CUT' ? 'CUT' : 'SELL'}</span> <b data-tk="${esc(x.a.ticker)}" style="cursor:pointer">${esc(x.a.ticker)}</b>: closed ${money(x.e.hitClose)} on ${dshort(x.e.hitDate)} vs your ${money(x.a.price)}` +
          (h ? ` · you hold ${h.shares} sh ≈ ${money(v)}${x.a.type === 'SELL' ? ' (sell 50%-100%)' : ''}` : ' · <span style="color:var(--ink-faint)">not in your portfolio</span>') + '</li>';
      }).join('');
      const inLi = ins.map(x => `<li><span class="pa-ty BUY">BUY</span> <b data-tk="${esc(x.a.ticker)}" style="cursor:pointer">${esc(x.a.ticker)}</b>: closed ${money(x.e.hitClose)} on ${dshort(x.e.hitDate)} vs your ${money(x.a.price)}` +
        `${x.e.last != null ? ` · now ${money(x.e.last)} (${spct(x.e.last / x.a.price - 1)} vs alert)${x.e.last / x.a.price - 1 > 0.05 ? ' <span style="color:var(--amber)">· moved away: wait for a pullback or reset the alert</span>' : ''}` : ''}${x.r.signal ? ` · signal ${esc(x.r.signal)}` : ''}${x.r.kdj_action ? ` · KDJ ${esc(x.r.kdj_action)}` : ''}${held.has(x.a.ticker) ? ' · already held: add only if under your max per stock' : ''}</li>`).join('');
      const each = ins.length && cash ? cash / ins.length : null;
      $('paRot').innerHTML = `<div class="pa-rot"><h3>Rotate now</h3>` +
        (outs.length ? `<div><b>Out</b>${cash ? ` · frees about <b>${money(cash)}</b>` : ''}</div><ul>${outLi}</ul>` : '') +
        (ins.length ? `<div style="margin-top:6px"><b>In</b>${each ? ` · about <b>${money(each)}</b> each if split equally` : ''}</div><ul>${inLi}</ul>` : '') +
        `<div style="color:var(--ink-dim);font-size:12px;margin-top:6px">Check the card (signal, KDJ timing, earnings date) before acting. After you act, delete or edit the alert and save your Excel again.</div></div>`;
    } else $('paRot').innerHTML = '';
    // table
    if (!n) { $('paTbl').innerHTML = ''; return; }
    let h = `<thead><tr><th class="l">Ticker</th><th class="l">Action</th><th class="l">Status</th><th>Alert price</th><th>Last close</th><th>To go</th><th>Expires</th><th class="l">Note</th><th></th></tr></thead><tbody>`;
    rows.forEach((x, i) => {
      const a = x.a, e = x.e;
      const go = e.status === 'HIT' ? `hit ${dshort(e.hitDate)} @ ${money(e.hitClose)}` : e.dist != null ? spct(-e.dist) : '—';
      h += `<tr class="${e.status === 'EXPIRED' ? 'exp' : ''}"><td class="l"><span class="tk" data-tk="${esc(a.ticker)}" style="cursor:pointer">${esc(a.ticker)}</span>${x.h ? '<span class="tag">HELD</span>' : ''}<span class="co">${esc(a.company || x.r.company || '')}</span></td>
        <td class="l"><span class="pa-ty ${a.type}">${TYPES[a.type].label}</span> <span style="color:var(--ink-faint)">${TYPES[a.type].cond}</span></td>
        <td class="l"><span class="pa-st ${e.status} ${a.type}">${STATUS_TXT[e.status].toUpperCase()}</span></td>
        <td>${money(a.price)}</td><td>${money(e.last)}${e.lastDate ? `<div style="font-size:10px;color:var(--ink-faint)">${dshort(e.lastDate)}</div>` : ''}</td>
        <td>${go}</td>
        <td>${dshort(a.expires)}<div style="font-size:10px;color:var(--ink-faint)">${HZ[a.horizon] ? HZ[a.horizon].label : a.horizon} · set ${dshort(a.created)}</div></td>
        <td class="l" style="white-space:normal;max-width:220px;color:var(--ink-dim)">${esc(a.note || '')}</td>
        <td><button type="button" class="ib" data-pa="${esc(a.ticker)}">Edit</button><button type="button" class="ib" data-padel="${i}" aria-label="Delete this alert">×</button></td></tr>`;
    });
    $('paTbl').innerHTML = h + '</tbody>';
  }
  function refresh() { refreshButtons(); renderPanel(); }

  // One capture-phase listener: opening the dialog must not also toggle the card.
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-pa]');
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    open(b.dataset.pa);
  }, true);
  // Another tab (index.html <-> lookahead.html) changed the list
  addEventListener('storage', e => {
    if (e.key !== KEY) return;
    try { Object.assign(STATE, JSON.parse(e.newValue || '{}')); } catch (x) {}
    if (!Array.isArray(STATE.alerts)) STATE.alerts = [];
    refresh();
  });

  injectCss();
  window.PriceAlerts = {button, open, list, evaluate, exportXlsx, templateXlsx, importFile, mountPanel, refresh,
    setSession: s => { SESSION = s; refreshButtons(); }, sessionFrom, setLookup: f => { LOOKUP = f; }};
})();
