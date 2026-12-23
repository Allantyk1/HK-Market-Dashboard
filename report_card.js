/* Market Desk ticker report card + "Stock card: type a code" lookup (2026-12-23).
   The same card as tracker.html / lookahead.html (copied from tracker.html), as its own file so the
   screener pages can open it too.
     - index.html / public.html: <script>window.RC_NO_CLICKS=true</script><script src="report_card.js"></script>
       = the card + the lookup box; the screener's own clicks are left alone.
     - tracker.html / lookahead.html (card already built in): window.RC_LOOKUP_ONLY=true = only the lookup box,
       which opens the page's own card (window.openReportCard).
   If you change the card, change it in tracker.html, lookahead.html and here. */
(function(){
const LOOKUP_ONLY=!!window.RC_LOOKUP_ONLY;
  // ------------------------------------------------------------------ "Stock card: type a code" (2026-12-23)
  // A small button in the bottom-right corner of every page that loads this file. Type a code or a
  // name and the stock's card opens, whether or not the stock appears on the page.
  function mountLookup(cfg) {
    if (document.getElementById('cardLookup')) return;
    const st = document.createElement('style');
    st.textContent = `#cardLookup{position:fixed;right:max(14px,env(safe-area-inset-right));bottom:max(14px,env(safe-area-inset-bottom));z-index:40;font-family:inherit}
#cardLookup .cl-btn{display:inline-flex;align-items:center;gap:7px;font-family:inherit;font-weight:600;font-size:13px;padding:10px 14px;border-radius:999px;border:1px solid var(--line,#ccd);background:var(--panel,#fff);color:var(--ink,#111);box-shadow:0 4px 16px rgba(0,0,0,.22);cursor:pointer}
#cardLookup .cl-btn:hover{border-color:var(--amber,#d6961e)}
#cardLookup .cl-box{position:absolute;right:0;bottom:calc(100% + 8px);width:min(330px,calc(100vw - 28px));background:var(--panel,#fff);color:var(--ink,#111);border:1px solid var(--line,#ccd);border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.28);padding:12px}
#cardLookup .cl-box[hidden]{display:none}
#cardLookup .cl-h{font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-dim,#667);margin:0 0 8px}
#cardLookup form{display:flex;gap:6px}
#cardLookup input{flex:1;min-width:0;font-family:inherit;font-weight:500;font-size:16px;padding:9px 10px;border-radius:9px;border:1px solid var(--line,#ccd);background:var(--panel-2,#f6f7f9);color:var(--ink,#111)}
#cardLookup .cl-go{font-family:inherit;font-weight:600;font-size:13px;padding:9px 12px;border-radius:9px;border:1px solid var(--amber,#d6961e);background:var(--amber,#d6961e);color:#111;cursor:pointer}
#cardLookup .cl-msg{font-size:12px;color:var(--ink-dim,#667);margin-top:8px;line-height:1.45}
#cardLookup .cl-pick{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
#cardLookup .cl-pick button{font-family:inherit;font-weight:600;font-size:12px;padding:6px 9px;border-radius:8px;border:1px solid var(--line,#ccd);background:var(--panel-2,#f6f7f9);color:var(--ink,#111);cursor:pointer;text-align:left}
#cardLookup .cl-pick button small{font-weight:400;color:var(--ink-dim,#667);margin-left:4px}
@media print{#cardLookup{display:none}}`;
    document.head.appendChild(st);
    const box = document.createElement('div'); box.id = 'cardLookup';
    box.innerHTML = `<div class="cl-box" hidden><div class="cl-h">Stock card</div>
      <form autocomplete="off"><input type="search" placeholder="${cfg.hint}" aria-label="Stock code or name" list="clList" enterkeyhint="go"><button class="cl-go" type="submit">Open</button></form>
      <datalist id="clList"></datalist><div class="cl-pick"></div><div class="cl-msg">Type a code or a company name, then Open.</div></div>
      <button class="cl-btn" type="button" aria-expanded="false"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>Stock card</button>`;
    document.body.appendChild(box);
    const pane = box.querySelector('.cl-box'), btn = box.querySelector('.cl-btn'), inp = box.querySelector('input'),
          msg = box.querySelector('.cl-msg'), pick = box.querySelector('.cl-pick'), dl = box.querySelector('datalist');
    let LIST = null;
    const norm = s => String(s || '').toUpperCase().replace(/\s+/g, ' ').trim();
    async function list() {
      if (LIST) return LIST;
      try { LIST = (await cfg.list()) || []; } catch (e) { LIST = []; }
      dl.innerHTML = LIST.slice(0, 2500).map(x => `<option value="${String(x.code).replace(/"/g, '&quot;')}">${String(x.name || '').replace(/</g, '&lt;')}</option>`).join('');
      return LIST;
    }
    const show = on => { pane.hidden = !on; btn.setAttribute('aria-expanded', String(on)); if (on) { list(); setTimeout(() => inp.focus(), 30); } };
    btn.addEventListener('click', () => show(pane.hidden));
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !pane.hidden) show(false); });
    document.addEventListener('click', e => { if (!pane.hidden && !box.contains(e.target) && !(e.target.closest && e.target.closest('dialog'))) show(false); });
    const go = t => { pick.innerHTML = ''; msg.textContent = 'Opening ' + t + '…'; show(false); cfg.open(t); setTimeout(() => { msg.textContent = 'Type a code or a company name, then Open.'; }, 1500); };
    box.querySelector('form').addEventListener('submit', async e => {
      e.preventDefault();
      const q = norm(inp.value); if (!q) return;
      const L = await list();
      const direct = cfg.resolve ? cfg.resolve(q) : null;
      if (direct && L.some(x => x.t === direct)) return go(direct);
      const ex = L.find(x => x.t === q || norm(x.code) === q || norm(x.name) === q);
      if (ex) return go(ex.t);
      const hits = L.filter(x => norm(x.name).includes(q) || norm(x.code).startsWith(q)).slice(0, 8);
      if (hits.length === 1) return go(hits[0].t);
      if (hits.length) {
        msg.textContent = 'Pick one:';
        pick.innerHTML = hits.map(x => `<button type="button" data-t="${x.t}">${x.code}<small>${String(x.name || '').replace(/</g, '&lt;').slice(0, 28)}</small></button>`).join('');
        return;
      }
      pick.innerHTML = '';
      msg.textContent = `No stock "${inp.value.trim()}" in today's screener. It may be outside the screener's list: add it to the universe and it gets a card after the next run.`;
    });
    pick.addEventListener('click', e => { const b = e.target.closest('button[data-t]'); if (b) go(b.dataset.t); });
  }

