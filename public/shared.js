// Helpers shared by the home page and the game page
export const $ = (s, el = document) => el.querySelector(s);
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const money = (v) => (v == null ? "—" : "$" + Number(v).toFixed(2));
export const pct = (now, was) => (now && was && now < was ? Math.round((1 - now / was) * 100) : 0);

export function parseDay(s) {
  if (!s) return null;
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  const d = new Date(s);
  return isNaN(d) ? null : d;
}
export const fmtDate = (s, opts = { month: "short", day: "numeric", year: "numeric" }) => {
  const d = s instanceof Date ? s : parseDay(s);
  return d ? d.toLocaleDateString("en-US", opts) : "—";
};
export const daysUntil = (s) => {
  const d = parseDay(s); if (!d) return null;
  const t = new Date(); t.setHours(0, 0, 0, 0);
  return Math.round((d - t) / 864e5);
};
export const ago = (ms) => {
  if (!ms) return "never";
  const m = Math.round((Date.now() - ms) / 6e4);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};

export async function api(path, opts) {
  const res = await fetch(path, opts);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
  return body;
}

// A game case with the real cover; a plain titled sleeve when no art came back
export function caseHTML(g, cls = "") {
  const src = g.cover && /image\.api\.playstation\.com/.test(g.cover) ? `${g.cover}?w=480` : g.cover;
  const img = src ? `<img src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : "";
  return `<div class="case ${cls}"><div class="art"><div class="ph"><small>PS5</small>${esc(g.name)}</div>${img}</div></div>`;
}

// Short verdict for a game summary
export function verdict(g) {
  if (!g.ps || !g.best) return { text: g.ps ? "No disc listings yet" : "No PS Store price yet", cls: "t3" };
  const d = g.gap;
  if (Math.abs(d) < 1) return { text: "Same price either way", cls: "t2" };
  return d > 0
    ? { text: `Disc saves ${money(d)}`, cls: "save" }
    : { text: `Digital saves ${money(-d)}`, cls: "save" };
}

export function keysBanner(status) {
  const keys = [!status.sources.bestbuy && "BESTBUY_KEY", !status.sources.ebay && "EBAY_CLIENT_ID", !status.sources.ebay && "EBAY_CLIENT_SECRET"].filter(Boolean);
  if (!keys.length) return "";
  const stores = [!status.sources.bestbuy && "Best Buy", !status.sources.ebay && "eBay"].filter(Boolean).join(" and ");
  const list = keys.map((k) => `<code>${k}</code>`);
  const named = list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list.at(-1)}` : list[0];
  return `<div class="demo"><div class="wrap">PS Store prices are live. ${stores} disc prices start once ${named} ${keys.length > 1 ? "are" : "is"} added as repository secrets</div></div>`;
}

// Search box over the tracked games
const cheapest = (g) => { const v = Math.min(g.ps?.price ?? Infinity, g.best?.price ?? Infinity); return v === Infinity ? null : v; };
export function wireSearch(input, list, games) {
  let items = [], sel = 0;
  const close = () => { list.hidden = true; };
  const render = () => {
    list.innerHTML = items.map((g, i) => `<a class="sg-item ${i === sel ? "on" : ""}" href="game.html?g=${encodeURIComponent(g.slug)}"><span>${esc(g.name)}</span><span class="t3 num">${money(cheapest(g))}</span></a>`).join("")
      || `<div class="sg-item t3">Not tracked yet. Add it to data/games.json in the repository</div>`;
    list.hidden = false;
  };
  input.addEventListener("input", () => {
    const q = input.value.trim().toLowerCase();
    if (!q) return close();
    items = games().filter((g) => g.name.toLowerCase().includes(q)).slice(0, 8); sel = 0; render();
  });
  input.addEventListener("keydown", (e) => {
    if (list.hidden || !items.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length; render(); }
    if (e.key === "Enter") { e.preventDefault(); list.children[sel]?.click(); }
    if (e.key === "Escape") close();
  });
  input.addEventListener("blur", () => setTimeout(close, 200));
}

export const ICON = {
  search: `<svg class="ico" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`,
  ext: `<svg class="ico" viewBox="0 0 24 24"><path d="M14 4h6v6"/><path d="M10 14 20 4"/><path d="M19 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h6"/></svg>`,
  refresh: `<svg class="ico" viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg>`,
  down: `<svg class="ico" viewBox="0 0 24 24"><path d="M7 7l10 10"/><path d="M17 8v9H8"/></svg>`,
};
