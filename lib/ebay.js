// eBay Browse API (free keys from developer.ebay.com): cheapest new PS5 disc, and used
// listings for the resale estimate. Uses an app token (client credentials), no user login.
import { isMatch } from "./match.js";

let token = null;
async function appToken(id, secret) {
  if (token && token.exp > Date.now() + 6e4) return token.value;
  const res = await fetch("https://api.ebay.com/identity/v1/oauth2/token", {
    method: "POST",
    headers: { Authorization: "Basic " + Buffer.from(`${id}:${secret}`).toString("base64"), "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials&scope=" + encodeURIComponent("https://api.ebay.com/oauth/api_scope"),
  });
  if (!res.ok) throw new Error(`eBay token HTTP ${res.status}`);
  const j = await res.json();
  token = { value: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return token.value;
}

const VIDEO_GAMES = "139973"; // eBay category: Video Games
const total = (i) => +i.price.value + (+i.shippingOptions?.[0]?.shippingCost?.value || 0);

async function find(tok, game, conditions) {
  const url = new URL("https://api.ebay.com/buy/browse/v1/item_summary/search");
  url.searchParams.set("q", `${game} PS5`);
  url.searchParams.set("category_ids", VIDEO_GAMES);
  url.searchParams.set("filter", `conditionIds:{${conditions}},buyingOptions:{FIXED_PRICE},priceCurrency:USD,itemLocationCountry:US`);
  url.searchParams.set("sort", "price");
  url.searchParams.set("limit", "50");
  const res = await fetch(url, { headers: { Authorization: `Bearer ${tok}`, "X-EBAY-C-MARKETPLACE-ID": "EBAY_US" } });
  if (!res.ok) throw new Error(`eBay search HTTP ${res.status}`);
  const j = await res.json();
  return (j.itemSummaries || []).filter((i) => i.price?.currency === "USD" && isMatch(i.title || "", game));
}

export async function search(id, secret, game) {
  const tok = await appToken(id, secret);
  const [fresh, used] = await Promise.all([find(tok, game, "1000"), find(tok, game, "3000|4000|5000|6000")]);
  // Skip the very cheapest new listing when it's far below the rest: often a mislabeled or bait listing
  const prices = fresh.map(total).sort((a, b) => a - b);
  const floor = prices.length >= 4 ? prices[Math.floor(prices.length / 4)] * 0.6 : 0;
  const best = fresh.filter((i) => total(i) >= floor).sort((a, b) => total(a) - total(b))[0];
  return {
    offer: best ? {
      store: "ebay", storeName: "eBay", title: best.title, price: +total(best).toFixed(2), regular: null,
      url: best.itemWebUrl, image: best.image?.imageUrl || null,
      delivery: +best.shippingOptions?.[0]?.shippingCost?.value ? "Price includes shipping" : "Free shipping",
    } : null,
    used: used.sort((a, b) => total(a) - total(b)).slice(0, 8).map((i) => ({
      store: "ebay", storeName: "eBay", title: i.title, price: +total(i).toFixed(2), url: i.itemWebUrl, condition: i.condition,
    })),
  };
}
