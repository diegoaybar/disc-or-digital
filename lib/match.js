// Decides whether a retailer listing is the PS5 disc of a given game.
const STOP = new Set(["the", "of", "and", "a", "an", "on", "edition", "standard", "remake", "ps5", "playstation", "marvels", "marvel"]);
const norm = (s) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/['’]/g, "").replace(/[^a-z0-9 ]/g, " ");
const tokens = (s) => norm(s).split(/\s+/).filter((w) => w.length > 1 && !STOP.has(w));

export function isMatch(title, game) {
  const t = norm(title);
  if (!/\bps5\b|playstation 5|playstation5/.test(t)) return false;
  if (/xbox|switch|nintendo|\bpc\b|steam|digital|download|code only|e ?mail|gift card|strategy guide|guide book|artbook|steelbook only|case only|no game|poster|figure|amiibo|controller|\bdlc\b/.test(t)) return false;
  if (/deluxe|collector|premium|gold edition|complete edition|bundle|lot of|\bx2\b|2 games/.test(t) && !/deluxe|collector|premium|gold|complete|bundle/.test(norm(game))) return false;
  const want = tokens(game), have = new Set(tokens(title));
  return want.length === 0 || want.filter((w) => have.has(w)).length / want.length >= 0.75;
}
