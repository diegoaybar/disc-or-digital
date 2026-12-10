import { $, esc, money, pct, api, caseHTML, verdict, keysBanner, wireSearch, ago, daysUntil } from "./shared.js";

let ALL = [];
wireSearch($("#q"), $("#sg"), () => ALL);
$("#sform").addEventListener("submit", (e) => e.preventDefault());

const card = (g) => {
  const v = verdict(g);
  const psOff = g.ps ? pct(g.ps.price, g.ps.regular) : 0;
  return `<a class="gc" href="game.html?g=${encodeURIComponent(g.slug)}">
    ${caseHTML(g, "sm")}
    <span class="nm">${esc(g.name)}</span>
    <dl>
      <dt>PS Store</dt><dd>${money(g.ps?.price)}${psOff ? ` <span class="t3">−${psOff}%</span>` : ""}</dd>
      <dt>${esc(g.best?.storeName || "Disc")}</dt><dd>${money(g.best?.price)}</dd>
    </dl>
    <span class="v ${v.cls}">${esc(v.text)}${g.discAtl && g.gap > 0 ? ` <span class="t3">· lowest logged</span>` : ""}</span>
  </a>`;
};

const receipt = (title, sub, lines, total, stamp) => `<div class="receipt">
  <h4>${esc(title)}</h4><div class="sub">${esc(sub)}</div>
  ${lines.map(([l, r]) => `<div class="ln"><span>${esc(l)}</span><span>${r}</span></div>`).join("")}
  <hr><div class="ln tot"><span>Total</span><span>${money(total)}</span></div>
  ${stamp ? `<span class="stamp">${esc(stamp)}</span>` : ""}
</div>`;

function pick(g) {
  if (!g) return `<div class="pick"><span class="eyebrow">No prices yet</span><p class="t2" style="grid-column:1/-1">Prices appear here after the first check. Keep the server running for a minute and reload.</p></div>`;
  const discWins = g.gap > 0;
  const ends = g.ps.saleEnds ? daysUntil(g.ps.saleEnds) : null;
  const ps = receipt("PlayStation Store", "Digital download", [
    ["Price", money(g.ps.price)],
    ...(g.ps.price < g.ps.regular ? [["Was", `<s>${money(g.ps.regular)}</s>`]] : []),
    ["Resale value", "none"],
  ], g.ps.price, !discWins ? `Saves ${money(-g.gap)}` : ends != null && ends >= 0 ? `Sale ends in ${ends} d` : "");
  const disc = receipt(g.best.storeName, "New disc", [
    ["Price", money(g.best.price)],
    ...(g.best.regular ? [["Was", `<s>${money(g.best.regular)}</s>`]] : []),
    ["Resale value", "yes"],
  ], g.best.price, discWins ? `Saves ${money(g.gap)}` : "");
  return `<a class="pick" href="game.html?g=${encodeURIComponent(g.slug)}">
    <span class="eyebrow"><span>Biggest price gap today</span><span class="t3">PS5</span></span>
    ${caseHTML(g)}
    <div class="rcpts">${discWins ? disc + ps : ps + disc}</div>
    <span class="nm">${esc(g.name)}</span>
  </a>`;
}

function psPick(g) {
  if (!g) return pick(null);
  const off = pct(g.ps.price, g.ps.regular), ends = g.ps.saleEnds ? daysUntil(g.ps.saleEnds) : null;
  const ps = receipt("PlayStation Store", "Digital download", [
    ["Price", money(g.ps.price)],
    ...(off ? [["Was", `<s>${money(g.ps.regular)}</s>`]] : []),
    ...(g.ps.lowest30 ? [["Low before sale", money(g.ps.lowest30)]] : []),
  ], g.ps.price, off ? `${off}% off${ends != null && ends >= 0 ? `, ends in ${ends} d` : ""}` : "");
  return `<a class="pick" href="game.html?g=${encodeURIComponent(g.slug)}">
    <span class="eyebrow"><span>Biggest PS Store discount</span><span class="t3">PS5</span></span>
    ${caseHTML(g)}
    <div class="rcpts">${ps}</div>
    <span class="nm">${esc(g.name)}</span>
  </a>`;
}

