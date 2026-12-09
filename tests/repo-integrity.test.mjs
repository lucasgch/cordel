import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import {
  ROTULOS_CONSERVACAO,
  ROTULOS_OFERTA,
  ROTULOS_STATUS,
  SCHEMA_LIMITES,
  SCHEMA_VERSION,
  VOCABULARY,
  gerarSlug,
  sanitizarCaminhoRelativoSeguro,
  sanitizarUrlExterna,
} from "../js/lib/schema.js";
import {
  MARCADOR_META_LOJA_FIM,
  MARCADOR_META_LOJA_INICIO,
  injetarMetaLojaNoIndexHtml,
} from "../js/lib/static-templates.js";
import {
  analisarArgumentos,
  executarCli,
  sincronizarEstaticos,
  sincronizarMetaRaiz,
  validarCatalogoBruto,
  verificarEstaticos,
} from "../scripts/sync-static.mjs";
import {
  carregarManifesto,
  listarCaminhosGit,
  validarCaminhoManifesto,
} from "../scripts/update-cordel.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const SCRIPT_SYNC = resolve(ROOT, "scripts/sync-static.mjs");
const SCRIPT_UPDATE = resolve(ROOT, "scripts/update-cordel.mjs");

const RE_ISO_8601_RFC3339 =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/;
const RE_ATRIBUTO_REF = /\b(?:href|src)\s*=\s*(["'])([^"']+)\1/gi;

function removerComentariosHtml(html) {
  return html.replace(/<!--[\s\S]*?-->/g, "");
}

function ehIso8601Valido(valor) {
  return RE_ISO_8601_RFC3339.test(valor) && !Number.isNaN(Date.parse(valor));
}

function extrairAtributo(tagHtml, nome) {
  const regex = new RegExp(`\\b${nome}\\s*=\\s*(["'])([^"']*)\\1`, "i");
  const match = tagHtml.match(regex);
  return match ? match[2] : "";
}

function possuiClassesCss(html, classesEsperadas) {
  const regexClass = /\bclass\s*=\s*(["'])([^"']+)\1/gi;
  let match;
  while ((match = regexClass.exec(html)) !== null) {
    const tokens = new Set(match[2].trim().split(/\s+/).filter(Boolean));
    if (classesEsperadas.every((cls) => tokens.has(cls))) {
      return true;
    }
  }
  return false;
}

function tirarSnapshotDiretorio(dirBase) {
  const mapa = new Map();
  const percorrer = (atual) => {
    const entradas = readdirSync(atual, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
    for (const entrada of entradas) {
      const completo = join(atual, entrada.name);
      const rel = relative(dirBase, completo);
      if (entrada.isDirectory()) {
        mapa.set(`${rel}/`, "DIR");
        percorrer(completo);
      } else if (entrada.isFile()) {
        const info = statSync(completo);
        mapa.set(rel, `${info.size}:${info.mtimeMs}:${readFileSync(completo, "utf8")}`);
      }
    }
  };
  percorrer(dirBase);
  return mapa;
}

async function criarFixtureSincronizada() {
  const dir = mkdtempSync(join(tmpdir(), "cordel-sync-check-"));
  mkdirSync(join(dir, "data"), { recursive: true });
  mkdirSync(join(dir, "capas"), { recursive: true });
  mkdirSync(join(dir, "assets"), { recursive: true });

  writeFileSync(join(dir, "capas/livro-1.jpg"), "fake-jpg-bytes", "utf8");
  writeFileSync(join(dir, "assets/hero.jpg"), "fake-hero-bytes", "utf8");

  const catalogo = {
    schemaVersion: SCHEMA_VERSION,
    vocabulary: VOCABULARY,
    store: {
      name: "Sebo Teste",
      tagline: "Estante de testes",
      curator: "Curadoria Teste",
      location: { city: "Florianópolis", region: "SC", country: "BR" },
      fediverse: "@sebo@example.social",
      url: "https://sebo.example.org/cordel",
      contacts: { fediverse: "https://example.social/@sebo", email: "", matrix: "" },
      theme: "claro",
      language: "pt-BR",
      currency: "BRL",
    },
    following: [],
    items: [
      {
        id: "item-001",
        kind: "book",
        slug: "livro-exemplo",
        title: "Livro Exemplo",
        category: "literatura",
        tags: ["Clássico"],
        condition: "seminovo",
        offerTypes: ["venda"],
        price: 35,
        currency: "BRL",
        exchangeFor: "",
        status: "disponivel",
        image: "./capas/livro-1.jpg",
        alt: "Capa de Livro Exemplo",
        description: "Sinopse de teste.",
        curatorNote: "Exemplar impecável.",
        featured: true,
        createdAt: "2026-06-01T12:00:00Z",
        details: {
          author: "Autora Teste",
          isbn: "",
          publisher: "Editora Teste",
          year: 2024,
          language: "pt-BR",
        },
      },
    ],
  };

  writeFileSync(join(dir, "data/catalog.json"), `${JSON.stringify(catalogo, null, 2)}\n`, "utf8");
  await sincronizarEstaticos({ rootDir: dir });
  return { dir, catalogo };
}

describe("Integridade do repositório — data/catalog.json", () => {
  it("data/catalog.json é válido, sem slugs/ids duplicados e com todas as capas locais existentes", () => {
    const bruto = readFileSync(join(ROOT, "data/catalog.json"), "utf8");
    const catalogo = JSON.parse(bruto);

    assert.equal(typeof catalogo, "object");
    assert.ok(catalogo && !Array.isArray(catalogo));
    assert.equal(catalogo.schemaVersion, SCHEMA_VERSION);
    assert.equal(catalogo.vocabulary, VOCABULARY);
    assert.ok(catalogo.store && typeof catalogo.store === "object");
    assert.ok(String(catalogo.store.name || "").trim().length > 0, "store.name deve ser não vazio");
    if (catalogo.store.url) {
      assert.ok(
        sanitizarUrlExterna(catalogo.store.url),
        `store.url inválida em data/catalog.json: ${catalogo.store.url}`
      );
    }

    assert.ok(Array.isArray(catalogo.items) && catalogo.items.length > 0, "items deve ser array não vazio");

    const idsVistos = new Set();
    const slugsVistos = new Set();

    for (const [idx, item] of catalogo.items.entries()) {
      const ctx = `item #${idx + 1} (${item?.title || item?.id || "sem título"})`;

      assert.ok(typeof item.id === "string" && item.id.trim().length > 0, `${ctx}: id obrigatório`);
      assert.equal(idsVistos.has(item.id), false, `${ctx}: id duplicado "${item.id}"`);
      idsVistos.add(item.id);

      assert.ok(typeof item.title === "string" && item.title.trim().length > 0, `${ctx}: title obrigatório`);
      assert.ok(typeof item.slug === "string" && item.slug.trim().length > 0, `${ctx}: slug obrigatório`);
      assert.equal(item.slug, gerarSlug(item.slug), `${ctx}: slug deve ser canônico`);
      assert.ok(item.slug.length <= SCHEMA_LIMITES.maxSlug, `${ctx}: slug excede ${SCHEMA_LIMITES.maxSlug} chars`);
      assert.equal(slugsVistos.has(item.slug), false, `${ctx}: slug duplicado "${item.slug}"`);
      slugsVistos.add(item.slug);

      assert.ok(
        Array.isArray(item.offerTypes) && item.offerTypes.length > 0,
        `${ctx}: offerTypes deve ser array não vazio`
      );
      for (const oferta of item.offerTypes) {
        assert.ok(Object.hasOwn(ROTULOS_OFERTA, oferta), `${ctx}: offerType inválido "${oferta}"`);
      }
      assert.ok(Object.hasOwn(ROTULOS_CONSERVACAO, item.condition), `${ctx}: condition inválida "${item.condition}"`);
      assert.ok(Object.hasOwn(ROTULOS_STATUS, item.status), `${ctx}: status inválido "${item.status}"`);
      assert.ok(ehIso8601Valido(item.createdAt), `${ctx}: createdAt deve ser ISO-8601 válido`);

      // Valida existência física das capas locais (./capas/* e ./assets/*)
      const imagem = String(item.image || "").trim();
      if (imagem && !sanitizarUrlExterna(imagem)) {
        const caminhoSeguro = sanitizarCaminhoRelativoSeguro(imagem, ["capas/", "assets/"]);
        assert.ok(caminhoSeguro, `${ctx}: caminho de imagem inseguro ou inválido "${imagem}"`);
        const absoluto = resolve(ROOT, caminhoSeguro);
        assert.ok(absoluto.startsWith(`${ROOT}${sep}`), `${ctx}: imagem fora da raiz`);
        assert.ok(statSync(absoluto).isFile(), `${ctx}: capa local ausente em disco: ${caminhoSeguro}`);
      }
    }
  });
});

describe("Integridade do repositório — referências locais nas páginas HTML", () => {
  it("todas as referências locais (css/, js/, assets/, capas/ e páginas internas) existem em disco", () => {
    const paginasRaiz = readdirSync(ROOT, { withFileTypes: true })
      .filter((e) => e.isFile() && e.name.endsWith(".html"))
      .map((e) => join(ROOT, e.name))
      .sort();

    const paginasLivros = readdirSync(join(ROOT, "livros"), { withFileTypes: true })
      .filter((e) => e.isFile() && e.name.endsWith(".html"))
      .map((e) => join(ROOT, "livros", e.name))
      .sort();

    assert.ok(paginasRaiz.length >= 4, "Deve haver páginas HTML principais na raiz");
    assert.ok(paginasLivros.length > 0, "Deve haver fichas geradas em livros/");

    const todasPaginas = [...paginasRaiz, ...paginasLivros];
    const diretoriosVerificados = new Set();
    let totalRefsLocais = 0;

    for (const arquivoHtml of todasPaginas) {
      const htmlSemComentarios = removerComentariosHtml(readFileSync(arquivoHtml, "utf8"));
      const dirPagina = dirname(arquivoHtml);
      const relPagina = relative(ROOT, arquivoHtml);

      RE_ATRIBUTO_REF.lastIndex = 0;
      let match;
      while ((match = RE_ATRIBUTO_REF.exec(htmlSemComentarios)) !== null) {
        const refBruta = match[2].trim();
        if (
          !refBruta ||
          refBruta.startsWith("#") ||
          /^(?:https?:|mailto:|data:|blob:|javascript:)/i.test(refBruta)
        ) {
          continue;
        }

        const semQueryOuHash = refBruta.split(/[?#]/)[0];
        if (!semQueryOuHash) continue;

        const destinoAbs = resolve(dirPagina, semQueryOuHash);
        assert.ok(
          destinoAbs.startsWith(`${ROOT}${sep}`),
          `${relPagina}: referência "${refBruta}" escapa da raiz do repositório`
        );

        const relDestino = relative(ROOT, destinoAbs).replaceAll("\\", "/");
        let info;
        try {
          info = statSync(destinoAbs);
        } catch {
          assert.fail(`${relPagina}: referência local ausente em disco "${refBruta}" -> ${relDestino}`);
        }
        assert.ok(
          info.isFile(),
          `${relPagina}: referência local não aponta para arquivo regular "${refBruta}" -> ${relDestino}`
        );

        const primeiroSegmento = relDestino.split("/")[0];
        if (["css", "js", "assets", "capas"].includes(primeiroSegmento)) {
          diretoriosVerificados.add(primeiroSegmento);
        }
        totalRefsLocais += 1;
      }
    }

    assert.ok(totalRefsLocais > 0, "Deve ter verificado referências locais nas páginas HTML");
    for (const dir of ["css", "js", "assets", "capas"]) {
      assert.ok(
        diretoriosVerificados.has(dir),
        `Esperava verificar referências locais em ${dir}/ nas páginas HTML`
      );
    }
  });
});

describe("Integridade do repositório — conformidade Atom 1.0 de feed.xml", () => {
  it("feed.xml segue RFC 4287 (<id> únicos, <updated> ISO-8601, <link rel='self'> e rel='alternate')", () => {
    const catalogo = JSON.parse(readFileSync(join(ROOT, "data/catalog.json"), "utf8"));
    const xml = readFileSync(join(ROOT, "feed.xml"), "utf8");

    assert.ok(
      xml.startsWith('<?xml version="1.0" encoding="utf-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom"'),
      "feed.xml deve iniciar com declaração XML UTF-8 e namespace Atom 1.0"
    );
    assert.ok(xml.trimEnd().endsWith("</feed>"), "feed.xml deve encerrar com </feed>");

    // Sem caracteres ilegais em XML 1.0 e sem '&' fora de entidades válidas
    assert.equal(
      /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/.test(xml),
      false,
      "feed.xml não pode conter caracteres de controle ilegais no XML 1.0"
    );
    const ampersandsSoltos = xml.match(/&(?!amp;|lt;|gt;|quot;|#39;|#\d+;|#x[0-9a-fA-F]+;)/g);
    assert.equal(ampersandsSoltos, null, `Encontrados '&' não escapados em feed.xml: ${ampersandsSoltos}`);

    // Cabeçalho do <feed> (antes do primeiro <entry>)
    const inicioEntradas = xml.indexOf("<entry>");
    const cabecalhoFeed = inicioEntradas >= 0 ? xml.slice(0, inicioEntradas) : xml;

    const idFeedMatch = cabecalhoFeed.match(/<id>([^<]+)<\/id>/);
    assert.ok(idFeedMatch && idFeedMatch[1].trim(), "<feed> deve conter <id> não vazio");
    const idFeed = idFeedMatch[1].trim();
    assert.ok(sanitizarUrlExterna(idFeed), `<feed><id> deve ser URI HTTPS válida: ${idFeed}`);

    const updatedFeedMatch = cabecalhoFeed.match(/<updated>([^<]+)<\/updated>/);
    assert.ok(updatedFeedMatch, "<feed> deve conter <updated>");
    assert.ok(
      ehIso8601Valido(updatedFeedMatch[1].trim()),
      `<feed><updated> deve estar em ISO-8601 válido: ${updatedFeedMatch[1]}`
    );

    const linksCabecalho = cabecalhoFeed.match(/<link\b[^>]*\/?>/gi) || [];
    const linkSelf = linksCabecalho.find((tag) => extrairAtributo(tag, "rel") === "self");
    const linkAlternate = linksCabecalho.find((tag) => extrairAtributo(tag, "rel") === "alternate");

    assert.ok(linkSelf, '<feed> deve possuir <link rel="self">');
    assert.equal(extrairAtributo(linkSelf, "type"), "application/atom+xml");
    assert.ok(sanitizarUrlExterna(extrairAtributo(linkSelf, "href")), 'href de <link rel="self"> deve ser URL válida');

    assert.ok(linkAlternate, '<feed> deve possuir <link rel="alternate">');
    assert.equal(extrairAtributo(linkAlternate, "type"), "text/html");
    assert.ok(
      sanitizarUrlExterna(extrairAtributo(linkAlternate, "href")),
      'href de <link rel="alternate"> deve ser URL válida'
    );

    assert.match(cabecalhoFeed, /<author>[\s\S]*?<name>[^<]+<\/name>[\s\S]*?<\/author>/);

    // Entradas <entry>
    const blocosEntry = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map((m) => m[1]);
    assert.equal(
      blocosEntry.length,
      catalogo.items.length,
      "Quantidade de <entry> em feed.xml deve coincidir com data/catalog.json"
    );

    const idsEntradas = new Set();
    for (const [idx, bloco] of blocosEntry.entries()) {
      const ctx = `<entry> #${idx + 1}`;
      const idMatch = bloco.match(/<id>([^<]+)<\/id>/);
      assert.ok(idMatch && idMatch[1].trim(), `${ctx}: <id> obrigatório`);
      const entryId = idMatch[1].trim();
      assert.notEqual(entryId, idFeed, `${ctx}: <id> não pode repetir o <id> do <feed>`);
      assert.equal(idsEntradas.has(entryId), false, `${ctx}: <id> duplicado em feed.xml: ${entryId}`);
      idsEntradas.add(entryId);

      const titleMatch = bloco.match(/<title>([^<]+)<\/title>/);
      assert.ok(titleMatch && titleMatch[1].trim(), `${ctx}: <title> obrigatório`);

      const updatedMatch = bloco.match(/<updated>([^<]+)<\/updated>/);
      assert.ok(updatedMatch, `${ctx}: <updated> obrigatório`);
      assert.ok(
        ehIso8601Valido(updatedMatch[1].trim()),
        `${ctx}: <updated> inválido "${updatedMatch[1]}"`
      );

      const linksEntry = bloco.match(/<link\b[^>]*\/?>/gi) || [];
      const linkEntryAlt = linksEntry.find((tag) => extrairAtributo(tag, "rel") === "alternate");
      assert.ok(linkEntryAlt, `${ctx}: deve possuir <link rel="alternate">`);
      assert.equal(extrairAtributo(linkEntryAlt, "type"), "text/html");
      assert.ok(sanitizarUrlExterna(extrairAtributo(linkEntryAlt, "href")), `${ctx}: href inválido`);

      assert.match(bloco, /<summary>[\s\S]+?<\/summary>/, `${ctx}: <summary> obrigatório`);
      assert.match(bloco, /<content type="html">[\s\S]+?<\/content>/, `${ctx}: <content type="html"> obrigatório`);
    }
  });
});

describe("Integridade do repositório — Microformats2 e JSON-LD nas fichas em livros/*.html", () => {
  it("cada ficha em livros/*.html expõe h-entry, p-author h-card, u-url e JSON-LD Book", () => {
    const catalogo = JSON.parse(readFileSync(join(ROOT, "data/catalog.json"), "utf8"));
    const arquivosLivros = readdirSync(join(ROOT, "livros"), { withFileTypes: true })
      .filter((e) => e.isFile() && e.name.endsWith(".html"))
      .map((e) => e.name)
      .sort();

    assert.equal(
      arquivosLivros.length,
      catalogo.items.length,
      "Quantidade de arquivos em livros/*.html deve coincidir com data/catalog.json"
    );

    for (const nomeArquivo of arquivosLivros) {
      const html = readFileSync(join(ROOT, "livros", nomeArquivo), "utf8");
      const ctx = `livros/${nomeArquivo}`;

      assert.ok(possuiClassesCss(html, ["h-entry"]), `${ctx}: deve conter elemento com classe h-entry`);
      assert.ok(possuiClassesCss(html, ["p-author", "h-card"]), `${ctx}: deve conter bloco p-author h-card`);
      assert.ok(possuiClassesCss(html, ["u-url"]), `${ctx}: deve conter link com classe u-url`);
      assert.ok(possuiClassesCss(html, ["p-name"]), `${ctx}: deve conter propriedade p-name`);
      assert.ok(possuiClassesCss(html, ["u-photo"]), `${ctx}: deve conter propriedade u-photo`);
      assert.ok(possuiClassesCss(html, ["e-content"]), `${ctx}: deve conter propriedade e-content`);
      assert.ok(possuiClassesCss(html, ["dt-published"]), `${ctx}: deve conter propriedade dt-published`);

      // Valida que ao menos um <a ... class="... u-url ..."> possui href válido para o permalink da ficha
      const linksAnchor = html.match(/<a\b[^>]*>/gi) || [];
      const linksUUrl = linksAnchor.filter((tag) => {
        const cls = extrairAtributo(tag, "class").split(/\s+/);
        return cls.includes("u-url") && extrairAtributo(tag, "href").trim().length > 0;
      });
      assert.ok(linksUUrl.length >= 1, `${ctx}: deve conter ao menos um <a class="... u-url" href="...">`);
      assert.ok(
        linksUUrl.some((tag) => extrairAtributo(tag, "href").endsWith(`/livros/${nomeArquivo}`)),
        `${ctx}: deve conter permalink u-url apontando para /livros/${nomeArquivo}`
      );

      // JSON-LD Book válido
      const matchLd = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
      assert.ok(matchLd, `${ctx}: deve incluir JSON-LD`);
      const jsonLd = JSON.parse(matchLd[1]);
      assert.equal(jsonLd["@type"], "Book", `${ctx}: JSON-LD deve ser @type Book`);
    }
  });
});

describe("scripts/sync-static.mjs — modo --check (somente leitura) e detecção de divergências", () => {
  it("CLI `node scripts/sync-static.mjs --check` retorna exit code 0 no repositório sincronizado e rejeita flag desconhecida", () => {
    const okRun = spawnSync(process.execPath, [SCRIPT_SYNC, "--check"], {
      cwd: ROOT,
      encoding: "utf8",
    });
    assert.equal(
      okRun.status,
      0,
      `sync-static --check falhou no repositório:\nstdout: ${okRun.stdout}\nstderr: ${okRun.stderr}`
    );
    assert.match(okRun.stdout, /Verificação estática OK/);

    const badRun = spawnSync(process.execPath, [SCRIPT_SYNC, "--flag-desconhecida"], {
      cwd: ROOT,
      encoding: "utf8",
    });
    assert.equal(badRun.status, 1);
    assert.match(badRun.stderr, /Argumento desconhecido/);

    assert.deepEqual(analisarArgumentos(["--check"]), {
      check: true,
      syncRootMeta: false,
      help: false,
    });
    assert.deepEqual(analisarArgumentos(["--sync-root-meta"]), {
      check: false,
      syncRootMeta: true,
      help: false,
    });
    assert.deepEqual(analisarArgumentos(["--check", "--sync-root-meta"]), {
      check: true,
      syncRootMeta: true,
      help: false,
    });
    assert.throws(() => analisarArgumentos(["--invalido"]), /Argumento desconhecido/);
  });

  it("verificarEstaticos aprova fixture sincronizada e falha sem alterar disco em todos os tipos de divergência", async () => {
    const { dir, catalogo } = await criarFixtureSincronizada();
    try {
      // 1. Cenário sincronizado -> ok: true
      const snapInicial = tirarSnapshotDiretorio(dir);
      const resOk = await verificarEstaticos({ rootDir: dir });
      assert.equal(resOk.ok, true, `Fixture sincronizada deveria passar: ${resOk.erros.join("; ")}`);
      assert.deepEqual(tirarSnapshotDiretorio(dir), snapInicial);

      // 2. Drift em livros/<slug>.html
      const caminhoLivro = join(dir, "livros/livro-exemplo.html");
      const htmlOriginal = readFileSync(caminhoLivro, "utf8");
      writeFileSync(caminhoLivro, `${htmlOriginal}\n<!-- drift -->`, "utf8");
      const snapDriftHtml = tirarSnapshotDiretorio(dir);
      const resDriftHtml = await verificarEstaticos({ rootDir: dir });
      assert.equal(resDriftHtml.ok, false);
      assert.ok(resDriftHtml.erros.some((e) => /desatualizado.*livros\/livro-exemplo\.html/i.test(e)));
      assert.deepEqual(tirarSnapshotDiretorio(dir), snapDriftHtml, "--check não pode alterar arquivos");
      writeFileSync(caminhoLivro, htmlOriginal, "utf8");

      // 3. Arquivo faltante em livros/
      unlinkSync(caminhoLivro);
      const snapFaltante = tirarSnapshotDiretorio(dir);
      const resFaltante = await verificarEstaticos({ rootDir: dir });
      assert.equal(resFaltante.ok, false);
      assert.ok(resFaltante.erros.some((e) => /ausente.*livros\/livro-exemplo\.html/i.test(e)));
      assert.deepEqual(tirarSnapshotDiretorio(dir), snapFaltante, "--check não pode recriar arquivos");
      writeFileSync(caminhoLivro, htmlOriginal, "utf8");

      // 4. Arquivo órfão em livros/
      const caminhoOrfao = join(dir, "livros/fantasma.html");
      writeFileSync(caminhoOrfao, "<html></html>", "utf8");
      const snapOrfao = tirarSnapshotDiretorio(dir);
      const resOrfao = await verificarEstaticos({ rootDir: dir });
      assert.equal(resOrfao.ok, false);
      assert.ok(resOrfao.erros.some((e) => /órfão.*livros\/fantasma\.html/i.test(e)));
      assert.deepEqual(tirarSnapshotDiretorio(dir), snapOrfao, "--check não pode remover arquivos órfãos");
      unlinkSync(caminhoOrfao);

      // 5. Drift em feed.xml
      const caminhoFeed = join(dir, "feed.xml");
      const feedOriginal = readFileSync(caminhoFeed, "utf8");
      writeFileSync(caminhoFeed, `${feedOriginal}<!-- drift -->`, "utf8");
      const snapDriftFeed = tirarSnapshotDiretorio(dir);
      const resDriftFeed = await verificarEstaticos({ rootDir: dir });
      assert.equal(resDriftFeed.ok, false);
      assert.ok(resDriftFeed.erros.some((e) => /desatualizado.*feed\.xml/i.test(e)));
      assert.deepEqual(tirarSnapshotDiretorio(dir), snapDriftFeed);
      writeFileSync(caminhoFeed, feedOriginal, "utf8");

      // 6. Capa local ausente (./capas/* e ./assets/*)
      const caminhoCat = join(dir, "data/catalog.json");
      const catOriginal = readFileSync(caminhoCat, "utf8");
      const catCapaAusente = structuredClone(catalogo);
      catCapaAusente.items[0].image = "./capas/nao-existe.jpg";
      writeFileSync(caminhoCat, `${JSON.stringify(catCapaAusente, null, 2)}\n`, "utf8");
      const snapCapaAusente = tirarSnapshotDiretorio(dir);
      const resCapaAusente = await verificarEstaticos({ rootDir: dir });
      assert.equal(resCapaAusente.ok, false);
      assert.ok(resCapaAusente.erros.some((e) => /capa local ausente.*\.\/capas\/nao-existe\.jpg/i.test(e)));
      assert.deepEqual(tirarSnapshotDiretorio(dir), snapCapaAusente);

      // 7. Slugs duplicados em data/catalog.json
      const catSlugDuplicado = structuredClone(catalogo);
      catSlugDuplicado.items.push({ ...structuredClone(catalogo.items[0]), id: "item-002" });
      writeFileSync(caminhoCat, `${JSON.stringify(catSlugDuplicado, null, 2)}\n`, "utf8");
      const snapDuplicado = tirarSnapshotDiretorio(dir);
      const resDuplicado = await verificarEstaticos({ rootDir: dir });
      assert.equal(resDuplicado.ok, false);
      assert.ok(resDuplicado.erros.some((e) => /slug duplicado.*livro-exemplo/i.test(e)));
      assert.deepEqual(tirarSnapshotDiretorio(dir), snapDuplicado);

      // 8. JSON inválido em data/catalog.json
      writeFileSync(caminhoCat, "{ json invalido", "utf8");
      const snapJsonRuim = tirarSnapshotDiretorio(dir);
      const resJsonRuim = await verificarEstaticos({ rootDir: dir });
      assert.equal(resJsonRuim.ok, false);
      assert.ok(resJsonRuim.erros.some((e) => /JSON inválido/i.test(e)));
      assert.deepEqual(tirarSnapshotDiretorio(dir), snapJsonRuim);

      writeFileSync(caminhoCat, catOriginal, "utf8");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("executarCli retorna código 0 quando sincronizado e 1 com diagnóstico claro em divergência; sincronizarEstaticos deduplica colisões", async () => {
    const { dir, catalogo } = await criarFixtureSincronizada();
    try {
      const logsOk = [];
      const errosOk = [];
      const codeOk = await executarCli(["--check"], {
        rootDir: dir,
        log: (msg) => logsOk.push(msg),
        error: (msg) => errosOk.push(msg),
      });
      assert.equal(codeOk, 0);
      assert.equal(errosOk.length, 0);
      assert.ok(logsOk.some((l) => /Verificação estática OK/.test(l)));

      // Introduz arquivo órfão e testa exit code 1 sem alterar disco
      writeFileSync(join(dir, "livros/sobra.html"), "<html></html>", "utf8");
      const snapAntes = tirarSnapshotDiretorio(dir);
      const errosFalha = [];
      const codeFalha = await executarCli(["--check"], {
        rootDir: dir,
        log: () => {},
        error: (msg) => errosFalha.push(msg),
      });
      assert.equal(codeFalha, 1);
      assert.ok(errosFalha.some((l) => /livros\/sobra\.html/.test(l)));
      assert.deepEqual(tirarSnapshotDiretorio(dir), snapAntes);

      // Modo escrita deduplica títulos repetidos e remove arquivo órfão
      const catColisao = structuredClone(catalogo);
      delete catColisao.items[0].slug;
      catColisao.items.push({
        ...structuredClone(catalogo.items[0]),
        id: "item-002",
        slug: undefined,
      });
      writeFileSync(join(dir, "data/catalog.json"), `${JSON.stringify(catColisao, null, 2)}\n`, "utf8");

      const { totalItens, removidos } = await sincronizarEstaticos({ rootDir: dir });
      assert.equal(totalItens, 2);
      assert.equal(removidos, 1);

      const arquivosLivros = readdirSync(join(dir, "livros")).sort();
      assert.deepEqual(arquivosLivros, ["livro-exemplo-2.html", "livro-exemplo.html"]);

      const feedGerado = readFileSync(join(dir, "feed.xml"), "utf8");
      const idsFeed = [...feedGerado.matchAll(/<entry>[\s\S]*?<id>([^<]+)<\/id>/g)].map((m) => m[1]);
      assert.deepEqual(idsFeed, [
        "https://sebo.example.org/cordel/livros/livro-exemplo.html",
        "https://sebo.example.org/cordel/livros/livro-exemplo-2.html",
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("rejeita capas http://localhost por padrão, slugs com espaços/não-string e symlinks ou diretórios .html", async () => {
    const { dir, catalogo } = await criarFixtureSincronizada();
    const dirExterno = mkdtempSync(join(tmpdir(), "cordel-ext-"));
    try {
      // 1. Capa http://localhost deve ser rejeitada por padrão (permitirHttpLocal = false)
      const catHttpLocal = structuredClone(catalogo);
      catHttpLocal.items[0].image = "http://localhost:8000/capas/livro-1.jpg";
      const resHttpLocal = await validarCatalogoBruto(catHttpLocal, { rootDir: dir });
      assert.equal(resHttpLocal.ok, false);
      assert.ok(resHttpLocal.erros.some((e) => /caminho de capa inválido ou inseguro/i.test(e)));

      // Opt-in explícito permite http://localhost apenas quando solicitado
      const resHttpOptIn = await validarCatalogoBruto(catHttpLocal, {
        rootDir: dir,
        permitirHttpLocal: true,
      });
      assert.equal(resHttpOptIn.ok, true);

      // 2. Slugs com espaços nas pontas, só espaços ou tipo numérico são rejeitados
      for (const slugRuim of ["   ", " livro-exemplo ", 123]) {
        const catSlugRuim = structuredClone(catalogo);
        catSlugRuim.items[0].slug = slugRuim;
        const resSlug = await validarCatalogoBruto(catSlugRuim, { rootDir: dir });
        assert.equal(resSlug.ok, false, `Deve rejeitar slug inválido: ${JSON.stringify(slugRuim)}`);
        assert.ok(resSlug.erros.some((e) => /slug inválido ou não canônico/i.test(e)));
      }

      // 3. Symlink em capas/ apontando para fora do repositório é rejeitado via lstat
      const alvoExterno = join(dirExterno, "segredo.jpg");
      writeFileSync(alvoExterno, "externo", "utf8");
      symlinkSync(alvoExterno, join(dir, "capas/link-externo.jpg"));
      const catSymlinkCapa = structuredClone(catalogo);
      catSymlinkCapa.items[0].image = "./capas/link-externo.jpg";
      const resSymlinkCapa = await validarCatalogoBruto(catSymlinkCapa, { rootDir: dir });
      assert.equal(resSymlinkCapa.ok, false);
      assert.ok(resSymlinkCapa.erros.some((e) => /capa local ausente ou não é arquivo regular/i.test(e)));

      // 4. Diretório ou symlink terminando em .html dentro de livros/ é reportado como entrada não-arquivo bloqueada
      mkdirSync(join(dir, "livros/pasta-falsa.html"));
      const resDirHtml = await verificarEstaticos({ rootDir: dir });
      assert.equal(resDirHtml.ok, false);
      assert.ok(resDirHtml.erros.some((e) => /Entrada não-arquivo.*livros\/pasta-falsa\.html/i.test(e)));
    } finally {
      rmSync(dir, { recursive: true, force: true });
      rmSync(dirExterno, { recursive: true, force: true });
    }
  });
});

describe("Integridade do repositório — scripts/engine-manifest.json", () => {
  const CHAVES_ESPERADAS = [
    "files",
    "workflowFiles",
    "directories",
    "assetDirectories",
    "assetFiles",
    "defaultOnlyFiles",
    "generatedPaths",
  ];
  const CHAVES_ARQUIVOS = new Set(["files", "workflowFiles", "assetFiles", "defaultOnlyFiles"]);
  const CHAVES_DIRETORIOS = new Set(["directories", "assetDirectories"]);
  const CAMINHOS_PROTEGIDOS = new Set(["data", "capas", "CNAME", ".git"]);

  it("todos os caminhos existem em disco com tipo esperado, passam em validarCaminhoManifesto e não possuem duplicatas nem caminhos protegidos", () => {
    const bruto = JSON.parse(readFileSync(join(ROOT, "scripts/engine-manifest.json"), "utf8"));
    assert.ok(bruto && typeof bruto === "object" && !Array.isArray(bruto));
    assert.deepEqual(
      Object.keys(bruto).sort(),
      [...CHAVES_ESPERADAS].sort(),
      "scripts/engine-manifest.json deve conter exatamente as 7 chaves canônicas"
    );

    const vistosGlobal = new Map();

    for (const chave of CHAVES_ESPERADAS) {
      const lista = bruto[chave];
      assert.ok(Array.isArray(lista) && lista.length > 0, `Campo "${chave}" deve ser array não vazio`);

      const permitirGithub = chave === "workflowFiles";
      for (const caminho of lista) {
        assert.equal(typeof caminho, "string", `Entrada em "${chave}" deve ser string`);
        assert.equal(caminho, caminho.trim(), `Entrada "${caminho}" em "${chave}" não pode ter espaços nas pontas`);

        const validado = validarCaminhoManifesto(caminho, { permitirGithub });
        assert.equal(validado, caminho, `Entrada "${caminho}" em "${chave}" deve ser canônica`);

        if (permitirGithub) {
          assert.throws(
            () => validarCaminhoManifesto(caminho, { permitirGithub: false }),
            /\.github\//,
            `Entrada "${caminho}" só pode ser permitida em workflowFiles`
          );
        }

        const primeiroSegmento = caminho.split("/")[0];
        assert.equal(
          CAMINHOS_PROTEGIDOS.has(primeiroSegmento),
          false,
          `Caminho protegido "${caminho}" não pode constar em "${chave}"`
        );

        assert.equal(
          vistosGlobal.has(caminho),
          false,
          `Caminho duplicado no manifesto: "${caminho}" (já presente em "${vistosGlobal.get(caminho)}")`
        );
        vistosGlobal.set(caminho, chave);

        const destinoAbs = resolve(ROOT, caminho);
        assert.ok(destinoAbs.startsWith(`${ROOT}${sep}`), `Caminho "${caminho}" escapa da raiz`);

        let info;
        try {
          info = lstatSync(destinoAbs);
        } catch {
          assert.fail(`Caminho listado em "${chave}" não existe em disco: "${caminho}"`);
        }
        assert.equal(info.isSymbolicLink(), false, `Symlink não permitido no manifesto: "${caminho}"`);

        if (CHAVES_ARQUIVOS.has(chave)) {
          assert.ok(info.isFile(), `Entrada "${caminho}" em "${chave}" deve ser arquivo regular`);
        } else if (CHAVES_DIRETORIOS.has(chave)) {
          assert.ok(info.isDirectory(), `Entrada "${caminho}" em "${chave}" deve ser diretório`);
        } else {
          assert.ok(
            info.isFile() || info.isDirectory(),
            `Entrada "${caminho}" em "${chave}" deve ser arquivo regular ou diretório`
          );
        }
      }
    }

    // Verifica que nenhum arquivo listado está contido em um diretório já sincronizado integralmente
    const diretoriosSincronizados = [...bruto.directories, ...bruto.assetDirectories];
    for (const chave of CHAVES_ARQUIVOS) {
      for (const arquivo of bruto[chave]) {
        for (const dir of diretoriosSincronizados) {
          assert.equal(
            arquivo.startsWith(`${dir}/`),
            false,
            `Arquivo "${arquivo}" em "${chave}" já está coberto pelo diretório "${dir}/"`
          );
        }
      }
    }

    // Confirma que validarCaminhoManifesto bloqueia explicitamente todos os caminhos protegidos
    for (const protegido of ["data", "data/catalog.json", "capas", "capas/produto-01.jpg", "CNAME", ".git", ".git/config"]) {
      assert.throws(
        () => validarCaminhoManifesto(protegido),
        /protegido/i,
        `validarCaminhoManifesto deve rejeitar caminho protegido "${protegido}"`
      );
    }
  });

  it("cobre todos os .html da raiz, diretórios centrais e documentos bilíngues/SECURITY.md, mantendo ci.yml e tests/ de fora", () => {
    const manifesto = carregarManifesto(ROOT);

    const htmlsRaiz = readdirSync(ROOT, { withFileTypes: true })
      .filter((e) => e.isFile() && e.name.endsWith(".html"))
      .map((e) => e.name)
      .sort();

    assert.ok(htmlsRaiz.length >= 4, "Deve haver páginas HTML principais na raiz");
    for (const pagina of htmlsRaiz) {
      assert.ok(
        manifesto.files.includes(pagina),
        `Página HTML da raiz ausente em scripts/engine-manifest.json (files): ${pagina}`
      );
    }

    for (const dirCentral of ["css", "js", "scripts"]) {
      assert.ok(
        manifesto.directories.includes(dirCentral),
        `Diretório central ausente em scripts/engine-manifest.json (directories): ${dirCentral}`
      );
    }

    for (const docObrigatorio of [
      "LICENSE",
      "SECURITY.md",
      "CONTRIBUTING.md",
      "CONTRIBUTING.en.md",
      "CODE_OF_CONDUCT.md",
      "CODE_OF_CONDUCT.en.md",
      ".gitattributes",
    ]) {
      assert.ok(
        manifesto.files.includes(docObrigatorio),
        `Documento obrigatório ausente em scripts/engine-manifest.json (files): ${docObrigatorio}`
      );
    }

    // Exclusões intencionais: ci.yml e tests/ permanecem exclusivos do repositório do motor upstream
    const todosCaminhos = Object.values(manifesto).flat();
    assert.equal(
      todosCaminhos.includes(".github/workflows/ci.yml"),
      false,
      ".github/workflows/ci.yml deve permanecer fora do manifesto de forks finais"
    );
    assert.equal(
      todosCaminhos.some((p) => p === "tests" || p.startsWith("tests/")),
      false,
      "tests/ deve permanecer fora do manifesto de forks finais"
    );
  });

  it("CLI `node scripts/update-cordel.mjs --print-git-paths` lista todos os caminhos esperados sem erros (com e sem --no-workflows)", () => {
    const manifesto = carregarManifesto(ROOT);

    const runCompleto = spawnSync(process.execPath, [SCRIPT_UPDATE, "--print-git-paths"], {
      cwd: ROOT,
      encoding: "utf8",
    });
    assert.equal(runCompleto.status, 0, `Falha em --print-git-paths:\n${runCompleto.stderr}`);
    assert.equal(runCompleto.stderr, "");

    const caminhosCompleto = runCompleto.stdout.split(/\r?\n/).filter(Boolean);
    assert.deepEqual(caminhosCompleto, listarCaminhosGit(manifesto));
    assert.equal(new Set(caminhosCompleto).size, caminhosCompleto.length);
    for (const esperado of [
      "SECURITY.md",
      "CONTRIBUTING.en.md",
      "CODE_OF_CONDUCT.en.md",
      ".github/workflows/pages.yml",
      ".github/workflows/update-cordel.yml",
      "css",
      "js",
      "scripts",
    ]) {
      assert.ok(caminhosCompleto.includes(esperado), `Esperava "${esperado}" em --print-git-paths`);
    }

    const runSemWorkflows = spawnSync(
      process.execPath,
      [SCRIPT_UPDATE, "--print-git-paths", "--no-workflows"],
      {
        cwd: ROOT,
        encoding: "utf8",
      }
    );
    assert.equal(
      runSemWorkflows.status,
      0,
      `Falha em --print-git-paths --no-workflows:\n${runSemWorkflows.stderr}`
    );
    assert.equal(runSemWorkflows.stderr, "");

    const caminhosSemWorkflows = runSemWorkflows.stdout.split(/\r?\n/).filter(Boolean);
    assert.deepEqual(caminhosSemWorkflows, listarCaminhosGit(manifesto, { noWorkflows: true }));
    assert.equal(
      caminhosSemWorkflows.some((p) => p.startsWith(".github/workflows/")),
      false,
      "--no-workflows não pode listar caminhos em .github/workflows/"
    );
    assert.ok(caminhosSemWorkflows.includes("SECURITY.md"));
    assert.ok(caminhosSemWorkflows.includes("CONTRIBUTING.en.md"));
    assert.ok(caminhosSemWorkflows.includes("CODE_OF_CONDUCT.en.md"));

    // listarCaminhosGit respeita baseDir isolado (sem acoplar a ROOT)
    const dirFixture = mkdtempSync(join(tmpdir(), "cordel-manifest-basedir-"));
    try {
      writeFileSync(join(dirFixture, "index.html"), "<!DOCTYPE html>", "utf8");
      writeFileSync(join(dirFixture, "SECURITY.md"), "# Security", "utf8");
      const caminhosFixture = listarCaminhosGit(manifesto, { baseDir: dirFixture });
      assert.deepEqual(caminhosFixture, ["index.html", "SECURITY.md"]);
    } finally {
      rmSync(dirFixture, { recursive: true, force: true });
    }
  });
});

describe("Integridade do repositório — metadados estáticos raiz (index.html, --sync-root-meta e pages.yml)", () => {
  it("index.html no Git mantém marcadores válidos, permanece neutro e recebe injeção limpa com data/catalog.json", () => {
    const htmlIndex = readFileSync(join(ROOT, "index.html"), "utf8");
    const catalogo = JSON.parse(readFileSync(join(ROOT, "data/catalog.json"), "utf8"));

    assert.ok(htmlIndex.includes(MARCADOR_META_LOJA_INICIO), "index.html deve conter marcador inicial");
    assert.ok(htmlIndex.includes(MARCADOR_META_LOJA_FIM), "index.html deve conter marcador final");
    assert.equal(
      htmlIndex.includes('rel="me"'),
      false,
      "index.html versionado no Git deve permanecer neutro (sem rel='me' pessoal hardcoded)"
    );

    const injetado = injetarMetaLojaNoIndexHtml(htmlIndex, catalogo.store);
    const baseUrl = String(catalogo.store.url || "").replace(/\/+$/, "");
    assert.ok(injetado.includes(`<link rel="me" href="${catalogo.store.contacts.fediverse}">`));
    assert.ok(injetado.includes(`<link rel="canonical" href="${baseUrl}/">`));
    assert.ok(injetado.includes(`<meta property="og:url" content="${baseUrl}/">`));
    assert.ok(
      injetado.includes(`<meta property="og:image" content="${baseUrl}/assets/hero.jpg">`)
    );
    assert.ok(injetado.includes("script-src 'self'; style-src 'self'"));
    assert.equal(injetado.includes('style="'), false, "Injeção não pode introduzir style inline");
    assert.equal(
      injetarMetaLojaNoIndexHtml(injetado, catalogo.store),
      injetado,
      "Injeção sobre o index.html real deve ser idempotente"
    );
  });

  it("scripts/sync-static.mjs --sync-root-meta injeta metadados sem alterar index.html no modo padrão e rejeita symlink", async () => {
    const { dir } = await criarFixtureSincronizada();
    const dirExterno = mkdtempSync(join(tmpdir(), "cordel-index-ext-"));
    try {
      const htmlNeutro = readFileSync(join(ROOT, "index.html"), "utf8");
      const caminhoIndex = join(dir, "index.html");
      writeFileSync(caminhoIndex, htmlNeutro, "utf8");

      // Modo padrão (sem --sync-root-meta) preserva index.html neutro
      await sincronizarEstaticos({ rootDir: dir });
      assert.equal(readFileSync(caminhoIndex, "utf8"), htmlNeutro);

      // --check padrão aprova com index.html neutro; --check --sync-root-meta detecta drift sem alterar disco
      const resCheckPadrao = await verificarEstaticos({ rootDir: dir });
      assert.equal(resCheckPadrao.ok, true);

      const snapAntesCheck = tirarSnapshotDiretorio(dir);
      const resCheckRootAntes = await verificarEstaticos({ rootDir: dir, syncRootMeta: true });
      assert.equal(resCheckRootAntes.ok, false);
      assert.ok(resCheckRootAntes.erros.some((e) => /desatualizado.*index\.html/i.test(e)));
      assert.deepEqual(tirarSnapshotDiretorio(dir), snapAntesCheck);

      // CLI --sync-root-meta injeta rel="me" e OpenGraph no index.html
      const logs = [];
      const exitSync = await executarCli(["--sync-root-meta"], {
        rootDir: dir,
        log: (msg) => logs.push(msg),
        error: () => {},
      });
      assert.equal(exitSync, 0);
      assert.ok(logs.some((l) => /metadados raiz em index\.html/.test(l)));

      const htmlAposSync = readFileSync(caminhoIndex, "utf8");
      assert.ok(htmlAposSync.includes('<link rel="me" href="https://example.social/@sebo">'));
      assert.ok(htmlAposSync.includes('<link rel="canonical" href="https://sebo.example.org/cordel/">'));
      assert.ok(
        htmlAposSync.includes('<meta property="og:image" content="https://sebo.example.org/cordel/assets/hero.jpg">')
      );

      // Segunda execução é idempotente (atualizado: false) e --check --sync-root-meta passa
      const resSegunda = await sincronizarMetaRaiz({ rootDir: dir });
      assert.equal(resSegunda.atualizado, false);

      const exitCheckRoot = await executarCli(["--check", "--sync-root-meta"], {
        rootDir: dir,
        log: () => {},
        error: () => {},
      });
      assert.equal(exitCheckRoot, 0);

      // Symlink em index.html é bloqueado via lstat tanto no modo escrita quanto no --check
      unlinkSync(caminhoIndex);
      const alvoExterno = join(dirExterno, "index.html");
      writeFileSync(alvoExterno, htmlNeutro, "utf8");
      symlinkSync(alvoExterno, caminhoIndex);

      await assert.rejects(() => sincronizarMetaRaiz({ rootDir: dir }), /não-arquivo/i);
      const resSymlink = await verificarEstaticos({ rootDir: dir, syncRootMeta: true });
      assert.equal(resSymlink.ok, false);
      assert.ok(resSymlink.erros.some((e) => /não-arquivo.*index\.html/i.test(e)));
    } finally {
      rmSync(dir, { recursive: true, force: true });
      rmSync(dirExterno, { recursive: true, force: true });
    }
  });

  it(".github/workflows/pages.yml executa --sync-root-meta antes do upload do artefato e fixa Actions por SHA", () => {
    const workflow = readFileSync(join(ROOT, ".github/workflows/pages.yml"), "utf8");
    const posSync = workflow.indexOf("node scripts/sync-static.mjs --sync-root-meta");
    const posUpload = workflow.indexOf("actions/upload-pages-artifact@");

    assert.notEqual(posSync, -1, "pages.yml deve executar node scripts/sync-static.mjs --sync-root-meta");
    assert.notEqual(posUpload, -1, "pages.yml deve enviar artefato com actions/upload-pages-artifact");
    assert.ok(
      posSync < posUpload,
      "pages.yml deve injetar metadados raiz antes de actions/upload-pages-artifact"
    );

    const usos = [...workflow.matchAll(/^\s*-?\s*uses:\s*([^\s#]+)/gm)].map((m) => m[1]);
    assert.ok(usos.length >= 4, "pages.yml deve declarar as Actions esperadas");
    for (const ref of usos) {
      assert.match(
        ref,
        /^[^@]+@[0-9a-f]{40}$/,
        `Action sem commit SHA completo em pages.yml: ${ref}`
      );
    }
  });
});
