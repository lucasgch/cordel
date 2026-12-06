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

  it("aborta streaming sem Content-Length acima de 2 MiB, envia credentials omit e bloqueia downgrade HTTPS -> http://localhost", async () => {
    let opcoesRecebidas = null;
    let chunksLidos = 0;
    const chunkGrande = new Uint8Array(512 * 1024).fill(97); // 512 KiB

    globalThis.fetch = async (_url, init) => {
      opcoesRecebidas = init;
      return {
        ok: true,
        status: 200,
        headers: new Headers(),
        body: new ReadableStream({
          pull(controller) {
            chunksLidos += 1;
            if (chunksLidos <= 10) {
              controller.enqueue(chunkGrande);
            } else {
              controller.close();
            }
          },
        }),
      };
    };

    const resStream = await carregarEstanteRemota("https://chunked.example.org/data/catalog.json");
    assert.equal(resStream.ok, false);
    assert.equal(resStream.erroKey, "bookring.erroTamanhoExcedido");
    assert.equal(opcoesRecebidas?.credentials, "omit");
    assert.equal(opcoesRecebidas?.referrerPolicy, "no-referrer");
    assert.ok(chunksLidos <= 6, `Stream deveria abortar cedo após exceder 2 MiB (lidos: ${chunksLidos})`);

    // Peer HTTPS não pode redirecionar base/imagem/descobertas para http://localhost nem injetar query/hash em store.url
    assert.equal(
      deduzirBaseUrlDeCatalogo(
        "https://peer.example.org/cordel/data/catalog.json",
        "http://127.0.0.1:8080"
      ),
      "https://peer.example.org/cordel/"
    );
    assert.equal(
      deduzirBaseUrlDeCatalogo(
        "https://peer.example.org/cordel/data/catalog.json",
        "https://sebo.example.org/loja?foo=1#bar"
      ),
      "https://sebo.example.org/loja/"
    );

    globalThis.fetch = async () =>
      criarRespostaJson({
        store: { name: "Peer Malicioso", url: "http://localhost:9000" },
        following: ["http://127.0.0.1:8080/data/catalog.json"],
        items: [
          {
            id: "../../evil",
            slug: "livro-teste",
            title: "Livro Teste",
            offerTypes: Array(500).fill("venda"),
            price: 25,
            currency: "INVALID",
            image: "http://127.0.0.1:8080/admin",
          },
        ],
      });

    const resPeer = await carregarEstanteRemota("https://peer.example.org/cordel/data/catalog.json");
    assert.equal(resPeer.ok, true);
    assert.equal(resPeer.baseUrl, "https://peer.example.org/cordel/");
    assert.deepEqual(resPeer.following, []);
    assert.equal(resPeer.items[0].currency, "BRL");
    assert.deepEqual(resPeer.items[0].offerTypes, ["venda"]);
    assert.equal(resPeer.items[0].resolvedImage, "https://peer.example.org/cordel/assets/hero.jpg");
    assert.equal(resPeer.items[0].remoteUrl, "https://peer.example.org/cordel/livros/livro-teste.html");
  });

  it("carregarRedeBookring limita a concorrência simultânea de requisições e preserva a ordem das estantes", async () => {
    let emVoo = 0;
    let picoEmVoo = 0;

    globalThis.fetch = async (url) => {
      emVoo += 1;
      picoEmVoo = Math.max(picoEmVoo, emVoo);
      const match = String(url).match(/peer-(\d+)\.example\.org/);
      const num = match ? Number(match[1]) : 0;
      await new Promise((resolve) => setTimeout(resolve, (num % 4) * 5 + 2));
      emVoo -= 1;
      return criarRespostaJson({
        store: { name: `Peer ${num}`, url: `https://peer-${num}.example.org/cordel` },
        following: [],
        items: [{ id: `id-${num}`, slug: `livro-${num}`, title: `Livro ${num}` }],
      });
    };

    const totalPeers = 18;
    const catalogoLocal = {
      store: { name: "Minha Estante", url: "https://local.example.org/cordel" },
      following: Array.from(
        { length: totalPeers },
        (_, i) => `https://peer-${i}.example.org/cordel/data/catalog.json`
      ),
      items: [],
    };

    const rede = await carregarRedeBookring({
      catalogoLocal,
      incluirPropria: false,
    });

    assert.equal(rede.estantes.length, totalPeers);
    assert.ok(
      picoEmVoo > 1 && picoEmVoo <= BOOKRING_LIMITES.maxConcorrencia,
      `Concorrência simultânea fora do esperado: pico=${picoEmVoo}, limite=${BOOKRING_LIMITES.maxConcorrencia}`
    );
    for (let i = 0; i < totalPeers; i += 1) {
      assert.equal(rede.estantes[i].ok, true);
      assert.equal(rede.estantes[i].store.name, `Peer ${i}`);
    }
  });

  it("sinaliza origemDivergente e destinoHost quando store.url aponta para domínio diferente do catalog.json", async () => {
    globalThis.fetch = async (url) => {
      if (String(url).includes("dominio-custom")) {
        return criarRespostaJson({
          store: { name: "Sebo Domínio Próprio", url: "https://sebo.ana.org/estante" },
          following: [],
          items: [{ id: "1", slug: "livro-a", title: "Livro A", image: "./capas/a.jpg" }],
        });
      }
      return criarRespostaJson({
        store: { name: "Sebo Mesma Origem", url: "https://mesma-origem.example.org/cordel" },
        following: [],
        items: [{ id: "2", slug: "livro-b", title: "Livro B", image: "./capas/b.jpg" }],
      });
    };

    const resCross = await carregarEstanteRemota(
      "https://dominio-custom.github.io/cordel/data/catalog.json"
    );
    assert.equal(resCross.ok, true);
    assert.equal(resCross.baseUrl, "https://sebo.ana.org/estante/");
    assert.equal(resCross.origemDivergente, true);
    assert.equal(resCross.destinoHost, "sebo.ana.org");
    assert.equal(resCross.items[0].sourceOriginDivergente, true);
    assert.equal(resCross.items[0].remoteHost, "sebo.ana.org");
    assert.equal(resCross.items[0].remoteUrl, "https://sebo.ana.org/estante/livros/livro-a.html");

    const resSame = await carregarEstanteRemota(
      "https://mesma-origem.example.org/cordel/data/catalog.json"
    );
    assert.equal(resSame.ok, true);
    assert.equal(resSame.origemDivergente, false);
    assert.equal(resSame.destinoHost, "mesma-origem.example.org");
    assert.equal(resSame.items[0].sourceOriginDivergente, false);
    assert.equal(resSame.items[0].remoteHost, "mesma-origem.example.org");
  });
});
