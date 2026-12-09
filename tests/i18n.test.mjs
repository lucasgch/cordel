import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import {
  aplicarTraducoesDom,
  normalizarIdioma,
  obterRotuloCategoria,
  obterRotuloConservacao,
  obterRotuloOferta,
  obterRotuloStatus,
  t,
} from "../js/lib/i18n.js";
import {
  ROTULOS_CATEGORIA,
  ROTULOS_CONSERVACAO,
  ROTULOS_OFERTA,
  ROTULOS_STATUS,
} from "../js/lib/schema.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const I18N_PATH = resolve(ROOT, "js/lib/i18n.js");
const MAPAS_DINAMICOS_SCHEMA = [
  ["cat.", ROTULOS_CATEGORIA],
  ["oferta.", ROTULOS_OFERTA],
  ["cond.", ROTULOS_CONSERVACAO],
  ["status.", ROTULOS_STATUS],
];

const REGEX_ATTR_DATA_I18N = /\b(data-i18n[^\s=>"']*)\s*=\s*(["'])([^"']*)\2/g;
const REGEX_T_LITERAL = /(?<![.\w$])t\(\s*(?:(["'])([^"'\\]*)\1|`([^`$\\]*)`)/g;

function coletarFontesHtml() {
  const paginasRaiz = readdirSync(ROOT, { withFileTypes: true })
    .filter((entrada) => entrada.isFile() && entrada.name.endsWith(".html"))
    .map((entrada) => entrada.name)
    .sort();
  return [...paginasRaiz, "js/lib/static-templates.js"];
}

function coletarArquivosJs(dir) {
  const encontrados = [];
  for (const entrada of readdirSync(dir, { withFileTypes: true })) {
    const completo = join(dir, entrada.name);
    if (entrada.isDirectory()) {
      encontrados.push(...coletarArquivosJs(completo));
    } else if (entrada.isFile() && /\.(?:m?js)$/.test(entrada.name)) {
      encontrados.push(completo);
    }
  }
  return encontrados.sort();
}

// Nota: heurística linear sem dependências; não faz balanceamento recursivo de template literals com backticks aninhados.
function removerComentariosJs(codigo) {
  return codigo.replace(
    /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|((?:^|[=(:,!&|?;\n{}\[\]]|\b(?:return|case|throw|in|of))[ \t]*\/(?![/*])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\[\n])+\/[dgimsuvy]*)|\/\/[^\n]*|\/\*[\s\S]*?\*\//gm,
    (match, strLiteral, regexLiteral) =>
      strLiteral || regexLiteral ? match : match.replace(/[^\n]/g, " ")
  );
}

function removerComentariosHtml(html) {
  return html.replace(/<!--[\s\S]*?-->/g, (match) => match.replace(/[^\n]/g, " "));
}

function obterAtributosSuportadosEmRuntime() {
  const atributos = new Set();
  const documentOriginal = globalThis.document;
  globalThis.document = {};
  try {
    const mockRoot = {
      querySelectorAll(seletor) {
        const match = String(seletor).match(/^\[(data-i18n(?:-[a-z-]+)?)\]$/);
        if (match) atributos.add(match[1]);
        return [];
      },
    };
    aplicarTraducoesDom(mockRoot, "pt-BR");
  } finally {
    if (documentOriginal === undefined) {
      delete globalThis.document;
    } else {
      globalThis.document = documentOriginal;
    }
  }
  return atributos;
}

function extrairDicionariosFonte() {
  const fonte = readFileSync(I18N_PATH, "utf8");
  const inicioPt = fonte.indexOf('"pt-BR": {');
  const inicioEn = fonte.indexOf("  en: {");
  const fimEn = fonte.indexOf("\n});", inicioEn);

  assert.notEqual(inicioPt, -1, 'Bloco "pt-BR" deve existir em js/lib/i18n.js');
  assert.notEqual(inicioEn, -1, 'Bloco "en" deve existir em js/lib/i18n.js');
  assert.notEqual(fimEn, -1, "Fim de DICIONARIOS deve existir em js/lib/i18n.js");

  const blocoPt = fonte.slice(inicioPt + '"pt-BR": {'.length, inicioEn);
  const blocoEn = fonte.slice(inicioEn + "  en: {".length, fimEn);
  const codigoPosDicionarios = fonte.slice(fimEn);

  const extrairEntradas = (bloco) => {
    const entradas = [];
    const regex = /^\s*"([^"]+)":\s*"((?:\\.|[^"\\])*)"/gm;
    let match;
    while ((match = regex.exec(bloco)) !== null) {
      entradas.push([match[1], match[2]]);
    }
    return entradas;
  };

  return {
    ptEntradas: extrairEntradas(blocoPt),
    enEntradas: extrairEntradas(blocoEn),
    codigoPosDicionarios,
  };
}

function extrairPlaceholders(texto) {
  return [...new Set([...texto.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1]))].sort();
}

describe("i18n.js — paridade e tradução bilíngue (pt-BR / en)", () => {
  const { ptEntradas, enEntradas, codigoPosDicionarios } = extrairDicionariosFonte();

  it("mantém paridade exata de 100% das chaves entre pt-BR e en sem duplicatas", () => {
    const ptChaves = ptEntradas.map(([k]) => k);
    const enChaves = enEntradas.map(([k]) => k);

    assert.ok(ptChaves.length > 0, "Dicionário pt-BR não pode estar vazio");

    const ptUnicas = new Set(ptChaves);
    const enUnicas = new Set(enChaves);
    assert.equal(ptUnicas.size, ptChaves.length, "Não deve haver chaves duplicadas em pt-BR");
    assert.equal(enUnicas.size, enChaves.length, "Não deve haver chaves duplicadas em en");

    const faltandoEmEn = ptChaves.filter((k) => !enUnicas.has(k));
    const sobrandoEmEn = enChaves.filter((k) => !ptUnicas.has(k));

    assert.deepEqual(faltandoEmEn, [], `Chaves faltando em en: ${faltandoEmEn.join(", ")}`);
    assert.deepEqual(sobrandoEmEn, [], `Chaves sobrando em en: ${sobrandoEmEn.join(", ")}`);
  });

  it("mantém valores não vazios e paridade de placeholders {param} entre pt-BR e en", () => {
    const enMapa = new Map(enEntradas);

    for (const [chave, valorPt] of ptEntradas) {
      const valorEn = enMapa.get(chave);
      assert.ok(valorPt.trim().length > 0, `Valor vazio em pt-BR para "${chave}"`);
      assert.ok(valorEn && valorEn.trim().length > 0, `Valor vazio em en para "${chave}"`);

      assert.deepEqual(
        extrairPlaceholders(valorEn),
        extrairPlaceholders(valorPt),
        `Placeholders divergentes para a chave "${chave}"`
      );
    }
  });

  it("garante que todas as chaves data-i18n*, chamadas t(), atributos DOM e rótulos do schema são válidos e sem órfãs", () => {
    const chavesDict = new Set(ptEntradas.map(([k]) => k));
    const atributosSuportados = obterAtributosSuportadosEmRuntime();
    assert.ok(
      atributosSuportados.has("data-i18n"),
      "aplicarTraducoesDom deve consultar ao menos [data-i18n]"
    );

    const chavesUsadas = new Set();
    const chavesSchemaFaltando = [];
    for (const [prefixo, mapa] of MAPAS_DINAMICOS_SCHEMA) {
      for (const codigo of Object.keys(mapa)) {
        const chave = `${prefixo}${codigo}`;
        if (!chavesDict.has(chave)) {
          chavesSchemaFaltando.push(chave);
        } else {
          chavesUsadas.add(chave);
        }
      }
    }
    assert.deepEqual(
      chavesSchemaFaltando,
      [],
      `Chaves do schema ausentes em js/lib/i18n.js: ${chavesSchemaFaltando.join(", ")}`
    );

    const fontesHtml = coletarFontesHtml();
    assert.ok(fontesHtml.length >= 5, "Deve varrer as páginas HTML da raiz e static-templates.js");

    const errosHtml = [];
    const atributosNaoSuportados = [];

    for (const rel of fontesHtml) {
      const bruto = readFileSync(resolve(ROOT, rel), "utf8");
      const semComentariosJs = rel.endsWith(".js") ? removerComentariosJs(bruto) : bruto;
      const conteudo = removerComentariosHtml(semComentariosJs);
      for (const match of conteudo.matchAll(REGEX_ATTR_DATA_I18N)) {
        const [, atributo, , chave] = match;
        if (!atributosSuportados.has(atributo)) {
          atributosNaoSuportados.push(`${rel}: ${atributo}`);
        }
        chavesUsadas.add(chave);
        if (!chave || !chavesDict.has(chave)) {
          errosHtml.push(`${rel}: ${atributo}="${chave}"`);
        }
      }
    }

    assert.deepEqual(
      atributosNaoSuportados,
      [],
      `Atributos data-i18n* não tratados por aplicarTraducoesDom: ${atributosNaoSuportados.join(", ")}`
    );
    assert.deepEqual(
      errosHtml,
      [],
      `Chaves inválidas ou inexistentes em atributos data-i18n*: ${errosHtml.join(", ")}`
    );

    const errosJs = [];
    const arquivosJs = coletarArquivosJs(resolve(ROOT, "js"));
    for (const arquivo of arquivosJs) {
      const rel = relative(ROOT, arquivo);
      const bruto = arquivo === I18N_PATH ? codigoPosDicionarios : readFileSync(arquivo, "utf8");
      const conteudo = removerComentariosJs(bruto);

      for (const match of conteudo.matchAll(REGEX_T_LITERAL)) {
        const chave = match[2] ?? match[3];
        chavesUsadas.add(chave);
        if (!chave || !chavesDict.has(chave)) {
          errosJs.push(`${rel}: t("${chave}")`);
        }
      }

      // Captura também chaves passadas indiretamente em propriedades/objetos (ex.: erroKey, key, toastCopiadoChave)
      for (const match of conteudo.matchAll(/["']([a-zA-Z0-9_-]+\.[a-zA-Z0-9_.-]+)["']/g)) {
        const candidato = match[1];
        if (chavesDict.has(candidato)) {
          chavesUsadas.add(candidato);
        }
      }
    }

    assert.deepEqual(errosJs, [], `Chaves inválidas ou inexistentes em chamadas t(): ${errosJs.join(", ")}`);

    const chavesOrfas = [...chavesDict].filter((chave) => !chavesUsadas.has(chave));
    assert.deepEqual(
      chavesOrfas,
      [],
      `Chaves órfãs em js/lib/i18n.js (não referenciadas em HTML, JS nem schema.js): ${chavesOrfas.join(", ")}`
    );
  });

  it("normaliza códigos de idioma corretamente", () => {
    assert.equal(normalizarIdioma("en"), "en");
    assert.equal(normalizarIdioma("en-US"), "en");
    assert.equal(normalizarIdioma("EN-gb"), "en");
    assert.equal(normalizarIdioma("pt-BR"), "pt-BR");
    assert.equal(normalizarIdioma("pt"), "pt-BR");
    assert.equal(normalizarIdioma(""), "");
    assert.equal(normalizarIdioma("fr"), "");
  });

  it("traduz e interpola parâmetros em pt-BR e en com fallback seguro", () => {
    assert.equal(
      t("vitrine.contadorTotal", { total: 13 }, "pt-BR"),
      "13 exemplares na estante"
    );
    assert.equal(
      t("vitrine.contadorTotal", { total: 13 }, "en"),
      "13 items on the shelf"
    );
    assert.equal(t("chave.inexistente", {}, "pt-BR"), "chave.inexistente");
    assert.equal(obterRotuloCategoria("ficcao", "en"), "Science Fiction");
    assert.equal(obterRotuloOferta("troca", "pt-BR"), "Troca");
    assert.equal(obterRotuloConservacao("seminovo", "en"), "Like New");
    assert.equal(obterRotuloStatus("disponivel", "en"), "Available");
  });
});
