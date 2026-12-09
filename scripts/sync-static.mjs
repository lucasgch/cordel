#!/usr/bin/env node
/**
 * Sincroniza (ou valida em modo somente leitura com --check) os arquivos estáticos
 * gerados a partir de data/catalog.json: livros/*.html, feed.xml e (opcionalmente
 * via --sync-root-meta) os metadados estáticos de rel="me"/OpenGraph no index.html.
 *
 * Uso:
 *   node scripts/sync-static.mjs                   # Gera/atualiza livros/*.html e feed.xml
 *   node scripts/sync-static.mjs --sync-root-meta  # Também injeta rel="me" e OpenGraph no index.html
 *   node scripts/sync-static.mjs --check           # Valida integridade e paridade sem alterar disco
 */
import { lstat, mkdir, readdir, readFile, unlink, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import {
  gerarSlug,
  normalizarCatalogo,
  sanitizarCaminhoRelativoSeguro,
  sanitizarUrlExterna,
} from "../js/lib/schema.js";
import {
  gerarFeedAtom,
  gerarHtmlPaginaLivro,
  injetarMetaLojaNoIndexHtml,
} from "../js/lib/static-templates.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, "..");

function caminhoContidoEm(destino, diretorioBase) {
  const base = resolve(diretorioBase);
  return destino.startsWith(`${base}${sep}`);
}

/**
 * Verifica com lstat (sem seguir symlinks) se o caminho aponta para um arquivo regular.
 */
async function ehArquivoRegular(caminhoAbsoluto) {
  try {
    const info = await lstat(caminhoAbsoluto);
    return info.isFile();
  } catch {
    return false;
  }
}

export function analisarArgumentos(argv = []) {
  const opcoes = { check: false, syncRootMeta: false, help: false };
  for (const arg of argv) {
    if (arg === "--check") {
      opcoes.check = true;
    } else if (arg === "--sync-root-meta") {
      opcoes.syncRootMeta = true;
    } else if (arg === "--help" || arg === "-h") {
      opcoes.help = true;
    } else {
      throw new Error(
        `Argumento desconhecido: "${arg}". Use --check, --sync-root-meta ou --help.`
      );
    }
  }
  return opcoes;
}

/**
 * Valida o objeto bruto de data/catalog.json ANTES da normalização,
 * impedindo que normalizarCatalogo mascare slugs duplicados, slugs inválidos
 * ou capas locais ausentes em disco.
 *
 * Por padrão exige URLs externas estritamente HTTPS (`permitirHttpLocal = false`),
 * evitando que URLs http://localhost passem na validação estática em Node.js / CI.
 */
export async function validarCatalogoBruto(
  dados,
  { rootDir = ROOT, permitirHttpLocal = false } = {}
) {
  const erros = [];
  const raiz = resolve(rootDir);

  if (!dados || typeof dados !== "object" || Array.isArray(dados)) {
    return {
      ok: false,
      erros: ["data/catalog.json deve conter um objeto JSON na raiz."],
    };
  }

  if (!dados.store || typeof dados.store !== "object" || Array.isArray(dados.store)) {
    erros.push('Campo obrigatório "store" ausente ou inválido em data/catalog.json.');
  }

  const itensBrutos = Array.isArray(dados.items)
    ? dados.items
    : Array.isArray(dados.books)
      ? dados.books
      : null;

  if (!itensBrutos) {
    erros.push('Campo obrigatório "items" deve ser um array em data/catalog.json.');
    return { ok: false, erros };
  }

  const slugsVistos = new Map();

  for (let i = 0; i < itensBrutos.length; i += 1) {
    const item = itensBrutos[i];
    const numero = i + 1;

    if (!item || typeof item !== "object" || Array.isArray(item)) {
      erros.push(`Item #${numero} em data/catalog.json deve ser um objeto.`);
      continue;
    }

    const titulo = String(item.title || item.nome || "").trim() || `Item #${numero}`;
    const slugPresente = item.slug !== undefined && item.slug !== null && item.slug !== "";

    if (slugPresente) {
      if (typeof item.slug !== "string" || item.slug !== gerarSlug(item.slug)) {
        erros.push(
          `Item #${numero} ("${titulo}"): slug inválido ou não canônico ${JSON.stringify(item.slug)}.`
        );
      }
    }

    const slugEfetivo = gerarSlug(
      (typeof item.slug === "string" && item.slug.trim()) || item.title || item.nome
    );
    if (slugsVistos.has(slugEfetivo)) {
      const primeiroIndice = slugsVistos.get(slugEfetivo);
      erros.push(
        `Slug duplicado em data/catalog.json: "${slugEfetivo}" (itens #${primeiroIndice + 1} e #${numero}).`
      );
    } else {
      slugsVistos.set(slugEfetivo, i);
    }

    const rawImage =
      item.image === undefined || item.image === null ? "" : String(item.image).trim();

    if (rawImage) {
      const urlExterna = sanitizarUrlExterna(rawImage, { permitirHttpLocal });
      if (!urlExterna) {
        const caminhoSeguro = sanitizarCaminhoRelativoSeguro(rawImage, ["capas/", "assets/"]);
        if (!caminhoSeguro) {
          erros.push(
            `Item #${numero} ("${slugEfetivo}"): caminho de capa inválido ou inseguro "${rawImage}" (permitido: ./capas/*, ./assets/* ou URL https://).`
          );
        } else {
          const destinoCapa = resolve(raiz, caminhoSeguro);
          if (!caminhoContidoEm(destinoCapa, raiz) || !(await ehArquivoRegular(destinoCapa))) {
            erros.push(
              `Item #${numero} ("${slugEfetivo}"): capa local ausente ou não é arquivo regular em disco: "${caminhoSeguro}".`
            );
          }
        }
      }
    } else {
      const destinoFallback = resolve(raiz, "./assets/hero.jpg");
      if (!(await ehArquivoRegular(destinoFallback))) {
        erros.push(
          `Item #${numero} ("${slugEfetivo}"): capa padrão de fallback ausente em disco: "./assets/hero.jpg".`
        );
      }
    }
  }

  return { ok: erros.length === 0, erros };
}

/**
 * Executa validação estritamente somente leitura:
 * - Valida data/catalog.json bruto (JSON, schema básico, slugs únicos, capas locais regulares);
 * - Valida paridade exata de livros/*.html e feed.xml contra a saída gerada;
 * - Detecta arquivos faltantes, desatualizados (drift), órfãos ou entradas não-arquivo em livros/.
 */
export async function verificarEstaticos({
  rootDir = ROOT,
  permitirHttpLocal = false,
  syncRootMeta = false,
} = {}) {
  const raiz = resolve(rootDir);
  const erros = [];
  const caminhoCatalogo = resolve(raiz, "data/catalog.json");

  let conteudoBruto;
  try {
    conteudoBruto = await readFile(caminhoCatalogo, "utf8");
  } catch (erro) {
    return {
      ok: false,
      erros: [`Não foi possível ler data/catalog.json: ${erro.message}`],
      totalItens: 0,
    };
  }

  let dadosBrutos;
  try {
    dadosBrutos = JSON.parse(conteudoBruto);
  } catch (erro) {
    return {
      ok: false,
      erros: [`JSON inválido em data/catalog.json: ${erro.message}`],
      totalItens: 0,
    };
  }

  const validacaoBruta = await validarCatalogoBruto(dadosBrutos, {
    rootDir: raiz,
    permitirHttpLocal,
  });
  erros.push(...validacaoBruta.erros);

  if (
    !dadosBrutos ||
    typeof dadosBrutos !== "object" ||
    Array.isArray(dadosBrutos) ||
    (!Array.isArray(dadosBrutos.items) && !Array.isArray(dadosBrutos.books))
  ) {
    return { ok: false, erros, totalItens: 0 };
  }

  const catalogo = normalizarCatalogo(dadosBrutos);
  const dirLivros = resolve(raiz, "livros");
  const slugsAtivos = new Set();

  for (const item of catalogo.items) {
    const nomeArquivo = `${item.slug}.html`;
    slugsAtivos.add(nomeArquivo);
    const destino = resolve(dirLivros, nomeArquivo);
    if (!caminhoContidoEm(destino, dirLivros)) {
      erros.push(`Caminho de saída bloqueado por segurança: livros/${nomeArquivo}`);
      continue;
    }

    let infoDestino;
    try {
      infoDestino = await lstat(destino);
    } catch (erro) {
      if (erro?.code === "ENOENT") {
        erros.push(`Arquivo ausente: livros/${nomeArquivo}`);
      } else {
        erros.push(`Erro ao inspecionar livros/${nomeArquivo}: ${erro.message}`);
      }
      continue;
    }

    if (!infoDestino.isFile()) {
      erros.push(
        `Entrada não-arquivo (diretório ou symlink) bloqueada em livros/: livros/${nomeArquivo}`
      );
      continue;
    }

    const htmlEsperado = gerarHtmlPaginaLivro(item, catalogo.store);
    let htmlAtual;
    try {
      htmlAtual = await readFile(destino, "utf8");
    } catch (erro) {
      erros.push(`Erro ao ler livros/${nomeArquivo}: ${erro.message}`);
      continue;
    }

    if (htmlAtual !== htmlEsperado) {
      erros.push(`Arquivo desatualizado (drift): livros/${nomeArquivo}`);
    }
  }

  try {
    const arquivosExistentes = await readdir(dirLivros, { withFileTypes: true });
    for (const entrada of arquivosExistentes) {
      if (!entrada.name.endsWith(".html")) continue;
      if (!entrada.isFile()) {
        if (!slugsAtivos.has(entrada.name)) {
          erros.push(
            `Entrada não-arquivo (diretório ou symlink) bloqueada em livros/: livros/${entrada.name}`
          );
        }
        continue;
      }
      if (!slugsAtivos.has(entrada.name)) {
        erros.push(`Arquivo órfão em livros/: livros/${entrada.name}`);
      }
    }
  } catch (erro) {
    if (erro?.code !== "ENOENT") {
      erros.push(`Erro ao inspecionar diretório livros/: ${erro.message}`);
    }
  }

  const caminhoFeed = resolve(raiz, "feed.xml");
  const xmlEsperado = gerarFeedAtom(catalogo);
  try {
    const infoFeed = await lstat(caminhoFeed);
    if (!infoFeed.isFile()) {
      erros.push("Entrada não-arquivo (diretório ou symlink) bloqueada: feed.xml");
    } else {
      const xmlAtual = await readFile(caminhoFeed, "utf8");
      if (xmlAtual !== xmlEsperado) {
        erros.push("Arquivo desatualizado (drift): feed.xml");
      }
    }
  } catch (erro) {
    if (erro?.code === "ENOENT") {
      erros.push("Arquivo ausente: feed.xml");
    } else {
      erros.push(`Erro ao ler feed.xml: ${erro.message}`);
    }
  }

  if (syncRootMeta) {
    const caminhoIndex = resolve(raiz, "index.html");
    try {
      const infoIndex = await lstat(caminhoIndex);
      if (!infoIndex.isFile()) {
        erros.push("Entrada não-arquivo (diretório ou symlink) bloqueada: index.html");
      } else {
        const htmlIndexAtual = await readFile(caminhoIndex, "utf8");
        const htmlIndexEsperado = injetarMetaLojaNoIndexHtml(htmlIndexAtual, catalogo.store, {
          permitirHttpLocal,
        });
        if (htmlIndexAtual !== htmlIndexEsperado) {
          erros.push("Arquivo desatualizado (drift): index.html");
        }
      }
    } catch (erro) {
      if (erro?.code === "ENOENT") {
        erros.push("Arquivo ausente: index.html");
      } else {
        erros.push(`Erro ao validar metadados raiz em index.html: ${erro.message}`);
      }
    }
  }

  return {
    ok: erros.length === 0,
    erros,
    totalItens: catalogo.items.length,
  };
}

/**
 * Injeta (ou atualiza de forma idempotente) o bloco delimitado de rel="me" e OpenGraph
 * em index.html a partir de data/catalog.json, bloqueando symlinks via lstat.
 */
export async function sincronizarMetaRaiz({
  rootDir = ROOT,
  catalogo = null,
  permitirHttpLocal = false,
} = {}) {
  const raiz = resolve(rootDir);
  const cat =
    catalogo ||
    normalizarCatalogo(JSON.parse(await readFile(resolve(raiz, "data/catalog.json"), "utf8")));
  const caminhoIndex = resolve(raiz, "index.html");
  const infoIndex = await lstat(caminhoIndex);
  if (!infoIndex.isFile()) {
    throw new Error("Entrada não-arquivo (diretório ou symlink) bloqueada: index.html");
  }
  const htmlAtual = await readFile(caminhoIndex, "utf8");
  const htmlAtualizado = injetarMetaLojaNoIndexHtml(htmlAtual, cat.store, {
    permitirHttpLocal,
  });
  const atualizado = htmlAtualizado !== htmlAtual;
  if (atualizado) {
    await writeFile(caminhoIndex, htmlAtualizado, "utf8");
  }
  return { atualizado };
}

export async function sincronizarEstaticos({
  rootDir = ROOT,
  syncRootMeta = false,
  permitirHttpLocal = false,
} = {}) {
  const raiz = resolve(rootDir);
  const caminhoCatalogo = resolve(raiz, "data/catalog.json");
  const conteudoBruto = await readFile(caminhoCatalogo, "utf8");
  const catalogo = normalizarCatalogo(JSON.parse(conteudoBruto));

  const dirLivros = resolve(raiz, "livros");
  await mkdir(dirLivros, { recursive: true });

  const slugsAtivos = new Set();
  for (const item of catalogo.items) {
    const nomeArquivo = `${item.slug}.html`;
    slugsAtivos.add(nomeArquivo);
    const html = gerarHtmlPaginaLivro(item, catalogo.store);
    const destino = resolve(dirLivros, nomeArquivo);
    if (!caminhoContidoEm(destino, dirLivros)) {
      throw new Error(`Caminho de saída bloqueado por segurança: ${nomeArquivo}`);
    }
    await writeFile(destino, html, "utf8");
  }

  // Remove páginas antigas de livros removidos do catálogo
  let removidos = 0;
  const arquivosExistentes = await readdir(dirLivros, { withFileTypes: true });
  for (const entrada of arquivosExistentes) {
    if (entrada.isFile() && entrada.name.endsWith(".html") && !slugsAtivos.has(entrada.name)) {
      await unlink(resolve(dirLivros, entrada.name));
      removidos += 1;
    }
  }

  const xmlFeed = gerarFeedAtom(catalogo);
  await writeFile(resolve(raiz, "feed.xml"), xmlFeed, "utf8");

  let metaRaizAtualizada = false;
  if (syncRootMeta) {
    const resMeta = await sincronizarMetaRaiz({
      rootDir: raiz,
      catalogo,
      permitirHttpLocal,
    });
    metaRaizAtualizada = resMeta.atualizado;
  }

  return {
    totalItens: catalogo.items.length,
    removidos,
    metaRaizAtualizada,
  };
}

export async function executarCli(
  argv = process.argv.slice(2),
  { rootDir = ROOT, log = console.log, error = console.error } = {}
) {
  const opcoes = analisarArgumentos(argv);

  if (opcoes.help) {
    log(
      "Uso: node scripts/sync-static.mjs [--check] [--sync-root-meta]\n" +
        "  (sem flags)       Regenera livros/*.html e feed.xml a partir de data/catalog.json.\n" +
        "  --sync-root-meta  Também injeta rel=\"me\", canonical e OpenGraph estáticos no index.html.\n" +
        "  --check           Valida data/catalog.json, capas locais e paridade exata sem alterar arquivos."
    );
    return 0;
  }

  if (opcoes.check) {
    const resultado = await verificarEstaticos({
      rootDir,
      syncRootMeta: opcoes.syncRootMeta,
    });
    if (!resultado.ok) {
      error(
        `[Cordel] Falha na verificação estática (${resultado.erros.length} divergência(s) encontrada(s)):`
      );
      for (const erro of resultado.erros) {
        error(`  - ${erro}`);
      }
      const comandoSugerido = opcoes.syncRootMeta
        ? "node scripts/sync-static.mjs --sync-root-meta"
        : "node scripts/sync-static.mjs";
      error(
        `[Cordel] Execute \`${comandoSugerido}\` (ou corrija data/catalog.json) e tente novamente.`
      );
      return 1;
    }

    log(
      `[Cordel] Verificação estática OK: data/catalog.json válido e paridade exata confirmada para ${resultado.totalItens} páginas em livros/ + feed.xml${opcoes.syncRootMeta ? " + metadados raiz em index.html" : ""}.`
    );
    return 0;
  }

  const { totalItens } = await sincronizarEstaticos({
    rootDir,
    syncRootMeta: opcoes.syncRootMeta,
  });
  log(
    `[Cordel] Sincronização concluída: ${totalItens} páginas em livros/ + feed.xml${opcoes.syncRootMeta ? " + metadados raiz em index.html" : ""} gerados a partir de data/catalog.json.`
  );
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === __filename) {
  executarCli(process.argv.slice(2))
    .then((codigoSaida) => {
      if (codigoSaida !== 0) {
        process.exit(codigoSaida);
      }
    })
    .catch((erro) => {
      console.error("[Cordel] Erro ao sincronizar arquivos estáticos:", erro?.message || erro);
      process.exit(1);
    });
}
