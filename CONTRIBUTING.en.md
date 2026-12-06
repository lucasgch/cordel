# Contributing Guide — Cordel

> [Português (Brasil)](./CONTRIBUTING.md) · **English**

Welcome! **Cordel** is free software licensed under the **[GNU AGPLv3](./LICENSE)**, originally created in the Front-End 1 course of the Systems Analysis and Development (ADS) program at IFSC (Brazil) to strengthen autonomous reading networks, the **Fediverse**, and the **solidarity economy**.

Every kind of contribution is welcome — you do not need to be a programmer to help!

> By participating in this project (Issues, Pull Requests, or discussions), you agree to follow our **[Code of Conduct](./CODE_OF_CONDUCT.en.md)**.

---

## Our Pace & Collaborative Culture

Cordel is maintained through **volunteer work** by real people balancing studies, jobs, and life outside the screen:

- **Speed is not a priority:** we do not operate under corporate urgency, quotas, or pressure for volume.
- **Community and human care come first:** we value technical quality, respectful dialogue, accessibility, and **collective agreement** over speed.
- **Human-paced responses:** maintainers will read, review, and reply **as time allows**, always with care and attention.

---

## Ways to Contribute

- **Code:** bug fixes, usability improvements in the Curator Studio, Showcase, Bookring, and Canvas 2D artwork generator.
- **Translations (i18n):** reviewing `pt-BR` and `en` copy, or adding new languages in `js/lib/i18n.js`.
- **Accessibility & UX:** keyboard navigation tests, screen-reader checks, color contrast, and clarity for non-technical curators.
- **Documentation:** improving READMEs, publishing tutorials (GitHub Pages, Codeberg Pages, Cloudflare Pages, Neocities), and schema docs (`docs/SCHEMA.md`).
- **Bug reports & ideas:** opening Issues using our templates to report bugs or propose improvements aligned with Cordel's mission.

---

## Technical Principles

Before implementing a change, make sure it follows Cordel's architecture:

1. **Zero-build & zero `node_modules`:** semantic HTML5, modular CSS3 (using design tokens from `css/tokens.css`), and native JavaScript ES Modules. We do not add heavy frameworks, bundlers, or external runtime/dev dependencies.
2. **Local-first & privacy-respecting:** no trackers, no external font CDNs, and no mandatory central backend server.
3. **Bilingual by default (`pt-BR` and `en`):** every new user-visible string must be added to both dictionaries in `js/lib/i18n.js` maintaining exact key and placeholder parity.
4. **Accessibility (a11y):** use semantic elements (native `<dialog>` instead of `window.alert`/`window.confirm`), ARIA attributes (`aria-live`, `aria-label`), visible focus rings, and support both **light** and **dark** themes.
5. **DOM & data security:** avoid `innerHTML` with user or remote catalog data — prefer `textContent`, `document.createElement`, and the sanitizers in `js/lib/sanitize.js` / `js/lib/schema.js`. For security vulnerabilities, follow **[SECURITY.md](./SECURITY.md)**.

---

## Contribution Licensing (GNU AGPLv3 & DCO)

Cordel follows open free-software governance — **no CLA** (*Contributor License Agreement*) is required:

- **Inbound = Outbound:** you retain copyright over your contributions, and by submitting a Pull Request you agree to license them under the project's **[GNU Affero General Public License v3.0 (AGPLv3)](./LICENSE)**.
- **Developer Certificate of Origin (DCO):** we encourage signing commits with `git commit -s` (`Signed-off-by: Your Name <your@email>`), certifying you have the right to contribute the work under the project license.
- **Third-party assets:** fonts, icons, or images added to the repository must have a compatible free license (e.g., OFL, CC0, CC-BY, MIT, or AGPLv3), with authorship and license documented in the PR and README.

---

## Local Setup & Pull Request Workflow

### 1. Prepare your environment
Fork the repository, clone it, and serve it over a local HTTP server (required for native ES Modules):

```bash
git clone https://github.com/YOUR-USER/cordel.git
cd cordel
python3 -m http.server 8000
```

Open `http://localhost:8000` (Showcase) and `http://localhost:8000/studio.html` (Curator Studio).

### 2. Create a descriptive branch
Use clear prefixes to keep history readable:
- `feat/...` — new feature
- `fix/...` — bug fix
- `test/...` — automated tests
- `docs/...` — documentation
- `i18n/...` — translations
- `perf/...` — performance improvement
- `style/...` or `refactor/...` — visual or code refactoring

```bash
git checkout -b fix/example-improvement
```

### 3. Run the zero-dependency test suite
Cordel includes a unit test suite in `tests/` using only Node.js built-ins (`node:test` + `node:assert/strict`), with zero `package.json` or `node_modules` (requires **Node.js 22+**):

```bash
node --test
```

The suite verifies translation parity (`i18n.js`), sanitization & schema compatibility (`schema.js`), Fediverse helpers (`fediverse.js`), Bookring ingestion limits (`bookring.js`), static HTML/JSON-LD/Atom generation (`static-templates.js`), PKZIP + CRC-32 integrity (`zip.js`), and utilities (`utils.js` / `catalog-loader.js`). Both `node --test` and syntax checks (`node --check`) run automatically in CI on every Pull Request.

### 4. Pre-PR checklist
- [ ] Respects the **zero-build / zero dependencies** architecture?
- [ ] Ran `node --test` locally and all tests pass?
- [ ] Added all new visible strings in both **`pt-BR` and `en`** in `js/lib/i18n.js`?
- [ ] Tested in both **light** and **dark** themes?
- [ ] Tested on **mobile** and **desktop** viewports?
- [ ] Checked keyboard navigation, focus states, and zero JavaScript console errors?
- [ ] Kept the PR focused on a single goal (avoiding unrelated edits to personal `data/catalog.json` / `capas/`)?

### 5. Open an Issue before large changes
For structural changes to the `solidarity-catalog-v1` schema (see [`docs/SCHEMA.md`](./docs/SCHEMA.md)), new integrations, or large redesigns, please open an Issue first so we can align on the approach together.

When reporting a bug, include whenever possible:
- Browser and operating system;
- Steps to reproduce;
- Expected vs. observed behavior (and screenshots if helpful).

---

Thank you for helping keep Cordel free, accessible, and decentralized!
