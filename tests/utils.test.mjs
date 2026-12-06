import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import { carregarCatalogo } from "../js/lib/catalog-loader.js";
import {
  copiarTexto,
  escaparHtml,
  formatarMoeda,
  formatarResumoOferta,
  normalizarTexto,
  resolverCaminho,
  resolverUrlAbsoluta,
} from "../js/lib/utils.js";

const originais = {
  fetch: globalThis.fetch,
  window: globalThis.window,
  document: globalThis.document,
  HTMLElement: globalThis.HTMLElement,
  navigatorDescriptor: Object.getOwnPropertyDescriptor(globalThis, "navigator"),
};

afterEach(() => {
  globalThis.fetch = originais.fetch;
  globalThis.window = originais.window;
  globalThis.document = originais.document;
  globalThis.HTMLElement = originais.HTMLElement;
  if (originais.navigatorDescriptor) {
    Object.defineProperty(globalThis, "navigator", originais.navigatorDescriptor);
  }
});

describe("utils.js — formatação, escape HTML e fallback de copiarTexto", () => {
  it("escapa entidades HTML críticas e normaliza texto sem diacríticos", () => {
    assert.equal(
      escaparHtml(`<a href="x" title='y'>a & b</a>`),
      "&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;a &amp; b&lt;/a&gt;"
    );
    assert.equal(normalizarTexto("  Crônicas de Ação  "), "cronicas de acao");
    assert.equal(resolverCaminho("./capas/a.jpg", "../"), "../capas/a.jpg");
    assert.equal(resolverUrlAbsoluta("./livros/x.html", "https://sebo.org/cordel/"), "https://sebo.org/cordel/livros/x.html");
  });

  it("formata moeda e resumo de oferta em pt-BR e en", () => {
    assert.match(formatarMoeda(35, "BRL", "pt-BR"), /35,00/);
    assert.equal(formatarMoeda(null, "BRL", "pt-BR"), "");
    assert.equal(
      formatarResumoOferta({ offerTypes: ["doacao"], price: null, currency: "BRL" }, "pt-BR"),
      "Doação comunitária"
    );
    assert.equal(
      formatarResumoOferta({ offerTypes: ["troca"], price: null, currency: "BRL" }, "en"),
      "Open to swap"
    );
  });

  it("copiarTexto usa fallback textarea dentro de <dialog open> quando clipboard.writeText rejeita", async () => {
    let execCommandChamado = "";
    let focoRestaurado = false;
    let textareaCriado = null;
    let parentUsado = "";

    class FakeHTMLElement {
      constructor(tag) {
        this.tagName = tag;
        this.style = {};
        this.attrs = new Map();
        this.isConnected = true;
        this.removed = false;
      }
      setAttribute(k, v) {
        this.attrs.set(k, v);
      }
      focus() {
        if (this.tagName === "BUTTON") focoRestaurado = true;
      }
      select() {}
      setSelectionRange() {}
      remove() {
        this.removed = true;
      }
    }

    const botaoAnterior = new FakeHTMLElement("BUTTON");
    const dialogAberto = {
      appendChild(el) {
        parentUsado = "dialog";
        textareaCriado = el;
      },
    };

    globalThis.HTMLElement = FakeHTMLElement;
    globalThis.window = { isSecureContext: true };
    globalThis.document = {
      activeElement: botaoAnterior,
      body: { appendChild() { parentUsado = "body"; } },
      querySelector: (sel) => (sel === "dialog[open]" ? dialogAberto : null),
      createElement: (tag) => new FakeHTMLElement(tag.toUpperCase()),
      execCommand: (cmd) => {
        execCommandChamado = cmd;
        return true;
      },
    };
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: {
        clipboard: {
          async writeText() {
            throw new Error("NotAllowedError");
          },
        },
      },
    });

    const ok = await copiarTexto("texto de teste");
    assert.equal(ok, true);
    assert.equal(execCommandChamado, "copy");
    assert.equal(parentUsado, "dialog");
    assert.equal(textareaCriado.value, "texto de teste");
    assert.equal(textareaCriado.attrs.get("readonly"), "");
    assert.equal(textareaCriado.attrs.get("aria-hidden"), "true");
    assert.equal(textareaCriado.removed, true);
    assert.equal(focoRestaurado, true);
  });
});

describe("catalog-loader.js — revalidação condicional e recarga forçada", () => {
  it("usa cache: 'no-cache' sem ?t= por padrão e 'no-store' com ?t= apenas em forcarRecarga", async () => {
    const chamadas = [];
    globalThis.fetch = async (url, init) => {
      chamadas.push({ url: String(url), cache: init?.cache });
      return {
        ok: true,
        status: 200,
        async json() {
          return { store: { name: "Teste" }, items: [] };
        },
      };
    };

    await carregarCatalogo("./");
    assert.equal(chamadas.length, 1);
    assert.equal(chamadas[0].url, "./data/catalog.json");
    assert.equal(chamadas[0].cache, "no-cache");

    // Segunda chamada usa cache em memória
    await carregarCatalogo("./");
    assert.equal(chamadas.length, 1);

    // Recarga forçada inclui ?t= e cache: 'no-store'
    await carregarCatalogo("./", { forcarRecarga: true });
    assert.equal(chamadas.length, 2);
    assert.match(chamadas[1].url, /^\.\/data\/catalog\.json\?t=\d+$/);
    assert.equal(chamadas[1].cache, "no-store");
  });
});
