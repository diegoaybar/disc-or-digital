import { $, esc, money, pct, api, caseHTML, keysBanner, fmtDate, parseDay, daysUntil, ago, ICON } from "./shared.js";

const slug = new URLSearchParams(location.search).get("g") || "";
const DRIVE = 79.99, DRIVE_SPREAD = 8;
const STORE_NAMES = { ps: "PS Store", ps_plus: "PS Store, PS Plus", bestbuy: "Best Buy", ebay: "eBay" };
const GREYS = ["#9a9aa3", "#7d7d86", "#65656e", "#52525a"];
let G = null, range = 365, hidden = new Set(["ps_plus"]);

const store = {
  get: (k, d) => { try { const v = localStorage.getItem("dod:" + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem("dod:" + k, JSON.stringify(v)); } catch {} },
};

/* ---------- Hero ---------- */
function renderHero(s) {
  const g = s.game, m = g.meta;
  document.title = `${g.name} price: PS Store vs disc · Disc or Digital`;
  $("#banner").innerHTML = keysBanner(s);
  $("#crumbName").textContent = g.name;
  $("#case").innerHTML = caseHTML(g);
  $("#backdrop").style.backgroundImage = m.backdrop ? `url("${encodeURI(m.backdrop)}")` : "";
  $("#title").textContent = g.name;
  const chips = [
    ...(m.platforms?.length ? m.platforms : ["PS5"]).map((p) => `<span class="chip">${esc(p)}</span>`),
    m.publisher && `<span>${esc(m.publisher)}</span>`,
    m.release && `<span>Released ${esc(fmtDate(m.release))}</span>`,
    m.metacritic && `<span>Score ${esc(m.metacritic)}</span>`,
  ].filter(Boolean);
  $("#chips").innerHTML = chips.join("");

  const t = m.trophies || {};
  const tro = [
    t.platinum != null && [`${(+t.bronze || 0) + (+t.silver || 0) + (+t.gold || 0) + (+t.platinum || 0)}`, "Trophies"],
    t.difficulty != null && [`${t.difficulty} / 10`, "Platinum difficulty"],
    t.hoursLow != null && [t.hoursHigh && t.hoursHigh !== t.hoursLow ? `${t.hoursLow}–${t.hoursHigh} h` : `${t.hoursLow} h`, "Time to platinum"],
  ].filter(Boolean);
  $("#trophies").hidden = !tro.length;
  $("#trophies").innerHTML = tro.map(([v, l]) => `<div><div class="v">${esc(v)}</div><div class="l">${esc(l)}</div></div>`).join("");

  const checks = `PS Store checked ${ago(g.checked.ps)}, discs ${ago(g.checked.disc)}. Prices refresh every 6 hours`;
  $("#checked").innerHTML = `<span>${esc(checks)}</span>${g.error ? `<span class="err">${esc(g.error)}</span>` : ""}`;
}

function renderBuy(g) {
  const ps = g.ps, offers = g.offers || [];
  const cheapest = Math.min(ps?.price ?? Infinity, ...offers.map((o) => o.price));
  const ends = ps?.saleEnds ? daysUntil(ps.saleEnds) : null;
  const psNote = !ps ? "No PS Store price yet"
    : g.psAtl && ps.price < ps.regular ? "Lowest price logged"
    : ends != null && ends >= 0 ? `Sale ends ${fmtDate(ps.saleEnds, { month: "short", day: "numeric" })}, in ${ends} day${ends === 1 ? "" : "s"}`
    : ps.lowest30 ? `Lowest in the 30 days before ${money(ps.lowest30)}` : "Full price";
  const row = (o) => {
    const off = pct(o.price, o.regular);
    const low = g.lows[o.store] && o.price <= g.lows[o.store].price && Object.keys(g.history[o.store] || {}).length > 1;
    const tag = o.url ? "a" : "div";
    return `<${tag} class="offer" ${o.url ? `href="${esc(o.url)}" target="_blank" rel="noopener"` : ""}>
      <div><div class="st">${esc(o.storeName)}</div><div class="kind">New disc</div></div>
      <div class="pr ${o.price === cheapest ? "best" : ""}">${money(o.price)}</div>
      ${o.url ? ICON.ext : "<span></span>"}
      <div class="note ${low ? "good" : ""}">${low ? "Lowest price logged" : off ? `<s>${money(o.regular)}</s> −${off}%` : esc(o.delivery || "")}</div>
    </${tag}>`;
  };
  const storeUrl = g.meta.storeUrl;
  $("#buy").innerHTML = `<h2>Where to buy</h2>
    <${storeUrl ? "a" : "div"} class="offer dig" ${storeUrl ? `href="${esc(storeUrl)}" target="_blank" rel="noopener"` : ""}>
      <div><div class="st">PlayStation Store</div><div class="kind">Digital${ps?.plus ? `, ${money(ps.plus)} with PS Plus` : ""}${ps?.inPlusCatalog ? ", included with PS Plus Extra" : ""}</div></div>
      <div class="pr ${ps?.price === cheapest ? "best" : ""}">${money(ps?.price)}</div>
      ${storeUrl ? ICON.ext : "<span></span>"}
      <div class="note ${g.psAtl ? "good" : ""}">${ps && ps.price < ps.regular ? `<s>${money(ps.regular)}</s> −${pct(ps.price, ps.regular)}% · ` : ""}${esc(psNote)}</div>
    </${storeUrl ? "a" : "div"}>
    ${offers.map(row).join("") || `<div class="offer"><div class="t3" style="grid-column:1/-1">No new-disc listings found yet</div></div>`}`;
}

/* ---------- Receipt calculator ---------- */
function defaults(g) {
  const used = (g.used || []).map((u) => u.price).sort((a, b) => a - b);
  const median = used.length ? used[Math.floor(used.length / 2)] : null;
  // Trade-in and quick sales usually land well under the listed used price
  const est = median ? median * 0.6 : (g.best?.price || 0) * 0.4;
  $("#resale").value = Math.round(est);
  $("#plusRow").hidden = !g.ps?.plus;
  $("#tax").value = store.get("tax", 8.3);
  $("#nodrive").checked = store.get("nodrive", false);
  $("#plus").checked = store.get("plus", true);
}

const receipt = (title, sub, lines, total, win) => `<div class="receipt">
  <h4>${esc(title)}</h4><div class="sub">${esc(sub)}</div>
  ${lines.map(([l, r]) => `<div class="ln"><span>${esc(l)}</span><span>${r}</span></div>`).join("")}
  <hr><div class="ln tot"><span>Total</span><span>${money(total)}</span></div>
  ${win ? `<span class="stamp">${esc(win)}</span>` : ""}
</div>`;

function calc() {
  const g = G; if (!g) return;
  const plus = $("#plus").checked && g.ps?.plus;
  const tax = Math.max(0, +$("#tax").value || 0) / 100;
  const resale = $("#resell").checked ? Math.max(0, +$("#resale").value || 0) : 0;
  const ship = Math.max(0, +$("#ship").value || 0);
  const drive = $("#nodrive").checked ? DRIVE / DRIVE_SPREAD : 0;
  store.set("tax", +$("#tax").value || 0); store.set("nodrive", $("#nodrive").checked); store.set("plus", $("#plus").checked);

  if (!g.ps || !g.best) {
    $("#rDig").innerHTML = ""; $("#rDisc").innerHTML = "";
    $("#sum").textContent = "Both a PS Store price and a disc price are needed to compare";
    renderVerdict(null); return;
  }
  const psp = plus ? g.ps.plus : g.ps.price;
  const dig = psp * (1 + tax);
  const disc = g.best.price * (1 + tax) + ship + drive - resale;
  const diff = Math.abs(dig - disc), discWins = disc < dig;
  const stamp = diff < 1 ? "" : `Saves ${money(diff)}`;
  $("#rDig").innerHTML = receipt("PlayStation Store", plus ? "Digital, PS Plus price" : "Digital download", [
    ["Game", money(psp)],
    ["Tax", money(psp * tax)],
  ], dig, !discWins && stamp);
  $("#rDisc").innerHTML = receipt(g.best.storeName, "New disc", [
    ["Game", money(g.best.price)],
    ["Tax", money(g.best.price * tax)],
    ...(ship ? [["Shipping", money(ship)]] : []),
    ...(drive ? [[`Drive, 1/${DRIVE_SPREAD} share`, money(drive)]] : []),
    ...(resale ? [["Sold back", "−" + money(resale)]] : []),
  ], disc, discWins && stamp);
  $("#sum").innerHTML = diff < 1 ? "<b>It's a wash.</b> Take digital for convenience or the disc to lend and resell."
    : discWins ? `<b>The disc wins by ${money(diff)}</b>${resale ? `, counting ${money(resale)} back when you sell it` : ""}. Without reselling it, digital ${g.best.price * (1 + tax) + ship + drive > dig ? "would win" : "still loses"}.`
    : `<b>Digital wins by ${money(diff)}</b>${resale ? ` even after selling the disc back for ${money(resale)}` : ""}.`;
  renderVerdict({ dig, disc, diff, discWins, psp, plus });
}

function renderVerdict(r) {
  const g = G;
  if (!r) { $("#verdict").innerHTML = `<p>Waiting for prices from both sides</p>`; return; }
  const where = r.discWins ? `the disc at ${esc(g.best.storeName)}` : "digital on PS Store";
  const low = r.discWins ? g.lows[g.best.store] : g.lows.ps;
  const atLow = low && (r.discWins ? g.best.price : g.ps.price) <= low.price;
  const ends = g.ps.saleEnds ? daysUntil(g.ps.saleEnds) : null;
  const timing = !r.discWins && ends != null && ends >= 0 ? ` The PS Store sale ends in ${ends} day${ends === 1 ? "" : "s"}.`
    : atLow ? " That's the lowest price logged for it." : low ? ` The lowest logged was ${money(low.price)} on ${fmtDate(low.day, { month: "short", day: "numeric" })}.` : "";
  $("#verdict").innerHTML = r.diff < 1
    ? `<div class="big">Same price either way</div><p>Digital and disc come to within a dollar after tax${$("#resell").checked ? " and resale" : ""}.${timing}</p>`
    : `<div class="big">Buy ${where}: <em>${money(r.diff)} less</em></div><p>After tax${$("#resell").checked && r.discWins ? " and selling the disc back" : ""}, digital costs ${money(r.dig)} and the disc ${money(r.disc)}.${timing}</p>`;
}

let s0 = { sources: {} };
function renderUsed(g) {
  const u = g.used || [];
  $("#used").innerHTML = u.length
    ? `<thead><tr><th>Seller</th><th class="n">Price</th></tr></thead><tbody>${u.map((o) => `<tr><td>${o.url ? `<a href="${esc(o.url)}" target="_blank" rel="noopener">${esc(o.storeName)}</a>` : esc(o.storeName)}<div class="t3" style="font-size:12px">${esc(o.title)}</div></td><td class="n">${money(o.price)}</td></tr>`).join("")}</tbody>`
    : `<tbody><tr><td class="t3">${s0.sources.ebay ? "No used listings found." : "Used listings appear once the eBay keys are added."} The resale estimate uses 40% of the best new-disc price</td></tr></tbody>`;
}

/* ---------- Chart ---------- */
function seriesList(g) {
  const keys = Object.keys(g.history).filter((k) => k === "ps" || k === "ps_plus" || STORE_NAMES[k]);
  const order = ["ps", "ps_plus", ...keys.filter((k) => !k.startsWith("ps")).sort((a, b) => (a === g.best?.store ? -1 : b === g.best?.store ? 1 : 0))];
  let gi = 0;
  return order.filter((k) => g.history[k]).map((k) => ({
    key: k, name: STORE_NAMES[k] || k, pts: g.history[k].map(([d, p]) => [parseDay(d), p]),
    color: k === "ps" ? "var(--accent)" : k === "ps_plus" ? "var(--accent)" : k === g.best?.store ? "var(--t1)" : GREYS[gi++ % GREYS.length],
    dash: k === "ps_plus" ? "4 4" : null, lead: k === "ps" || k === g.best?.store,
  }));
}

function renderLegend(series) {
  $("#legend").innerHTML = series.map((s) => `<button type="button" data-k="${esc(s.key)}" aria-pressed="${!hidden.has(s.key)}" style="--c:${s.color}"><i></i>${esc(s.name)}</button>`).join("");
}

const fig = $("#fig"), svg = $("#chart"), tip = $("#tip");
let geo = null;

function valueAt(pts, t) { let v = null; for (const [d, p] of pts) { if (+d <= t) v = p; else break; } return v; }

function draw() {
  if (!G) return;
  const W = fig.clientWidth, H = fig.clientHeight; if (!W) return;
  const all = seriesList(G), series = all.filter((s) => !hidden.has(s.key) && s.pts.length);
  const end = new Date(); end.setHours(0, 0, 0, 0);
  const first = Math.min(...all.flatMap((s) => s.pts.map((p) => +p[0])), +end);
  let from = range ? Math.max(first, +end - range * 864e5) : first;
  if (+end - from < 7 * 864e5) from = +end - 7 * 864e5;
  const inRange = series.flatMap((s) => s.pts.filter((p) => +p[0] >= from).map((p) => p[1]).concat(valueAt(s.pts, from) ?? []));
  renderStats(all, from);
  $("#crange").textContent = `PS Store and new discs · US · USD · ${fmtDate(new Date(from))} to ${fmtDate(end)}`;
  if (!inRange.length) { svg.innerHTML = ""; geo = null; $("#cnote").textContent = "No prices logged yet"; return; }
  const sm = W < 520, m = { l: 48, r: sm ? 12 : 16, t: 12, b: 28 };
  const hi = Math.ceil((Math.max(...inRange) + 4) / 10) * 10, lo = Math.max(0, Math.floor((Math.min(...inRange) - 4) / 10) * 10);
  const X = (t) => m.l + ((t - from) / (+end - from)) * (W - m.l - m.r), Y = (v) => m.t + ((hi - v) / (hi - lo || 1)) * (H - m.t - m.b);
  let o = "";
  const step = hi - lo > 60 ? 20 : 10;
  for (let v = lo; v <= hi; v += step) o += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${m.l - 10}" y="${Y(v) + 4}" text-anchor="end">$${v}</text>`;
  const span = (+end - from) / 864e5, ticks = sm ? 3 : 6;
  for (let i = 0; i <= ticks; i++) {
    const t = from + ((+end - from) * i) / ticks;
    const lab = new Date(t).toLocaleDateString("en-US", span > 200 ? { month: "short", year: "2-digit" } : { month: "short", day: "numeric" });
    o += `<text x="${X(t)}" y="${H - 8}" text-anchor="${i === 0 ? "start" : i === ticks ? "end" : "middle"}">${lab}</text>`;
  }
  // Quiet series first, lead series on top
  for (const s of [...series].sort((a, b) => a.lead - b.lead)) {
    const pts = s.pts.filter((p) => +p[0] >= from);
    const startV = valueAt(s.pts, from);
    const seq = (startV != null && (!pts.length || +pts[0][0] > from) ? [[new Date(from), startV]] : []).concat(pts);
    if (!seq.length) continue;
    let d = "";
    seq.forEach(([dt, p], i) => { const x = X(+dt).toFixed(1), y = Y(p).toFixed(1); d += i ? `H${x}V${y}` : `M${x} ${y}`; });
    d += `H${X(+end).toFixed(1)}`;
    if (s.key === "ps") o += `<path d="${d}V${H - m.b}H${X(+seq[0][0])}Z" fill="var(--accent)" opacity=".07"/>`;
    o += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.lead ? 2 : 1.5}" ${s.dash ? `stroke-dasharray="${s.dash}"` : ""} stroke-linejoin="round"/>`;
    if (seq.length === 1) o += `<circle cx="${X(+seq[0][0])}" cy="${Y(seq[0][1])}" r="3" fill="${s.color}"/>`;
  }
  // All-time low across visible series, as a dashed rule like a shelf tag
  const low = Math.min(...inRange);
  o += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(low)}" y2="${Y(low)}" stroke="var(--good)" stroke-dasharray="4 4" opacity=".7"/>`;
  const lbl = `Low ${money(low)}`;
  o += `<rect x="${W - m.r - lbl.length * 7.4 - 12}" y="${Y(low) + 6}" width="${lbl.length * 7.4 + 12}" height="20" rx="4" fill="var(--s2)"/><text x="${W - m.r - 6}" y="${Y(low) + 20}" text-anchor="end" style="fill:var(--good)">${lbl}</text>`;
  o += `<line id="cross" y1="${m.t}" y2="${H - m.b}" stroke="var(--line2)" visibility="hidden"/>`;
  svg.innerHTML = o;
  geo = { X, from, end: +end, W, m, series };
  $("#cnote").textContent = span <= 7 && first > +end - 8 * 864e5
    ? `History starts ${fmtDate(new Date(first))}, when tracking began. One price per store is logged each day`
    : "Hover or tap the chart for each store's price that day";
}

