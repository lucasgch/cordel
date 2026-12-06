import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { mostrarToast } from "../js/lib/ui.js";

function criarFakeDom() {
  class FakeEl {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.className = "";
      this.textContent = "";
      this.dataset = {};
      this.attrs = new Map();
      this.children = [];
      this.parentElement = null;
      this.listeners = new Map();
    }
    setAttribute(k, v) {
      this.attrs.set(k, v);
    }
    appendChild(child) {
      if (child.parentElement) {
        const idx = child.parentElement.children.indexOf(child);
        if (idx >= 0) child.parentElement.children.splice(idx, 1);
      }
      child.parentElement = this;
      this.children.push(child);
      return child;
    }
    append(...nodes) {
      for (const node of nodes) this.appendChild(node);
    }
    remove() {
      if (!this.parentElement) return;
      const idx = this.parentElement.children.indexOf(this);
      if (idx >= 0) this.parentElement.children.splice(idx, 1);
      this.parentElement = null;
    }
    addEventListener(tipo, fn, opts) {
      if (!this.listeners.has(tipo)) this.listeners.set(tipo, []);
      this.listeners.get(tipo).push({ fn, once: Boolean(opts?.once) });
    }
    dispatchEvent(tipo) {
      const lista = this.listeners.get(tipo) || [];
      this.listeners.set(
        tipo,
        lista.filter((item) => !item.once)
      );
      for (const item of lista) item.fn();
    }
  }

  const body = new FakeEl("body");
  const dialogosAbertos = [];

  function buscarPorClasse(no, classe) {
    for (const filho of no.children) {
      if (filho.className.split(/\s+/).includes(classe)) return filho;
      const achado = buscarPorClasse(filho, classe);
      if (achado) return achado;
    }
    return null;
  }

  const doc = {
    body,
    createElement: (tag) => new FakeEl(tag),
    querySelector: (sel) => {
      if (sel === ".container-toasts") {
        const noBody = buscarPorClasse(body, "container-toasts");
        if (noBody) return noBody;
        for (const d of dialogosAbertos) {
          const noDialog = buscarPorClasse(d, "container-toasts");
          if (noDialog) return noDialog;
        }
      }
      return null;
    },
    querySelectorAll: (sel) => (sel === "dialog[open]" ? [...dialogosAbertos] : []),
  };

  return { FakeEl, body, dialogosAbertos, doc };
}

describe("ui.js — mostrarToast com <dialog open> (top layer)", () => {
  it("anexa .container-toasts no <dialog open> ativo e devolve ao body ao fechar o modal", () => {
    const { FakeEl, body, dialogosAbertos, doc } = criarFakeDom();
    const docAnterior = globalThis.document;
    globalThis.document = doc;

    try {
      const dialog = new FakeEl("dialog");
      dialogosAbertos.push(dialog);

      mostrarToast("Formato de imagem inválido", "erro", 0);

      const container = doc.querySelector(".container-toasts");
      assert.ok(container);
      assert.equal(container.parentElement, dialog);
      assert.equal(container.children.length, 1);
      assert.equal(container.children[0].className, "toast toast-erro");

      // Fecha o modal enquanto o toast ainda está visível
      dialogosAbertos.pop();
      dialog.dispatchEvent("close");

      assert.equal(container.parentElement, body);
      assert.equal(container.children.length, 1);
    } finally {
      globalThis.document = docAnterior;
    }
  });

  it("anexa .container-toasts em document.body quando não há <dialog open>", () => {
    const { body, doc } = criarFakeDom();
    const docAnterior = globalThis.document;
    globalThis.document = doc;

    try {
      mostrarToast("Salvo com sucesso", "sucesso", 0);

      const container = doc.querySelector(".container-toasts");
      assert.ok(container);
      assert.equal(container.parentElement, body);
      assert.equal(container.children.length, 1);
    } finally {
      globalThis.document = docAnterior;
    }
  });
});
