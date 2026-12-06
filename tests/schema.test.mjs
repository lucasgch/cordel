import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  SCHEMA_LIMITES,
  SCHEMA_VERSION,
  VOCABULARY,
  catalogosIguais,
  formatarLocalizacao,
  gerarSlug,
  normalizarCatalogo,
  normalizarItem,
  sanitizarCaminhoRelativoSeguro,
  sanitizarEmail,
  sanitizarUrlExterna,
} from "../js/lib/schema.js";

describe("schema.js — sanitização e segurança anti-XSS / anti-path-traversal", () => {
  it("sanitizarUrlExterna aceita HTTPS válido e bloqueia protocolos perigosos e credenciais", () => {
    assert.equal(
      sanitizarUrlExterna("https://sebo.example.org/cordel/"),
      "https://sebo.example.org/cordel/"
    );
    assert.equal(sanitizarUrlExterna("  https://mastodon.social/@curador  "), "https://mastodon.social/@curador");

    const bloqueadas = [
      "",
      null,
      undefined,
      "javascript:alert(1)",
      "JAVASCRIPT:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "file:///etc/passwd",
      "ftp://example.org/catalog.json",
      "http://example.org/inseguro",
      "https://user:pass@example.org/",
      "https://example.org/\nHeader: injected",
      "nao-eh-uma-url",
    ];
    for (const url of bloqueadas) {
      assert.equal(sanitizarUrlExterna(url), "", `Deve bloquear URL insegura: ${String(url)}`);
    }
  });

  it("sanitizarUrlExterna permite HTTP apenas para hosts locais quando permitirHttpLocal=true", () => {
    assert.equal(sanitizarUrlExterna("http://localhost:8000/"), "");
    assert.equal(
      sanitizarUrlExterna("http://localhost:8000/", { permitirHttpLocal: true }),
      "http://localhost:8000/"
    );
    assert.equal(
      sanitizarUrlExterna("http://127.0.0.1:4173/data/catalog.json", { permitirHttpLocal: true }),
      "http://127.0.0.1:4173/data/catalog.json"
    );
    assert.equal(
      sanitizarUrlExterna("http://[::1]:8080/", { permitirHttpLocal: true }),
      "http://[::1]:8080/"
    );
    assert.equal(
      sanitizarUrlExterna("http://evil.example.com/", { permitirHttpLocal: true }),
      ""
    );
  });

  it("sanitizarCaminhoRelativoSeguro aceita prefixos permitidos e bloqueia path traversal", () => {
    assert.equal(sanitizarCaminhoRelativoSeguro("./capas/produto-01.jpg"), "./capas/produto-01.jpg");
    assert.equal(sanitizarCaminhoRelativoSeguro("capas/novo.webp"), "./capas/novo.webp");
    assert.equal(sanitizarCaminhoRelativoSeguro("./assets/hero.jpg"), "./assets/hero.jpg");
    assert.equal(
      sanitizarCaminhoRelativoSeguro("./data/demo-amiga.json", ["data/"]),
      "./data/demo-amiga.json"
    );

    const bloqueados = [
      "",
      null,
      "/etc/passwd",
      "//evil.com/capas/a.jpg",
      "./capas/",
      "./capas/../data/catalog.json",
      "./capas/../../etc/passwd",
      "./capas/%2e%2e/secret.json",
      "./capas/%252e%252e/secret.json",
      "./capas/a%2fb.jpg",
      "./capas/a\\b.jpg",
      "./capas/foto.jpg?x=1",
      "./capas/foto.jpg#hash",
      './capas/foto"onerror=1.jpg',
      "./capas/<script>.jpg",
      "./capas/malicioso.svg",
      "./capas/pagina.html",
      "./capas/script.js",
      "./capas/sub/pasta/capa.webp",
      "./capas/%3cscript%3e.jpg",
      "./js/pages/vitrine.js",
      "javascript:alert(1)",
    ];
    for (const caminho of bloqueados) {
      assert.equal(
        sanitizarCaminhoRelativoSeguro(caminho),
        "",
        `Deve bloquear caminho inseguro: ${String(caminho)}`
      );
    }
  });

  it("sanitizarEmail valida formato e bloqueia injeção de cabeçalhos/query/HTML", () => {
    assert.equal(sanitizarEmail("curadoria@sebo.org"), "curadoria@sebo.org");
    assert.equal(sanitizarEmail("  ana.silva+livros@sub.dominio.com.br  "), "ana.silva+livros@sub.dominio.com.br");

    const invalidos = [
      "",
      "sem-arroba",
      "user@localhost",
      "curador@sebo.org?subject=xss",
      "curador@sebo.org&cc=evil@example.com",
      "curador@sebo.org\r\nBcc: evil@example.com",
      "<script>@sebo.org",
      "com espaco@sebo.org",
      `${"a".repeat(250)}@b.com`,
    ];
    for (const email of invalidos) {
      assert.equal(sanitizarEmail(email), "", `Deve rejeitar e-mail inválido: ${String(email)}`);
    }
  });

  it("gerarSlug normaliza acentos, bloqueia traversal e aplica fallback seguro", () => {
    assert.equal(gerarSlug("As Cidades Invisíveis"), "as-cidades-invisiveis");
    assert.equal(gerarSlug("../../etc/passwd"), "etc-passwd");
    assert.equal(gerarSlug("   !!!   "), "item");
    assert.equal(gerarSlug("a".repeat(120)).length, 80);
  });
});