function renderStats(all, from) {
  const g = G, vis = all.filter((s) => !hidden.has(s.key));
  let low = null, high = null;
  for (const s of vis) for (const [d, p] of s.pts) if (+d >= from || p === valueAt(s.pts, from)) {
    if (!low || p < low.p) low = { p, s: s.name, d };
    if (!high || p > high.p) high = { p, s: s.name };
  }
  const best = [g.ps && { p: g.ps.price, s: "PS Store" }, g.best && { p: g.best.price, s: g.best.storeName }].filter(Boolean).sort((a, b) => a.p - b.p)[0];
  const off = g.ps ? pct(g.ps.price, g.ps.regular) : 0;
  const cells = [
    ["Lowest in range", low ? money(low.p) : "—", low ? `${low.s}, ${fmtDate(low.d, { month: "short", day: "numeric" })}` : "", "var(--good)"],
    ["Cheapest now", best ? money(best.p) : "—", best?.s || ""],
    ["PS Store discount", off ? `−${off}%` : "0%", g.ps ? `Regular ${money(g.ps.regular)}` : ""],
    ["Highest in range", high ? money(high.p) : "—", high?.s || ""],
    ["Digital minus disc", g.gap == null ? "—" : (g.gap > 0 ? "+" : "−") + money(Math.abs(g.gap)), g.gap == null ? "" : g.gap > 0 ? "Disc cheaper, before tax and resale" : "Digital cheaper, before tax and resale"],
  ];
  $("#stats").innerHTML = cells.map(([l, v, c, col]) => `<div class="stat"><div class="l">${esc(l)}</div><div class="v" ${col ? `style="color:${col}"` : ""}>${esc(v)}</div><div class="c">${esc(c)}</div></div>`).join("");
}

