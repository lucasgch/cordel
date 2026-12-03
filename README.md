# Cordel

> **Vitrine autônoma e descentralizada de livros para o Fediverso** — inspirada na literatura de cordel brasileira, feita para circular histórias de mão em mão, sem depender de servidores centrais.

**Cordel** é um projeto open source **zero-build** (HTML5, CSS3 e JavaScript ES Modules puro, sem `node_modules`) pensado para que qualquer pessoa possa clonar sua própria estante, anunciar livros para **venda acessível, troca, doação ou empréstimo**, compartilhar no **Fediverso** (Mastodon, Pleroma, GoToSocial, Misskey, Pixelfed) e conectar-se a outras estantes independentes.

O modelo de dados (`data/catalog.json`, schema `solidarity-catalog-v1`) já nasce extensível e inspirado em **Valueflows / FEP-0837**, preparando o projeto para evoluir gradualmente de livros para redes mais amplas de **economia solidária**.

---

## Status do Desenvolvimento

- [x] **Fase 1 — Fundação, Vitrine e Páginas Individuais OpenGraph**
  - Design system editorial (tema claro/escuro e fonte `Inter` auto-hospedada).
  - Schema extensível `data/catalog.json` com modalidades solidárias (`venda`, `troca`, `doacao`, `emprestimo`).
  - Vitrine pública com busca em tempo real, filtros combináveis e ordenação.
  - Páginas estáticas individuais `livros/<slug>.html` com **OpenGraph**, **Twitter Cards**, **JSON-LD (`Book`/`Offer`)**, **Microformats2 (`h-entry`/`h-card`)** e modal de interesse/compartilhamento no Fediverso.
  - Feed **Atom 1.0** (`feed.xml`) compatível com leitores RSS e **Bridgy Fed**.
  - Gerador isomórfico compartilhado (`js/lib/static-templates.js`) + script CLI zero-deps (`scripts/sync-static.mjs`).
- [ ] **Fase 2 — Estúdio do Curador (`studio.html`)**: CRUD local-first em IndexedDB, busca por ISBN, compressão de capas em WebP e exportação estática completa (`.zip` + File System Access API).
- [ ] **Fase 3 — Gerador de Imagens (Posts 1:1, 4:5 e Stories 9:16)**: Canvas 2D nativo para livro único ou lista paginada, com Alt Text acessível e legenda pronta.
- [ ] **Fase 4 — Integração Fediverso avançada e Rede de Estantes (*Bookring*)**: leitura descentralizada dos `catalog.json` de lojas seguidas em `comunidade.html` e publicação direta opcional via API da instância.

---

## Como executar localmente

Como o projeto usa **ES Modules nativos** (`<script type="module">`), sirva a pasta por um servidor HTTP local (não requer `npm install`):

```bash
# Opção A: Python 3
python3 -m http.server 8000

# Opção B: Node.js
npx serve .
```

Acesse `http://localhost:8000` no navegador.

---

## Regenerando páginas estáticas e `feed.xml` (Fase 1)

Se você editar `data/catalog.json` manualmente antes da entrega do Estúdio visual (Fase 2), basta executar o utilitário sem dependências:

```bash
node scripts/sync-static.mjs
```

Ele regenera automaticamente todas as páginas `livros/<slug>.html` (com meta tags OpenGraph de cada livro para preview rico no Fediverso) e atualiza o `feed.xml`.

---

## Licença

Distribuído sob a licença [MIT](./LICENSE).
