# דוכן המעשים הטובים — Good Deeds Booth Vouchers

A static, mobile-first, RTL Hebrew website listing vouchers donated by local businesses for the community charity booth. The fair took place on 27.11.2026 and the sale has ended: the site is now a permanent showcase and thank-you to the contributing businesses. Nothing is sold through it. The website as it was for the fair is preserved under the Git tag `portfolio/fair-2026-original-site`.

Plain HTML, CSS and JavaScript. No frameworks, no build step, no backend, no cost.

See `SPEC.md` (what we build) and `practice.md` (how we work).

## Preview locally (free, no cache)

The site loads data with `fetch`, so open it through a local web server, not by double-clicking `index.html`.

Use the included development server. It uses only Python's standard library and sends no-cache headers, so a normal browser refresh always shows the latest HTML, CSS and JavaScript:

```bash
python tools/dev_server.py
```

Then open <http://localhost:8000>. Stop the server with Ctrl+C.

- Another port: `python tools/dev_server.py --port 8001`.
- If port 8000 is already in use, the script says so and exits. It never stops another server. An older plain server (such as `python -m http.server`) may serve cached, outdated files, so stop it yourself or use a different port.
- If a page ever looks out of date, do a hard refresh (Ctrl+Shift+R) and check the port you are viewing.
- The dev server is for local development only. GitHub Pages serves the site itself and never uses `tools/dev_server.py`.

Alternative, if Node.js is installed: `npx serve .` (this one may cache files; prefer the dev server above).

## Folder structure

```
index.html          page
css/                base, header, layout, counters, search, filter, voucher, modal and banner styles
js/                 main.js, data.js, filter.js, search.js, shuffle.js, stats.js, render.js, modal.js, reveal.js, offer.js, dom.js, format.js
assets/             garland and ribbon SVGs, images/ (optimized web images)
tools/              dev_server.py (local no-cache development server), update_inventory.py (one-time inventory update)
tests/              Node tests (showcase rules and texts) and Python tests (inventory tool)
data/vouchers.json  voucher data (see below)
```

## Voucher data

All vouchers live in `data/vouchers.json`; nothing is hard-coded in HTML or JavaScript. See `SPEC.md` (section 8) for every field. A voucher is shown when `published` is `true` and all required fields are present. **It stays visible after its `expirationDate`** (the date is still shown). `quantity` is the number of vouchers the business donated; `available` is an internal record of what was left (see below). Fictional vouchers must set `"isDemo": true` and are labeled "דוגמה" on the site.

## Inventory (internal record)

`available` (whole number, 0 to `quantity`) records what was left after the sale. **The page does not read or show it**, and there is no purchase button or purchase contact. All cards look the same.

### Updating the inventory
In the sales system's spreadsheet download only the `Catalog` tab as CSV, and note the totals of the app's sales report. Then:
```bash
python tools/update_inventory.py --catalog <Catalog.csv> --expect-sold <vouchers> --expect-amount <ILS>
```
It matches offers by ID and checks that both sides have the same offers, names, donated totals, values and prices, that every count is valid, and that sold vouchers and amount equal the sales report. It reports without changing anything; add `--write` to update only the `available` lines. **This repository is public: never commit the CSV** (it also holds business owners' numbers from the sales sheet; `*.csv` is ignored by Git).

## Donation totals

The two totals above the filter (`js/stats.js`) are the **original donation totals** (29 businesses, 102 vouchers): unique `businessId` values and the sum of `quantity` over every published, non-demo record (`getDonatedVouchers` in `js/data.js`). They stay fixed as long as the records stay in `data/vouchers.json` (a test checks 29 and 102). They ignore search and the category filter, count up once when first visible, and show final values immediately with reduced motion.

## Tests

`node --test tests/` (Node 20.11 or newer, no dependencies): all 31 offers visible also after expiry, fixed donation totals, preserved inventory data, no stock labels or purchase elements, and the exact header, banner and link-preview texts. `python -m unittest discover -s tests` : the inventory tool.

## Voucher order

The cards are shown in a random order that is chosen once per page load (`js/shuffle.js`) and kept for the whole visit: search, category filters and the modal only take subsets of that same order, and "הכול" restores it. A business with several voucher types has its cards spread out among the others. Each voucher is one card whatever its `quantity`. `data/vouchers.json` is never reordered.

## Voucher search

The search field above the category filter (`js/search.js`) filters the vouchers as you type. It combines with the category filter (both must match), ignores case and extra spaces, and shows "לא נמצאו שוברים התואמים לחיפוש" when nothing matches. It searches `businessName`, `offer`, `offerDetails` and `description`, and it never affects the totals.

## Category filter

The filter above the voucher grid is generated in the browser from the `category` and `secondaryCategories` of the vouchers that are shown; no category names are hard-coded. "הכול" is always first and selected by default, and a voucher matches a category by its primary or secondary category. The filter is shown even when there is only one category, and hidden when there are none. Selecting the already active option does nothing. To add a category, just use it in a voucher in `data/vouchers.json`.

## Images

Original business images (Hebrew filenames) are kept locally and ignored by Git. The website uses the optimized, ASCII-named copies in `assets/images/` (named after the business ID, e.g. `b-001-logo.png`).

## Social sharing

`index.html` carries Open Graph and Twitter Card metadata that points to `https://good-deeds-salit.github.io/vouchers/` and to the 1200×630 preview image `assets/images/og-preview-2.jpg` (the fair version without its date line). If the site moves to another URL, update `og:url`, `og:image`, `twitter:image` and the canonical link. The page has no share button of its own.