function hover(e) {
  if (!geo) return;
  const r = svg.getBoundingClientRect(), x = e.clientX - r.left, { X, from, end, W, m, series } = geo;
  if (x < m.l || x > W - m.r) return leave();
  const t = from + ((x - m.l) / (W - m.l - m.r)) * (end - from);
  const day = new Date(t); day.setHours(0, 0, 0, 0);
  const cr = svg.querySelector("#cross"); cr.setAttribute("x1", x); cr.setAttribute("x2", x); cr.setAttribute("visibility", "visible");
  const rows = series.map((s) => [s, valueAt(s.pts, +day + 864e5 - 1)]).filter(([, v]) => v != null).sort((a, b) => a[1] - b[1]);
  tip.innerHTML = `<div class="t2" style="margin-bottom:6px">${fmtDate(day)}</div>` +
    rows.map(([s, v]) => `<div class="ln"><span><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${s.color};margin-right:8px"></span>${esc(s.name)}</span><span>${money(v)}</span></div>`).join("");
  tip.hidden = false;
  const tw = tip.offsetWidth;
  tip.style.left = (x + 16 + tw > W ? x - tw - 16 : x + 16) + "px";
}
function leave() { tip.hidden = true; svg.querySelector("#cross")?.setAttribute("visibility", "hidden"); }