function rank(games) {
  const max = Math.max(1, ...games.map((g) => Math.abs(g.gap || 0)));
  return `<thead><tr><th></th><th>Game</th><th class="n">PS Store</th><th class="n hide-sm">Best disc</th><th class="hide-sm">Store</th><th class="n">Difference</th></tr></thead><tbody>` +
    games.map((g) => {
      const v = verdict(g);
      return `<tr class="link" data-href="game.html?g=${encodeURIComponent(g.slug)}">
        <td>${caseHTML(g)}</td>
        <td><a class="gname" href="game.html?g=${encodeURIComponent(g.slug)}">${esc(g.name)}</a>
          <div class="bar ${g.gap > 0 ? "disc" : ""}"><i style="width:${(Math.abs(g.gap || 0) / max) * 100}%"></i></div></td>
        <td class="n">${money(g.ps?.price)}</td>
        <td class="n hide-sm">${money(g.best?.price)}</td>
        <td class="hide-sm t2">${esc(g.best?.storeName || "—")}</td>
        <td class="n ${v.cls}">${g.gap == null ? "—" : (g.gap > 0 ? "Disc −" : "Digital −") + money(Math.abs(g.gap))}</td>
      </tr>`;
    }).join("") + "</tbody>";
}

async function load() {
  let data;
  try { data = await api("api/home.json"); }
  catch (e) { $("#pick").innerHTML = `<div class="empty">Couldn't reach the server: ${esc(e.message)}</div>`; return; }
  $("#banner").innerHTML = keysBanner(data);
  const gs = data.games;
  ALL = gs;
  const both = gs.filter((g) => g.gap != null);
  const ranked = [...both].sort((a, b) => b.gap - a.gap).concat(gs.filter((g) => g.gap == null).sort((a, b) => (a.ps?.price ?? 999) - (b.ps?.price ?? 999)));
  const byGap = [...both].sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));
  const sales = gs.filter((g) => g.ps && g.ps.price < g.ps.regular).sort((a, b) => pct(b.ps.price, b.ps.regular) - pct(a.ps.price, a.ps.regular));
  $("#pick").innerHTML = byGap[0] ? pick(byGap[0]) : psPick(sales[0] || gs[0]);

  const disc = both.filter((g) => g.gap >= 1).sort((a, b) => b.gap - a.gap);
  const sale = gs.filter((g) => g.ps && g.ps.price < g.ps.regular).sort((a, b) => pct(b.ps.price, b.ps.regular) - pct(a.ps.price, a.ps.regular));
  $("#figures").innerHTML = [
    [data.stats.games, "Games tracked"],
    [data.stats.stores, "Stores compared"],
    [data.stats.prices.toLocaleString("en-US"), "Prices logged"],
    [`${disc.length} of ${both.length}`, "Cheaper on disc today"],
  ].map(([v, l]) => `<div><div class="v">${esc(v)}</div><div class="l">${esc(l)}</div></div>`).join("");

  $("#discCards").innerHTML = disc.length ? disc.slice(0, 6).map(card).join("") : `<div class="empty">${data.sources.bestbuy || data.sources.ebay ? "No tracked game is cheaper on disc right now" : "Disc prices show up here once the Best Buy and eBay keys are added"}</div>`;
  $("#saleCards").innerHTML = sale.length ? sale.slice(0, 6).map(card).join("") : `<div class="empty">No tracked game is on sale on PS Store right now</div>`;
  $("#rank").innerHTML = rank(ranked);
  $("#updated").textContent = `Updated ${ago(data.generatedAt)}`;
}
$("#rank").addEventListener("click", (e) => { const tr = e.target.closest("tr[data-href]"); if (tr && !e.target.closest("a")) location.href = tr.dataset.href; });
load();
