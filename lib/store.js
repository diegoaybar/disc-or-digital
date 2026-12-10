// Plain-file storage that git can track: one state file plus one CSV of daily prices per game.
// The scheduled GitHub Action commits these, so price history builds up in the repository.
import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

export const today = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function openStore(dir) {
  const histDir = join(dir, "history");
  mkdirSync(histDir, { recursive: true });
  const stateFile = join(dir, "state.json");
  const state = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, "utf8")) : { games: {} };
  const hist = {}; // slug -> Map("store|day" -> {store, day, price, regular})
  for (const f of readdirSync(histDir).filter((f) => f.endsWith(".csv"))) {
    const m = new Map();
    for (const line of readFileSync(join(histDir, f), "utf8").split("\n").slice(1)) {
      if (!line) continue;
      const [day, store, price, regular] = line.split(",");
      m.set(`${store}|${day}`, { store, day, price: +price, regular: regular ? +regular : null });
    }
    hist[f.slice(0, -4)] = m;
  }
  const dirty = new Set();
  const g = (slug) => state.games[slug];
  const full = (slug) => g(slug) && { slug, offers: [], used: [], meta: {}, ps: null, ...g(slug) };

  return {
    addGame(slug, name) { state.games[slug] = { ...(g(slug) || { added: Date.now() }), name }; },
    setPs(slug, meta, ps) { Object.assign(g(slug), { meta, ps, ps_checked: Date.now() }); },
    setMeta(slug, meta) { g(slug).meta = meta; },
    setDisc(slug, offers, used) { Object.assign(g(slug), { offers, used, disc_checked: Date.now() }); },
    logPrice(slug, store, day, price, regular) {
      (hist[slug] ||= new Map()).set(`${store}|${day}`, { store, day, price, regular: regular ?? null });
      dirty.add(slug);
    },
    game: full,
    games: () => Object.keys(state.games).sort((a, b) => g(a).added - g(b).added).map(full),
    history: (slug) => [...(hist[slug]?.values() || [])].sort((a, b) => a.day.localeCompare(b.day) || a.store.localeCompare(b.store)),
    priceCount: () => Object.values(hist).reduce((n, m) => n + m.size, 0),
    save() {
      writeFileSync(stateFile, JSON.stringify(state, null, 1) + "\n");
      for (const slug of dirty) {
        const rows = [...hist[slug].values()].sort((a, b) => a.day.localeCompare(b.day) || a.store.localeCompare(b.store));
        writeFileSync(join(histDir, `${slug}.csv`), "day,store,price,regular\n" + rows.map((r) => `${r.day},${r.store},${r.price},${r.regular ?? ""}`).join("\n") + "\n");
      }
      dirty.clear();
    },
  };
}
