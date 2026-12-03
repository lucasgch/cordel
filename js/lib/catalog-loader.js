import { normalizarCatalogo } from "./schema.js";
import { resolverCaminho } from "./utils.js";

const cacheCatalogos = new Map();

/**
 * Carrega e normaliza o catálogo JSON estático da loja.
 * @param {string} [basePrefix="./"] - Prefixo relativo até a raiz da loja.
 */
export async function carregarCatalogo(basePrefix = "./") {
  const url = resolverCaminho("./data/catalog.json", basePrefix);
  if (cacheCatalogos.has(url)) {
    return cacheCatalogos.get(url);
  }

  const resposta = await fetch(url, { cache: "no-cache" });
  if (!resposta.ok) {
    throw new Error(`Não foi possível carregar o catálogo (${resposta.status}).`);
  }
  const bruto = await resposta.json();
  const normalizado = normalizarCatalogo(bruto);
  cacheCatalogos.set(url, normalizado);
  return normalizado;
}
