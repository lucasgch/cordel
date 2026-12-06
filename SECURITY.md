# Política de Segurança / Security Policy — Cordel

> **Português (Brasil)** · [English](#security-policy-english)

O **Cordel** é uma aplicação web estática (*local-first*, *zero-build*) que interage com recursos sensíveis no navegador — como publicação direta via GitHub API, publicação opcional no Fediverso e agregação federada de catálogos externos (*Bookring*). Levamos segurança e privacidade a sério e agradecemos qualquer relato responsável.

---

## Versões suportadas

Como o Cordel é distribuído como site estático versionado diretamente no repositório principal, correções de segurança são aplicadas continuamente na branch `main` (motor `1.x`):

| Versão / Referência | Suporte a correções de segurança |
| ------------------- | -------------------------------- |
| `main` (motor atual `1.x`) | Sim |
| Forks desatualizados | Atualize usando `node scripts/update-cordel.mjs` ou a Action `Atualizar motor do Cordel` |

---

## Como reportar uma vulnerabilidade

**Por favor, não abra uma Issue pública** para relatar vulnerabilidades de segurança que ainda não tenham correção publicada.

1. **Canal preferencial (privado):** use o **[GitHub Security Advisories](https://github.com/lucasgch/cordel/security/advisories/new)** do repositório `lucasgch/cordel`. Esse canal cria um relatório privado visível apenas para você e para a manutenção do projeto.
2. **Canal alternativo (e-mail):** caso não consiga usar o GitHub Security Advisories, entre em contato de forma privada por e-mail com a manutenção do repositório (endereço público de contato listado no perfil do mantenedor ou em `data/catalog.json` da instância oficial).

> [!WARNING]
> **Aviso sobre o Fediverso:** mensagens diretas (*DMs* / menções privadas) no Mastodon, Pleroma e demais softwares ActivityPub **não possuem criptografia ponta a ponta (E2EE)**. Elas podem ser lidas por administradores de instância ou expostas acidentalmente em respostas. **Nunca envie tokens, provas de conceito sensíveis ou detalhes de vulnerabilidades via DM do Fediverso.**

### O que incluir no relatório
- Descrição clara do problema e do impacto potencial;
- Arquivo(s) ou fluxo(s) afetados (ex.: Vitrine, Estúdio, Bookring, templates estáticos, workflows);
- Passos mínimos para reproduzir (ou payload de teste seguro);
- Sugestão de mitigação, se tiver.

### Tempo de resposta
O Cordel é mantido de forma voluntária (veja o [`CONTRIBUTING.md`](./CONTRIBUTING.md)). Embora não exista um SLA corporativo, relatos de segurança têm prioridade sobre novas funcionalidades: buscaremos confirmar o recebimento em até **7 dias** e coordenar uma correção responsável antes da divulgação pública.

---

## Escopo de segurança do Cordel

### Dentro do escopo
- **XSS e injeção de markup:** escape e sanitização em DOM, páginas estáticas (`livros/*.html`), JSON-LD, feed Atom (`feed.xml`), cards federados do Bookring e formulários do Estúdio;
- **Sanitização de URLs, caminhos e identificadores:** bloqueio de `javascript:`, `data:`, credenciais embutidas, *path traversal* (`..`, `%2e%2e`, separadores inválidos) em `js/lib/sanitize.js`, `js/lib/schema.js`, `js/lib/fediverse.js`, `js/lib/bookring.js`, `js/lib/static-exporter.js` e `scripts/update-cordel.mjs`;
- **Integridade de workflows e cadeia de suprimentos:** `.github/workflows/*.yml`, fixação de Actions por commit SHA, validação de entradas e privilégio mínimo (`permissions`);
- **Exposição indevida de credenciais no cliente:** manuseio de *Fine-grained PAT* do GitHub e tokens de API do Fediverso (`sessionStorage` vs `localStorage` opcional com aviso de escopo em domínios compartilhados `*.github.io`);
- **Resiliência contra payloads maliciosos (DoS no cliente):** limites defensivos na ingestão de estantes remotas do Bookring (`BOOKRING_LIMITES`) e prevenção contra *prototype pollution*.

### Fora do escopo (modelo de ameaças)
- Infraestrutura de terceiros (GitHub Pages, Codeberg Pages, servidores Open Library ou instâncias externas do Fediverso);
- Conteúdo, imagens ou links inseridos por curadores independentes em seus próprios forks/instâncias (`data/catalog.json` e `capas/`);
- Comprometimento local do dispositivo/navegador do próprio usuário ou extensões maliciosas instaladas no navegador.

### Boas práticas recomendadas para quem hospeda uma estante
- Ao usar a publicação direta no GitHub, crie um **Fine-grained PAT** restrito a **apenas 1 repositório** (o da sua estante), com permissão somente de `Contents: Read and write` e validade curta;
- Em hospedagens compartilhadas sob o mesmo domínio (como `usuario.github.io`), evite marcar "Lembrar token neste navegador" se houver outros projetos hospedados no mesmo subdomínio;
- Ao usar publicação direta via API do Fediverso, conceda apenas os escopos mínimos (`write:media` e `write:statuses`) e revogue o token se não precisar mais dele;
- **Cabeçalhos HTTP opcionais (proxy/CDN ou servidor próprio):** o GitHub Pages não permite definir cabeçalhos HTTP customizados e a diretiva `frame-ancestors` da CSP é ignorada em `<meta>`. Se hospedar o Cordel em Cloudflare Pages, Netlify, Vercel, Nginx ou Caddy, recomenda-se adicionar:
  - `Content-Security-Policy: frame-ancestors 'none'` (proteção anti-clickjacking complementar às `<meta>` de cada página);
  - `X-Content-Type-Options: nosniff`;
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`.

---

## Security Policy (English)

**Cordel** is a zero-build, local-first static web application for autonomous bookshelves on the Fediverse. We welcome responsible security disclosures.

### Reporting a Vulnerability
**Please do not open a public GitHub Issue** for undisclosed security vulnerabilities.

1. **Preferred private channel:** report directly via **[GitHub Security Advisories](https://github.com/lucasgch/cordel/security/advisories/new)** on `lucasgch/cordel`.
2. **Alternative channel:** if you cannot use Security Advisories, reach out privately via the maintainer's email listed in the repository profile.

> [!WARNING]
> **Fediverse DM notice:** Direct messages on Mastodon, Pleroma, and ActivityPub servers are **not end-to-end encrypted (E2EE)**. Do not send exploit details, tokens, or sensitive security reports over Fediverse DMs.

### Scope & Response
- **Supported version:** latest `main` (`1.x` engine). Downstream forks should update via `node scripts/update-cordel.mjs` or the *Update Cordel engine* GitHub Action.
- **In scope:** XSS / HTML / JSON-LD / Atom XML injection, URL/path sanitization and path traversal (`sanitize.js`, `schema.js`, `bookring.js`, `static-exporter.js`, `update-cordel.mjs`), client-side credential handling (GitHub PAT / Fediverse API tokens), Bookring remote ingestion limits, prototype pollution, and GitHub Actions workflow hardening.
- **Out of scope:** third-party hosting or Fediverse instance infrastructure, user-published content in independent forks, and local browser/extension compromise.
- **Response cadence:** Cordel is volunteer-maintained with no corporate SLA, but security reports are prioritized — we aim to acknowledge reports within **7 days** and coordinate a fix before public disclosure.
- **Optional HTTP hardening headers (self-hosting / CDN):** GitHub Pages does not support custom HTTP response headers, and `frame-ancestors` is ignored inside `<meta>` CSP tags. When deploying behind Cloudflare Pages, Netlify, Vercel, Nginx, or Caddy, we recommend sending `Content-Security-Policy: frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, and `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
