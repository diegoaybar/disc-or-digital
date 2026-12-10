// Fetches prices for every tracked game and writes the static JSON the pages read:
//   public/api/home.json and public/api/game/<slug>.json
// Runs in the scheduled GitHub Action, and on start of the local preview server.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { openStore, today } from "./store.js";
import * as platprices from "./platprices.js";
import * as serp from "./serpapi.js";
import { seedDemo } from "./demo.js";

export async function build(root, env = process.env, log = console.log) {
  const HAS_PS = !!env.PLATPRICES_KEY, HAS_DISC = !!env.SERPAPI_KEY;
  const DEMO = !HAS_PS && !HAS_DISC;
  const REGION = env.PLATPRICES_REGION || "US";
  const PS_MS = (+env.PS_REFRESH_HOURS || 6) * 36e5 - 10 * 6e4; // a little slack for schedule drift
  const DISC_MS = (+env.DISC_REFRESH_HOURS || 48) * 36e5 - 10 * 6e4;
  const db = openStore(join(root, DEMO ? "data/demo" : "data/live"));
  const errors = {};

  for (const g of JSON.parse(readFileSync(join(root, "data/games.json"), "utf8"))) if (!db.game(g.slug)) db.addGame(g.slug, g.name);

  for (const g of db.games()) {
    const slug = g.slug, now = Date.now(), day = today();
    try {
      if (DEMO) { if (!g.ps_checked) seedDemo(db, g); continue; }
      if (HAS_PS && (!g.ps_checked || now - g.ps_checked > PS_MS)) {
        const r = await platprices.lookup(env.PLATPRICES_KEY, REGION, { name: g.name, ppid: g.meta.ppid });
        if (r?.ps.price != null) {
          db.setPs(slug, { ...g.meta, ...r.meta }, r.ps);
          db.logPrice(slug, "ps", day, r.ps.price, r.ps.regular);
          if (r.ps.plus) db.logPrice(slug, "ps_plus", day, r.ps.plus, r.ps.regular);
        } else errors[slug] = "PlatPrices returned no price for this name";
      }
      if (HAS_DISC && (!g.disc_checked || now - g.disc_checked > DISC_MS)) {
        const { offers, used } = await serp.search(env.SERPAPI_KEY, g.name);
        db.setDisc(slug, offers, used);
        for (const o of offers) db.logPrice(slug, o.store, day, o.price, o.regular);
        const fresh = db.game(slug);
        if (!fresh.meta.cover && offers[0]?.image) db.setMeta(slug, { ...fresh.meta, fallbackImage: offers[0].image });
      }
    } catch (e) {
      errors[slug] = e.message;
      log(`[${slug}] ${e.message}`);
    }
  }
  db.save();

  // Static API
  const status = { demo: DEMO, sources: { ps: HAS_PS, disc: HAS_DISC }, region: REGION, generatedAt: Date.now() };
  const lows = (rows) => {
    const out = {};
    for (const r of rows) if (!out[r.store] || r.price < out[r.store].price) out[r.store] = { price: r.price, day: r.day };
    return out;
  };
  const summary = (g, rows, low) => {
    const best = g.offers[0] || null, ps = g.ps;
    return {
      slug: g.slug, name: g.meta.title || g.name,
      cover: g.meta.cover || g.meta.fallbackImage || null,
      publisher: g.meta.publisher || null, release: g.meta.release || null,
      ps, best, gap: ps && best ? +(ps.price - best.price).toFixed(2) : null,
      psAtl: ps && low.ps ? ps.price <= low.ps.price : false,
      discAtl: best && low[best.store] ? best.price <= low[best.store].price : false,
      checked: { ps: g.ps_checked || null, disc: g.disc_checked || null },
      error: errors[g.slug] || null,
    };
  };
  const out = join(root, "public/api");
  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, "game"), { recursive: true });
  const games = [];
  for (const g of db.games()) {
    const rows = db.history(g.slug), low = lows(rows), s = summary(g, rows, low);
    const history = {};
    for (const r of rows) (history[r.store] ||= []).push([r.day, r.price]);
    writeFileSync(join(out, "game", `${g.slug}.json`), JSON.stringify({ ...status, game: { ...s, meta: g.meta, offers: g.offers, used: g.used, history, lows: low } }));
    if (g.ps || g.offers.length) games.push(s);
  }
  writeFileSync(join(out, "home.json"), JSON.stringify({
    ...status,
    stats: { games: db.games().length, prices: db.priceCount(), stores: Object.keys(serp.STORES).length + 1 },
    games,
  }));
  log(`Built ${games.length} games (${DEMO ? "demo" : `PS Store ${HAS_PS ? "live" : "off"}, discs ${HAS_DISC ? "live" : "off"}`})`);
  return status;
}
