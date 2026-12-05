import { carregarCatalogo } from "../lib/catalog-loader.js";
import {
  carregarDiretorioLocal,
  carregarRascunho,
  limparCapasLocais,
  limparRascunho,
  listarCapasLocais,
  salvarRascunho,
} from "../lib/idb.js";
import { catalogosIguais, normalizarCatalogo } from "../lib/schema.js";
import { resolverCaminho } from "../lib/utils.js";

export const estado = {
  catalogo: null,
  dirty: false,
  capasLocais: new Map(), // path -> { path, blob, size, width, height }
  objectUrls: new Map(),  // path -> blob URL
  pastaLocal: null,       // { handle, name, updatedAt }
  githubConfig: null,     // { repo, branch, token, rememberToken }
  publicando: false,
};

const ouvintesEstado = new Set();

export function registrarOuvinteEstado(ouvinte) {
  ouvintesEstado.add(ouvinte);
  return () => ouvintesEstado.delete(ouvinte);
}

function notificarAlteracaoEstado(detalhe) {
  for (const ouvinte of ouvintesEstado) {
    ouvinte(detalhe);
  }
}

/* === Utilitários de capas locais (Object URLs sem vazamento de memória) === */
export function registrarObjectUrl(path, blob) {
  const anterior = estado.objectUrls.get(path);
  if (anterior) URL.revokeObjectURL(anterior);
  const novaUrl = URL.createObjectURL(blob);
  estado.objectUrls.set(path, novaUrl);
  return novaUrl;
}

export function revogarTodasObjectUrls() {
  for (const url of estado.objectUrls.values()) {
    URL.revokeObjectURL(url);
  }
  estado.objectUrls.clear();
}

export function obterSrcCapa(path) {
  if (!path) return "./assets/hero.jpg";
  if (estado.objectUrls.has(path)) return estado.objectUrls.get(path);
  return resolverCaminho(path, "./");
}

/* === Persistência e ciclo de vida do rascunho no IndexedDB === */
export async function persistirEstado({ dirty = true } = {}) {
  estado.dirty = dirty;
  await salvarRascunho(estado.catalogo, { dirty });
  notificarAlteracaoEstado({ tipo: "salvo" });
}

export async function limparEstadoTemporarioPosPublicacao() {
  await limparRascunho();
  await limparCapasLocais();
  revogarTodasObjectUrls();
  estado.capasLocais.clear();
  estado.dirty = false;
  notificarAlteracaoEstado({ tipo: "publicado" });
}

export async function restaurarCatalogoPublicado() {
  const publicado = await carregarCatalogo("./", { forcarRecarga: true });
  await limparRascunho();
  await limparCapasLocais();
  revogarTodasObjectUrls();
  estado.capasLocais.clear();

  estado.catalogo = normalizarCatalogo(publicado);
  await persistirEstado({ dirty: false });
}

export async function carregarEstadoInicial() {
  // 1. Carrega capas locais e diretório local vinculado do IndexedDB
  const [capasSalvas, dirSalvo] = await Promise.all([
    listarCapasLocais(),
    carregarDiretorioLocal(),
  ]);
  for (const reg of capasSalvas) {
    estado.capasLocais.set(reg.path, reg);
    if (reg.blob) registrarObjectUrl(reg.path, reg.blob);
  }
  estado.pastaLocal = dirSalvo;

  // 2. Carrega sempre o data/catalog.json publicado e só restaura o rascunho do IndexedDB
  // se houver alterações pendentes que realmente diferem do publicado.
  const [publicado, rascunho] = await Promise.all([
    carregarCatalogo("./", { forcarRecarga: true }),
    carregarRascunho(),
  ]);
  const publicadoNormalizado = normalizarCatalogo(publicado);

  if (rascunho?.catalog && rascunho.dirty) {
    const rascunhoNormalizado = normalizarCatalogo(rascunho.catalog);
    const igualAoPublicado =
      estado.capasLocais.size === 0 &&
      catalogosIguais(rascunhoNormalizado, publicadoNormalizado);

    if (igualAoPublicado) {
      estado.catalogo = publicadoNormalizado;
      estado.dirty = false;
      await limparRascunho();
    } else {
      estado.catalogo = rascunhoNormalizado;
      estado.dirty = true;
    }
  } else {
    estado.catalogo = publicadoNormalizado;
    estado.dirty = false;
    if (rascunho) await limparRascunho();
  }
}