if(!LOOKUP_ONLY){
  const st=document.createElement("style");
  st.textContent='/* ---- ticker report card (2026-11-21): click any ticker on this page ---- */\n    #rcNoop{text-decoration:underline;text-decoration-color:var(--amber);text-underline-offset:3px}\n  .pk[data-tk]:hover,.chip#rcNoop{text-decoration:none;border-color:var(--amber);box-shadow:inset 0 0 0 1px var(--amber)}\n  #rcDlg{border:0;padding:0;background:transparent;max-width:min(680px,calc(100vw - 24px));width:100%;max-height:calc(100vh - 32px)}\n  #rcDlg::backdrop{background:rgba(5,10,20,.55)}\n  .rc{background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:16px;max-height:calc(100vh - 32px);overflow:auto;padding:22px 24px 18px}\n  .rc-top{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}\n  .rc-tk{font:700 24px var(--font-data);letter-spacing:-.01em}\n  .rc-co{font-size:15px;color:var(--ink);margin-left:6px;font-weight:500}\n  .rc-sub{font-size:12px;color:var(--ink-dim);margin-top:3px}\n  .rc-x{background:var(--panel);border:1px solid var(--line);color:var(--ink);border-radius:10px;width:38px;height:38px;font-size:18px;cursor:pointer;flex:none}\n  .rc-hero{display:flex;flex-wrap:wrap;gap:10px 22px;align-items:center;background:var(--panel-2);border-radius:12px;padding:14px 16px;margin:14px 0 6px}\n  .rc-big{font:700 34px var(--font-data);line-height:1}\n  .rc-big small{display:block;font:400 12px var(--font-body);color:var(--ink-dim);margin-top:5px}\n  .rc-pill{font:700 11px var(--font-data);border-radius:6px;padding:3px 8px;background:var(--panel);color:var(--ink-dim);letter-spacing:.04em}\n  .rc-pill.g{background:var(--green-soft);color:var(--green)} .rc-pill.r{background:var(--red-soft);color:var(--red)} .rc-pill.a{background:var(--amber-soft);color:var(--amber)}\n  .rc-h{font:700 11.5px var(--font-body);letter-spacing:.08em;text-transform:uppercase;color:var(--ink-dim);margin:16px 0 4px}\n  .rc-grid{display:grid;grid-template-columns:1fr 1fr;column-gap:24px}\n  .rc-row{display:flex;justify-content:space-between;gap:10px;padding:7px 0;border-bottom:1px dashed var(--line);font-size:13px}\n  .rc-row > span:first-child{color:var(--ink-dim)}\n  .rc-row b{font:600 13px var(--font-data);text-align:right}\n  .rc-row b.g,.rc-ck .g{color:var(--green)} .rc-row b.r,.rc-ck .r{color:var(--red)}\n  .rc-row i{font-style:normal;font-weight:400;color:var(--ink-dim);font-size:11.5px;margin-left:4px}\n  .rc-ck .rc-row{grid-column:1/-1}\n  .rc-note{font-size:11.5px;color:var(--ink-dim);margin-top:10px;line-height:1.5}\n  .rc-btn{font:600 12px var(--font-body);background:var(--panel-2);color:var(--ink);border:1px solid var(--line);border-radius:9px;padding:7px 12px;cursor:pointer}\n  .rc-btns{display:flex;gap:8px;flex-wrap:wrap}\n  a.rc-btn{text-decoration:none;display:inline-flex;align-items:center}\n  .rc-chart{background:var(--panel-2);border-radius:12px;padding:10px 12px 8px;margin:8px 0 4px}\n  .rc-chart-top{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px}\n  .rc-rng{display:inline-flex;background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:2px}\n  .rc-rng button{font:600 11px var(--font-data);background:none;border:0;color:var(--ink-dim);padding:4px 9px;border-radius:6px;cursor:pointer}\n  .rc-rng button[aria-pressed="true"]{background:var(--amber);color:var(--bg)}\n  .rc-legend{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:11px;color:var(--ink-dim)}\n  .rc-legend i{display:inline-block;width:14px;height:0;border-top:2px solid;vertical-align:middle;margin-right:4px}\n  .rc-legend i.d{border-top-style:dashed}\n  .rc-read{font:500 11.5px var(--font-data);color:var(--ink);min-height:16px;margin-bottom:4px}\n  .rc-svg{display:block;max-width:100%;height:auto;touch-action:pan-y}\n  .rc-ax{font:10px var(--font-data);fill:var(--ink-dim)}\n  @media (max-width:600px){.rc{padding:16px 14px}.rc-grid{grid-template-columns:1fr}.rc-big{font-size:28px}}\n  /* ◆ Theme momentum (2026-12-06, port of the US tracker) */\n  .tm-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);gap:12px;align-items:start}\n  @media (max-width:900px){.tm-grid{grid-template-columns:1fr}}\n  .tm-head{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin:0 0 8px}\n  .tm-head h3{margin:0;font-size:14px} .tm-head .sub{font-size:11.5px;color:var(--ink-faint)}\n  .tm-list{display:flex;flex-direction:column}\n  .tm-row{display:grid;grid-template-columns:minmax(110px,1.1fr) minmax(80px,1.6fr) 62px;gap:10px;align-items:center;padding:6px 8px;border-radius:8px;border:1px solid transparent;cursor:pointer;background:none;color:var(--ink);text-align:left;font:inherit;width:100%}\n  .tm-row:hover{background:var(--panel-2)} .tm-row.on{background:var(--amber-soft);border-color:var(--amber)}\n  .tm-row:focus-visible{outline:2px solid var(--amber);outline-offset:1px}\n  .tm-name{font-size:13px;font-weight:600;min-width:0;overflow-wrap:anywhere}\n  .tm-row .tm-pace{display:inline-block}\n  .tm-name small{display:block;font:400 11px var(--font-body);color:var(--ink-faint)}\n  .tm-bar{position:relative;height:10px;background:var(--panel-2);border-radius:5px;overflow:hidden}\n  .tm-bar i{position:absolute;top:0;bottom:0;border-radius:5px}\n  .tm-bar i.p{background:#4F7BF7} .tm-bar i.n{background:#E05BA8}\n  .tm-bar b{position:absolute;top:-2px;bottom:-2px;width:1px;background:var(--ink-faint);opacity:.6}\n  .tm-val{font:600 12.5px var(--font-data);text-align:right} .tm-val.p{color:var(--green)} .tm-val.n{color:var(--red)} .tm-val.na{color:var(--ink-faint)}\n  .tm-srow{grid-template-columns:minmax(120px,1.2fr) minmax(80px,1.6fr) 62px;cursor:default}\n  .tm-srow .tk{cursor:pointer}\n  .tm-sig{font:600 9.5px var(--font-data);margin-left:6px;padding:1px 5px;border-radius:4px;border:1px solid var(--line);color:var(--ink-dim)}\n  .tm-sig.BUY{color:var(--green);border-color:var(--green)} .tm-sig.SELL{color:var(--red);border-color:var(--red)}\n  .tm-oth{font:400 10.5px var(--font-data);color:var(--ink-faint);display:block;margin-top:1px;white-space:normal}\n  .tm-pace{font:600 10.5px var(--font-data);margin-left:6px;white-space:nowrap}\n  .tm-name small .tm-pace{display:block;margin-left:0;margin-top:1px}\n  .tm-pace.up{color:var(--green)} .tm-pace.pb{color:var(--amber)} .tm-pace.dn{color:var(--red)} .tm-pace.st{color:var(--ink-faint)}\n  #tmSearch{background:var(--panel-2);color:var(--ink);border:1px solid var(--line);border-radius:9px;padding:6px 10px;font:500 13px var(--font-body);width:170px}\n'+"#rcDlg{--font-body:'IBM Plex Sans',system-ui,-apple-system,'Segoe UI',sans-serif;--font-data:'IBM Plex Mono',ui-monospace,Menlo,monospace;--green-soft:rgba(34,160,90,.18);--red-soft:rgba(220,60,60,.18);--amber-soft:rgba(214,150,30,.18)}";
  document.head.appendChild(st);
// Ticker report card for the Tracker page (2026-11-21), same card as Look-ahead.
(function(){
const PUBLIC=/(^|[?&])from=public\b/.test(location.search)||/\/public(\.html)?$/.test(location.pathname);
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
// HK$ (2026-11-26): 2-decimal amounts show 3 decimals under HK$10, since HK tick sizes go to 0.001
const money=(v,dp=0)=>{if(v==null||isNaN(v))return"–";const d=dp===2&&Math.abs(v)<10?3:dp;return (v<0?"−HK$":"HK$")+Math.abs(v).toLocaleString("en-US",{minimumFractionDigits:d,maximumFractionDigits:d})};
const pct=(v,dp=1)=>v==null||isNaN(v)?"–":(v*100).toFixed(dp)+"%";
const spct=(v,dp=1)=>v==null||isNaN(v)?"–":(v>=0?"+":"−")+Math.abs(v*100).toFixed(dp)+"%";
const dshort=iso=>new Date(iso+"T00:00:00").toLocaleDateString("en-US",{month:"short",day:"numeric"});
let ALL=new Map(), VR=null, DW=null, V={}, T=null, D=null, loading=null;
window.RC_LIST=()=>loadData().then(()=>[...ALL.values()]);
function loadData(){
  if(loading) return loading;
  const get=f=>fetch(f+"?v="+Date.now(),{cache:"no-store"}).then(r=>{if(!r.ok)throw new Error(f+" "+r.status);return r.json()});
  loading=Promise.all([
    (PUBLIC?get("public_data.json"):get("dashboard_data.json").catch(()=>get("public_data.json"))),
    get("dip_watch_data.json").catch(()=>null), get("vol_regime.json").catch(()=>null),
    get("valuation_data.json").catch(()=>({tickers:{}})), get("pick_tracker_data.json").catch(()=>null)
  ]).then(([dash,dw,vr,val,pk])=>{T=dash;ALL=new Map((dash.all_tickers||[]).map(x=>[x.ticker,x]));DW=dw;VR=vr;V=(val&&val.tickers)||{};D=pk;})
    .catch(e=>{loading=null;throw e});
  return loading;
}
// ---- Ticker report card (2026-11-21) ---------------------------------------
// Click any ticker on this page (tables, chips, cards) for a one-screen report
// card, like the CSP screener's: score + signal, buy/sell plan, the 6 checks
// behind the Matrix Score, indicators, earnings, options flow, dip record and
// rotation stats. Tracker copy: loads public_data.json (friends) or
// dashboard_data.json (you) on the first click, so friends never see your holdings.
(function(){
  let dlg=null;
  if(window.TimesFM) TimesFM.load();  // so the AI Fcst button is ready when a card opens
  const num=v=>v!=null&&v!==""&&!isNaN(v);
  const sgn=(v,dp=2)=>num(v)?(v>=0?"+":"−")+Math.abs(v).toFixed(dp):"–";
  const row=(k,v,cls="",note="")=>`<div class="rc-row"><span>${k}</span><b class="${cls}">${v}${note?`<i>${note}</i>`:""}</b></div>`;
  const vsPx=(lvl,px)=>num(lvl)&&num(px)&&px?spct(lvl/px-1):"";
  function ensure(){
    if(dlg) return dlg;
    dlg=document.createElement("dialog"); dlg.id="rcDlg";
    dlg.innerHTML='<div class="rc" id="rcBody"></div>';
    document.body.appendChild(dlg);
    dlg.addEventListener("click",e=>{
      if(e.target===dlg||e.target.closest(".rc-x")){dlg.close();return}
      const v=e.target.closest(".rc-val"); if(v&&window.Valuation){Valuation.open(v.dataset.t);return}
      const tr=e.target.closest(".rc-trend"); if(tr){showTrend(tr.dataset.t,tr);return}
      const rb=e.target.closest(".rc-rng button"); if(rb){const box=$("rcChart"),t=(box.closest(".rc").querySelector(".rc-trend")||{}).dataset;if(t)drawTrend(box,t.t,+rb.dataset.n)}
    });
    return dlg;
  }
  function checks(a){
    // same 6 checks, same points as stock_screener_hk.py (Matrix Score)
    const px=a.current_price, out=[];
    const pt=v=>v>0?'<span class="g">✓ +1</span>':v<0?'<span class="r">✗ −1</span>':'<span>– 0</span>';
    const add=(label,state,v)=>out.push({label,state,v});
    if(num(a.ema20)&&num(a.ema40)) add("Trend: EMA20 above EMA40",`${money(a.ema20,2)} vs ${money(a.ema40,2)}`,a.ema20>a.ema40?1:-1);
    if(num(px)&&num(a.middle_bb)) add("Price below the middle band",`mid ${money(a.middle_bb,2)}`,px<a.middle_bb?1:-1);
    if(num(a.rsi)) add("RSI under 35 (−1 above 65)",String(a.rsi),a.rsi<35?1:a.rsi>65?-1:0);
    if(num(a.macd_line)&&num(a.macd_signal)) add("MACD above its signal line",`${sgn(a.macd_line,3)} vs ${sgn(a.macd_signal,3)}`,a.macd_line>a.macd_signal?1:-1);
    if(num(a.current_vol)&&num(a.vol_200sma)) add("Volume above its 200-day average",`${(a.current_vol/a.vol_200sma).toFixed(2)}×`,a.current_vol>a.vol_200sma?1:-1);
    const fh=num(a.high_52w_price)&&num(px)?(px/a.high_52w_price-1)*100:null;
    if(fh!=null) add("15%+ below 52-week high (−1 within 3%)",`${fh.toFixed(1)}%`,fh<-15?1:fh>-3?-1:0);
    return {rows:out.map(c=>`<div class="rc-row"><span>${c.label} <i>${esc(c.state)}</i></span><b>${pt(c.v)}</b></div>`).join(""),sum:out.reduce((s,c)=>s+c.v,0),n:out.length};
  }
  function body(t){
    const a=ALL.get(t)||null, R=(typeof VR!=="undefined"&&VR&&VR.rotation)||{};
    const rot=[...(R.low_beta_stocks||[]),...(R.etf_pool||[]),...(R.low_beta_screen||[]),...(R.high_beta_etfs||[]),...(R.high_beta_screen||[])].find(x=>x.t===t);
    const dip=DW&&(DW.dips||[]).find(x=>x.t===t);
    const val=(typeof V!=="undefined"&&V&&V[t])||null;
    const held=!PUBLIC&&T&&T.portfolio?(T.portfolio.holdings||[]).find(h=>h.ticker===t):null;
    if(!a&&!rot) return `<div class="rc-top"><div><span class="rc-tk">${esc(t)}</span></div><button class="rc-x" aria-label="Close">✕</button></div><p class="rc-note">No screener data for ${esc(t)} in today's file.</p>`;
    const px=a?a.current_price:rot.price, co=(a&&a.company)||(rot&&(rot.desc||rot.name))||"";
    const sig=a?String(a.signal||"").toUpperCase():"";
    const sc=a?a.matrix_score:null;
    const pill=sig==="BUY"?"g":sig==="SELL"?"r":"a";
    let h=`<div class="rc-top"><div><span class="rc-tk" data-hk-name="code">${esc(t)}</span><span class="rc-co">${esc(co)}</span>
      <div class="rc-sub">${esc((a&&a.category)||(rot&&rot.kind==="etf"?"ETF":""))}${D&&D.as_of_session?` · session ${dshort(D.as_of_session)} close`:""}</div></div>
      <button class="rc-x" aria-label="Close">✕</button></div>`;
    h+=`<div class="rc-hero"><div class="rc-big">${money(px,2)}<small>Last close</small></div>`;
    if(a) h+=`<div class="rc-big">${num(sc)?(sc>0?"+":"")+sc:"–"}<small>Matrix score (−6…+6)</small></div><span class="rc-pill ${pill}">${esc(sig||"–")}</span>`;
    if(held) h+=`<span class="rc-pill a">HELD ${(+held.shares).toLocaleString("en-US",{maximumFractionDigits:4})} sh @ ${money(held.avg_cost,2)} · ${spct(held.gain_pct)}</span>`;
    h+=`<div class="rc-btns">`;
    if(val&&window.Valuation&&Valuation.has(t)) h+=`<button class="rc-btn rc-val" data-t="${esc(t)}">Valuation ›</button>`;
    h+=`<button class="rc-btn rc-trend" data-t="${esc(t)}">Trend chart ›</button>`;
    // 2026-12-21: AI forecast popup (timesfm_forecast.js) + link to this stock on the Market Desk screener
    if(window.TimesFM&&TimesFM.has(t)) h+=`<button class="rc-btn" data-tfm="${esc(t)}">AI Fcst ›</button>`;
    h+=`<a class="rc-btn" href="${PUBLIC?"public.html":"index.html"}?t=${encodeURIComponent(t)}">Market screener ›</a></div>`;
    h+=`</div><div class="rc-chart" id="rcChart" hidden></div>`;
    if(a){
      h+=`<div class="rc-h">Buy / sell plan</div><div class="rc-grid">`+
        row("Entry – Support",money(a.suggested_entry,2),"",vsPx(a.suggested_entry,px))+
        row("Sell – Resistance (upper band)",money(a.resistance_upper_bb,2),"",vsPx(a.resistance_upper_bb,px))+
        row("Stop / risk line (3×ATR)",money(a.risk_line,2),"r",num(a.risk_per_1000)?`risk HK$${a.risk_per_1000}/HK$1k`:"")+
        row("Lower band (support)",money(a.support_lower_bb,2),"",vsPx(a.support_lower_bb,px))+
        row("Avg entry · week / month",`${money(a.avg_entry_w,2)} / ${money(a.avg_entry_m,2)}`)+
        row("52-week high",money(a.high_52w_price,2),"",esc(a.high_52w_drop_pct||""))+
        row("Analyst target",money(a.analyst_target,2),num(a.analyst_target)&&num(px)?(a.analyst_target>=px?"g":"r"):"",esc(a.analyst_upside_pct||""))+
        (val&&val.warn?row("Fair value","check","",'see Valuation'):row("Fair value",val&&val.fair?money(val.fair,2):money(a.intrinsic_value,2),"",val&&num(val.mos)?`${spct(val.mos,0)} margin`:esc(a.margin_of_safety||"")))+
        `</div>`;
      const c=checks(a);
      h+=`<div class="rc-h">Matrix score checklist (${c.sum>0?"+":""}${c.sum} of ±${c.n})</div><div class="rc-grid rc-ck">${c.rows}</div>`+
        `<div class="rc-note">BUY at +2 or more, SELL at −2 or less.${num(sc)&&sc!==c.sum?` The screener's own score is ${sc>0?"+":""}${sc} (its data can be a few minutes newer).`:""}</div>`;
      // rebound checklist (2026-11-21): when to trust a STRONG REBOUND tag
      const rbI=D&&D.watch_dates?D.watch_dates.length-1:-1, rf=rbI>=0?rbFit(t,rbI):null;
      if(rf){
        const tg=rbTags(t), srAll=tg.filter(x=>x.kind==="SR"), srNow=srAll.some(x=>x.i===rbI);
        const ck=(ok,label,state)=>`<div class="rc-row"><span>${label} <i>${esc(state)}</i></span><b>${ok?'<span class="g">✓ pass</span>':'<span class="r">✗ fail</span>'}</b></div>`;
        h+=`<div class="rc-h">Rebound checklist (${[rf.c1,rf.c2,rf.c3].filter(Boolean).length} of 3)</div><div class="rc-grid rc-ck">`+
          ck(rf.c1,"Healthy uptrend: 10–25% above the 200-day average",`${rf.s2>=0?"+":""}${rf.s2}%`)+
          ck(rf.c2,"Not too jumpy: volatility under 80%, beta under 2.5",`vol ${rf.vo??"–"}% · beta ${rf.bt!=null?(rf.bt/100).toFixed(2):"–"}`)+
          ck(rf.c3,"Market not in panic: VHSI under 30",rf.vx!=null?`VHSI ${rf.vx.toFixed(1)}`:"VHSI not available")+`</div>`+
          `<div class="rc-note">${srNow?`<b>STRONG REBOUND tag today: ${rf.ok?"fits, usable with your normal entry and stop":"skip ("+esc(rf.why.join(", "))+")"}.</b> `:"No STRONG REBOUND tag today. "}${srAll.length?`Tagged ${srAll.length} time${srAll.length>1?"s":""} in the last ${D.watch_dates.length} sessions: ${srAll.map(x=>rbD(x.d)+(x.fit?(x.fit.ok?" ✓":" ✗"):"")).join(", ")} (marked on the trend chart). `:""}Act on a rebound tag only when all 3 pass (4-year US test, ~15,000 rebound days; not yet re-run on HK data).</div>`;
      }
      h+=`<div class="rc-h">Technical indicators</div><div class="rc-grid">`+
        row("RSI (14)",esc(a.rsi),a.rsi<35?"g":a.rsi>65?"r":"")+
        row("MACD trend",esc(a.macd_trend||"–"),a.macd_trend==="RISING"?"g":a.macd_trend==="FALLING"?"r":"")+
        row("KDJ action",esc(a.kdj_action||"–"),"",num(a.kdj_j)?`J ${a.kdj_j}`:"")+
        row("VWAP distance",num(a.vwap_sd_distance)?sgn(a.vwap_sd_distance)+"σ":"–","",num(a.vwap)?`VWAP ${money(a.vwap,2)}`:"")+
        row("Daily range (ATR)",num(a.atr_pct)?a.atr_pct.toFixed(1)+"%":"–","",num(a.atr14)?money(a.atr14,2):"")+
        row("Volume",esc(a.volume_strength||"–"),"",num(a.current_vol)&&num(a.vol_200sma)?`${(a.current_vol/a.vol_200sma).toFixed(2)}× avg`:"")+
        row("Reward / risk",num(a.rr_ratio)?a.rr_ratio.toFixed(1)+"×":"–")+
        row("Beta",rot&&num(rot.beta)?rot.beta.toFixed(2):(R.betas&&num(R.betas[t])?(+R.betas[t]).toFixed(2):"–"))+
        `</div>`;
      h+=`<div class="rc-h">Earnings &amp; dividends</div><div class="rc-grid">`+
        row("Next earnings",a.earnings_date?esc(a.earnings_date):"–","",num(a.earnings_days)?`${a.earnings_days} days${a.earnings_estimate?" (est.)":""}`:"")+
        row("Last earnings",a.last_earnings_date?esc(a.last_earnings_date):"–")+
        row("Dividend yield",num(a.div_yield_pct)?a.div_yield_pct.toFixed(2)+"%":"–","",a.div_basis?esc(a.div_basis):"")+
        row("Ex-dividend date",a.ex_div_date?esc(a.ex_div_date):"–",num(a.ex_div_days)&&a.ex_div_days>=0&&a.ex_div_days<=7?"g":"",num(a.ex_div_days)?(a.ex_div_days>=0?`in ${a.ex_div_days}d`:`${-a.ex_div_days}d ago`):"")+
        `</div>`;
    }
    // up from recent low (2026-12-23): filled by fillLowUp() from history/<T>.json
    if(a) h+=`<div class="rc-h">Bounce from recent low</div><div id="rcLowUp" data-t="${esc(t)}"><p class="rc-note">Loading…</p></div>`;
    if(dip){
      const cd=dip.card||{}, r20=cd.rec&&cd.rec["20"];
      h+=`<div class="rc-h">Dip &amp; rebound record</div><div class="rc-grid">`+
        row("Down from 20-day high",spct(dip.dd),"r",dip.low52?"52-week low":"")+
        row("Days falling",num(dip.days)?String(dip.days):"–")+
        row("Past 15%+ dips that ran 30%+",cd.r30&&cd.r30.n?`${cd.r30.hit} of ${cd.r30.n}`:"–",cd.r30&&cd.r30.n&&cd.r30.hit/cd.r30.n>=0.7?"g":"")+
        row("Typical move 20 days after a dip",r20?spct(r20.med):"–",r20&&r20.med>=0?"g":"r",r20?`up ${pct(r20.up,0)} of the time`:"")+
        `</div>`;
    }
    if(rot){
      h+=`<div class="rc-h">Momentum &amp; rotation</div><div class="rc-grid">`+
        row("Beta",num(rot.beta)?rot.beta.toFixed(2):"–")+row("Volatility (yearly)",num(rot.vol)?pct(rot.vol,0):"–")+
        row("Return 3 mo",spct(rot.r3),rot.r3>=0?"g":"r")+row("Return 6 mo",spct(rot.r6),rot.r6>=0?"g":"r")+
        row("Return 12 mo",spct(rot.r12),rot.r12>=0?"g":"r")+row("vs 200-day average",spct(rot.vs200),rot.vs200>=0?"g":"r")+
        `</div>`;
    }
    h+=`<div class="rc-note">From the daily screener run. Not a recommendation on its own: check the plan against your own risk.</div>`;
    return h;
  }
  // ---- Trend chart inside the card (2026-11-21): history/<T>.json, drawn as SVG
  const HIST={};
  // ---- Up from recent low (2026-12-23, same as the KLSE card) ----
  // Recent low = lowest CLOSE of the last 20 sessions (the CSP card's 20-day low): the low of the
  // current swing. The 63-session (~3 month) low is the bottom of the bigger move. Closing prices
  // from history/<T>.json (90 sessions, no intraday lows); shares the Trend chart's cache.
  function lowFrom(P,L,n){const N=P.length,f=Math.max(0,N-n);let lo=Infinity,li=-1;
    for(let i=f;i<N;i++)if(num(P[i])&&P[i]>0&&P[i]<lo){lo=P[i];li=i}
    if(li<0||!num(P[N-1]))return null;return {lo,date:L[li]||"",ago:N-1-li,pct:(P[N-1]/lo-1)*100,n:N-f}}
  // Card verdict (2026-12-23, same rules as the KLSE card): SELL / AVOID, TOO EARLY, NOT A BUY YET,
  // WAIT FOR PULLBACK or GOOD BUY, from the bounce plus the card's own numbers.
  const vbox=(k,hd,tx)=>`<div class="rc-verdict ${k}"><b>${hd}</b><span>${tx}</span></div>`;
  function verdict(a,m1){
    if(!a||!m1) return "";
    const px=num(a.current_price)?+a.current_price:null, stop=num(a.risk_line)?+a.risk_line:null, up=num(a.resistance_upper_bb)?+a.resistance_upper_bb:null;
    const ent=num(a.suggested_entry)?+a.suggested_entry:null, rr=num(a.rr_ratio)?+a.rr_ratio:null, sig=String(a.signal||"").toUpperCase();
    if(px!=null&&stop!=null&&px<stop) return vbox("sell","SELL / AVOID",`Closed at ${money(px,2)}, below the risk line (${money(stop,2)}). Sell if you hold it; don't buy.`);
    if(sig==="SELL") return vbox("sell","SELL / AVOID",`SELL signal (Matrix score ${num(a.matrix_score)?(a.matrix_score>0?"+":"")+a.matrix_score:"–"}). Sell or trim if you hold it; don't buy until it turns.`);
    if(m1.ago<=2) return vbox("early","TOO EARLY",`The 20-day low is only ${m1.ago===0?"today":m1.ago+" trading day"+(m1.ago===1?"":"s")+" old"}, so the fall may not have stopped. Look again after 3 trading days.`);
    if(sig!=="BUY") return vbox("watch","NOT A BUY YET",`${esc(sig||"No signal")}${num(a.matrix_score)?`: Matrix score ${a.matrix_score>0?"+":""}${a.matrix_score} (BUY needs +2)`:""}${a.macd_trend&&a.macd_trend!=="RISING"?" · MACD "+esc(a.macd_trend).toLowerCase():""}. Keep it on the watchlist and wait for a BUY signal.`);
    const why=[];
    if(m1.pct>15) why.push(`already ${m1.pct.toFixed(1)}% off the low`);
    if(rr!=null&&Math.round(rr*10)/10<1.5) why.push(`reward / risk ${rr.toFixed(1)}×`);
    if(px!=null&&up!=null&&px>=up) why.push(`at or above the upper band (${money(up,2)})`);
    if(!why.length) return vbox("buy","GOOD BUY",`BUY signal, low has held for ${m1.ago} trading days, early in the bounce${rr!=null?", reward / risk "+rr.toFixed(1)+"×":""}.${stop!=null?" Stop: "+money(stop,2)+" (risk line).":""}`);
    const at=ent!=null&&px!=null&&ent<px?` Price to wait for: ${money(ent,2)} (Entry – Support, ${spct(ent/px-1)}).`:"";
    return vbox("wait","WAIT FOR PULLBACK",`BUY signal, but ${why.join(" · ")}.${at}`);
  }
  async function fillLowUp(t){
    const box=$("rcLowUp"); if(!box||box.dataset.t!==t) return;
    if(!document.getElementById("rcLowCss")){const st=document.createElement("style");st.id="rcLowCss";
      st.textContent=".rc-lowd{font-size:11px;opacity:.7;text-align:right;margin:-4px 0 6px}"+
        ".rc-verdict{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:baseline;margin:10px 0 4px;padding:9px 12px;border-radius:9px;font-size:12.5px;line-height:1.45;border:1px solid rgba(127,127,127,.35)}"+
        ".rc-verdict b{font-weight:700;letter-spacing:.05em}.rc-verdict.buy{background:rgba(34,160,90,.14);border-color:#22a05a}.rc-verdict.buy b{color:#22a05a}"+
        ".rc-verdict.wait{background:rgba(214,150,30,.15);border-color:#d6961e}.rc-verdict.wait b{color:#d6961e}"+
        ".rc-verdict.sell{background:rgba(220,60,60,.14);border-color:#dc3c3c}.rc-verdict.sell b{color:#dc3c3c}.rc-verdict.watch b,.rc-verdict.early b{opacity:.75}";document.head.appendChild(st)}
    try{ if(!HIST[t]) HIST[t]=await fetch("history/"+encodeURIComponent(t)+".json?v="+Date.now(),{cache:"no-store"}).then(r=>{if(!r.ok)throw new Error(r.status);return r.json()}); }
    catch(e){box.innerHTML='<p class="rc-note">No price history for '+esc(t)+' yet.</p>';return}
    if(!box.isConnected) return;
    const P=HIST[t].price||[], L=HIST[t].labels||[];
    if(P.length<5){box.innerHTML='<p class="rc-note">Not enough price history yet.</p>';return}
    const m1=lowFrom(P,L,20), m3=lowFrom(P,L,63); if(m1&&m3&&m3.date===m1.date&&m3.ago===m1.ago) m3.same=true;
    const one=(k,o)=>!o?"":row(k,o.pct>0.05?"+"+o.pct.toFixed(1)+"%":"0.0%",o.pct>0.05?"g":"")+
      `<div class="rc-lowd">${o.same?"same low as the 20-day low":o.ago===0?"the low is today":"from "+money(o.lo,2)+" on "+esc(o.date)+" · "+o.ago+" trading day"+(o.ago===1?"":"s")+" ago"}</div>`;
    const tag=p=>p<5?'<b class="a">near the low</b>':p<15?'<b class="g">early bounce</b>':'<b class="g">bounced a lot — wait for a pullback</b>';
    box.innerHTML=`<div class="rc-grid"><div>${one("Up from 20-day low",m1)}</div><div>${one("Up from 3-month low",m3)}</div></div>`+verdict(ALL.get(t),m1)+
      (m1?`<div class="rc-note">Bounce so far: ${tag(m1.pct)}. Recent low = lowest close of the last 20 trading days, the low of the current swing (the same 20-day low the CSP card uses); the 3-month low (${m3?m3.n:63} trading days) is the bottom of the bigger move. The verdict above combines it with the low's age, the signal, Reward / risk (1.5× or more), the upper band and the risk line.</div>`:"");
  }
  // ---- STRONG REBOUND tag days + 3-check rebound checklist (2026-11-21) ----
  // Same rules as the Tracker's section 2 tag (weekly average = Suggested Entry).
  // Checklist from a 4-year test (~15,000 rebound days on strong stocks, 2022-2026):
  // the tag only helped when the stock was 10-25% above its 200-day average, not
  // wildly volatile (volatility under 80%, beta under 2.5) and VIX was under 30.
  const RB={TOP:30,MONTHS:3,MINW:2,MAXW:6,MING:2,NDG:1,S2_MIN:10,S2_MAX:25,VOL_MAX:80,BETA_MAX:250,VIX_MAX:30};
  let RBC=null;
  const rbD=iso=>new Date(iso+"T00:00:00").toLocaleDateString("en-US",{month:"short",day:"numeric"});
  function rbVix(i){if(!D||!D.watch_dates)return null;const v=D.vix&&D.vix[i];if(v!=null)return +v;
    const L=VR&&VR.vol&&VR.vol.VIX&&VR.vol.VIX.latest;return L&&L.date===D.watch_dates[i]&&num(L.value)?+L.value:null}
  function rbFit(t,i){const w=D&&D.watch&&D.watch[t];if(!w||!w.s2||w.s2[i]==null)return null;
    const s2=w.s2[i],vo=w.vo?w.vo[i]:null,bt=w.bt?w.bt[i]:null,vx=rbVix(i),why=[];
    const c1=s2>=RB.S2_MIN&&s2<=RB.S2_MAX,c2=(vo==null||vo<=RB.VOL_MAX)&&(bt==null||bt<=RB.BETA_MAX),c3=vx==null||vx<RB.VIX_MAX;
    if(!c1)why.push(s2>RB.S2_MAX?"stretched":s2<0?"below 200-day":"weak trend");if(!c2)why.push("too volatile");if(!c3)why.push("high fear (VHSI 30+)");
    return {ok:c1&&c2&&c3,why,s2,vo,bt,vx,c1,c2,c3}}
  function rbTop(i){const d=D.watch_dates[i],a=new Date(d+"T00:00:00");a.setMonth(a.getMonth()-RB.MONTHS);
    const cut=a.getFullYear()+"-"+String(a.getMonth()+1).padStart(2,"0")+"-"+String(a.getDate()).padStart(2,"0"),first={};
    for(const e of D.events||[]){if(e.src!=="top20"||e.d<cut||e.d>d)continue;if(!first[e.t]||e.d<first[e.t].d)first[e.t]=e}
    const r=[];for(const k in first){const w=D.watch[k],c=w?w.c[i]:null;if(c!=null&&first[k].rp>0)r.push([k,c/first[k].rp-1])}
    r.sort((x,y)=>y[1]-x[1]);return new Map(r.slice(0,RB.TOP).map(([k],j)=>[k,j+1]))}
  function rbStates(w){const n=D.watch_dates.length,o=new Array(n).fill(null);
    for(let i=0;i<n;i++){let s=0,m=0;for(let j=Math.max(0,i-5);j<i;j++)if(w.se[j]!=null){s+=w.se[j];m++}const c=w.c[i];if(m&&c!=null)o[i]=s/m>c?1:0}return o}
  function rbStreak(st,i){let k=i,wRun=null,gRun=0,wCut=false,gCut=false;const run=v=>{let m=0;while(k>=0&&st[k]===v){m++;k--}return m};
    const atStart=()=>k<0||st[k]==null;if(st[i]===0){wRun=run(0);wCut=atStart();if(!wCut){gRun=run(1);gCut=atStart()}}else if(st[i]===1)wRun=0;return {wRun,gRun,wCut,gCut}}
  function rbTags(t){
    if(!D||!D.watch||!D.watch[t]||!D.watch_dates)return [];
    if(!RBC)RBC={tops:[],tags:{}}; if(RBC.tags[t])return RBC.tags[t];
    const n=D.watch_dates.length,st=rbStates(D.watch[t]),out=[];
    for(let i=0;i<n;i++){if(st[i]==null)continue;const k=rbStreak(st,i);
      if(!k.wCut&&k.wRun>=RB.MINW&&k.wRun<=RB.MAXW&&k.gRun>=RB.MING){const top=RBC.tops[i]||(RBC.tops[i]=rbTop(i));
        if(top.has(t))out.push({i,d:D.watch_dates[i],kind:"SR",rank:top.get(t),fit:rbFit(t,i)})}
      if(!k.wCut&&!k.gCut&&k.wRun>=1&&k.gRun<=RB.NDG)out.push({i,d:D.watch_dates[i],kind:"ND"})}
    return RBC.tags[t]=out}
  async function showTrend(t,btn){
    const box=$("rcChart"); if(!box) return;
    if(!box.hidden){box.hidden=true;btn.textContent="Trend chart ›";return}
    box.hidden=false; btn.textContent="Hide chart"; box.innerHTML='<p class="rc-note">Loading chart…</p>';
    try{ if(!HIST[t]) HIST[t]=await fetch("history/"+encodeURIComponent(t)+".json?v="+Date.now(),{cache:"no-store"}).then(r=>{if(!r.ok)throw new Error(r.status);return r.json()}); }
    catch(e){box.innerHTML='<p class="rc-note">No chart history for '+esc(t)+' yet.</p>';return}
    drawTrend(box,t,+(box.dataset.n||66));
    box.scrollIntoView({behavior:"smooth",block:"nearest"});
  }
  function drawTrend(box,t,n){
    const h=HIST[t], L=h.labels||[], s=Math.max(0,L.length-n), sl=k=>(h[k]||[]).slice(s);
    const lab=L.slice(s), P=sl("price"), E20=sl("ema20"), E40=sl("ema40"), U=sl("upper_bb"), M=sl("middle_bb"), Lo=sl("lower_bb"), R=sl("rsi"), HG=sl("histogram");
    const n2=P.length; if(n2<2){box.innerHTML='<p class="rc-note">Not enough history to chart.</p>';return}
    const a=ALL.get(t)||{};
    const lv=[["Entry",a.suggested_entry,"var(--green)"],["Stop",a.risk_line,"var(--red)"]].filter(x=>num(x[1]));
    const W=Math.max(300,Math.round(box.clientWidth-24)), H1=210, H2=60, H3=60, G=22, padL=4, padR=54, top=6;
    const xs=i=>padL+(W-padL-padR)*i/(n2-1);
    const vals=[...P,...U,...Lo,...E20,...E40,...lv.map(x=>x[1])].filter(num);
    let lo=Math.min(...vals), hi=Math.max(...vals); const pd=(hi-lo)*0.04||1; lo-=pd; hi+=pd;
    const y1=v=>top+(H1-top)*(1-(v-lo)/(hi-lo));
    const path=(arr,yf)=>{let d="",pen=false;arr.forEach((v,i)=>{if(!num(v)){pen=false;return}d+=(pen?"L":"M")+xs(i).toFixed(1)+" "+yf(v).toFixed(1);pen=true});return d};
    const up=[],dn=[];U.forEach((v,i)=>{if(num(v)&&num(Lo[i])){up.push(xs(i).toFixed(1)+","+y1(v).toFixed(1));dn.unshift(xs(i).toFixed(1)+","+y1(Lo[i]).toFixed(1))}});
    const r0=H1+G, y2=v=>r0+H2*(1-v/100);
    const m0=r0+H2+G, hmax=Math.max(1e-9,...HG.filter(num).map(Math.abs)), y3=v=>m0+H3/2-(H3/2)*v/hmax;
    const bw=Math.max(1,(W-padL-padR)/n2*0.7), total=m0+H3+16, B="var(--blue,#6FA8FF)";
    let g=`<polygon points="${up.concat(dn).join(" ")}" fill="${B}" opacity=".10"/>`+
      `<path d="${path(U,y1)}" stroke="${B}" fill="none" opacity=".5"/><path d="${path(Lo,y1)}" stroke="${B}" fill="none" opacity=".5"/>`+
      `<path d="${path(M,y1)}" stroke="var(--ink-faint)" stroke-dasharray="3 3" fill="none"/>`+
      `<path d="${path(E40,y1)}" stroke="${B}" fill="none" stroke-width="1.5"/><path d="${path(E20,y1)}" stroke="var(--amber)" fill="none" stroke-width="1.5"/>`;
    // right-hand price labels, nudged apart so they never overlap
    const tags=[];
    lv.forEach(([k,v,c])=>{g+=`<line x1="${padL}" x2="${W-padR}" y1="${y1(v)}" y2="${y1(v)}" stroke="${c}" stroke-dasharray="5 4"/>`;tags.push({y:y1(v),t:v.toFixed(Math.abs(v)<10?3:2),c})});
    g+=`<path d="${path(P,y1)}" stroke="var(--ink)" fill="none" stroke-width="2"/>`;
    // tag days (2026-11-21): STRONG REBOUND dots with a date label per run, NO DIP ticks along the bottom
    const TG=rbTags(t), lix=new Map(lab.map((x,i)=>[x,i])), srI=[], ndI=[], tagAt=new Map();
    TG.forEach(x=>{const i=lix.get(rbD(x.d));if(i==null||!num(P[i]))return;(x.kind==="SR"?srI:ndI).push({i,x});const a=tagAt.get(i)||[];a.push(x);tagAt.set(i,a)});
    ndI.forEach(({i})=>{g+=`<line x1="${xs(i).toFixed(1)}" x2="${xs(i).toFixed(1)}" y1="${H1-7}" y2="${H1}" stroke="var(--red)" stroke-width="2" opacity=".75"/>`});
    const runs=[];srI.forEach(o=>{const r=runs[runs.length-1];if(r&&o.i-r[r.length-1].i<=1)r.push(o);else runs.push([o])});
    const span=(a,b)=>{const A=rbD(a),B=rbD(b);return a===b?A:A.slice(0,3)===B.slice(0,3)?A+"–"+B.slice(4):A+"–"+B};
    let lastEnd=-1e9,lvl=0;
    runs.forEach(r=>{
      r.forEach(({i,x})=>{const f=x.fit;g+=`<circle cx="${xs(i).toFixed(1)}" cy="${y1(P[i]).toFixed(1)}" r="4.5" fill="${!f||f.ok?"var(--amber)":"var(--panel)"}" stroke="var(--amber)" stroke-width="2"/>`});
      const nOk=r.filter(o=>o.x.fit&&o.x.fit.ok).length,nF=r.filter(o=>o.x.fit).length,mark=nF?(nOk===nF?" ✓":nOk===0?" ✗":""):"";
      const txt=span(r[0].x.d,r[r.length-1].x.d)+mark, w=txt.length*6.2, cx=Math.max(padL+w/2,Math.min(W-padR-w/2,(xs(r[0].i)+xs(r[r.length-1].i))/2));
      lvl=cx-w/2<lastEnd+4?(lvl+1)%3:0; lastEnd=cx+w/2;
      const yTop=Math.min(...r.map(o=>y1(P[o.i]))), y=Math.max(top+9,yTop-10-lvl*12);
      g+=`<text x="${cx.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" class="rc-ax" style="fill:var(--amber);font-weight:700">${esc(txt)}</text>`});
    const last=P[n2-1]; if(num(last)){g+=`<circle cx="${xs(n2-1)}" cy="${y1(last)}" r="3" fill="var(--ink)"/>`;tags.push({y:y1(last),t:(+last).toFixed(Math.abs(last)<10?3:2),c:"var(--ink)",b:1})}
    [Math.max(...P.filter(num)),Math.min(...P.filter(num))].forEach(v=>tags.push({y:y1(v),t:v.toFixed(2),c:"var(--ink-dim)",low:1}));
    tags.sort((p,q)=>(p.low||0)-(q.low||0));
    const placed=[];tags.forEach(tg=>{let y=tg.y;if(placed.some(q=>Math.abs(q-y)<11)){if(tg.low)return;for(let k=1;k<12&&placed.some(q=>Math.abs(q-y)<11);k++)y=tg.y+(k%2?1:-1)*Math.ceil(k/2)*11}
      y=Math.max(top+8,Math.min(H1,y));placed.push(y);g+=`<text x="${W-padR+4}" y="${y+3}" class="rc-ax" style="fill:${tg.c}${tg.b?";font-weight:700":""}">${tg.t}</text>`});
    g+=`<rect x="${padL}" y="${y2(70)}" width="${W-padL-padR}" height="${y2(30)-y2(70)}" fill="var(--panel)"/>`;
    [30,70].forEach(v=>{g+=`<line x1="${padL}" x2="${W-padR}" y1="${y2(v)}" y2="${y2(v)}" stroke="var(--line)"/><text x="${W-padR+4}" y="${y2(v)+3}" class="rc-ax">${v}</text>`});
    g+=`<path d="${path(R,y2)}" stroke="var(--amber)" fill="none" stroke-width="1.3"/><text x="${padL}" y="${r0-5}" class="rc-ax">RSI 14</text>`;
    g+=`<line x1="${padL}" x2="${W-padR}" y1="${y3(0)}" y2="${y3(0)}" stroke="var(--line)"/>`;
    HG.forEach((v,i)=>{if(!num(v))return;const y=y3(v),z=y3(0);g+=`<rect x="${(xs(i)-bw/2).toFixed(1)}" y="${Math.min(y,z).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(.5,Math.abs(z-y)).toFixed(1)}" fill="${v>=0?"var(--green)":"var(--red)"}" opacity=".8"/>`});
    g+=`<text x="${padL}" y="${m0-5}" class="rc-ax">MACD histogram</text>`;
    [0,Math.floor((n2-1)/2),n2-1].forEach((i,k)=>{g+=`<text x="${xs(i)}" y="${total-3}" text-anchor="${k===0?"start":k===2?"end":"middle"}" class="rc-ax">${esc(lab[i])}</text>`});
    g+=`<line class="rc-cross" x1="0" x2="0" y1="${top}" y2="${m0+H3}" stroke="var(--ink-dim)" visibility="hidden"/>`;
    const rng=[["1M",22],["3M",66],["All",L.length]].map(([k,v])=>`<button type="button" data-n="${v}" aria-pressed="${v===n||(k==="All"&&n>=L.length)}">${k}</button>`).join("");
    box.dataset.n=n;
    box.innerHTML=`<div class="rc-chart-top"><div class="rc-legend"><span><i style="border-color:var(--ink)"></i>Close</span><span><i style="border-color:var(--amber)"></i>EMA20</span><span><i style="border-color:${B}"></i>EMA40 / bands</span>${lv.map(([k,,c])=>`<span><i class="d" style="border-color:${c}"></i>${k}</span>`).join("")}${srI.length?`<span title="Filled = passed the 3-check rebound checklist that day; hollow = skip"><b style="display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--amber);margin-right:4px;vertical-align:middle"></b>Rebound tag (✓ fits · ✗ skip)</span>`:""}${ndI.length?`<span><b style="display:inline-block;width:2px;height:9px;background:var(--red);margin-right:4px;vertical-align:middle"></b>No-dip day</span>`:""}</div><div class="rc-rng">${rng}</div></div>`+
      `<div class="rc-read"></div><svg class="rc-svg" width="${W}" height="${total}" viewBox="0 0 ${W} ${total}">${g}</svg>`;
    const svg=box.querySelector("svg"), cross=svg.querySelector(".rc-cross"), read=box.querySelector(".rc-read");
    const f=v=>num(v)?(+v).toFixed(2):"–";
    const tagTxt=i=>(tagAt.get(i)||[]).map(x=>x.kind==="SR"?` · <b style="color:var(--amber)">STRONG REBOUND${x.fit?(x.fit.ok?" ✓ fits":" – skip ("+esc(x.fit.why.join(", "))+")"):""}</b>`:` · <span style="color:var(--red)">no dip – don't chase</span>`).join("");
    const show=i=>{read.innerHTML=`<b>${esc(lab[i])}</b> · close ${f(P[i])} · EMA20 ${f(E20[i])} · EMA40 ${f(E40[i])} · bands ${f(Lo[i])}–${f(U[i])} · RSI ${num(R[i])?(+R[i]).toFixed(1):"–"}${tagTxt(i)}`};
    show(n2-1);
    const mv=e=>{const r=svg.getBoundingClientRect(),x=(e.clientX-r.left)*W/r.width,i=Math.max(0,Math.min(n2-1,Math.round((x-padL)/(W-padL-padR)*(n2-1))));
      cross.setAttribute("x1",xs(i));cross.setAttribute("x2",xs(i));cross.setAttribute("visibility","visible");show(i)};
    svg.addEventListener("pointermove",mv);svg.addEventListener("pointerdown",mv);
    svg.addEventListener("pointerleave",()=>{cross.setAttribute("visibility","hidden");show(n2-1)});
  }
  window.openReportCard=async function(t){
    const d=ensure(); $("rcBody").innerHTML='<p class="rc-note">Loading '+esc(t)+'…</p>';
    if(!d.open) d.showModal();
    try{await loadData()}catch(e){$("rcBody").innerHTML='<p class="rc-note">Could not load the screener data: '+esc(e.message)+'</p>';return}
    $("rcBody").innerHTML=body(t); fillLowUp(t); $("rcBody").scrollTop=0;
  };
  // capture phase so a ticker inside an expandable row opens the card only
  if(!window.RC_NO_CLICKS) document.addEventListener("click",e=>{
    const el=e.target.closest&&e.target.closest("[data-tk]");
    if(!el||e.target.closest("[data-val]")||e.target.closest("#rcDlg")) return;
    e.preventDefault(); e.stopPropagation(); openReportCard(el.dataset.tk);
  },true);
})();
})();

}
function start(){
  const loadList=()=>(window.RC_LIST?window.RC_LIST():fetch("public_data.json?v="+Date.now(),{cache:"no-store"}).then(r=>r.json()).then(d=>d.all_tickers||[]));
  mountLookup({hint:'e.g. 700 or Tencent',resolve:q=>{const u=String(q).toUpperCase().trim().replace(/\.HK$/,'');return /^\d{1,5}$/.test(u)?String(+u).padStart(4,'0')+'.HK':null},
    open:t=>window.openReportCard&&window.openReportCard(t),
    list:()=>loadList().then(a=>a.map(x=>({t:x.ticker,code:String(x.ticker).replace(/\.HK$/,''),name:x.company||""})).sort((p,q)=>p.code.localeCompare(q.code)))});
}
if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",start); else start();
})();
