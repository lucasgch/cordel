import { carregarCatalogo } from "../lib/catalog-loader.js";
import {
  carregarDiretorioLocal,
  carregarRascunho,
  limparCapasLocais,
  limparRascunho,
  listarCapasLocais,
  removerCapaLocal,
  salvarRascunho,
} from "../lib/idb.js";
import {
  EXTENSOES_IMAGEM_SEGURAS,
  ehBlobImagemSeguro,
  sanitizarCaminhoRelativoSeguro,
} from "../lib/sanitize.js";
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

export function revogarObjectUrl(path) {
  const url = estado.objectUrls.get(path);
  if (url) {
    URL.revokeObjectURL(url);
    estado.objectUrls.delete(path);
  }
}

export function revogarTodasObjectUrls() {
  for (const url of estado.objectUrls.values()) {
    URL.revokeObjectURL(url);
  }
  estado.objectUrls.clear();
}

export async function limparCapasLocaisOrfas(catalogo = estado.catalogo) {
  const caminhosAtivos = new Set(
    (catalogo?.items || []).map((item) => item.image).filter(Boolean)
  );
  const caminhosOrfaos = new Set();

  for (const caminho of estado.capasLocais.keys()) {
    if (!caminhosAtivos.has(caminho)) {
      caminhosOrfaos.add(caminho);
    }
  }
  for (const caminho of estado.objectUrls.keys()) {
    if (!caminhosAtivos.has(caminho)) {
      caminhosOrfaos.add(caminho);
    }
  }

  if (caminhosOrfaos.size === 0) return 0;

  await Promise.all(
    [...caminhosOrfaos].map(async (caminho) => {
      revogarObjectUrl(caminho);
      estado.capasLocais.delete(caminho);
      await removerCapaLocal(caminho).catch(() => {});
    })
  );

  return caminhosOrfaos.size;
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
    const caminhoSeguro = sanitizarCaminhoRelativoSeguro(reg?.path, ["capas/"], {
      extensoesPermitidas: EXTENSOES_IMAGEM_SEGURAS,
      permitirSubdiretorios: false,
    });
    if (!caminhoSeguro || !ehBlobImagemSeguro(reg?.blob)) continue;
    estado.capasLocais.set(caminhoSeguro, { ...reg, path: caminhoSeguro });
    registrarObjectUrl(caminhoSeguro, reg.blob);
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
