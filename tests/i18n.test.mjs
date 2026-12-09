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

const PALAVRAS_ANTES_REGEX = new Set([
  "return",
  "case",
  "throw",
  "in",
  "of",
  "typeof",
  "void",
  "delete",
  "new",
  "yield",
  "await",
  "do",
  "else",
  "export",
  "default",
]);
const PALAVRAS_CONTROLE_PAREN = new Set(["if", "while", "for", "with"]);
const RE_ID_INICIO = /[$_\p{ID_Start}]/u;
const RE_ID_CONT = /[$_\p{ID_Continue}\u200C\u200D]/u;
const RE_FLAG_REGEX = /[a-zA-Z]/;

/**
 * Scanner léxico linear O(N) com pilha (zero dependências) para remover comentários
 * JS (// e /* ... *\/) preservando quebras de linha (\r/\n), strings com escapes,
 * template literals com interpolações ${ ... } e backticks/chaves aninhados, e
 * literais de RegExp (incluindo classes [...]) distinguidos do operador de divisão.
 */
export function removerComentariosJs(codigo) {
  const texto = String(codigo ?? "");
  const n = texto.length;
  const saida = [];

  let estado = "CODE";
  let aspasString = "";
  let emClasseRegex = false;
  let podeIniciarRegex = true;
  let aposPonto = false;
  let ultimaPalavraControle = false;
  const pilhaTemplates = [];
  const pilhaParenteses = [];

  let i = 0;
  while (i < n) {
    const ch = texto[i];

    if (estado === "LINE_COMMENT") {
      if (ch === "\n" || ch === "\r") {
        saida.push(ch);
        estado = "CODE";
      } else {
        saida.push(" ");
      }
      i += 1;
      continue;
    }

    if (estado === "BLOCK_COMMENT") {
      if (ch === "*" && texto[i + 1] === "/") {
        saida.push("  ");
        estado = "CODE";
        i += 2;
      } else if (ch === "\n" || ch === "\r") {
        saida.push(ch);
        i += 1;
      } else {
        saida.push(" ");
        i += 1;
      }
      continue;
    }

    if (estado === "STRING") {
      if (ch === "\\") {
        saida.push(ch);
        i += 1;
        if (i < n) {
          if (texto[i] === "\r" && texto[i + 1] === "\n") {
            saida.push("\r\n");
            i += 2;
          } else {
            saida.push(texto[i]);
            i += 1;
          }
        }
        continue;
      }
      saida.push(ch);
      i += 1;
      if (ch === aspasString) {
        estado = "CODE";
        podeIniciarRegex = false;
        aposPonto = false;
        ultimaPalavraControle = false;
      } else if (ch === "\n" || ch === "\r") {
        // Guarda defensiva para string não fechada em código malformado
        estado = "CODE";
        podeIniciarRegex = true;
        aposPonto = false;
        ultimaPalavraControle = false;
      }
      continue;
    }

    if (estado === "TEMPLATE") {
      if (ch === "\\") {
        saida.push(ch);
        i += 1;
        if (i < n) {
          saida.push(texto[i]);
          i += 1;
        }
        continue;
      }
      if (ch === "`") {
        saida.push(ch);
        estado = "CODE";
        podeIniciarRegex = false;
        aposPonto = false;
        ultimaPalavraControle = false;
        i += 1;
        continue;
      }
      if (ch === "$" && texto[i + 1] === "{") {
        saida.push("${");
        pilhaTemplates.push(0);
        estado = "CODE";
        podeIniciarRegex = true;
        aposPonto = false;
        ultimaPalavraControle = false;
        i += 2;
        continue;
      }
      saida.push(ch);
      i += 1;
      continue;
    }

    if (estado === "REGEX") {
      if (ch === "\\") {
        saida.push(ch);
        i += 1;
        if (i < n && texto[i] !== "\n" && texto[i] !== "\r") {
          saida.push(texto[i]);
          i += 1;
        }
        continue;
      }
      if (ch === "[" && !emClasseRegex) {
        emClasseRegex = true;
        saida.push(ch);
        i += 1;
        continue;
      }
      if (ch === "]" && emClasseRegex) {
        emClasseRegex = false;
        saida.push(ch);
        i += 1;
        continue;
      }
      if (ch === "/" && !emClasseRegex) {
        saida.push(ch);
        i += 1;
        while (i < n && RE_FLAG_REGEX.test(texto[i])) {
          saida.push(texto[i]);
          i += 1;
        }
        estado = "CODE";
        podeIniciarRegex = false;
        aposPonto = false;
        ultimaPalavraControle = false;
        continue;
      }
      if (ch === "\n" || ch === "\r") {
        // Guarda defensiva para RegExp não fechada em código malformado
        saida.push(ch);
        emClasseRegex = false;
        estado = "CODE";
        podeIniciarRegex = true;
        aposPonto = false;
        ultimaPalavraControle = false;
        i += 1;
        continue;
      }
      saida.push(ch);
      i += 1;
      continue;
    }

    // Estado CODE
    if (
      ch === " " ||
      ch === "\t" ||
      ch === "\n" ||
      ch === "\r" ||
      ch === "\f" ||
      ch === "\v"
    ) {
      saida.push(ch);
      i += 1;
      continue;
    }

    if (ch === "/" && texto[i + 1] === "/") {
      saida.push("  ");
      estado = "LINE_COMMENT";
      i += 2;
      continue;
    }

    if (ch === "/" && texto[i + 1] === "*") {
      saida.push("  ");
      estado = "BLOCK_COMMENT";
      i += 2;
      continue;
    }

    if (ch === "'" || ch === '"') {
      saida.push(ch);
      aspasString = ch;
      estado = "STRING";
      i += 1;
      continue;
    }

    if (ch === "`") {
      saida.push(ch);
      estado = "TEMPLATE";
      i += 1;
      continue;
    }

    if (ch === "/") {
      saida.push(ch);
      i += 1;
      if (podeIniciarRegex) {
        estado = "REGEX";
        emClasseRegex = false;
      } else {
        podeIniciarRegex = true;
        aposPonto = false;
        ultimaPalavraControle = false;
      }
      continue;
    }

    if (ch === "{") {
      saida.push(ch);
      i += 1;
      if (pilhaTemplates.length > 0) {
        pilhaTemplates[pilhaTemplates.length - 1] += 1;
      }
      podeIniciarRegex = true;
      aposPonto = false;
      ultimaPalavraControle = false;
      continue;
    }

    if (ch === "}") {
      saida.push(ch);
      i += 1;
      if (pilhaTemplates.length > 0) {
        if (pilhaTemplates[pilhaTemplates.length - 1] === 0) {
          pilhaTemplates.pop();
          estado = "TEMPLATE";
          continue;
        }
        pilhaTemplates[pilhaTemplates.length - 1] -= 1;
      }
      podeIniciarRegex = true;
      aposPonto = false;
      ultimaPalavraControle = false;
      continue;
    }

    if (ch === "(") {
      saida.push(ch);
      i += 1;
      pilhaParenteses.push(ultimaPalavraControle);
      podeIniciarRegex = true;
      aposPonto = false;
      ultimaPalavraControle = false;
      continue;
    }

    if (ch === ")") {
      saida.push(ch);
      i += 1;
      const ehControle = pilhaParenteses.pop() ?? false;
      podeIniciarRegex = ehControle;
      aposPonto = false;
      ultimaPalavraControle = false;
      continue;
    }

    if (ch === "]") {
      saida.push(ch);
      i += 1;
      podeIniciarRegex = false;
      aposPonto = false;
      ultimaPalavraControle = false;
      continue;
    }

    if ((ch === "+" && texto[i + 1] === "+") || (ch === "-" && texto[i + 1] === "-")) {
      saida.push(ch, texto[i + 1]);
      i += 2;
      aposPonto = false;
      ultimaPalavraControle = false;
      continue;
    }

    if (ch === ".") {
      if (texto[i + 1] === "." && texto[i + 2] === ".") {
        saida.push("...");
        i += 3;
        podeIniciarRegex = true;
        aposPonto = false;
        ultimaPalavraControle = false;
      } else if (texto[i + 1] >= "0" && texto[i + 1] <= "9") {
        const inicio = i;
        i += 1;
        while (i < n && /[0-9a-zA-Z_]/.test(texto[i])) i += 1;
        saida.push(texto.slice(inicio, i));
        podeIniciarRegex = false;
        aposPonto = false;
        ultimaPalavraControle = false;
      } else {
        saida.push(ch);
        i += 1;
        aposPonto = true;
        podeIniciarRegex = false;
        ultimaPalavraControle = false;
      }
      continue;
    }

    if (ch >= "0" && ch <= "9") {
      const inicio = i;
      i += 1;
      while (i < n && /[0-9a-zA-Z_]/.test(texto[i])) i += 1;
      saida.push(texto.slice(inicio, i));
      podeIniciarRegex = false;
      aposPonto = false;
      ultimaPalavraControle = false;
      continue;
    }

    if (RE_ID_INICIO.test(ch)) {
      const inicio = i;
      i += 1;
      while (i < n && RE_ID_CONT.test(texto[i])) i += 1;
      const palavra = texto.slice(inicio, i);
      saida.push(palavra);
      if (aposPonto) {
        podeIniciarRegex = false;
        ultimaPalavraControle = false;
        aposPonto = false;
      } else {
        ultimaPalavraControle = PALAVRAS_CONTROLE_PAREN.has(palavra);
        podeIniciarRegex = PALAVRAS_ANTES_REGEX.has(palavra);
      }
      continue;
    }

    saida.push(ch);
    i += 1;
    podeIniciarRegex = true;
    aposPonto = false;
    ultimaPalavraControle = false;
  }

  return saida.join("");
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

describe("removerComentariosJs — scanner léxico linear O(N) com pilha", () => {
  it("remove comentários de linha e bloco preservando strings com escapes e contagem exata de quebras LF/CRLF", () => {
    const entrada = [
      'const a = "http://exemplo.org /* literal */ \\"aspas\\""; // remover linha',
      "const b = 'nao // comenta \\'aqui\\''; /* bloco",
      "   multilinha com 'aspas' e `backtick`",
      "*/ const c = 1;",
    ].join("\r\n");

    const saida = removerComentariosJs(entrada);
    assert.equal(saida.split("\r\n").length, entrada.split("\r\n").length);
    assert.ok(saida.includes('"http://exemplo.org /* literal */ \\"aspas\\""'));
    assert.ok(saida.includes("'nao // comenta \\'aqui\\''"));
    assert.ok(saida.includes("const c = 1;"));
    assert.equal(saida.includes("remover linha"), false);
    assert.equal(saida.includes("multilinha"), false);
  });

  it("faz balanceamento recursivo de template literals com backticks, interpolações e chaves {} aninhados", () => {
    const entrada = [
      "const msg = `fora // literal \\`escapado\\` \\${naoInterp} ${",
      "  /* comentario 1 */ fn(`dentro /* literal */ ${",
      "    /* comentario 2 */ ({ valor: /* comentario 3 */ 42 }).valor",
      "  } fim-interno`) // comentario 4",
      "} fim-externo`; // comentario 5",
    ].join("\n");

    const saida = removerComentariosJs(entrada);
    assert.equal(saida.split("\n").length, entrada.split("\n").length);
    assert.ok(saida.includes("fora // literal \\`escapado\\` \\${naoInterp}"));
    assert.ok(saida.includes("dentro /* literal */"));
    assert.ok(saida.includes("({ valor:"));
    assert.ok(saida.includes("42 }).valor"));
    assert.ok(saida.includes("fim-interno`)"));
    assert.ok(saida.includes("fim-externo`;"));
    for (const n of [1, 2, 3, 4, 5]) {
      assert.equal(saida.includes(`comentario ${n}`), false, `Comentário ${n} deveria ter sido removido`);
    }
  });

  it("distingue literais de RegExp (com \\/, aspas e classes [...]) do operador de divisão", () => {
    const entrada = [
      'const r1 = /https?:\\/\\/["\'/]+/gi; // remover 1',
      "const r2 = /\\//; // remover 2",
      "const r3 = /[//\"'\\]]+/u; // remover 3",
      "const d1 = (a + b) / 2; // remover 4",
      "const d2 = preço / 2; // remover 5",
      "const d3 = obj.return / 2; // remover 6",
      "const d4 = x++ / 2; // remover 7",
      'if (ok && fn(1)) /foo"bar\\/baz/.test(s); // remover 8',
      'function f() { return /* interno */ /abc\'def/i; } // remover 9',
    ].join("\n");

    const saida = removerComentariosJs(entrada);
    assert.ok(saida.includes('/https?:\\/\\/["\'/]+/gi;'));
    assert.ok(saida.includes("/\\//;"));
    assert.ok(saida.includes("/[//\"'\\]]+/u;"));
    assert.ok(saida.includes("(a + b) / 2;"));
    assert.ok(saida.includes("preço / 2;"));
    assert.ok(saida.includes("obj.return / 2;"));
    assert.ok(saida.includes("x++ / 2;"));
    assert.ok(saida.includes('/foo"bar\\/baz/.test(s);'));
    assert.ok(saida.includes("/abc'def/i;"));
    assert.equal(saida.includes("interno"), false);
    for (let k = 1; k <= 9; k += 1) {
      assert.equal(saida.includes(`remover ${k}`), false, `Comentário ${k} deveria ter sido removido`);
    }
  });

  it("ignora chamadas t(...) comentadas e preserva chamadas t(...) ativas (incluindo em interpolações e pós-divisão)", () => {
    const entrada = [
      '// t("chave.comentada1")',
      '/* t("chave.comentada2") */',
      'const metade = total / 2; // t("chave.comentada3")',
      'const ativo1 = t("nav.vitrine");',
      'const ativo2 = `${ /* t("chave.comentada4") */ fn(`${t("nav.studio")}`) }`; // t("chave.comentada5")',
      'const re = /t("nao.eh.chamada")/; // t("chave.comentada6")',
    ].join("\n");

    const limpo = removerComentariosJs(entrada);
    const encontradas = [...limpo.matchAll(REGEX_T_LITERAL)].map((m) => m[2] ?? m[3]);

    assert.ok(encontradas.includes("nav.vitrine"));
    assert.ok(encontradas.includes("nav.studio"));
    for (let k = 1; k <= 6; k += 1) {
      assert.equal(
        encontradas.includes(`chave.comentada${k}`),
        false,
        `Chamada comentada chave.comentada${k} não pode ser extraída`
      );
    }
  });

  it("opera em tempo linear O(N) sem backtracking e tolera entradas malformadas/não fechadas", () => {
    // Entradas que causariam backtracking em regex mal construídas
    const muitasBarras = "/".repeat(20000);
    const divisoesRepetidas = "const x = a / 2; // comentario\n".repeat(2000);

    const inicio = performance.now();
    const resBarras = removerComentariosJs(muitasBarras);
    const resDivisoes = removerComentariosJs(divisoesRepetidas);
    const duracaoMs = performance.now() - inicio;

    assert.equal(resBarras.length, muitasBarras.length);
    assert.equal(resDivisoes.includes("comentario"), false);
    assert.ok(duracaoMs < 1000, `Scanner O(N) demorou tempo inesperado: ${duracaoMs.toFixed(1)}ms`);

    // Entradas truncadas / malformadas não podem lançar exceção nem entrar em loop infinito
    assert.equal(typeof removerComentariosJs("/* comentario sem fim"), "string");
    assert.equal(typeof removerComentariosJs('"string sem fim\\'), "string");
    assert.equal(typeof removerComentariosJs("`template ${ sem fim"), "string");
    assert.equal(typeof removerComentariosJs("const r = /regex sem fim"), "string");
    assert.equal(removerComentariosJs(null), "");
  });
});
