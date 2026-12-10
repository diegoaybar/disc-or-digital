# Disc or Digital

A PS5 price tracker that compares the PlayStation Store price of each game with new-disc prices at Best Buy and eBay, and tells you which copy is cheaper once tax, shipping and resale are counted.

The site is static and runs on GitHub Pages. A scheduled GitHub Action checks prices every 6 hours, commits the price history to `data/live/` and redeploys the site. Everything it uses is free.

## Data sources

| Source | What it gives | Key |
| --- | --- | --- |
| PlayStation Store pages | Price, sale price and end date, PS Plus catalog, 30-day low, publisher, release date, box art | None |
| Best Buy Products API | New disc price, regular price, link | Free, [developer.bestbuy.com](https://developer.bestbuy.com) |
| eBay Browse API | Cheapest new disc with shipping, used listings for the resale estimate | Free, [developer.ebay.com](https://developer.ebay.com/my/keys) (production keyset) |

PS Store prices are read from each game's public store page, which is unofficial. If Sony changes the page, `lib/psstore.js` is the one file to fix. The job fetches about 10 pages every 6 hours, two seconds apart.

Amazon, Walmart and Target have no free price APIs, so they aren't included.

## Turn on disc prices

Add the keys as repository secrets:

```bash
gh secret set BESTBUY_KEY
gh secret set EBAY_CLIENT_ID
gh secret set EBAY_CLIENT_SECRET
```

Then run Actions → Update prices and deploy → Run workflow, or wait for the next scheduled run.

## Track more games

Add a line to `data/games.json` with the game's PS Store page, either `concept/<id>` or `product/<id>` from its store URL, and push:

```json
{ "slug": "astro-bot", "name": "Astro Bot", "ps": "product/UP9000-PPSA21564_00-0000000000000000" }
```

`name` is what Best Buy and eBay are searched for.

## Run it locally

Needs Node 22 or newer. No packages to install.

```bash
cp .env.example .env    # optional: disc keys
npm start               # http://localhost:5173
```

## Files

```
lib/build.js         checks due prices, saves history, writes public/api/*.json
lib/psstore.js       reads PS Store pages
lib/bestbuy.js       Best Buy API
lib/ebay.js          eBay API
lib/match.js         keeps only listings that are the PS5 disc of the game
lib/store.js         state.json plus one CSV of daily prices per game
public/              the site GitHub Pages serves
data/games.json      tracked games
data/live/           price history, committed by the Action
```
