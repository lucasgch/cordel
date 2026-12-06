import { t } from "./i18n.js";
import { normalizarCatalogo } from "./schema.js";
import { resolverCaminho } from "./utils.js";

const cacheCatalogos = new Map();

/**
 * Carrega e normaliza o catálogo JSON estático da loja.
 * @param {string} [basePrefix="./"] - Prefixo relativo até a raiz da loja.
 * @param {{ forcarRecarga?: boolean }} [opcoes]
 */
export async function carregarCatalogo(basePrefix = "./", { forcarRecarga = false } = {}) {
  const url = resolverCaminho("./data/catalog.json", basePrefix);
  if (!forcarRecarga && cacheCatalogos.has(url)) {
    return cacheCatalogos.get(url);
  }

  const urlFetch = forcarRecarga ? `${url}?t=${Date.now()}` : url;
  const resposta = await fetch(urlFetch, {
    cache: forcarRecarga ? "no-store" : "no-cache",
  });
  if (!resposta.ok) {
    throw new Error(t("catalogo.erroCarregarHttp", { status: resposta.status }));
  }
  const bruto = await resposta.json();
  const normalizado = normalizarCatalogo(bruto);
  cacheCatalogos.set(url, normalizado);
  return normalizado;
}
