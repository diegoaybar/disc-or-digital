// Demo mode: used only while API keys are missing. Writes made-up prices and a year of
// made-up history into data/demo.db so the pages can be tried. Every page shows a demo banner.
import { today } from "./store.js";
import { STORES } from "./serpapi.js";

const DAY = 864e5;
const rng = (seed) => { let s = seed % 2147483647 || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
const hash = (str) => [...str].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const r99 = (v) => Math.max(9.99, Math.round(v) - 0.01);
const r49 = (v) => Math.max(9.99, Math.round(v * 2) / 2 - 0.01);

const SALES = (y) => [
  [new Date(y, 2, 20), new Date(y, 3, 9), "Spring Sale"],
  [new Date(y, 4, 28), new Date(y, 5, 11), "Days of Play"],
  [new Date(y, 10, 18), new Date(y, 11, 1), "Black Friday"],
  [new Date(y, 10, 30), new Date(y, 11, 22), "End of Year Discounts"],
];

export function seedDemo(db, game) {
  const R = rng(hash(game.slug));
  const msrp = R() < 0.2 ? 49.99 : R() < 0.3 ? 59.99 : 69.99;
  const end = new Date(); end.setHours(0, 0, 0, 0);
  const start = new Date(+end - 365 * DAY);
  const sales = [];
  for (const y of [end.getFullYear() - 1, end.getFullYear()])
    for (const [a, b, n] of SALES(y)) if (b >= start && a <= end && R() < 0.75) {
      const pct = Math.round((0.2 + R() * 0.4) * 20) / 20;
      sales.push({ a, b, n, price: r99(msrp * (1 - pct)), plus: R() < 0.4 ? r99(msrp * (0.9 - pct)) : null });
    }
  const drift = Object.fromEntries(Object.keys(STORES).map((s) => [s, 0.15 + R() * 0.35]));
  let ps, offers = [];
  for (let t = +start; t <= +end; t += DAY) {
    const d = new Date(t), day = today(d), k = (t - start) / (365 * DAY);
    const s = sales.find((s) => d >= s.a && d <= s.b);
    db.logPrice(game.slug, "ps", day, s ? s.price : msrp, msrp);
    if (s?.plus) db.logPrice(game.slug, "ps_plus", day, s.plus, msrp);
    ps = { price: s ? s.price : msrp, regular: msrp, plus: s?.plus ?? null, saleEnds: s ? today(s.b) : null, saleName: s?.n ?? null };
    offers = [];
    for (const [id, st] of Object.entries(STORES)) {
      const wk = Math.floor((t - start) / DAY / 12); // prices move in steps every couple of weeks
      const noise = (((hash(id + wk) % 1000) / 1000) - 0.5) * 0.06;
      const dip = s && (id === "amazon" || id === "walmart") ? 0.08 : 0;
      const price = r49(msrp * (1 - drift[id] * k - noise - dip));
      db.logPrice(game.slug, id, day, price, msrp);
      offers.push({ store: id, storeName: st.name, title: `${game.name} - PlayStation 5`, price, regular: msrp, url: null, image: null });
    }
  }
  offers.sort((a, b) => a.price - b.price);
  const usedBase = offers[0].price * 0.72;
  const used = [
    { store: "gamestop", storeName: "GameStop", title: `${game.name} (Pre-Owned)`, price: r49(usedBase), url: null },
    { store: "other", storeName: "eBay", title: `${game.name} PS5 used`, price: r49(usedBase * 0.9), url: null },
  ];
  db.setPs(game.slug, { title: game.name, publisher: "Sample publisher", demo: true }, ps);
  db.setDisc(game.slug, offers, used);
}
