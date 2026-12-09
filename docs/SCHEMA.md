# Contrato do Schema `solidarity-catalog-v1` (v1.0)

> Documentação formal do arquivo `data/catalog.json` do **Cordel** — fonte única de verdade da estante e API estática aberta da rede **Bookring**.
> *(English overview at the bottom of this document.)*

---

## 1. Visão geral

O arquivo `data/catalog.json` segue o vocabulário aberto **`solidarity-catalog-v1`** (versão **`1.0`**), implementado e normalizado por [`js/lib/schema.js`](../js/lib/schema.js).

Ele foi projetado com inspiração conceitual em **[Valueflows](https://valueflo.ws/)** e na **[FEP-0837 (Federated Marketplace)](https://codeberg.org/fediverse/fep/src/branch/main/fep/0837/fep-0837.md)** para:

- Garantir **soberania de dados** (arquivo JSON legível por humanos e máquinas, versionável em Git);
- Permitir **federação sem servidor (*Bookring*)**, bastando compartilhar a URL pública do `data/catalog.json`;
- Separar **campos genéricos de oferta solidária** (`kind`, `offerTypes`, `condition`, `price`, `exchangeFor`, `status`) dos **metadados específicos do tipo de item** (`details`), possibilitando evoluir gradualmente dos livros para outros bens e trocas de **economia solidária**.

---

## 2. Estrutura raiz do documento

```json
{
  "schemaVersion": "1.0",
  "vocabulary": "solidarity-catalog-v1",
  "store": { ... },
  "following": [ ... ],
  "items": [ ... ]
}
```

| Campo | Tipo | Obrigatório | Padrão na normalização | Descrição |
| ----- | ---- | ----------- | ---------------------- | --------- |
| `schemaVersion` | `string` | Recomendado | `"1.0"` | Versão semântica simplificada do contrato (`major.minor`). |
| `vocabulary` | `string` | Recomendado | `"solidarity-catalog-v1"` | Identificador do vocabulário para interoperabilidade federada. |
| `store` | `object` | Sim | Objeto padrão | Identidade, localização, contatos e preferências da estante. |
| `following` | `string[]` | Não | `[]` | Lista de URLs de catálogos `catalog.json` de outras estantes da rede Bookring. |
| `items` | `object[]` | Sim | `[]` | Lista de itens ofertados na estante. *(Alias legado `books` aceito na leitura.)* |

---

## 3. Objeto `store`

| Campo | Tipo | Obrigatório | Padrão | Regras de sanitização / validação |
| ----- | ---- | ----------- | ------ | --------------------------------- |
| `name` | `string` | Sim | `"Cordel — Estante Comunitária"` | `trim()`. |
| `tagline` | `string` | Não | Frase padrão do Cordel | `trim()`. |
| `curator` | `string` | Não | `"Curadoria Independente"` | `trim()`. |
| `location.city` | `string` | Não | `""` | Cidade da estante. |
| `location.region` | `string` | Não | `""` | Estado/província/região (ex.: `"SC"`). |
| `location.country` | `string` | Não | `"BR"` | Código de país (ISO 3166-1 alpha-2 recomendado). |
| `fediverse` | `string` | Não | `""` | Handle completo `@usuario@instancia.tld` (validado em `fediverse.js`). |
| `url` | `string` | Recomendado | `""` | URL pública da estante; aceita apenas `https://` (ou `http://localhost` / `127.0.0.1` / `[::1]` em desenvolvimento local), sem barra final. |
| `contacts.fediverse` | `string` | Não | `""` | URL HTTPS do perfil no Fediverso (`sanitizarUrlExterna`). |
| `contacts.email` | `string` | Não | `""` | E-mail válido sem caracteres de controle/injeção (`sanitizarEmail`). |
| `contacts.matrix` | `string` | Não | `""` | Identificador Matrix opcional (ex.: `@usuario:matrix.org`). |
| `theme` | `"claro" \| "escuro"` | Não | `"claro"` | Tema padrão da estante. |
| `language` | `"pt-BR" \| "en"` | Não | `"pt-BR"` | Idioma padrão; valores iniciados por `en` normalizam para `"en"`. |
| `currency` | `"BRL" \| "USD" \| "EUR" \| "GBP"` | Não | `"BRL"` | Moeda padrão para exibição e novos itens. |
| `showStudioNav` | `boolean` | Não | `true` | Quando `false`, oculta o link "Estúdio" na barra pública de navegação. |

---

## 4. Lista `following` (Rede Bookring)

Array de strings apontando para catálogos de estantes parceiras:

- **URLs remotas válidas:** apenas `https://...` (ou `http://localhost...` em ambiente local), sem credenciais embutidas (`user:pass@`). Se apontar para a raiz da estante (ex.: `https://ana.github.io/cordel`), o Bookring resolve automaticamente para `/data/catalog.json`.
- **Caminhos locais seguros:** apenas caminhos relativos dentro de `./data/` (ex.: `./data/demo-amiga.json`), bloqueando *path traversal* (`..`, `%2e%2e`, `\`).
- **Limites defensivos na ingestão remota (`js/lib/bookring.js` → `BOOKRING_LIMITES`):**
  - Tamanho máximo do catálogo remoto: **2 MiB**;
  - Máximo de itens por estante remota: **500**;
  - Máximo de entradas `following` por estante remota: **100**;
  - Máximo de estantes remotas carregadas simultaneamente: **50**;
  - Máximo de descobertas transitivas exibidas: **50**.

---

## 5. Objeto `item` (elementos de `items[]`)

| Campo | Tipo | Obrigatório | Padrão | Valores permitidos / regras |
| ----- | ---- | ----------- | ------ | --------------------------- |
| `id` | `string` | Sim | `"item-001"` (sequencial) | Identificador único do item dentro da estante. |
| `kind` | `string` | Sim | `"book"` | Tipo de item (ex.: `"book"`, e extensível para `"zine"`, `"craft"`, `"seed"`, `"tool"`). |
| `slug` | `string` | Sim | Derivado de `title` | Sanitizado via `gerarSlug`: apenas `[a-z0-9-]`, máx. 80 chars, sem `/` nem `..`. Em caso de colisão no catálogo, `normalizarCatalogo` garante unicidade determinística (`slug`, `slug-2`, `slug-3`, respeitando o teto de 80 chars). Usado em `livros/<slug>.html`. |
| `title` | `string` | Sim | `"Sem título"` | Título/nome do item. *(Alias legado `nome` aceito na leitura.)* |
| `category` | `string` | Não | `"outros"` | Categorias nativas: `ficcao`, `fantasia`, `terror`, `nao-ficcao`, `desenvolvimento`, `literatura`, `quadrinhos`, `poesia`, `tecnologia`, `outros`. |
| `tags` | `string[]` | Não | `[]` | Etiquetas livres para busca e Microformats2 (`p-category`). |
| `condition` | `string` | Não | `"seminovo"` | Enum: `"novo"`, `"seminovo"`, `"usado"`, `"desgastado"`. |
| `offerTypes` | `string[]` | Sim | `["venda"]` | Array não vazio combinando: `"venda"`, `"troca"`, `"doacao"`, `"emprestimo"`. |
| `price` | `number \| null` | Não | `null` | Número finito `>= 0` ou `null` (obrigatório apenas se quiser exibir valor em `"venda"`). |
| `currency` | `string` | Não | `"BRL"` | Código ISO 4217 (ex.: `"BRL"`, `"USD"`, `"EUR"`, `"GBP"`). |
| `exchangeFor` | `string` | Não | `""` | Preferências de troca exibidas quando `"troca"` está ativo. |
| `status` | `string` | Sim | `"disponivel"` | Enum: `"disponivel"`, `"reservado"`, `"indisponivel"`. |
| `image` | `string` | Não | `"./assets/hero.jpg"` | Caminho relativo seguro em `./capas/` ou `./assets/`, ou URL externa `https://` segura. |
| `alt` | `string` | Recomendado | `"Capa de <title>"` | Texto alternativo acessível para leitores de tela e OpenGraph (`og:image:alt`). |
| `description` | `string` | Não | `""` | Sinopse ou descrição do item. |
| `curatorNote` | `string` | Não | `""` | Nota pessoal da curadoria sobre o exemplar. |
| `featured` | `boolean` | Não | `false` | Destaca o item na ordenação padrão da Vitrine. |
| `createdAt` | `string` | Recomendado | ISO-8601 atual | Data/hora de criação em formato ISO-8601 (usada na ordenação e no `feed.xml`). |
| `details` | `object` | Não | `{ ... }` | Metadados específicos do `kind` (ver seção 6). |

---

## 6. Objeto `details` e evolução para Economia Solidária

### Campos padrão para `kind: "book"`
| Campo | Tipo | Padrão | Descrição |
| ----- | ---- | ------ | --------- |
| `author` | `string` | `"Autor não informado"` | Autoria da obra. *(Alias legado `item.author` aceito na leitura.)* |
| `isbn` | `string` | `""` | ISBN-10 ou ISBN-13 (apenas dígitos/X). |
| `publisher` | `string` | `""` | Editora. |
| `year` | `number \| null` | `null` | Ano de publicação. |
| `language` | `string` | `"pt-BR"` | Idioma da edição. |

### Preservação segura de campos desconhecidos em `details`
Para permitir que estantes e coletivos experimentem novos tipos de itens de economia solidária (`kind: "zine"`, `"vinyl"`, `"craft"`, `"seed"`, `"tool"`, etc.) sem perder dados ao abrir ou salvar o catálogo no Cordel, `normalizarItem()` em `js/lib/schema.js` **preserva campos extras em `details`** sob regras defensivas estritas:

- **Tipos permitidos:** valores primitivos JSON (`string`, `number` finito, `boolean`, `null`) ou arrays rasos de primitivos (máx. 32 elementos);
- **Proteção contra *prototype pollution*:** chaves `__proto__`, `constructor` e `prototype` são sempre descartadas;
- **Limites defensivos:** máximo de **32 campos extras** por item e chaves com até **64 caracteres**; valores não serializáveis ou objetos aninhados arbitrários são ignorados.

#### Exemplo de item estendido (Economia Solidária — Zine)
```json
{
  "id": "item-042",
  "kind": "zine",
  "slug": "zine-hortas-urbanas-n3",
  "title": "Zine Hortas Urbanas #3",
  "category": "outros",
  "tags": ["Agroecologia", "Zine", "Impressão Independente"],
  "condition": "novo",
  "offerTypes": ["troca", "doacao"],
  "price": null,
  "currency": "BRL",
  "exchangeFor": "Sementes crioulas, outros zines ou livros de botânica.",
  "status": "disponivel",
  "image": "./capas/item-042.webp",
  "alt": "Capa em risografia verde do Zine Hortas Urbanas edição 3",
  "description": "Publicação independente impressa em risografia sobre compostagem e hortas comunitárias.",
  "curatorNote": "Tiragem artesanal do coletivo local.",
  "featured": false,
  "createdAt": "2026-06-10T14:00:00Z",
  "details": {
    "author": "Coletivo Raiz",
    "isbn": "",
    "publisher": "Edição Independente",
    "year": 2026,
    "language": "pt-BR",
    "format": "A5",
    "pages": 24,
    "printTechnique": "risografia"
  }
}
```

---

## 7. Política de retrocompatibilidade e versionamento

1. **Mudanças aditivas na série `1.x`:** novos campos opcionais podem ser adicionados mantendo `schemaVersion: "1.0"` (ou `1.x`) desde que catálogos antigos continuem carregando sem erro e com padrões sensatos em `normalizarCatalogo()`.
2. **Retrocompatibilidade garantida:** aliases legados (`books` → `items`, `nome` → `title`, `item.author` → `details.author`) permanecem suportados durante toda a versão `1.x`.
3. **Sem quebras silenciosas:** valores inválidos (como URLs `javascript:`, caminhos com `..` ou enums desconhecidos) são normalizados para fallbacks seguros em vez de derrubar a renderização da Vitrine ou do Bookring.
4. **Mudanças incompatíveis (`2.0`):** exigem abertura prévia de Issue (usando o template *Proposta de melhoria ou mudança no schema*), consenso comunitário e estratégia documentada de migração.

---

## English Overview (`solidarity-catalog-v1`, v1.0)

`data/catalog.json` is both Cordel's single source of truth and its serverless federation API (**Bookring**). Inspired by **Valueflows** and **FEP-0837**, it separates generic solidarity-offer fields (`kind`, `offerTypes`: `venda`/`troca`/`doacao`/`emprestimo`, `condition`, `price`, `currency`, `exchangeFor`, `status`) from type-specific metadata in `details`.

- **Sanitization by default (`js/lib/schema.js`):** URLs accept `https://` (or local `http://localhost` / `127.0.0.1` / `[::1]`), relative paths are restricted to safe prefixes (`./capas/`, `./assets/`, `./data/`) with traversal protection, and emails block header/query injection.
- **Extensibility:** unknown primitive (or shallow primitive-array) fields in `details` are safely preserved (up to 32 keys, with `__proto__`/`constructor`/`prototype` blocked) so non-book solidarity items (`zine`, `craft`, `seed`, `tool`) round-trip without data loss.
- **Backward compatibility:** legacy fields (`books`, `nome`, `item.author`) remain supported across `1.x`; breaking changes require a prior proposal Issue and a major version bump (`2.0`).
