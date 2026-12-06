import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import {
  BOOKRING_LIMITES,
  carregarEstanteRemota,
  carregarRedeBookring,
  deduzirBaseUrlDeCatalogo,
  normalizarUrlCatalogo,
} from "../js/lib/bookring.js";

const fetchOriginal = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = fetchOriginal;
});

function criarRespostaJson(dados, { status = 200, headers = {} } = {}) {
  const texto = typeof dados === "string" ? dados : JSON.stringify(dados);
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(headers),
    async text() {
      return texto;
    },
  };
}

describe("bookring.js — normalização, bloqueio pré-fetch, limites defensivos e descoberta transitiva", () => {
  it("normalizarUrlCatalogo valida URLs remotas e caminhos relativos seguros em data/", () => {
    assert.equal(
      normalizarUrlCatalogo("https://ana.github.io/cordel"),
      "https://ana.github.io/cordel/data/catalog.json"
    );
    assert.equal(
      normalizarUrlCatalogo("https://ana.github.io/cordel/"),
      "https://ana.github.io/cordel/data/catalog.json"
    );
    assert.equal(
      normalizarUrlCatalogo("https://ana.github.io/cordel/data/outro.json"),
      "https://ana.github.io/cordel/data/outro.json"
    );
    assert.equal(normalizarUrlCatalogo("./data/demo-amiga.json"), "./data/demo-amiga.json");
    assert.equal(
      normalizarUrlCatalogo("http://localhost:8000/estante"),
      "http://localhost:8000/estante/data/catalog.json"
    );

    const invalidas = [
      "",
      "javascript:alert(1)",
      "data:application/json,{}",
      "http://inseguro.example.com/data/catalog.json",
      "https://user:pass@ana.github.io/data/catalog.json",
      "./js/lib/bookring.js",
      "./data/../etc/passwd",
      "../data/catalog.json",
    ];
    for (const url of invalidas) {
      assert.equal(normalizarUrlCatalogo(url), "", `Deve rejeitar URL inválida: ${url}`);
    }
  });

  it("deduzirBaseUrlDeCatalogo resolve a base segura a partir de store.url ou da URL do catálogo", () => {
    assert.equal(
      deduzirBaseUrlDeCatalogo("https://ana.github.io/cordel/data/catalog.json", ""),
      "https://ana.github.io/cordel/"
    );
    assert.equal(
      deduzirBaseUrlDeCatalogo(
        "https://ana.github.io/cordel/data/catalog.json",
        "https://sebo.ana.org/livros/"
      ),
      "https://sebo.ana.org/livros/"
    );
    assert.equal(
      deduzirBaseUrlDeCatalogo(
        "https://ana.github.io/cordel/data/catalog.json",
        "javascript:alert(1)"
      ),
      "https://ana.github.io/cordel/"
    );
  });

  it("carregarEstanteRemota bloqueia URLs inválidas ANTES de chamar fetch", async () => {
    let fetchChamado = 0;
    globalThis.fetch = async () => {
      fetchChamado += 1;
      throw new Error("fetch não deveria ser chamado para URL bloqueada");
    };

    for (const url of [
      "",
      "javascript:alert(1)",
      "http://evil.example/data/catalog.json",
      "./js/secret.js",
    ]) {
      const res = await carregarEstanteRemota(url);
      assert.equal(res.ok, false);
      assert.equal(res.erroKey, "bookring.erroUrlInvalida");
      assert.deepEqual(res.items, []);
    }
    assert.equal(fetchChamado, 0, "fetch jamais deve ser invocado para entradas bloqueadas");
  });

  it("carregarEstanteRemota resolve recursos remotos e aplica limites de itens, following e tamanho", async () => {
    const muitosItens = Array.from({ length: BOOKRING_LIMITES.maxItensPorEstante + 50 }, (_, i) => ({
      id: `item-${i + 1}`,
      slug: `livro-${i + 1}`,
      title: `Livro ${i + 1}`,
      image: "./capas/capa.jpg",
    }));
    const muitosFollowing = Array.from(
      { length: BOOKRING_LIMITES.maxFollowingPorEstante + 20 },
      (_, i) => `https://peer-${i}.example.org/cordel/data/catalog.json`
    );

    globalThis.fetch = async () =>
      criarRespostaJson({
        store: { name: "Estante Grande", url: "https://grande.example.org/cordel" },
        following: muitosFollowing,
        items: muitosItens,
      });

    const res = await carregarEstanteRemota("https://grande.example.org/cordel/data/catalog.json");
    assert.equal(res.ok, true);
    assert.equal(res.items.length, BOOKRING_LIMITES.maxItensPorEstante);
    assert.equal(res.following.length, BOOKRING_LIMITES.maxFollowingPorEstante);
    assert.equal(res.items[0].resolvedImage, "https://grande.example.org/cordel/capas/capa.jpg");
    assert.equal(res.items[0].remoteUrl, "https://grande.example.org/cordel/livros/livro-1.html");

    // Rejeita resposta acima do limite via Content-Length sem ler o corpo
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      headers: new Headers({ "content-length": String(BOOKRING_LIMITES.maxBytesCatalogo + 1) }),
      async text() {
        throw new Error("Não deve ler corpo quando Content-Length excede limite");
      },
    });
    const resHeaderGrande = await carregarEstanteRemota("https://grande.example.org/data/catalog.json");
    assert.equal(resHeaderGrande.ok, false);
    assert.equal(resHeaderGrande.erroKey, "bookring.erroTamanhoExcedido");

    // Rejeita resposta acima do limite pelo tamanho do corpo sem Content-Length
    globalThis.fetch = async () => criarRespostaJson("a".repeat(BOOKRING_LIMITES.maxBytesCatalogo + 1));
    const resCorpoGrande = await carregarEstanteRemota("https://grande.example.org/data/catalog.json");
    assert.equal(resCorpoGrande.ok, false);
    assert.equal(resCorpoGrande.erroKey, "bookring.erroTamanhoExcedido");
  });

  it("carregarRedeBookring realiza descoberta transitiva segura, deduplicada e limitada", async () => {
    let totalFetches = 0;
    globalThis.fetch = async (url) => {
      totalFetches += 1;
      const idx = totalFetches;
      return criarRespostaJson({
        store: { name: `Estante Peer ${idx}`, url: String(url).replace(/\/data\/catalog\.json$/, "") },
        following: [
          "https://ja-seguida.example.org/cordel",
          "https://minha-estante.example.org/cordel/data/catalog.json",
          "./data/demo-amiga.json",
          "javascript:alert(1)",
          "http://insegura.example.org/data/catalog.json",
          ...Array.from({ length: 20 }, (_, j) => `https://nova-${idx}-${j}.example.org/cordel`),
        ],
        items: [{ id: `p-${idx}`, slug: `livro-${idx}`, title: `Livro ${idx}` }],
      });
    };

    const catalogoLocal = {
      store: { name: "Minha Estante", url: "https://minha-estante.example.org/cordel" },
      following: [
        "https://ja-seguida.example.org/cordel/data/catalog.json",
        ...Array.from({ length: BOOKRING_LIMITES.maxEstantesRemotas + 10 }, (_, i) =>
          `https://contato-${i}.example.org/cordel/data/catalog.json`
        ),
      ],
      items: [{ id: "local-1", slug: "meu-livro", title: "Meu Livro" }],
    };

    const rede = await carregarRedeBookring({
      catalogoLocal,
      incluirPropria: true,
      urlsExtras: ["https://ja-seguida.example.org/cordel"],
    });

    assert.equal(totalFetches, BOOKRING_LIMITES.maxEstantesRemotas);
    assert.equal(rede.estantes.length, 1 + BOOKRING_LIMITES.maxEstantesRemotas);
    assert.equal(rede.descobertas.length, BOOKRING_LIMITES.maxDescobertas);

    for (const desc of rede.descobertas) {
      assert.match(desc.url, /^https:\/\/.+\/data\/catalog\.json$/);
      assert.ok(!desc.url.includes("ja-seguida.example.org"), "Não deve recomendar estante já seguida");
      assert.ok(!desc.url.includes("minha-estante.example.org"), "Não deve recomendar a própria estante");
    }
  });
});
