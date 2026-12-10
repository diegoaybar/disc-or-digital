// SerpApi Google Shopping adapter: new and pre-owned PS5 disc prices from major US retailers.
// Docs: https://serpapi.com/google-shopping-api

export const STORES = {
  amazon: { name: "Amazon", re: /amazon/i },
  walmart: { name: "Walmart", re: /walmart/i },
  target: { name: "Target", re: /target/i },
  bestbuy: { name: "Best Buy", re: /best\s?buy/i },
  gamestop: { name: "GameStop", re: /gamestop/i },
};

const STOP = new Set(["the", "of", "and", "a", "an", "on", "edition", "standard", "remake", "ps5", "playstation"]);
const norm = (s) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ");
const tokens = (s) => norm(s).split(/\s+/).filter((w) => w.length > 1 && !STOP.has(w));

export function storeOf(source = "") {
  for (const [id, s] of Object.entries(STORES)) if (s.re.test(source)) return id;
  return null;
}

// Keep listings that are the PS5 disc of this game: right platform, right title, not a download code
export function isMatch(title, game) {
  const t = norm(title);
  if (!/\bps5\b|playstation 5|playstation5/.test(t)) return false;
  if (/xbox|switch|nintendo|\bpc\b|steam|digital code|download|e ?mail delivery|gift card|strategy guide|steelbook only|poster/.test(t)) return false;
  const want = tokens(game);
  const have = new Set(tokens(title));
  const hit = want.filter((w) => have.has(w)).length;
  return want.length === 0 || hit / want.length >= 0.7;
}

const isUsed = (r) => !!r.second_hand_condition || /pre-?owned|\bused\b|refurb/i.test(r.title);

export async function search(key, gameName) {
  const url = new URL("https://serpapi.com/search");
  url.searchParams.set("engine", "google_shopping");
  url.searchParams.set("q", `${gameName} PS5`);
  url.searchParams.set("gl", "us");
  url.searchParams.set("hl", "en");
  url.searchParams.set("api_key", key);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`SerpApi HTTP ${res.status}`);
  const json = await res.json();
  if (json.error) throw new Error(`SerpApi: ${json.error}`);
  return parse(json.shopping_results || [], gameName);
}

export function parse(results, gameName) {
  const best = {}, used = [];
  for (const r of results) {
    const price = r.extracted_price;
    if (!price || !isMatch(r.title || "", gameName)) continue;
    const store = storeOf(r.source);
    const offer = {
      store: store || "other",
      storeName: store ? STORES[store].name : r.source,
      title: r.title,
      price,
      regular: r.extracted_old_price && r.extracted_old_price > price ? r.extracted_old_price : null,
      url: r.product_link || r.link || null,
      image: r.thumbnail || null,
      delivery: r.delivery || null,
    };
    if (isUsed(r)) { used.push(offer); continue; }
    if (!store) continue;
    if (!best[store] || price < best[store].price) best[store] = offer;
  }
  return {
    offers: Object.values(best).sort((a, b) => a.price - b.price),
    used: used.sort((a, b) => a.price - b.price).slice(0, 6),
  };
}