describe("schema.js — normalizarCatalogo e retrocompatibilidade solidarity-catalog-v1", () => {
  it("normaliza catálogo legado (books, nome, author) mantendo vocabulário solidarity-catalog-v1", () => {
    const legado = {
      store: {
        name: "  Sebo Comunitário  ",
        url: "https://sebo.example.org/estante///",
        contacts: {
          fediverse: "javascript:alert(1)",
          email: "contato@sebo.example.org",
        },
        theme: "escuro",
        language: "en-US",
        currency: "eur",
        showStudioNav: false,
      },
      following: [
        "https://amiga.example.org/cordel/data/catalog.json",
        "./data/demo-amiga.json",
        "javascript:alert(1)",
        "./js/lib/schema.js",
      ],
      books: [
        {
          nome: "O Desvio",
          author: "Gerbrand Bakker",
          offerTypes: ["troca", "invalida"],
          price: "42.5",
          condition: "invalida",
          status: "indisponivel",
          image: "javascript:alert(1)",
        },
      ],
    };

    const cat = normalizarCatalogo(legado);
    assert.equal(cat.schemaVersion, SCHEMA_VERSION);
    assert.equal(cat.vocabulary, VOCABULARY);
    assert.equal(cat.store.name, "Sebo Comunitário");
    assert.equal(cat.store.url, "https://sebo.example.org/estante");
    assert.equal(cat.store.contacts.fediverse, "");
    assert.equal(cat.store.contacts.email, "contato@sebo.example.org");
    assert.equal(cat.store.theme, "escuro");
    assert.equal(cat.store.language, "en");
    assert.equal(cat.store.currency, "EUR");
    assert.equal(cat.store.showStudioNav, false);

    assert.deepEqual(cat.following, [
      "https://amiga.example.org/cordel/data/catalog.json",
      "./data/demo-amiga.json",
    ]);

    assert.equal(cat.items.length, 1);
    const [item] = cat.items;
    assert.equal(item.id, "item-001");
    assert.equal(item.slug, "o-desvio");
    assert.equal(item.title, "O Desvio");
    assert.equal(item.details.author, "Gerbrand Bakker");
    assert.deepEqual(item.offerTypes, ["troca"]);
    assert.equal(item.price, 42.5);
    assert.equal(item.condition, "seminovo");
    assert.equal(item.status, "indisponivel");
    assert.equal(item.image, "./assets/hero.jpg");
  });

  it("rejeita preço negativo ou não numérico e compara catálogos com catalogosIguais", () => {
    const itemNeg = normalizarItem({ title: "Teste", price: -10, createdAt: "2026-01-01T00:00:00.000Z" });
    assert.equal(itemNeg.price, null);

    const a = normalizarCatalogo({
      store: { name: "Sebo", url: "https://sebo.example.org/" },
      items: [{ id: "1", title: "Drácula", createdAt: "2026-01-01T00:00:00.000Z" }],
    });
    const b = {
      store: { name: "  Sebo  ", url: "https://sebo.example.org" },
      items: [{ id: "1", title: "Drácula", createdAt: "2026-01-01T00:00:00.000Z" }],
    };
    assert.equal(catalogosIguais(a, b), true);
    assert.equal(catalogosIguais(a, null), false);
    assert.equal(formatarLocalizacao({ city: "Florianópolis", region: "SC" }), "Florianópolis, SC");
  });

  it("preserva campos extras seguros em details para economia solidária e bloqueia prototype pollution", () => {
    const detalhesComExtras = JSON.parse(
      '{"author":"Coletivo Raiz","format":" A5 ","pages":24,"handcrafted":true,"materials":[" papel ",100,{"invalido":1}],"nested":{"drop":true},"__proto__":{"polluted":true},"constructor":"bad","prototype":"bad"}'
    );
    const muitosCampos = Object.fromEntries(
      Array.from({ length: 40 }, (_, i) => [`campo_${i}`, `valor_${i}`])
    );

    const itemZine = normalizarItem({
      kind: "zine",
      title: "Zine Comunitário",
      details: { ...detalhesComExtras, badNum: Number.NaN, fn: () => {} },
    });

    assert.equal(itemZine.kind, "zine");
    assert.equal(itemZine.details.author, "Coletivo Raiz");
    assert.equal(itemZine.details.format, "A5");
    assert.equal(itemZine.details.pages, 24);
    assert.equal(itemZine.details.handcrafted, true);
    assert.deepEqual(itemZine.details.materials, ["papel", 100]);
    assert.equal(Object.hasOwn(itemZine.details, "nested"), false);
    assert.equal(Object.hasOwn(itemZine.details, "badNum"), false);
    assert.equal(Object.hasOwn(itemZine.details, "fn"), false);
    assert.equal(Object.hasOwn(itemZine.details, "__proto__"), false);
    assert.equal(Object.hasOwn(itemZine.details, "constructor"), false);
    assert.equal(Object.hasOwn(itemZine.details, "prototype"), false);
    assert.equal(({}).polluted, undefined);

    const itemLimitado = normalizarItem({ title: "Muitos extras", details: muitosCampos });
    const chavesExtras = Object.keys(itemLimitado.details).filter(
      (k) => !["author", "isbn", "publisher", "year", "language"].includes(k)
    );
    assert.equal(chavesExtras.length, 32);
  });

  it("trunca campos textuais excessivamente longos de store, item e details conforme SCHEMA_LIMITES", () => {
    const gigante = "x".repeat(5000);
    const cat = normalizarCatalogo({
      schemaVersion: gigante,
      vocabulary: gigante,
      store: {
        name: gigante,
        tagline: gigante,
        curator: gigante,
        location: { city: gigante, region: gigante, country: gigante },
        fediverse: gigante,
        contacts: { matrix: gigante },
      },
      items: [
        {
          kind: gigante,
          title: gigante,
          category: gigante,
          exchangeFor: gigante,
          alt: gigante,
          description: gigante,
          curatorNote: gigante,
          details: {
            author: gigante,
            isbn: gigante,
            publisher: gigante,
            language: gigante,
          },
        },
      ],
    });

    assert.equal(cat.schemaVersion.length, SCHEMA_LIMITES.maxSchemaVersion);
    assert.equal(cat.vocabulary.length, SCHEMA_LIMITES.maxVocabulary);
    assert.equal(cat.store.name.length, SCHEMA_LIMITES.maxNomeLoja);
    assert.equal(cat.store.tagline.length, SCHEMA_LIMITES.maxTagline);
    assert.equal(cat.store.curator.length, SCHEMA_LIMITES.maxCurador);
    assert.equal(cat.store.location.city.length, SCHEMA_LIMITES.maxCidade);
    assert.equal(cat.store.location.region.length, SCHEMA_LIMITES.maxRegiao);
    assert.equal(cat.store.location.country.length, SCHEMA_LIMITES.maxPais);
    assert.equal(cat.store.fediverse.length, SCHEMA_LIMITES.maxFediverse);
    assert.equal(cat.store.contacts.matrix.length, SCHEMA_LIMITES.maxMatrix);

    const [item] = cat.items;
    assert.equal(item.kind.length, SCHEMA_LIMITES.maxKind);
    assert.equal(item.title.length, SCHEMA_LIMITES.maxTitulo);
    assert.equal(item.category.length, SCHEMA_LIMITES.maxCategoria);
    assert.equal(item.exchangeFor.length, SCHEMA_LIMITES.maxTroca);
    assert.equal(item.alt.length, SCHEMA_LIMITES.maxAlt);
    assert.equal(item.description.length, SCHEMA_LIMITES.maxDescricao);
    assert.equal(item.curatorNote.length, SCHEMA_LIMITES.maxNotaCuradoria);
    assert.equal(item.details.author.length, SCHEMA_LIMITES.maxAutor);
    assert.equal(item.details.isbn.length, SCHEMA_LIMITES.maxIsbn);
    assert.equal(item.details.publisher.length, SCHEMA_LIMITES.maxEditora);
    assert.equal(item.details.language.length, SCHEMA_LIMITES.maxIdioma);
  });
});
