// Best Buy Products API (free key from developer.bestbuy.com): new PS5 disc price.
import { isMatch } from "./match.js";

export async function search(key, game) {
  const words = game.replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 1);
  const terms = [...words, "PlayStation", "5"].map((w) => `search=${encodeURIComponent(w)}`).join("&");
  const show = "sku,name,salePrice,regularPrice,onSale,url,image,upc,type,orderable";
  const url = `https://api.bestbuy.com/v1/products(${terms})?format=json&pageSize=20&show=${show}&apiKey=${encodeURIComponent(key)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Best Buy HTTP ${res.status}`);
  const json = await res.json();
  const hits = (json.products || [])
    .filter((p) => p.type !== "Software" && isMatch(p.name || "", game) && p.salePrice)
    .sort((a, b) => a.salePrice - b.salePrice);
  const p = hits[0];
  if (!p) return null;
  return {
    store: "bestbuy", storeName: "Best Buy", title: p.name,
    price: p.salePrice,
    regular: p.regularPrice > p.salePrice ? p.regularPrice : null,
    url: p.url, image: p.image || null,
    delivery: p.orderable && p.orderable !== "Available" ? p.orderable : null,
  };
}
