import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import {
  normalizarIdioma,
  obterRotuloCategoria,
  obterRotuloConservacao,
  obterRotuloOferta,
  obterRotuloStatus,
  t,
} from "../js/lib/i18n.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const I18N_PATH = resolve(__dirname, "../js/lib/i18n.js");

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
  };
}

function extrairPlaceholders(texto) {
  return [...new Set([...texto.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1]))].sort();
}

describe("i18n.js — paridade e tradução bilíngue (pt-BR / en)", () => {
  const { ptEntradas, enEntradas } = extrairDicionariosFonte();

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
