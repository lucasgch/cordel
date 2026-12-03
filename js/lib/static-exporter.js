import { normalizarCatalogo } from "./schema.js";
import { gerarFeedAtom, gerarHtmlPaginaLivro } from "./static-templates.js";
import { criarZipBlob } from "./zip.js";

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
    if (!caminhosUsados.has(caminho) || !registro?.blob) continue;
    const caminhoLimpo = caminho.replace(/^\.\//, "");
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

function dispararDownload(blob, nomeArquivo) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nomeArquivo;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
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

async function gravarArquivoEmDiretorio(rootHandle, caminhoRelativo, conteudo) {
  const partes = caminhoRelativo.replace(/^\/+/, "").split("/");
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

/**
 * Grava data/catalog.json, feed.xml, livros/*.html e capas novas diretamente
 * na pasta local do repositório clonado usando a File System Access API.
 */
export async function salvarNaPastaLocal(catalogo, capasMap = new Map()) {
  if (!suportaFileSystemAccess()) {
    throw new Error("Seu navegador não suporta gravação direta em pasta local. Use a exportação em .zip.");
  }

  const rootHandle = await window.showDirectoryPicker({ mode: "readwrite" });
  const { entradas, slugsAtivos, resumo } = montarArquivosPublicacao(catalogo, capasMap);

  for (const entrada of entradas) {
    await gravarArquivoEmDiretorio(rootHandle, entrada.path, entrada.data);
  }

  // Remove páginas HTML antigas em livros/ que foram removidas do catálogo
  let paginasRemovidas = 0;
  try {
    const livrosDir = await rootHandle.getDirectoryHandle("livros", { create: false });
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
    pasta: rootHandle.name,
  };
}

export async function importarCatalogoDeArquivo(arquivo) {
  if (!arquivo) throw new Error("Nenhum arquivo selecionado.");
  const texto = await arquivo.text();
  let json;
  try {
    json = JSON.parse(texto);
  } catch {
    throw new Error("O arquivo selecionado não é um JSON válido.");
  }
  if (!json || typeof json !== "object") {
    throw new Error("Estrutura do catalog.json inválida.");
  }
  return normalizarCatalogo(json);
}
