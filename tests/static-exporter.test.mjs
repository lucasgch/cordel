import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { montarArquivosPublicacao } from "../js/lib/static-exporter.js";
import { criarZipBlob } from "../js/lib/zip.js";

function extrairNomesEntradasZip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder();
  const nomes = [];
  let offset = 0;

  while (offset + 4 <= bytes.length && view.getUint32(offset, true) === 0x04034b50) {
    const tamanhoComprimido = view.getUint32(offset + 18, true);
    const tamanhoNome = view.getUint16(offset + 26, true);
    const tamanhoExtra = view.getUint16(offset + 28, true);
    const inicioNome = offset + 30;
    const nome = decoder.decode(bytes.subarray(inicioNome, inicioNome + tamanhoNome));
    nomes.push(nome);
    offset = inicioNome + tamanhoNome + tamanhoExtra + tamanhoComprimido;
  }

  return nomes;
}

describe("static-exporter.js — montarArquivosPublicacao e unicidade de slugs", () => {
  it("evita sobrescrita de livros/*.html, duplicação no ZIP e <id> repetido no feed.xml em colisão de títulos", async () => {
    const catalogoComColisao = {
      store: {
        name: "Estante Solidária",
        url: "https://sebo.example.org/cordel",
        language: "pt-BR",
        currency: "BRL",
      },
      items: [
        {
          id: "item-001",
          title: "Duna",
          createdAt: "2026-06-01T10:00:00.000Z",
          details: { author: "Frank Herbert" },
        },
        {
          id: "item-002",
          title: "Duna",
          createdAt: "2026-06-02T10:00:00.000Z",
          details: { author: "Frank Herbert (Edição Bolso)" },
        },
        {
          id: "item-003",
          slug: "duna",
          title: "Duna — Edição de Colecionador",
          createdAt: "2026-06-03T10:00:00.000Z",
          details: { author: "Frank Herbert" },
        },
      ],
    };

    const { entradas, slugsAtivos, resumo } = montarArquivosPublicacao(catalogoComColisao);

    const caminhos = entradas.map((e) => e.path);
    assert.equal(new Set(caminhos).size, caminhos.length, "Não pode haver caminhos duplicados em entradas");

    const paginasLivros = entradas.filter((e) => e.tipo === "book-page").map((e) => e.path);
    assert.deepEqual(paginasLivros, [
      "livros/duna.html",
      "livros/duna-2.html",
      "livros/duna-3.html",
    ]);
    assert.deepEqual([...slugsAtivos], ["duna.html", "duna-2.html", "duna-3.html"]);
    assert.equal(resumo.paginasLivros, 3);

    // data/catalog.json exportado já reflete slugs deduplicados
    const entradaCatalogo = entradas.find((e) => e.path === "data/catalog.json");
    assert.ok(entradaCatalogo);
    const catalogoExportado = JSON.parse(entradaCatalogo.data);
    assert.deepEqual(
      catalogoExportado.items.map((item) => item.slug),
      ["duna", "duna-2", "duna-3"]
    );

    // feed.xml exportado possui <id> estritamente únicos
    const entradaFeed = entradas.find((e) => e.path === "feed.xml");
    assert.ok(entradaFeed);
    const idsFeed = [...entradaFeed.data.matchAll(/<entry>[\s\S]*?<id>([^<]+)<\/id>/g)].map(
      (m) => m[1]
    );
    assert.deepEqual(idsFeed, [
      "https://sebo.example.org/cordel/livros/duna.html",
      "https://sebo.example.org/cordel/livros/duna-2.html",
      "https://sebo.example.org/cordel/livros/duna-3.html",
    ]);

    // ZIP gerado não contém entradas duplicadas
    const blobZip = await criarZipBlob(entradas);
    const bytesZip = new Uint8Array(await blobZip.arrayBuffer());
    const nomesNoZip = extrairNomesEntradasZip(bytesZip);
    assert.equal(new Set(nomesNoZip).size, nomesNoZip.length, "ZIP não pode conter nomes duplicados");
    assert.deepEqual(nomesNoZip, [
      "data/catalog.json",
      "feed.xml",
      "livros/duna.html",
      "livros/duna-2.html",
      "livros/duna-3.html",
    ]);
  });

  it("preserva slugs existentes quando não há colisões (retrocompatibilidade total)", () => {
    const catalogoSemColisao = {
      store: { name: "Estante", url: "https://sebo.example.org" },
      items: [
        { id: "item-001", slug: "livro-alfa", title: "Livro Alfa", createdAt: "2026-06-01T10:00:00.000Z" },
        { id: "item-002", slug: "livro-beta", title: "Livro Beta", createdAt: "2026-06-02T10:00:00.000Z" },
      ],
    };

    const { entradas, slugsAtivos } = montarArquivosPublicacao(catalogoSemColisao);
    assert.deepEqual([...slugsAtivos], ["livro-alfa.html", "livro-beta.html"]);
    assert.deepEqual(
      entradas.filter((e) => e.tipo === "book-page").map((e) => e.path),
      ["livros/livro-alfa.html", "livros/livro-beta.html"]
    );
  });
});
