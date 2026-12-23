/* AI forecast popup (added 2026-12-13; Chronos-2 side by side added 2026-12-23)
   Google TimesFM 3.0 ~1-month price forecast for the ticker cards, plus the
   model's own graded report card. Reads timesfm_forecast.json (built by
   forecast_timesfm.py in the daily refresh). Uses each page's colour tokens
   (--panel, --ink, --green, --red, --amber, --blue), so it follows the
   light/dark toggle. Same pattern as expected_move.js / valuation.js.

   Public API:  TimesFM.load()      -> Promise<boolean>  (never rejects)
                TimesFM.has(t)
                TimesFM.button(row) -> HTML for the "AI fcst" button (row or ticker string)
                TimesFM.open(t)
   2026-12-23: when the file carries Amazon's Chronos-2 forecast too ("c2" per ticker,
   report_card_c2 / status_c2 at the top), the popup shows both models side by side,
   draws Chronos-2 on the fan chart in violet, and grades the two in one table.
   KEEP THE COPIES IN THE US, KLSE AND HANG SENG FOLDERS IDENTICAL. */
(function () {
  const FILE = 'timesfm_forecast.json';
  let DATA = null, loading = null, dlg = null, HOVER = null;
  const ROWS = {};

  const css = `
  .tfm-btn,dialog.tfm-dlg{--tfm-panel:var(--panel,var(--surface,#0f172a));--tfm-panel-2:var(--panel-2,var(--surface-raised,#1e293b));--tfm-ink:var(--ink,var(--text,#e5e7eb));--tfm-ink-dim:var(--ink-dim,var(--text-muted,#9ca3af));--tfm-ink-faint:var(--ink-faint,var(--text-muted,#6b7280));--tfm-line:var(--line,var(--border,#334155));--tfm-amber:var(--amber,var(--gold,#f59e0b));--tfm-blue:var(--blue,#5b9cf6);--tfm-green:var(--green,var(--buy,#22c55e));--tfm-red:var(--red,var(--sell,#ef4444));--tfm-c2:#a78bfa}
  .tfm-btn{font:600 10px 'IBM Plex Mono',monospace;letter-spacing:.03em;color:var(--tfm-ink-dim);background:var(--tfm-panel-2);
    border:1px solid var(--tfm-line);border-radius:5px;padding:2px 7px;margin-left:6px;cursor:pointer;vertical-align:1px;line-height:1.4;white-space:nowrap}
  .tfm-btn:hover{color:var(--tfm-blue);border-color:var(--tfm-blue)}
  .tfm-btn:focus-visible{outline:2px solid var(--tfm-blue);outline-offset:1px}
  dialog.tfm-dlg{border:1px solid var(--tfm-line);border-radius:16px;background:var(--tfm-panel);color:var(--tfm-ink);padding:0;
    width:min(780px,calc(100vw - 20px));max-height:calc(100dvh - 24px);font-family:'IBM Plex Sans',system-ui,sans-serif;
    box-shadow:0 24px 60px rgba(0,0,0,.45)}
  dialog.tfm-dlg::backdrop{background:rgba(5,9,18,.62);backdrop-filter:blur(2px)}
  .tfm-in{padding:18px 18px 16px;overflow:auto;max-height:calc(100dvh - 26px)}
  .tfm-hd{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}
  .tfm-tk{font:700 20px 'IBM Plex Mono',monospace}
  .tfm-co{font-size:13px;color:var(--tfm-ink-dim);margin-top:2px}
  .tfm-x{background:var(--tfm-panel-2);border:1px solid var(--tfm-line);color:var(--tfm-ink-dim);width:34px;height:34px;border-radius:10px;font-size:18px;cursor:pointer;flex-shrink:0}
  .tfm-x:hover{color:var(--tfm-amber);border-color:var(--tfm-amber)}
  .tfm-chips{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 12px}
  .tfm-chip{font:600 10.5px 'IBM Plex Mono',monospace;color:var(--tfm-ink-dim);border:1px solid var(--tfm-line);border-radius:999px;padding:2px 9px}
  .tfm-chip.a{color:var(--tfm-amber);border-color:color-mix(in srgb,var(--tfm-amber) 50%,transparent)}
  .tfm-chip.g{color:var(--tfm-green);border-color:color-mix(in srgb,var(--tfm-green) 50%,transparent)}
  .tfm-chip.r{color:var(--tfm-red);border-color:color-mix(in srgb,var(--tfm-red) 50%,transparent)}
  .tfm-strip{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
  .tfm-box{background:var(--tfm-panel-2);border-radius:10px;padding:9px 11px;min-width:0}
  .tfm-lbl{font:500 9.5px 'IBM Plex Mono',monospace;color:var(--tfm-ink-faint);text-transform:uppercase;letter-spacing:.05em;margin-bottom:4px}
  .tfm-big{font:700 17px 'IBM Plex Mono',monospace;font-variant-numeric:tabular-nums}
  .tfm-sub{font-size:11px;color:var(--tfm-ink-dim);margin-top:2px;line-height:1.4}
  .tfm-h{font:600 12px 'IBM Plex Mono',monospace;letter-spacing:.06em;text-transform:uppercase;color:var(--tfm-amber);margin:18px 0 8px}
  .tfm-chart{position:relative}
  .tfm-chart svg{width:100%;height:auto;display:block;touch-action:pan-y;cursor:crosshair}
  .tfm-tip{position:absolute;pointer-events:none;background:var(--tfm-panel);border:1px solid var(--tfm-line);border-radius:8px;padding:5px 8px;font:500 11px 'IBM Plex Mono',monospace;color:var(--tfm-ink);white-space:nowrap;box-shadow:0 6px 18px rgba(0,0,0,.25);transform:translate(-50%,-100%);z-index:2;line-height:1.45}
  .tfm-tip .m{color:var(--tfm-ink-dim)} .tfm-tip .u{color:var(--tfm-blue)}
  .tfm-leg{display:flex;flex-wrap:wrap;gap:12px;font-size:11px;color:var(--tfm-ink-dim);margin-top:4px}
  .tfm-leg i{display:inline-block;width:12px;height:10px;border-radius:2px;vertical-align:-1px;margin-right:5px}
  .tfm-tbl{width:100%;border-collapse:collapse;font:500 12px 'IBM Plex Mono',monospace;font-variant-numeric:tabular-nums}
  .tfm-tbl th{font-size:9.5px;color:var(--tfm-ink-faint);text-transform:uppercase;letter-spacing:.05em;text-align:right;padding:5px 6px;border-bottom:1px solid var(--tfm-line);font-weight:500}
  .tfm-tbl td{text-align:right;padding:6px;border-bottom:1px solid color-mix(in srgb,var(--tfm-line) 60%,transparent)}
  .tfm-tbl th:first-child,.tfm-tbl td:first-child{text-align:left}
  .tfm-card{display:grid;grid-template-columns:1fr auto;gap:6px 12px;font-size:12.5px;align-items:baseline}
  .tfm-card b{font-family:'IBM Plex Mono',monospace;font-variant-numeric:tabular-nums}
  .tfm-card .d{color:var(--tfm-ink-dim);font-size:11.5px;grid-column:1/-1;margin:-3px 0 4px}
  .tfm-note{font-size:11.5px;color:var(--tfm-ink-dim);line-height:1.55;margin-top:14px}
  .tfm-empty{padding:16px 0;color:var(--tfm-ink-dim);font-size:13px}
  .up{color:var(--tfm-green)} .dn{color:var(--tfm-red)}
  .tfm-cmp{width:100%;border-collapse:collapse;font:500 12px 'IBM Plex Mono',monospace;font-variant-numeric:tabular-nums}
  .tfm-cmp th{font-size:10px;text-transform:uppercase;letter-spacing:.05em;padding:6px 8px;border-bottom:1px solid var(--tfm-line);text-align:right;font-weight:600}
  .tfm-cmp th:first-child,.tfm-cmp td:first-child{text-align:left;color:var(--tfm-ink-dim);font-family:'IBM Plex Sans',system-ui,sans-serif;font-size:12px}
  .tfm-cmp td{text-align:right;padding:7px 8px;border-bottom:1px solid color-mix(in srgb,var(--tfm-line) 60%,transparent);vertical-align:top}
  .tfm-cmp td small{display:block;color:var(--tfm-ink-faint);font-size:10.5px;margin-top:1px}
  .tfm-cmp .t1{color:var(--tfm-amber)} .tfm-cmp .t2{color:var(--tfm-c2)}
  .tfm-cmp tr.d td{font-size:11px;color:var(--tfm-ink-dim);padding-top:0;border-bottom:1px solid var(--tfm-line)}
  @media (max-width:560px){.tfm-strip{grid-template-columns:1fr 1fr}.tfm-strip .tfm-box:last-child{grid-column:1/-1}}`;

  function injectCss() {
    if (document.getElementById('tfm-css')) return;
    const s = document.createElement('style'); s.id = 'tfm-css'; s.textContent = css; document.head.appendChild(s);
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  // currency and decimals follow the market (US $, KLSE RM, HK HK$); under 1 shows 3 decimals for Bursa's half-sen ticks
  const money = (v, d) => { if (v == null || isNaN(v)) return '–'; d = d ?? (Math.abs(v) < 1 ? 3 : Math.abs(v) < 1000 ? 2 : 0);
    const c = (DATA && DATA.currency) || '$';
    return (v < 0 ? '−' : '') + c + Math.abs(v).toLocaleString('en-US', {minimumFractionDigits: d, maximumFractionDigits: d}); };
  const label = t => (DATA && DATA.strip && String(t).endsWith(DATA.strip)) ? String(t).slice(0, -DATA.strip.length) : String(t);
  const pct = (v, d = 0) => v == null || isNaN(v) ? '–' : (v * 100).toFixed(d) + '%';
  const spct = (v, d = 1) => v == null || isNaN(v) ? '–' : (v >= 0 ? '+' : '−') + Math.abs(v * 100).toFixed(d) + '%';
  const cls = v => v == null ? '' : v >= 0 ? 'up' : 'dn';
  const dshort = iso => iso ? new Date(iso + 'T00:00:00').toLocaleDateString('en-US', {month: 'short', day: 'numeric'}) : '';

  function load() {
    if (DATA) return Promise.resolve(true);
    if (loading) return loading;
    injectCss();
    loading = fetch(FILE + '?v=' + Date.now(), {cache: 'no-store'})
      .then(r => r.ok ? r.json() : null).then(j => { DATA = j && j.tickers ? j : null; return !!DATA; })
      .catch(() => false);
    return loading;
  }
  const has = t => !!(DATA && DATA.tickers[t]);

  function button(row) {
    const t = typeof row === 'string' ? row : row && row.ticker;
    if (!t || !has(t)) return '';
    if (typeof row === 'object') ROWS[t] = row;
    return `<button type="button" class="tfm-btn" data-tfm="${esc(t)}" title="AI price forecast, about 1 month ahead (TimesFM${DATA.model_c2 ? ' + ' + esc(DATA.model_c2) : ''})">AI fcst</button>`;
  }

  function chart(d) {
    const W = 720, H = 290, padL = 8, padR = 96, padT = 12, padB = 22;
    const closes = d.closes || [], n = closes.length, steps = DATA.path_steps || [], path = d.path || [];
    if (!n || !path.length) return '';
    const total = n - 1 + DATA.horizon_days;
    const x = i => padL + (W - padL - padR) * i / total;
    const p2 = d.c2 && d.c2.path && d.c2.path.length === path.length ? d.c2.path : null;
    const vals = closes.filter(v => v != null).concat(...path.map(r => [r[0], r[4]]), ...(p2 ? p2.map(r => [r[0], r[4]]) : []));
    let lo = Math.min(...vals), hi = Math.max(...vals);
    const pad = (hi - lo) * 0.06 || 1; lo -= pad; hi += pad;
    const y = v => padT + (H - padT - padB) * (1 - (v - lo) / (hi - lo));
    const P = d.px, x0 = x(n - 1);
    const pts = path.map((r, k) => [x(n - 1 + steps[k]), r]);
    const band = (a, b) => [[x0, y(P)], ...pts.map(([xx, r]) => [xx, y(r[b])]), ...pts.slice().reverse().map(([xx, r]) => [xx, y(r[a])]), [x0, y(P)]]
      .map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
    const line = idx => [[x0, y(P)], ...pts.map(([xx, r]) => [xx, y(r[idx])])].map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
    const line2 = idx => p2 ? [[x0, y(P)], ...p2.map((r, k) => [pts[k][0], y(r[idx])])].map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ') : '';
    const hist = closes.map((c, i) => c == null ? null : `${x(i).toFixed(1)},${y(c).toFixed(1)}`).filter(Boolean).join(' ');
    const last = path[path.length - 1], xr = x(total);
    const labs = [{v: last[4], t: 'p90 ' + money(last[4]), c: 'var(--tfm-blue)'}, {v: last[2], t: 'p50 ' + money(last[2]), c: 'var(--tfm-amber)'},
                  {v: last[0], t: 'p10 ' + money(last[0]), c: 'var(--tfm-blue)'}]
                  .concat(p2 ? [{v: p2[p2.length - 1][2], t: 'C2 ' + money(p2[p2.length - 1][2]), c: 'var(--tfm-c2)'}] : [])
                  .map(l => ({...l, y: y(l.v)})).sort((a, b) => a.y - b.y);
    for (let i = 1; i < labs.length; i++) if (labs[i].y - labs[i - 1].y < 12) labs[i].y = labs[i - 1].y + 12;
    const labTxt = labs.map(l => `<text x="${xr + 5}" y="${(l.y + 3.5).toFixed(1)}" font-size="10" fill="${l.c}" font-family="IBM Plex Mono,monospace">${l.t}</text>`).join('');
    const dates = DATA.dates || [], fut = DATA.future_dates || [];
    HOVER = {W, pts: closes.map((c, i) => c == null ? null : {x: x(i), y: y(c), date: dates[i], close: c}).filter(Boolean)
      .concat(pts.map(([xx, r], k) => ({x: xx, y: y(r[2]), date: fut[steps[k] - 1], r, r2: p2 ? p2[k] : null, step: steps[k]})))};
    const tick = [0, Math.floor((n - 1) / 2)].map(i => `<text x="${x(i).toFixed(1)}" y="${H - 6}" font-size="9.5" fill="var(--tfm-ink-faint)" font-family="IBM Plex Mono,monospace">${dshort(dates[i])}</text>`).join('')
      + `<text x="${x0.toFixed(1)}" y="${H - 6}" font-size="9.5" text-anchor="middle" fill="var(--tfm-ink-dim)" font-family="IBM Plex Mono,monospace">today</text>`
      + `<text x="${xr.toFixed(1)}" y="${H - 6}" font-size="9.5" text-anchor="end" fill="var(--tfm-ink-faint)" font-family="IBM Plex Mono,monospace">${dshort(fut[fut.length - 1])}</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Last ${n} closes and the AI forecast range for the next ${DATA.horizon_days} trading days">
      <polygon points="${band(0, 4)}" fill="var(--tfm-blue)" opacity=".13"/>
      <polygon points="${band(1, 3)}" fill="var(--tfm-blue)" opacity=".2"/>
      <polyline points="${line(4)}" fill="none" stroke="var(--tfm-blue)" stroke-width="1" opacity=".7"/>
      <polyline points="${line(0)}" fill="none" stroke="var(--tfm-blue)" stroke-width="1" opacity=".7"/>
      <line x1="${x0}" x2="${xr}" y1="${y(P).toFixed(1)}" y2="${y(P).toFixed(1)}" stroke="var(--tfm-ink-faint)" stroke-width="1" stroke-dasharray="2 4"/>
      <polyline points="${hist}" fill="none" stroke="var(--tfm-ink)" stroke-width="1.6" stroke-linejoin="round"/>
      ${p2 ? `<polyline points="${line2(4)}" fill="none" stroke="var(--tfm-c2)" stroke-width="1" stroke-dasharray="2 3" opacity=".9"/>
      <polyline points="${line2(0)}" fill="none" stroke="var(--tfm-c2)" stroke-width="1" stroke-dasharray="2 3" opacity=".9"/>
      <polyline points="${line2(2)}" fill="none" stroke="var(--tfm-c2)" stroke-width="1.8" stroke-dasharray="5 3"/>` : ''}
      <polyline points="${line(2)}" fill="none" stroke="var(--tfm-amber)" stroke-width="1.8" stroke-dasharray="5 3"/>
      <circle cx="${x0}" cy="${y(P).toFixed(1)}" r="3.5" fill="var(--tfm-ink)"/>
      ${labTxt}${tick}
      <line class="tfm-cx" x1="0" x2="0" y1="${padT}" y2="${H - padB}" stroke="var(--tfm-ink-faint)" stroke-width="1" stroke-dasharray="3 3" style="display:none"/>
      <circle class="tfm-cd" r="4" fill="var(--tfm-ink)" stroke="var(--tfm-panel)" stroke-width="1.5" style="display:none"/>
    </svg><div class="tfm-tip" style="display:none"></div>`;
  }

  function attachHover(box) {
    const H0 = HOVER, wrap = box.querySelector('.tfm-chart'), svg = wrap && wrap.querySelector('svg');
    if (!H0 || !svg) return;
    const tip = wrap.querySelector('.tfm-tip'), cx = svg.querySelector('.tfm-cx'), cd = svg.querySelector('.tfm-cd');
    const P = DATA && box.dataset.px ? +box.dataset.px : null;
    const hide = () => { tip.style.display = cx.style.display = cd.style.display = 'none'; };
    const show = ev => {
      const r = svg.getBoundingClientRect(), sx = r.width / H0.W, vx = (ev.clientX - r.left) / sx;
      let best = H0.pts[0];
      for (const p of H0.pts) if (Math.abs(p.x - vx) < Math.abs(best.x - vx)) best = p;
      cx.setAttribute('x1', best.x); cx.setAttribute('x2', best.x); cx.style.display = '';
      cd.setAttribute('cx', best.x); cd.setAttribute('cy', best.y); cd.style.display = '';
      cd.setAttribute('fill', best.r ? 'var(--tfm-amber)' : 'var(--tfm-ink)');
      tip.innerHTML = best.r
        ? `<span class="m">~${dshort(best.date)} · day ${best.step}</span><br>TimesFM <b>${money(best.r[2])}</b> <span class="u">${money(best.r[0])} – ${money(best.r[4])}</span>`
          + (best.r2 ? `<br><span style="color:var(--tfm-c2)">Chronos-2 <b>${money(best.r2[2])}</b> ${money(best.r2[0])} – ${money(best.r2[4])}</span>` : '') + `<br><span class="m">median · p10–p90</span>`
        : `<span class="m">${dshort(best.date)}</span> <b>${money(best.close)}</b>${P ? `<br><span class="m">${spct(best.close / P - 1)} vs now</span>` : ''}`;
      tip.style.display = '';
      const tw = tip.offsetWidth || 140, left = Math.min(Math.max(best.x * sx, tw / 2 + 4), r.width - tw / 2 - 4);
      tip.style.left = left + 'px'; tip.style.top = Math.max(best.y * sx - 8, 52) + 'px';
    };
    svg.addEventListener('pointermove', show);
    svg.addEventListener('pointerdown', show);
    svg.addEventListener('pointerleave', hide);
  }

  function reportCard() {
    const g = DATA.report_card || {}, st = DATA.status || 'LEARNING';
    if (!g.runs_graded) return `<div class="tfm-note" style="margin-top:0">No forecasts are old enough to grade yet. Each daily forecast is checked ${DATA.horizon_days} trading days later (about a month), so the first results appear about a month after the model starts.</div>`;
    const covOk = g.inside_p10_p90 >= 0.7 && g.inside_p10_p90 <= 0.9;
    const dirEdge = g.direction_right != null && g.share_up != null ? g.direction_right - Math.max(g.share_up, 1 - g.share_up) : null;
    return `<div class="tfm-card">
      <div>Ended inside the p10–p90 range</div><b class="${covOk ? 'up' : 'dn'}">${pct(g.inside_p10_p90)}</b>
      <div class="d">A well-calibrated range holds about 80%. Above the range ${pct(g.above_p90)}, below ${pct(g.below_p10)}.</div>
      <div>Direction right (median up vs down)</div><b class="${dirEdge > 0.02 ? 'up' : dirEdge < 0 ? 'dn' : ''}">${pct(g.direction_right)}</b>
      <div class="d">For comparison, ${pct(g.share_up)} of these stocks simply went up, so always saying “up” would have scored ${pct(Math.max(g.share_up, 1 - g.share_up))}.</div>
      ${g.rank_spread != null ? `<div>Its favourite 20% vs least-liked 20%</div><b class="${cls(g.rank_spread)}">${spct(g.rank_spread)}</b>
      <div class="d">Average 1-month return ${spct(g.top20pct_avg)} vs ${spct(g.bottom20pct_avg)}; favourites won on ${g.rank_spread_pos_runs} of ${g.rank_runs} days.</div>` : ''}
      ${g.vs_options_n ? `<div>AI range vs options range, same stocks</div><b>${pct(g.ai_inside_same)} vs ${pct(g.options_inside)}</b>
      <div class="d">On ${g.vs_options_n.toLocaleString()} forecasts that also had an options range: the AI's p10–p90 should hold about 80%, the options ±1σ move about 68%. Whichever lands closer to its own target is the better-sized range. Well above target = range too wide; well below = too narrow.</div>` : ''}
    </div><div class="tfm-note" style="margin-top:4px">${g.graded.toLocaleString()} forecasts graded from ${g.runs_graded} daily runs (${dshort(g.first_run)} – ${dshort(g.last_run)}).</div>`;
  }

  // (2026-12-23) the two report cards in one table, row by row
  function reportCard2() {
    const a = DATA.report_card || {}, b = DATA.report_card_c2 || {};
    if (!a.runs_graded && !b.runs_graded) return `<div class="tfm-note" style="margin-top:0">No forecasts are old enough to grade yet. Each daily forecast is checked ${DATA.horizon_days} trading days later (about a month), so the first results for each model appear about a month after it starts. Chronos-2 started on Dec 23, 2026.</div>`;
    const base = g => g.share_up != null ? Math.max(g.share_up, 1 - g.share_up) : null;
    const cov = g => g.runs_graded ? `<b class="${g.inside_p10_p90 >= 0.7 && g.inside_p10_p90 <= 0.9 ? 'up' : 'dn'}">${pct(g.inside_p10_p90)}</b>` : '–';
    const dir = g => g.runs_graded && g.direction_right != null ? `<b class="${g.direction_right - base(g) > 0.02 ? 'up' : g.direction_right < base(g) ? 'dn' : ''}">${pct(g.direction_right)}</b>` : '–';
    const rk = g => g.runs_graded && g.rank_spread != null ? `<b class="${cls(g.rank_spread)}">${spct(g.rank_spread)}</b><small>won ${g.rank_spread_pos_runs} of ${g.rank_runs} days</small>` : '–';
    const n = g => g.runs_graded ? `${(g.graded || 0).toLocaleString()}<small>${g.runs_graded} runs</small>` : '0<small>not graded yet</small>';
    return `<table class="tfm-cmp"><thead><tr><th></th><th class="t1">${esc(DATA.model)}</th><th class="t2">${esc(DATA.model_c2)}</th></tr></thead><tbody>
      <tr><td>Status</td><td>${esc(DATA.status || 'LEARNING')}</td><td>${esc(DATA.status_c2 || 'LEARNING')}</td></tr>
      <tr><td>Ended inside p10–p90</td><td>${cov(a)}</td><td>${cov(b)}</td></tr>
      <tr class="d"><td colspan="3">A well-sized range holds about 80%. Much higher = range too wide; much lower = too narrow.</td></tr>
      <tr><td>Direction right</td><td>${dir(a)}</td><td>${dir(b)}</td></tr>
      <tr class="d"><td colspan="3">Compare with always saying "up" or always "down": ${pct(base(a.runs_graded ? a : b))}. Only a model above that has an edge.</td></tr>
      <tr><td>Favourite 20% vs least-liked 20%</td><td>${rk(a)}</td><td>${rk(b)}</td></tr>
      <tr><td>Forecasts graded</td><td>${n(a)}</td><td>${n(b)}</td></tr>
    </tbody></table>`;
  }

  function tickerRecord(d) {
    const rows = d.graded || [], rows2 = d.graded_c2 || [];
    if (!rows.length && !rows2.length) return '';
    if (rows2.length) {   // both models: one row per forecast date
      const m = {};
      rows.forEach(([run, p50, real, ins]) => { m[run] = {run, real, a: p50, ai: ins}; });
      rows2.forEach(([run, p50, real, ins]) => { m[run] = Object.assign(m[run] || {run, real}, {b: p50, bi: ins}); });
      const yn = v => v == null ? '' : v ? ' ✓' : ' <span class="dn">✗</span>';
      return `<div class="tfm-h">This ticker's recent calls</div><table class="tfm-tbl"><thead><tr><th>Made</th><th>TimesFM said</th><th>Chronos-2 said</th><th>Actual</th></tr></thead><tbody>` +
        Object.values(m).sort((x, y) => y.run.localeCompare(x.run)).slice(0, 6).map(r => `<tr><td>${dshort(r.run)}</td><td class="${cls(r.a)}">${r.a == null ? '–' : spct(r.a) + yn(r.ai)}</td><td class="${cls(r.b)}">${r.b == null ? '–' : spct(r.b) + yn(r.bi)}</td><td class="${cls(r.real)}">${spct(r.real)}</td></tr>`).join('') +
        `</tbody></table><div class="tfm-note" style="margin-top:4px">✓ = the price ended inside that model's p10–p90 range.</div>`;
    }
    return `<div class="tfm-h">This ticker's recent calls</div><table class="tfm-tbl"><thead><tr><th>Made</th><th>Median said</th><th>Actual</th><th>In range?</th></tr></thead><tbody>` +
      rows.slice().reverse().map(([run, p50, real, ins]) => `<tr><td>${dshort(run)}</td><td class="${cls(p50)}">${spct(p50)}</td><td class="${cls(real)}">${spct(real)}</td><td>${ins ? 'yes' : '<span class="dn">no</span>'}</td></tr>`).join('') +
      `</tbody></table>`;
  }

  // (2026-12-23) the two forecasts in one table, plus whether they agree
  function compare(d) {
    if (!d.c2 || !d.c2.ret || !DATA.model_c2) return '';
    const a = d.ret, b = d.c2.ret, la = d.path[d.path.length - 1], lb = d.c2.path[d.c2.path.length - 1];
    const end = DATA.future_dates[DATA.future_dates.length - 1];
    const cell = (v, pr) => `<span class="${cls(v)}">${spct(v)}</span><small>${money(pr)}</small>`;
    const rng = (r, l) => `${spct(r[0], 0)} to ${spct(r[4], 0)}<small>${money(l[0])} – ${money(l[4])}</small>`;
    const mid = (r, l) => `${spct(r[1], 0)} to ${spct(r[3], 0)}<small>${money(l[1])} – ${money(l[3])}</small>`;
    const blend = (a[2] + b[2]) / 2;
    return `<div class="tfm-h">Two models side by side</div>
      <table class="tfm-cmp"><thead><tr><th>~${dshort(end)} (${DATA.horizon_days} trading days)</th><th class="t1">${esc(DATA.model)}</th><th class="t2">${esc(DATA.model_c2)}</th></tr></thead><tbody>
      <tr><td>Median</td><td>${cell(a[2], la[2])}</td><td>${cell(b[2], lb[2])}</td></tr>
      <tr><td>Likely range (p10–p90)</td><td>${rng(a, la)}</td><td>${rng(b, lb)}</td></tr>
      <tr><td>Middle 40% (p30–p70)</td><td>${mid(a, la)}</td><td>${mid(b, lb)}</td></tr>
      <tr><td>Range width</td><td>±${pct((a[4] - a[0]) / 2, 1)}</td><td>±${pct((b[4] - b[0]) / 2, 1)}</td></tr>
      <tr><td>Average of the two medians</td><td colspan="2"><span class="${cls(blend)}">${spct(blend)}</span><small>${money(d.px * (1 + blend))}</small></td></tr>
      </tbody></table>`;
  }
  function agreeChip(d) {
    if (!d.c2 || !d.c2.ret) return '';
    const a = d.ret[2], b = d.c2.ret[2], flat = v => Math.abs(v) < 0.005;
    if (flat(a) && flat(b)) return `<span class="tfm-chip">Both models: about flat</span>`;
    if (a > 0 && b > 0) return `<span class="tfm-chip g">Both models see a rise</span>`;
    if (a < 0 && b < 0) return `<span class="tfm-chip r">Both models see a fall</span>`;
    return `<span class="tfm-chip a">Models disagree on direction</span>`;
  }

  function body(t) {
    const d = DATA && DATA.tickers[t], row = ROWS[t] || null;
    const head = `<div class="tfm-hd"><div><div class="tfm-tk">${esc(label(t))} <span style="font-weight:500;font-size:14px;color:var(--tfm-ink-dim)">AI forecast</span></div>
      <div class="tfm-co">${esc((row && row.company) || (d && d.co) || '')}${d ? ` · price ${money(d.px)} (close ${dshort(d.session)})` : ''}</div></div>
      <button type="button" class="tfm-x" aria-label="Close">✕</button></div>`;
    if (!d) return head + `<div class="tfm-empty">No AI forecast for ${esc(label(t))}.</div>`;
    const r = d.ret, end = DATA.future_dates[DATA.future_dates.length - 1], last = d.path[d.path.length - 1];
    const st = DATA.status || 'LEARNING';
    const stCls = st === 'SOME EDGE' ? 'g' : st === 'NO EDGE' ? 'r' : 'a';
    const chips = [`<span class="tfm-chip ${stCls}">Report card: ${esc(st)}</span>`, `<span class="tfm-chip">${esc(DATA.model)}${d.c2 ? ' + ' + esc(DATA.model_c2) : ''} · prices only, no news or earnings</span>`];
    if (DATA.as_of && d.session < DATA.as_of) chips.push(`<span class="tfm-chip a">Last price ${dshort(d.session)}, older than the rest</span>`);
    if (d.c2) chips.push(agreeChip(d));
    if (d.hist) chips.push(`<span class="tfm-chip a">Only ${d.hist} days of price history (new listing): less reliable than the others</span>`);
    const width = (r[4] - r[0]) / 2;
    let em = '';
    if (d.em) {
      // like-for-like: the options move is ~1 standard deviation (about 2 in 3 outcomes),
      // p10-p90 is ~1.28 standard deviations (8 in 10), so scale the AI range down first.
      const ratio = (width / 1.2816) / d.em.em_pct;
      const cmp = ratio > 1.15 ? `AI expects ${Math.round((ratio - 1) * 100)}% bigger moves` : ratio < 0.87 ? `AI expects ${Math.round((1 - ratio) * 100)}% smaller moves` : 'AI expects similar-sized moves';
      em = `<div class="tfm-box"><div class="tfm-lbl">Options market · ${dshort(d.em.e)}</div><div class="tfm-big">±${pct(d.em.em_pct, 1)}</div><div class="tfm-sub">${money(d.em.lo)} – ${money(d.em.hi)} (about 2 in 3) · ${cmp}, compared like for like</div></div>`;
    } else if (DATA.has_options) {
      em = `<div class="tfm-box"><div class="tfm-lbl">Options market</div><div class="tfm-big">–</div><div class="tfm-sub">Not in the Exp. move list, so no options range to compare.</div></div>`;
    } else {
      // markets without a usable options feed (KLSE, HK): show the middle half instead
      em = `<div class="tfm-box"><div class="tfm-lbl">Middle 40% (p30–p70)</div><div class="tfm-big">${money(last[1])} – ${money(last[3])}</div><div class="tfm-sub">${spct(r[1], 0)} to ${spct(r[3], 0)} · no options market to compare</div></div>`;
    }
    const strip = `<div class="tfm-strip">
      <div class="tfm-box"><div class="tfm-lbl">Median · ~${dshort(end)}</div><div class="tfm-big ${cls(r[2])}">${money(last[2])}</div><div class="tfm-sub"><span class="${cls(r[2])}">${spct(r[2])}</span> in ${DATA.horizon_days} trading days</div></div>
      <div class="tfm-box"><div class="tfm-lbl">Likely range (p10–p90)</div><div class="tfm-big">±${pct(width, 1)}</div><div class="tfm-sub">${money(last[0])} – ${money(last[4])} · ${spct(r[0], 0)} to ${spct(r[4], 0)}</div></div>
      ${em}</div>`;
    const note2 = d.c2 ? ` <b>Two models.</b> Amazon's Chronos-2 (violet) reads the same closes in its own way. When both medians point the same way, the call is a little firmer; when they disagree, treat the direction as a coin toss and use the wider of the two ranges.` : '';
    const note = `<div class="tfm-note"><b>How to read it.</b> Google's TimesFM model looks only at ${esc(label(t))}'s past daily closes and projects a spread of outcomes for the next ${DATA.horizon_days} trading days. The dashed orange line is the middle outcome (p50); the dark band is the middle 40% (p30–p70) and the light band the middle 80% (p10–p90). If it is well calibrated, about 8 times in 10 the price ends inside the light band. It knows nothing about earnings, news or the market mood, so it is a second opinion on <b>how far</b> a stock tends to move, not a buy or sell signal. Check the report card before trusting the direction.${note2} ${esc(DATA.caveat || '')} Built ${esc((DATA.generated_at || '').replace('T', ' ').slice(0, 16))}.</div>`;
    return head + `<div class="tfm-chips">${chips.join('')}</div>` + strip +
      compare(d) +
      `<div class="tfm-h">Forecast fan</div><div class="tfm-chart">${chart(d)}</div>
       <div class="tfm-leg"><span><i style="background:var(--tfm-ink)"></i>last ${d.closes.length} closes</span><span><i style="background:var(--tfm-amber)"></i>${d.c2 ? 'TimesFM median' : 'median'}</span><span><i style="background:color-mix(in srgb,var(--tfm-blue) 40%,transparent)"></i>p30–p70</span><span><i style="background:color-mix(in srgb,var(--tfm-blue) 18%,transparent)"></i>p10–p90</span>${d.c2 ? '<span><i style="background:var(--tfm-c2)"></i>Chronos-2 median, dotted p10 / p90</span>' : ''}</div>` +
      tickerRecord(d) +
      (DATA.report_card_c2
        ? `<div class="tfm-h">Model report cards</div><div class="tfm-note" style="margin:0 0 8px">${esc(DATA.status_msg || '')}</div>` + reportCard2()
        : `<div class="tfm-h">Model report card · ${esc(st)}</div><div class="tfm-note" style="margin:0 0 8px">${esc(DATA.status_msg || '')}</div>` + reportCard()) + note;
  }

  function ensure() {
    if (dlg) return dlg;
    injectCss();
    dlg = document.createElement('dialog'); dlg.className = 'tfm-dlg';
    dlg.innerHTML = '<div class="tfm-in"></div>';
    dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('.tfm-x')) dlg.close(); });
    document.body.appendChild(dlg);
    return dlg;
  }
  function open(t) {
    load().then(() => {
      const d = ensure(), inner = d.querySelector('.tfm-in');
      HOVER = null; inner.innerHTML = body(t);
      inner.dataset.px = DATA && DATA.tickers[t] ? DATA.tickers[t].px : '';
      attachHover(inner);
      if (!d.open) d.showModal(); inner.scrollTop = 0;
    });
  }
  // capture phase, so a button inside a clickable card opens the popup only
  document.addEventListener('click', e => {
    const el = e.target.closest && e.target.closest('[data-tfm]');
    if (!el) return;
    e.preventDefault(); e.stopPropagation(); open(el.dataset.tfm);
  }, true);


  /* 2026-12-21: AI Upside scan - stocks whose median ~1-month forecast (p50) is above
     today's close, for the screener's "AI Upside" tab and its slider.
       TimesFM.upside(min)  -> [{t, px, med, p10, p30, p70, p90, medPx, hist}] sorted by median, best first.
                               min = slider value as a fraction (0 -> median above the close at all)
       TimesFM.upsideWhy(r) -> one line of HTML for the card
       TimesFM.meta()       -> {asOf, end, days, status, n, shareUp} */
  function upside(min) {
    if (!DATA || !DATA.tickers) return [];
    const m = Math.max(0, +min || 0), out = [];
    Object.keys(DATA.tickers).forEach(t => {
      const d = DATA.tickers[t];
      if (!d || !d.ret || d.ret[2] == null || !d.px) return;
      const med = d.ret[2];
      if (m > 0 ? med >= m : med > 0)
        out.push({t, px: d.px, med, p10: d.ret[0], p30: d.ret[1], p70: d.ret[3], p90: d.ret[4], medPx: d.px * (1 + med), hist: d.hist || 0,
                  c2: d.c2 && d.c2.ret ? d.c2.ret[2] : null});
    });
    return out.sort((a, b) => b.med - a.med);
  }
  function meta() {
    if (!DATA) return null;
    const f = DATA.future_dates || [];
    return {asOf: DATA.as_of, end: f[f.length - 1] || null, days: DATA.horizon_days, status: DATA.status || '',
            n: DATA.n || Object.keys(DATA.tickers || {}).length, shareUp: DATA.market ? DATA.market.share_up : null,
            model2: DATA.model_c2 || null, status2: DATA.status_c2 || null};
  }
  function upsideWhy(r) {
    if (!r) return '';
    const M = meta() || {}, end = M.end ? `~${dshort(M.end)}` : `in ${M.days || 21} trading days`;
    const wide = r.p10 != null && r.p10 < -0.10 ? ' <span class="warn">⚠ wide range: 1 in 10 outcomes is 10%+ lower</span>' : '';
    const c2 = r.c2 == null ? '' : ` · <span style="color:#a78bfa">Chronos-2 ${spct(r.c2)}</span> ${r.c2 > 0 ? '<span class="muted">(agrees)</span>' : '<span class="warn">(disagrees)</span>'}`;
    const young = r.hist ? ` <span class="muted">· only ${r.hist} days of history</span>` : '';
    return `<div class="scan-why">AI median <b>${spct(r.med)}</b> by ${end} → <b>${money(r.medPx)}</b>`
      + ` · likely range ${spct(r.p10, 0)} to ${spct(r.p90, 0)} <span class="muted">(p10–p90) · report card: ${esc(M.status || 'n/a')}</span>${c2}${young}${wide}</div>`;
  }

  window.TimesFM = {load, has, button, open, upside, upsideWhy, meta};
})();
