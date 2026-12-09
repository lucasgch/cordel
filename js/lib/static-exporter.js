import { t } from "./i18n.js";
import {
  EXTENSOES_IMAGEM_SEGURAS,
  ehBlobImagemSeguro,
} from "./sanitize.js";
import {
  normalizarCatalogo,
  sanitizarCaminhoRelativoSeguro,
} from "./schema.js";
import { gerarFeedAtom, gerarHtmlPaginaLivro } from "./static-templates.js";
import { dispararDownload } from "./utils.js";
import { criarZipBlob } from "./zip.js";

const MAX_BYTES_IMPORTACAO_JSON = 10 * 1024 * 1024; // 10 MiB

/**
 * Monta todos os arquivos estáticos que compõem uma publicação do Cordel.
 * @param {Object} catalogo - Catálogo normalizado.
 * @param {Map<string, { blob: Blob }>} capasMap - Capas novas/editadas salvas no IndexedDB.
 */
export function montarArquivosPublicacao(catalogo, capasMap = new Map()) {
  const normalizado = normalizarCatalogo(catalogo);
  const entradas = [];

  // 1. data/catalog.json
  entradas.push({
    path: "data/catalog.json",
    data: `${JSON.stringify(normalizado, null, 2)}\n`,
    tipo: "catalog",
  });

  // 2. feed.xml (Atom 1.0)
  entradas.push({
    path: "feed.xml",
    data: gerarFeedAtom(normalizado),
    tipo: "feed",
  });

  // 3. livros/<slug>.html (OpenGraph + Microformats2 + JSON-LD)
  const slugsAtivos = new Set();
  for (const item of normalizado.items) {
    const nome = `${item.slug}.html`;
    if (slugsAtivos.has(nome)) {
      throw new Error(`Slug duplicado inesperado ao montar publicação: ${item.slug}`);
    }
    slugsAtivos.add(nome);
    entradas.push({
      path: `livros/${nome}`,
      data: gerarHtmlPaginaLivro(item, normalizado.store),
      tipo: "book-page",
    });
  }

  // 4. Capas novas ou substituídas presentes no IndexedDB e referenciadas por itens ativos
  const caminhosUsados = new Set(normalizado.items.map((i) => i.image));
  let totalCapasNovas = 0;

  for (const [caminho, registro] of capasMap.entries()) {
    const caminhoSeguro = sanitizarCaminhoRelativoSeguro(caminho, ["capas/"], {
      extensoesPermitidas: EXTENSOES_IMAGEM_SEGURAS,
      permitirSubdiretorios: false,
    });
    if (
      !caminhoSeguro ||
      !caminhosUsados.has(caminhoSeguro) ||
      !ehBlobImagemSeguro(registro?.blob)
    ) {
      continue;
    }
    const caminhoLimpo = caminhoSeguro.replace(/^\.\//, "");
    entradas.push({
      path: caminhoLimpo,
      data: registro.blob,
      tipo: "cover",
    });
    totalCapasNovas += 1;
  }

  return {
    entradas,
    slugsAtivos,
    resumo: {
      totalArquivos: entradas.length,
      paginasLivros: normalizado.items.length,
      capasNovas: totalCapasNovas,
    },
  };
}

function sufixoDataAtual() {
  return new Date().toISOString().slice(0, 10);
}

export async function exportarPacoteZip(catalogo, capasMap = new Map()) {
  const { entradas, resumo } = montarArquivosPublicacao(catalogo, capasMap);
  const blobZip = await criarZipBlob(entradas);
  const nomeArquivo = `cordel-publicacao-${sufixoDataAtual()}.zip`;
  dispararDownload(blobZip, nomeArquivo);
  return { ...resumo, nomeArquivo };
}

export function exportarCatalogoJson(catalogo) {
  const normalizado = normalizarCatalogo(catalogo);
  const texto = `${JSON.stringify(normalizado, null, 2)}\n`;
  const blob = new Blob([texto], { type: "application/json;charset=utf-8" });
  dispararDownload(blob, "catalog.json");
  return { nomeArquivo: "catalog.json", totalItens: normalizado.items.length };
}

export function suportaFileSystemAccess() {
  return typeof window !== "undefined" && typeof window.showDirectoryPicker === "function";
}

export async function garantirPermissaoDiretorio(dirHandle, { interativo = true } = {}) {
  if (!dirHandle) return false;
  const opcoes = { mode: "readwrite" };
  try {
    if (typeof dirHandle.queryPermission === "function") {
      const atual = await dirHandle.queryPermission(opcoes);
      if (atual === "granted") return true;
    }
    if (interativo && typeof dirHandle.requestPermission === "function") {
      const solicitado = await dirHandle.requestPermission(opcoes);
      return solicitado === "granted";
    }
  } catch {
    return false;
  }
  return false;
}

async function gravarArquivoEmDiretorio(rootHandle, caminhoRelativo, conteudo) {
  const bruto = String(caminhoRelativo || "");
  if (!bruto || bruto.includes("\\")) {
    throw new Error(t("exportar.erroCaminhoInvalido"));
  }
  const partes = bruto.replace(/^\/+/, "").split("/");
  if (
    partes.length === 0 ||
    partes.some((p) => !p || p === "." || p === ".." || p.includes("\\"))
  ) {
    throw new Error(t("exportar.erroCaminhoInvalido"));
  }
  const nomeArquivo = partes.pop();
  let dirAtual = rootHandle;

  for (const pasta of partes) {
    dirAtual = await dirAtual.getDirectoryHandle(pasta, { create: true });
  }

  const fileHandle = await dirAtual.getFileHandle(nomeArquivo, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(conteudo);
  await writable.close();
}

export async function verificarPastaRaizCordel(dirHandle) {
  const checarArquivo = async (nome) => {
    try {
      await dirHandle.getFileHandle(nome, { create: false });
      return true;
    } catch {
      return false;
    }
  };
  const checarDir = async (nome) => {
    try {
      await dirHandle.getDirectoryHandle(nome, { create: false });
      return true;
    } catch {
      return false;
    }
  };

  const [temIndex, temStudio, temData, temCatalogoNaRaiz] = await Promise.all([
    checarArquivo("index.html"),
    checarArquivo("studio.html"),
    checarDir("data"),
    checarArquivo("catalog.json"),
  ]);

  return {
    ehRaizCordel: temIndex && (temStudio || temData),
    temIndex,
    temStudio,
    temData,
    pareceSubpastaData: !temIndex && temCatalogoNaRaiz,
  };
}

/**
 * Grava data/catalog.json, feed.xml, livros/*.html e capas novas diretamente
 * na pasta local do repositório clonado usando a File System Access API.
 * Aceita um handle já vinculado (salvo no IndexedDB) para gravação em 1 clique
 * e valida se a pasta escolhida parece ser a raiz do projeto Cordel.
 */
export async function salvarNaPastaLocal(
  catalogo,
  capasMap = new Map(),
  { rootHandle = null, forcarSeletor = false, aoConfirmarPastaNaoRaiz = null } = {}
) {
  if (!suportaFileSystemAccess()) {
    throw new Error(t("exportar.erroFsNaoSuportado"));
  }

  let dirHandle = !forcarSeletor ? rootHandle : null;

  if (dirHandle) {
    const permitido = await garantirPermissaoDiretorio(dirHandle, { interativo: true });
    if (!permitido) {
      throw new Error(t("exportar.erroPermissaoNegada"));
    }
  } else {
    const opcoesSeletor = {
      id: "cordel-project-root",
      mode: "readwrite",
      startIn: rootHandle || "documents",
    };
    dirHandle = await window.showDirectoryPicker(opcoesSeletor);
  }

  const verificacao = await verificarPastaRaizCordel(dirHandle);
  if (!verificacao.ehRaizCordel && typeof aoConfirmarPastaNaoRaiz === "function") {
    const prosseguir = await aoConfirmarPastaNaoRaiz({
      pasta: dirHandle.name || "pasta",
      verificacao,
    });
    if (!prosseguir) {
      const cancelado = new Error(t("exportar.erroCancelado"));
      cancelado.name = "AbortError";
      throw cancelado;
    }
  }

  const { entradas, slugsAtivos, resumo } = montarArquivosPublicacao(catalogo, capasMap);

  for (const entrada of entradas) {
    await gravarArquivoEmDiretorio(dirHandle, entrada.path, entrada.data);
  }

  // Remove páginas HTML antigas em livros/ que foram removidas do catálogo
  let paginasRemovidas = 0;
  try {
    const livrosDir = await dirHandle.getDirectoryHandle("livros", { create: false });
    for await (const [nome, handle] of livrosDir.entries()) {
      if (handle.kind === "file" && nome.endsWith(".html") && !slugsAtivos.has(nome)) {
        await livrosDir.removeEntry(nome);
        paginasRemovidas += 1;
      }
    }
  } catch {
    // Se não havia diretório livros/ antes, nada a limpar
  }

  return {
    ...resumo,
    paginasRemovidas,
    pasta: dirHandle.name,
    handle: dirHandle,
  };
}

export async function importarCatalogoDeArquivo(arquivo) {
  if (!arquivo) throw new Error(t("exportar.erroSemArquivo"));
  if (typeof arquivo.size === "number" && arquivo.size > MAX_BYTES_IMPORTACAO_JSON) {
    throw new Error(t("exportar.erroTamanhoArquivo"));
  }
  const texto = await arquivo.text();
  if (new TextEncoder().encode(texto).byteLength > MAX_BYTES_IMPORTACAO_JSON) {
    throw new Error(t("exportar.erroTamanhoArquivo"));
  }
  let json;
  try {
    json = JSON.parse(texto);
  } catch {
    throw new Error(t("exportar.erroJsonInvalido"));
  }
  if (!json || typeof json !== "object" || Array.isArray(json)) {
    throw new Error(t("exportar.erroEstruturaJson"));
  }
  return normalizarCatalogo(json);
}
