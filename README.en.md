# Cordel

![GitHub License](https://img.shields.io/github/license/lucasgch/cordel)
![GitHub repo size](https://img.shields.io/github/repo-size/lucasgch/cordel)
![GitHub top language](https://img.shields.io/github/languages/top/lucasgch/cordel)
![Zero dependencies](https://img.shields.io/badge/dependencies-zero-2ea44f)
![Fediverse](https://img.shields.io/badge/Fediverse-ready-6364FF)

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
- Powered by **IndexedDB** (`js/lib/idb.js`) — drafts and cover images stay strictly in your browser until you publish, with **live draft preview on the Showcase** (`index.html?preview=rascunho`) and a smart banner alerting you to unpublished changes.
- Full book CRUD, **ISBN metadata lookup** via Open Library (`js/lib/isbn.js`), automatic client-side **WebP cover compression** (`js/lib/image-utils.js`), and store-level **default language (`pt-BR` / `en`) & currency (`BRL`, `USD`, `EUR`, `GBP`)**.
- **Complete Static Export & Publishing** (`js/lib/static-exporter.js`, `js/lib/github-publisher.js`, and zero-deps ZIP builder `js/lib/zip.js`): generates `data/catalog.json`, `feed.xml`, all `livros/<slug>.html` pages, and new WebP covers in one click:
  - **Linked local folder** (File System Access API): remembers your project root folder handle in IndexedDB, validates that it is the Cordel root, and automatically clears temporary drafts after writing.
  - **Direct GitHub publishing (remote repo):** pushes all updated files in a **single atomic commit** via the GitHub Git Data API straight from your browser using a Fine-grained PAT — triggering GitHub Pages automatically.
  - **Full `.zip` bundle** for every browser and mobile device.

### 3. Canvas 2D Post & Stories Artwork Generator (`studio.html` → *Posts & Stories*)
- **3 high-resolution formats:** Square Post **1:1 (`1080×1080`)**, Portrait Post **4:5 (`1080×1350`)**, and **Stories 9:16 (`1080×1920`)** with safe margins.
- **4 editorial themes:** *Editorial Light*, *Night*, *Cordel Paper*, and *High Contrast* — automatically matching the site's active theme (*Editorial Light* in light mode, *Night* in dark mode).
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
3. Under **Export & Publish**, save directly to your local folder (or unzip the `.zip` into the repo root) and push to **GitHub Pages** (`.github/workflows/pages.yml` automatically injects static `<link rel="me">`, `<link rel="canonical">`, and OpenGraph metadata from `data/catalog.json` into `index.html` at deploy time while keeping `index.html` neutral in Git for clean fork updates), **Codeberg Pages**, **Cloudflare Pages**, or **Neocities**.
4. *(Optional CLI sync)* If you prefer editing `data/catalog.json` in a text editor, run `node scripts/sync-static.mjs` (Node 22+, zero dependencies) to regenerate `livros/*.html` and `feed.xml`. When hosting outside GitHub Pages (Codeberg Pages, Neocities, or self-hosting), run `node scripts/sync-static.mjs --sync-root-meta` to also inject static `rel="me"` and OpenGraph tags into `index.html` for Fediverse verification without JavaScript.
5. *(Safe updates)* Whenever a new Cordel version is released, update the engine (including `SECURITY.md` and bilingual governance docs defined in `scripts/engine-manifest.json`) without touching your `data/catalog.json`, `capas/`, or custom `assets/hero.jpg` either in **1 click on GitHub** (**Actions → Atualizar motor do Cordel → Run workflow**) or locally via **`node scripts/update-cordel.mjs`** (supports `--ref` and `--dry-run`). Note: `tests/` and `.github/workflows/ci.yml` are intentionally kept out of `scripts/engine-manifest.json` because they belong to upstream engine development rather than downstream bookshelf forks.

---

## Open Data (JSON) & Solidarity Economy Horizon (`solidarity-catalog-v1`)

Every page footer includes an **Open data (JSON)** link pointing to `data/catalog.json`. In Cordel, this file is both your **single source of truth** and your shelf's static public API:

- **Data sovereignty & portability:** your entire catalog and profile live in a human- and machine-readable JSON file you can version in Git, back up, or move to any static host with zero vendor lock-in.
- **Serverless federation (Bookring):** friends and collectives paste your `data/catalog.json` URL into the **Community** tab to connect and search across shelves with no central server.
- **Extensible schema ([`docs/SCHEMA.md`](./docs/SCHEMA.md)):** `data/catalog.json` separates generic solidarity-offer fields (`kind`, `offerTypes`, `condition`, `price`, `currency`, `exchangeFor`, `status`) from type-specific metadata (`details`, safely preserving extra fields for non-book items), inspired conceptually by **Valueflows** and **FEP-0837 (Federated Marketplace)** so Cordel can gradually evolve from community bookshelves to broader solidarity-economy catalogs.

---

## Project Structure

```text
cordel/
├── index.html                   # Public showcase with search & solidarity filters
├── livro.html                   # Dynamic fallback book viewer (?slug=...)
├── comunidade.html              # Decentralized bookshelf network (Bookring)
├── studio.html                  # Curator Studio + Posts & Stories generator
├── feed.xml                     # Atom 1.0 feed (RSS & Bridgy Fed)
├── data/
│   ├── catalog.json             # Single source of truth (solidarity-catalog-v1)
│   └── demo-amiga.json          # Demo shelf for testing Bookring
├── livros/*.html                # Static per-book pages with OpenGraph/JSON-LD/Microformats2
├── capas/                       # Optimized cover images
├── assets/                      # SVG favicon, hero image, and self-hosted Inter fonts
├── css/                         # Modular design system (reset, tokens, layout, vitrine, livro, studio, comunidade)
├── js/
│   ├── lib/                     # sanitize, schema, i18n, utils, ui, cards, catalog-loader, idb, isbn, image-utils, zip, static-templates, static-exporter, github-publisher, fediverse, fediverse-modal, bookring
│   ├── canvas/                  # Canvas 2D engine (engine, templates-single, templates-list, copywriter, generator-ui, public-share-art)
│   ├── studio/                  # Modular Studio controllers (state, confirm-dialog, books-controller, profile-controller, publish-controller)
│   └── pages/                   # Page entrypoints (vitrine, livro, studio, comunidade)
├── scripts/
│   ├── sync-static.mjs          # Zero-deps CLI to regenerate livros/*.html & feed.xml
│   ├── update-cordel.mjs        # Safe engine updater (preserves data/ and capas/)
│   └── engine-manifest.json     # Single source of truth for engine vs. user files
├── tests/                       # Zero-deps native test suite (node --test)
├── docs/
│   └── SCHEMA.md                # Formal solidarity-catalog-v1 (v1.0) contract
├── SECURITY.md                  # Security policy & private disclosure channel
├── CONTRIBUTING.en.md           # Contributing guide (Portuguese: CONTRIBUTING.md)
├── CODE_OF_CONDUCT.en.md        # Code of Conduct (Portuguese: CODE_OF_CONDUCT.md)
└── .github/
    ├── workflows/               # pages.yml (deploy), update-cordel.yml (updater), ci.yml (node --test)
    ├── ISSUE_TEMPLATE/          # Bug report & feature/schema proposal forms
    └── PULL_REQUEST_TEMPLATE.md # PR review checklist
```

---

## Contributing

Contributions of code, translations, accessibility improvements, documentation, and bug reports are warmly welcome!

- Read our **[Contributing Guide](./CONTRIBUTING.en.md)** ([Português](./CONTRIBUTING.md)) for technical guardrails (*zero-build*, i18n, accessibility, `node --test`) and the GNU AGPLv3 Pull Request workflow.
- Review the **[Schema Contract (`docs/SCHEMA.md`)](./docs/SCHEMA.md)** before proposing changes to `data/catalog.json`.
- To report security vulnerabilities privately, see our **[Security Policy (`SECURITY.md`)](./SECURITY.md)**.
- By participating in this community, you agree to abide by our **[Code of Conduct](./CODE_OF_CONDUCT.en.md)** ([Português](./CODE_OF_CONDUCT.md)).

---

## License

The **Cordel** source code (HTML, CSS, JavaScript, and scripts) is free software licensed under the **[GNU Affero General Public License v3.0 (AGPLv3)](./LICENSE)** — Copyright (c) 2026 Lucas de Godoy Chicarelli and Cordel contributors.

- **Third-party assets:** the **Inter** typeface (`assets/fonts/`) is distributed separately under the **SIL Open Font License 1.1 (OFL-1.1)**.
- **Ownership and responsibility for published content:** the AGPLv3 license applies solely to Cordel's source code. Catalog data (`data/catalog.json`), curator notes, cover images, and any other content published on an individual shelf remain the property of the person or collective operating it, who bears sole responsibility for the content and usage rights of all materials published on their instance.
