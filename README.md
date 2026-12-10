# Disc or Digital

A PS5 price tracker that compares the PlayStation Store price of each game with new-disc prices at Amazon, Walmart, Target, Best Buy and GameStop, and tells you which copy is cheaper once tax, shipping and resale are counted.

The site is static and runs on GitHub Pages. A scheduled GitHub Action fetches prices every 6 hours, commits the price history to `data/live/` and redeploys the site.

## Go live

1. Add two repository secrets (Settings → Secrets and variables → Actions):

   | Secret | What it gives | Where to get it |
   | --- | --- | --- |
   | `PLATPRICES_KEY` | PS Store price, PS Plus price, sale end date, cover art, trophies | PlatPrices "Price API for Developers" (footer of platprices.com) |
   | `SERPAPI_KEY` | Disc prices and pre-owned listings from Google Shopping | serpapi.com, free plan has 250 searches a month |

   Or from a terminal:

   ```bash
   gh secret set PLATPRICES_KEY
   gh secret set SERPAPI_KEY
   ```

2. Run the workflow once: Actions → Update prices and deploy → Run workflow.

Until the secrets exist, the site shows made-up demo prices with a banner saying so.

Optional repository variables: `PLATPRICES_REGION` (default `US`) and `DISC_REFRESH_HOURS` (default `48`, which keeps 9 games inside the free SerpApi plan; each game uses one search per disc refresh).

## Track more games

Add a line to `data/games.json` and push. The game appears after the next run.

## Run it locally

Needs Node 22 or newer. No packages to install.

```bash
cp .env.example .env    # optional: paste your keys
npm start               # http://localhost:5173
```

### Check the PlatPrices field mapping

The PlatPrices docs could not be read while this was built, so `lib/platprices.js` reads each value from several likely field names. With your key in `.env`:

```bash
npm run debug:platprices -- "Astro Bot"
```

It prints the raw response next to what the app made of it. If something comes back empty, add the real field name to the matching `pick(...)` call.

## Files

```
lib/build.js         fetches due prices, saves history, writes public/api/*.json
lib/platprices.js    PS Store data
lib/serpapi.js       disc listings: PS5 only, title match, cheapest new copy per store
lib/store.js         state.json plus one CSV of daily prices per game
lib/demo.js          demo data when no keys are set
public/              the site GitHub Pages serves
data/games.json      tracked games
data/live/           price history, committed by the Action
.github/workflows/   the 6-hourly update and deploy
```
