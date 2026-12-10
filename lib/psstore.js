// Reads a game's public PlayStation Store page (concept or product) and pulls the price,
// sale, PS Plus price, publisher, release date and art from the data the page embeds.
// Unofficial: if Sony changes the page, this is the one file to fix. Requests are slow and
// identify the tracker honestly.

const UA = "disc-or-digital/1.0 (price tracker; +https://github.com/diegoaybar/disc-or-digital)";
const money = (cents) => (typeof cents === "number" ? cents / 100 : null);
// "$29.99" or "Lowest price in last 30 days: $49.99" -> the dollar amount
const dollars = (s) => { const m = String(s ?? "").match(/\$\s*([\d,]+(?:\.\d+)?)/); return m ? parseFloat(m[1].replace(/,/g, "")) : null; };

// "concept/10016680", "product/UP9000-PPSA21564_00-0000000000000000" or a full store URL
export function pageUrl(ref, locale = "en-us") {
  const m = String(ref).match(/(concept|product)\/([A-Za-z0-9_-]+)/);
  if (!m) throw new Error(`Bad PS Store reference: ${ref}`);
  return { url: `https://store.playstation.com/${locale}/${m[1]}/${m[2]}`, kind: m[1], id: m[2] };
}

export async function fetchGame(ref, locale = "en-us") {
  const { url, kind, id } = pageUrl(ref, locale);
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "text/html" } });
  if (!res.ok) throw new Error(`PS Store HTTP ${res.status}`);
  return parse(await res.text(), { url, kind, id });
}

export function parse(html, { url, kind, id }) {
  // The page ships its data as several JSON blocks; merge them into one cache
  const cache = {};
  for (const [, body] of html.matchAll(/<script id="env:[^"]*" type="application\/json">([\s\S]*?)<\/script>/g)) {
    try {
      for (const [k, v] of Object.entries(JSON.parse(body).cache || {})) cache[k] = { ...(cache[k] || {}), ...v };
    } catch {}
  }
  const productId = kind === "product" ? id : cache[`Concept:${id}`]?.defaultProduct?.__ref?.replace(/^Product:/, "");
  if (!productId) throw new Error("PS Store page had no product data");
  const product = cache[`Product:${productId}`] || {};
  const concept = kind === "concept" ? cache[`Concept:${id}`] || {} : {};

  // Price: the buy buttons ("GameCTA") for this product's SKUs
  const ctas = Object.entries(cache)
    .filter(([k, v]) => k.startsWith("GameCTA:") && k.includes(productId) && !/DEMO|TRIAL/.test(k) && v.local)
    .map(([, v]) => v.local);
  let regular = null, price = null, plus = null, saleEnds = null, lowest30 = null, launch = null;
  for (const c of ctas) {
    for (const d of c.telemetryMeta?.skuDetail?.skuPriceDetail || []) {
      const orig = money(d.originalPriceValue), disc = money(d.discountPriceValue);
      if (orig != null) regular = Math.max(regular ?? 0, orig);
      if (disc == null) continue;
      const isPlus = d.offerIsTiedToSubscription || /PS_PLUS/.test(d.offerBranding || "");
      if (isPlus) plus = Math.min(plus ?? Infinity, disc);
      else price = Math.min(price ?? Infinity, disc);
    }
    if (price == null && c.priceOrText) price = dollars(c.priceOrText);
    if (regular == null && c.originalPrice) regular = dollars(c.originalPrice);
    if (c.offerAvailability) saleEnds = c.offerAvailability;
    if (c.lowestRecentPrice) lowest30 = dollars(c.lowestRecentPrice);
    if (c.launchPrice?.price) launch = dollars(c.launchPrice.price);
  }
  if (price == null) throw new Error("PS Store page had no price for the main edition");
  regular = regular ?? price;

  // Art: square box art for the case, wide art for the backdrop
  const img = {};
  for (const [, role, src] of html.matchAll(/"role":"([A-Z_]+)","type":"IMAGE","url":"([^"]+)"/g)) img[role] ||= src;
  const release = html.match(/"releaseDate":"(\d{4}-\d{2}-\d{2})/)?.[1] || null;
  const platforms = [...new Set((html.match(/"platforms":\[([^\]]*)\]/)?.[1] || "").match(/PS\d/g) || [])];

  return {
    meta: {
      title: product.name || concept.name || null,
      publisher: product.publisherName || concept.publisherName || null,
      release,
      platforms: platforms.length ? platforms : ["PS5"],
      cover: img.PORTRAIT_BANNER || img.MASTER || img.GAMEHUB_COVER_ART || null,
      backdrop: img.GAMEHUB_COVER_ART || img.BACKGROUND_LAYER_ART || img.FOUR_BY_THREE_BANNER || null,
      storeUrl: url,
      productId,
    },
    ps: {
      price,
      regular,
      plus: plus != null && plus > 0 && plus < price ? plus : null,
      inPlusCatalog: plus === 0, // free to play with a PS Plus Extra or Premium subscription
      saleEnds: price < regular ? saleEnds : null,
      lowest30,
      launch,
    },
  };
}
