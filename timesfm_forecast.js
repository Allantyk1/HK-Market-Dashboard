/* AI forecast popup (added 2026-12-13)
   Google TimesFM 3.0 ~1-month price forecast for the ticker cards, plus the
   model's own graded report card. Reads timesfm_forecast.json (built by
   forecast_timesfm.py in the daily refresh). Uses each page's colour tokens
   (--panel, --ink, --green, --red, --amber, --blue), so it follows the
   light/dark toggle. Same pattern as expected_move.js / valuation.js.

   Public API:  TimesFM.load()      -> Promise<boolean>  (never rejects)
                TimesFM.has(t)
                TimesFM.button(row) -> HTML for the "AI fcst" button (row or ticker string)
                TimesFM.open(t) */
(function () {
  const FILE = 'timesfm_forecast.json';
  let DATA = null, loading = null, dlg = null, HOVER = null;
  const ROWS = {};

  const css = `
  .tfm-btn,dialog.tfm-dlg{--tfm-panel:var(--panel,var(--surface,#0f172a));--tfm-panel-2:var(--panel-2,var(--surface-raised,#1e293b));--tfm-ink:var(--ink,var(--text,#e5e7eb));--tfm-ink-dim:var(--ink-dim,var(--text-muted,#9ca3af));--tfm-ink-faint:var(--ink-faint,var(--text-muted,#6b7280));--tfm-line:var(--line,var(--border,#334155));--tfm-amber:var(--amber,var(--gold,#f59e0b));--tfm-blue:var(--blue,#5b9cf6);--tfm-green:var(--green,var(--buy,#22c55e));--tfm-red:var(--red,var(--sell,#ef4444))}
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
    return `<button type="button" class="tfm-btn" data-tfm="${esc(t)}" title="TimesFM AI price forecast, about 1 month ahead">AI fcst</button>`;
  }

  function chart(d) {
    const W = 720, H = 290, padL = 8, padR = 96, padT = 12, padB = 22;
    const closes = d.closes || [], n = closes.length, steps = DATA.path_steps || [], path = d.path || [];
    if (!n || !path.length) return '';
    const total = n - 1 + DATA.horizon_days;
    const x = i => padL + (W - padL - padR) * i / total;
    const vals = closes.filter(v => v != null).concat(...path.map(r => [r[0], r[4]]));
    let lo = Math.min(...vals), hi = Math.max(...vals);
    const pad = (hi - lo) * 0.06 || 1; lo -= pad; hi += pad;
    const y = v => padT + (H - padT - padB) * (1 - (v - lo) / (hi - lo));
    const P = d.px, x0 = x(n - 1);
    const pts = path.map((r, k) => [x(n - 1 + steps[k]), r]);
    const band = (a, b) => [[x0, y(P)], ...pts.map(([xx, r]) => [xx, y(r[b])]), ...pts.slice().reverse().map(([xx, r]) => [xx, y(r[a])]), [x0, y(P)]]
      .map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
    const line = idx => [[x0, y(P)], ...pts.map(([xx, r]) => [xx, y(r[idx])])].map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
    const hist = closes.map((c, i) => c == null ? null : `${x(i).toFixed(1)},${y(c).toFixed(1)}`).filter(Boolean).join(' ');
    const last = path[path.length - 1], xr = x(total);
    const labs = [{v: last[4], t: 'p90 ' + money(last[4]), c: 'var(--tfm-blue)'}, {v: last[2], t: 'p50 ' + money(last[2]), c: 'var(--tfm-amber)'},
                  {v: last[0], t: 'p10 ' + money(last[0]), c: 'var(--tfm-blue)'}].map(l => ({...l, y: y(l.v)})).sort((a, b) => a.y - b.y);
    for (let i = 1; i < labs.length; i++) if (labs[i].y - labs[i - 1].y < 12) labs[i].y = labs[i - 1].y + 12;
    const labTxt = labs.map(l => `<text x="${xr + 5}" y="${(l.y + 3.5).toFixed(1)}" font-size="10" fill="${l.c}" font-family="IBM Plex Mono,monospace">${l.t}</text>`).join('');
    const dates = DATA.dates || [], fut = DATA.future_dates || [];
    HOVER = {W, pts: closes.map((c, i) => c == null ? null : {x: x(i), y: y(c), date: dates[i], close: c}).filter(Boolean)
      .concat(pts.map(([xx, r], k) => ({x: xx, y: y(r[2]), date: fut[steps[k] - 1], r, step: steps[k]})))};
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
        ? `<span class="m">~${dshort(best.date)} · day ${best.step}</span><br>median <b>${money(best.r[2])}</b><br><span class="u">${money(best.r[0])} – ${money(best.r[4])}</span> <span class="m">p10–p90</span>`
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

  function tickerRecord(d) {
    const rows = d.graded || [];
    if (!rows.length) return '';
    return `<div class="tfm-h">This ticker's recent calls</div><table class="tfm-tbl"><thead><tr><th>Made</th><th>Median said</th><th>Actual</th><th>In range?</th></tr></thead><tbody>` +
      rows.slice().reverse().map(([run, p50, real, ins]) => `<tr><td>${dshort(run)}</td><td class="${cls(p50)}">${spct(p50)}</td><td class="${cls(real)}">${spct(real)}</td><td>${ins ? 'yes' : '<span class="dn">no</span>'}</td></tr>`).join('') +
      `</tbody></table>`;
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
    const chips = [`<span class="tfm-chip ${stCls}">Report card: ${esc(st)}</span>`, `<span class="tfm-chip">${esc(DATA.model)} · prices only, no news or earnings</span>`];
    if (DATA.as_of && d.session < DATA.as_of) chips.push(`<span class="tfm-chip a">Last price ${dshort(d.session)}, older than the rest</span>`);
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
    const note = `<div class="tfm-note"><b>How to read it.</b> Google's TimesFM model looks only at ${esc(label(t))}'s past daily closes and projects a spread of outcomes for the next ${DATA.horizon_days} trading days. The dashed orange line is the middle outcome (p50); the dark band is the middle 40% (p30–p70) and the light band the middle 80% (p10–p90). If it is well calibrated, about 8 times in 10 the price ends inside the light band. It knows nothing about earnings, news or the market mood, so it is a second opinion on <b>how far</b> a stock tends to move, not a buy or sell signal. Check the report card before trusting the direction. ${esc(DATA.caveat || '')} Built ${esc((DATA.generated_at || '').replace('T', ' ').slice(0, 16))}.</div>`;
    return head + `<div class="tfm-chips">${chips.join('')}</div>` + strip +
      `<div class="tfm-h">Forecast fan</div><div class="tfm-chart">${chart(d)}</div>
       <div class="tfm-leg"><span><i style="background:var(--tfm-ink)"></i>last ${d.closes.length} closes</span><span><i style="background:var(--tfm-amber)"></i>median</span><span><i style="background:color-mix(in srgb,var(--tfm-blue) 40%,transparent)"></i>p30–p70</span><span><i style="background:color-mix(in srgb,var(--tfm-blue) 18%,transparent)"></i>p10–p90</span></div>` +
      tickerRecord(d) +
      `<div class="tfm-h">Model report card · ${esc(st)}</div><div class="tfm-note" style="margin:0 0 8px">${esc(DATA.status_msg || '')}</div>` + reportCard() + note;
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
        out.push({t, px: d.px, med, p10: d.ret[0], p30: d.ret[1], p70: d.ret[3], p90: d.ret[4], medPx: d.px * (1 + med), hist: d.hist || 0});
    });
    return out.sort((a, b) => b.med - a.med);
  }
  function meta() {
    if (!DATA) return null;
    const f = DATA.future_dates || [];
    return {asOf: DATA.as_of, end: f[f.length - 1] || null, days: DATA.horizon_days, status: DATA.status || '',
            n: DATA.n || Object.keys(DATA.tickers || {}).length, shareUp: DATA.market ? DATA.market.share_up : null};
  }
  function upsideWhy(r) {
    if (!r) return '';
    const M = meta() || {}, end = M.end ? `~${dshort(M.end)}` : `in ${M.days || 21} trading days`;
    const wide = r.p10 != null && r.p10 < -0.10 ? ' <span class="warn">⚠ wide range: 1 in 10 outcomes is 10%+ lower</span>' : '';
    const young = r.hist ? ` <span class="muted">· only ${r.hist} days of history</span>` : '';
    return `<div class="scan-why">AI median <b>${spct(r.med)}</b> by ${end} → <b>${money(r.medPx)}</b>`
      + ` · likely range ${spct(r.p10, 0)} to ${spct(r.p90, 0)} <span class="muted">(p10–p90) · report card: ${esc(M.status || 'n/a')}</span>${young}${wide}</div>`;
  }

  window.TimesFM = {load, has, button, open, upside, upsideWhy, meta};
})();
