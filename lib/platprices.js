// PlatPrices developer API adapter: PS Store price, PS Plus price, sale end, cover art, trophies.
// The field names below could not be checked against the docs (their site blocks automated reads),
// so each value is read from several likely names. Check a real response with
//   GET /api/debug/platprices?name=Astro%20Bot
// and adjust pick() lists here if a field comes back empty.

const BASE = "https://platprices.com/api.php";

const pick = (o, ...keys) => {
  for (const k of keys) if (o?.[k] !== undefined && o[k] !== null && o[k] !== "") return o[k];
  return undefined;
};

// Accepts 69.99, "69.99", "$69.99", or cents like 6999
function money(v) {
  if (v === undefined) return undefined;
  if (typeof v === "string") {
    const n = parseFloat(v.replace(/[^0-9.]/g, ""));
    if (!Number.isFinite(n)) return undefined;
    return v.includes(".") ? n : n >= 200 ? n / 100 : n;
  }
  if (typeof v === "number") return Number.isInteger(v) && v >= 200 ? v / 100 : v;
  return undefined;
}

export async function raw(key, params) {
  const url = new URL(BASE);
  url.searchParams.set("key", key);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`PlatPrices HTTP ${res.status}`);
  const json = await res.json();
  if (json?.error) throw new Error(`PlatPrices: ${json.error}`);
  return json;
}

export async function lookup(key, region, { name, ppid }) {
  const json = await raw(key, ppid ? { ppid, region } : { name, region });
  const g = Array.isArray(json) ? json[0] : json?.game ?? json;
  if (!g || !pick(g, "GameName", "Name", "name")) return null;

  const regular = money(pick(g, "formattedBasePrice", "BasePrice", "basePrice"));
  const sale = money(pick(g, "formattedSalePrice", "SalePrice", "salePrice"));
  const plus = money(pick(g, "formattedPlusPrice", "PlusPrice", "plusPrice"));
  const until = pick(g, "DiscountedUntil", "discountedUntil", "SaleEnds");
  const price = sale && regular && sale < regular ? sale : regular ?? sale;

  return {
    meta: {
      ppid: pick(g, "PPID", "ppid", "id"),
      title: pick(g, "GameName", "Name", "name"),
      cover: pick(g, "Img", "CoverArt", "Image", "img"),
      art: pick(g, "CoverArt", "BannerArt", "Img"),
      publisher: pick(g, "Publisher", "publisher"),
      release: pick(g, "ReleaseDate", "releaseDate"),
      storeUrl: pick(g, "PSStoreURL", "StoreURL", "psStoreUrl"),
      platforms: [pick(g, "IsPS5", "isPS5") ? "PS5" : null, pick(g, "IsPS4", "isPS4") ? "PS4" : null].filter(Boolean),
      trophies: {
        bronze: pick(g, "Bronze"), silver: pick(g, "Silver"), gold: pick(g, "Gold"), platinum: pick(g, "Platinum"),
        difficulty: pick(g, "Difficulty"), hoursLow: pick(g, "HoursLow"), hoursHigh: pick(g, "HoursHigh"),
      },
      metacritic: pick(g, "MetacriticScore", "OpenCriticScore", "Score"),
    },
    ps: {
      price,
      regular: regular ?? price,
      plus: plus && plus < (price ?? Infinity) ? plus : null,
      saleEnds: until ? String(until) : null,
      lowest: money(pick(g, "LowestPrice", "formattedLowestPrice", "AllTimeLow")),
    },
  };
}
