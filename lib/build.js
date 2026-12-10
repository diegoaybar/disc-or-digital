// Fetches prices for every tracked game and writes the static JSON the pages read:
//   public/api/home.json and public/api/game/<slug>.json
// Runs in the scheduled GitHub Action, and on start of the local preview server.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { openStore, today } from "./store.js";
import * as psstore from "./psstore.js";
import * as bestbuy from "./bestbuy.js";
import * as ebay from "./ebay.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const STORE_COUNT = 3; // PS Store, Best Buy, eBay

export async function build(root, env = process.env, log = console.log) {
  const HAS_BB = !!env.BESTBUY_KEY, HAS_EBAY = !!(env.EBAY_CLIENT_ID && env.EBAY_CLIENT_SECRET);
  const PS_MS = (+env.PS_REFRESH_HOURS || 6) * 36e5 - 10 * 6e4; // a little slack for schedule drift
  const DISC_MS = (+env.DISC_REFRESH_HOURS || 6) * 36e5 - 10 * 6e4;
  const FORCE = !!env.FORCE_REFRESH;
  const startedAt = Date.now();
  const db = openStore(join(root, "data/live"));
  const list = JSON.parse(readFileSync(join(root, "data/games.json"), "utf8"));
  const refs = Object.fromEntries(list.map((g) => [g.slug, g.ps]));
  const errors = {};
  for (const g of list) if (!db.game(g.slug)) db.addGame(g.slug, g.name);

  for (const g of db.games()) {
    if (!refs[g.slug]) continue; // removed from games.json
    const slug = g.slug, now = Date.now(), day = today(), errs = [];
    if (FORCE || !g.ps_checked || now - g.ps_checked > PS_MS) {
      try {
        const r = await psstore.fetchGame(refs[slug]);
        db.setPs(slug, { ...g.meta, ...r.meta }, r.ps);
        db.logPrice(slug, "ps", day, r.ps.price, r.ps.regular);
        if (r.ps.plus) db.logPrice(slug, "ps_plus", day, r.ps.plus, r.ps.regular);
      } catch (e) { errs.push(e.message); }
      await sleep(2000); // be gentle with the store
    }
    if ((HAS_BB || HAS_EBAY) && (FORCE || !g.disc_checked || now - g.disc_checked > DISC_MS)) {
      const keep = (store) => g.offers.find((o) => o.store === store); // last known price if a source fails
      let bb = null, eb = { offer: null, used: g.used };
      if (HAS_BB) {
        try { bb = await bestbuy.search(env.BESTBUY_KEY, g.name); } catch (e) { errs.push(e.message); bb = keep("bestbuy"); }
        await sleep(300); // Best Buy allows 5 calls a second
      }
      if (HAS_EBAY) {
        try { eb = await ebay.search(env.EBAY_CLIENT_ID, env.EBAY_CLIENT_SECRET, g.name); } catch (e) { errs.push(e.message); eb = { offer: keep("ebay"), used: g.used }; }
      }
      const offers = [bb, eb.offer].filter(Boolean).sort((a, b) => a.price - b.price);
      db.setDisc(slug, offers, eb.used || []);
      for (const o of offers) db.logPrice(slug, o.store, day, o.price, o.regular);
    }
    if (errs.length) { errors[slug] = errs.join("; "); log(`[${slug}] ${errors[slug]}`); }
  }
  db.save();

  // Static API
  const status = { sources: { ps: true, bestbuy: HAS_BB, ebay: HAS_EBAY }, region: "US", generatedAt: Date.now() };
  const lows = (rows) => {
    const out = {};
    for (const r of rows) if (!out[r.store] || r.price < out[r.store].price) out[r.store] = { price: r.price, day: r.day };
    return out;
  };
  const summary = (g, low) => {
    const best = g.offers[0] || null, ps = g.ps;
    return {
      slug: g.slug, name: g.meta.title || g.name,
      cover: g.meta.cover || null,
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
  for (const g of db.games().filter((g) => refs[g.slug])) {
    const rows = db.history(g.slug), low = lows(rows), s = summary(g, low);
    const history = {};
    for (const r of rows) (history[r.store] ||= []).push([r.day, r.price]);
    writeFileSync(join(out, "game", `${g.slug}.json`), JSON.stringify({ ...status, game: { ...s, meta: g.meta, offers: g.offers, used: g.used, history, lows: low } }));
    if (g.ps || g.offers.length) games.push(s);
  }
  writeFileSync(join(out, "home.json"), JSON.stringify({
    ...status,
    stats: { games: games.length, prices: db.priceCount(), stores: STORE_COUNT },
    games,
  }));
  const psFetched = db.games().filter((g) => refs[g.slug] && g.ps_checked >= startedAt).length;
  log(`PS Store pages read: ${psFetched} of ${Object.keys(refs).length}`);
  log(`Built ${games.length} games. PS Store on, Best Buy ${HAS_BB ? "on" : "off"}, eBay ${HAS_EBAY ? "on" : "off"}`);
  return status;
}
