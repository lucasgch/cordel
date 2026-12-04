# Cordel

> [Português (Brasil)](./README.md) · **English**

> **An autonomous, decentralized bookshop & bookshelf for the Fediverse** — inspired by Brazilian *literatura de cordel* (independent chapbooks hung on strings to circulate from hand to hand), built so anyone can list, swap, gift, or sell books without relying on central servers or proprietary platforms.

**Cordel** is a **zero-build** open-source project (semantic HTML5, modular CSS3, and native ES Modules — zero `node_modules` and no mandatory build step). Clone the repository, manage your books locally in the browser, generate high-res social posts & stories with **accessible Alt Text**, export a complete static bundle, and connect your shelf to friends and collectives across the **Fediverse** (Mastodon, Pleroma, Akkoma, GoToSocial, Misskey, Pixelfed).

> [!NOTE]
> **Project origin:** This project grew out of hands-on coursework for the **Front-End 1** class in the **Systems Analysis and Development (ADS)** program at **IFSC (Federal Institute of Santa Catarina, Brazil)**, evolving from the original repository [`lucasgch/lucas_frontend1_26.2`](https://github.com/lucasgch/lucas_frontend1_26.2) (originally conceived as a fork).

---

## Key Features

### 1. Public Showcase & Individual OpenGraph Pages (`index.html`, `livros/*.html`)
- Instant search and combinable filters by **category**, **solidarity offer type** (`For Sale`, `Swap`, `Free / Gift`, `Loan`), **condition**, and **availability**.
- Bilingual interface (**Portuguese BR** & **English**) with instant `PT / EN` switcher, light/dark themes, self-hosted `Inter` typography (zero external font requests), and accessible `<dialog>` modals.
- Every book gets its own static page `livros/<slug>.html` with **OpenGraph**, **Twitter Cards**, **JSON-LD (`Book` + `Offer`)**, **Microformats2 (`h-entry` / `h-card`)**, and an **"I'm interested (Fediverse)"** button — ensuring rich link cards with book cover and offer info when shared on Mastodon or Pleroma.
- **Atom 1.0** feed (`feed.xml`) ready for RSS readers and **Bridgy Fed**.

### 2. Local-First Curator Studio (`studio.html`)
- Powered by **IndexedDB** (`js/lib/idb.js`) — drafts and cover images stay strictly in your browser until you export.
- Full book CRUD, **ISBN metadata lookup** via Open Library (`js/lib/isbn.js`), automatic client-side **WebP cover compression** (`js/lib/image-utils.js`), and store-level **default language (`pt-BR` / `en`) & currency (`BRL`, `USD`, `EUR`, `GBP`)**.
- **Complete Static Export** (`js/lib/static-exporter.js` + zero-deps ZIP builder `js/lib/zip.js`): exports `data/catalog.json`, `feed.xml`, all `livros/<slug>.html` pages, and new WebP covers directly into your local folder (File System Access API) or as a ready-to-unzip `.zip` archive.

### 3. Canvas 2D Post & Stories Artwork Generator (`studio.html` → *Posts & Stories*)
- **3 high-resolution formats:** Square Post **1:1 (`1080×1080`)**, Portrait Post **4:5 (`1080×1350`)**, and **Stories 9:16 (`1080×1920`)** with safe margins.
- **4 editorial themes:** *Editorial Light*, *Night*, *Cordel Paper*, and *High Contrast*.
- **Single book** or **multi-slide paginated book lists** (download individual PNGs or all slides in a single `.zip` including `alt-texts.txt` and `legenda-fediverso.txt`).
- Automatic **accessible Alt Text** and **Fediverse caption** generation in **English** or **Portuguese**, plus **optional direct publishing** via the Mastodon / Pleroma / GoToSocial REST API straight from the browser (no intermediary server).

### 4. Decentralized Bookshelf Network — *Bookring* (`comunidade.html`)
- Connect independent Cordel shelves **with zero central database**: each store exposes `data/catalog.json` and a `following` array of peer URLs.
- Search across all connected shelves by title, author, **shelf**, **city/region**, **offer type**, and **category**, with direct Fediverse contact to each remote curator.
- **Transitive discovery (*webring*):** surfaces shelves recommended by your contacts so regional networks grow organically.

---

## Launch your own shelf in 5 minutes

```bash
git clone https://github.com/lucasgch/cordel.git my-bookshelf
cd my-bookshelf
python3 -m http.server 8000
```

1. Open `http://localhost:8000/studio.html` and click **`PT`** in the top navigation bar to switch to **`EN`** (or set **Default store language → English** and **Default currency → USD/EUR/GBP** under **Profile & Fediverse**).
2. Add your books (using ISBN lookup + drag-and-drop cover photos), customize your Fediverse handle (`@you@instance.tld`), and generate Posts/Stories artwork.
3. Under **Export & Publish**, save directly to your local folder (or unzip the `.zip` into the repo root) and push to **GitHub Pages** (`.github/workflows/pages.yml` included), **Codeberg Pages**, **Cloudflare Pages**, or **Neocities**.
4. *(Optional CLI sync)* If you prefer editing `data/catalog.json` in a text editor, run `node scripts/sync-static.mjs` (zero dependencies) to regenerate `livros/*.html` and `feed.xml`.

---

## Solidarity Economy Horizon (`solidarity-catalog-v1`)

`data/catalog.json` separates generic solidarity-offer fields (`kind`, `offerTypes`, `condition`, `price`, `currency`, `exchangeFor`, `status`) from book-specific metadata (`details`), inspired conceptually by **Valueflows** and **FEP-0837 (Federated Marketplace)** so Cordel can gradually evolve from community bookshelves to broader solidarity-economy catalogs.

---

## License

Licensed under the [MIT License](./LICENSE).