/* ---------- Load ---------- */
function render(s) {
  G = s.game; s0 = s;
  renderHero(s); renderBuy(G); renderUsed(G);
  defaults(G); calc();
  renderLegend(seriesList(G)); draw();
}

async function load() {
  try { render(await api(`api/game/${encodeURIComponent(slug)}.json`)); }
  catch (e) {
    $("#title").textContent = /404/.test(e.message) ? "This game isn't tracked yet" : "Couldn't load prices";
    $("#verdict").innerHTML = `<p>Add it to data/games.json in the repository and it shows up after the next update. <a href="./" style="text-decoration:underline">Back to all games</a></p>`;
  }
}

$("#calc").addEventListener("input", calc);
$("#calc").addEventListener("submit", (e) => e.preventDefault());
$("#range").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  range = +b.dataset.d;
  for (const x of $("#range").children) x.setAttribute("aria-pressed", x === b);
  draw();
});
$("#legend").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  const k = b.dataset.k;
  hidden.has(k) ? hidden.delete(k) : hidden.add(k);
  b.setAttribute("aria-pressed", !hidden.has(k));
  draw();
});
svg.addEventListener("pointermove", hover);
svg.addEventListener("pointerleave", leave);
const chartRO = new ResizeObserver(draw); chartRO.observe(fig);
load();
