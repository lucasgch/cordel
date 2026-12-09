#!/usr/bin/env node
/**
 * Sincroniza (ou valida em modo somente leitura com --check) os arquivos estáticos
 * gerados a partir de data/catalog.json: livros/*.html e feed.xml.
 *
 * Uso:
 *   node scripts/sync-static.mjs          # Gera/atualiza livros/*.html e feed.xml
 *   node scripts/sync-static.mjs --check  # Valida integridade e paridade sem alterar disco
 */
import { mkdir, readdir, readFile, stat, unlink, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import {
  ehAmbienteLocal,
  gerarSlug,
  normalizarCatalogo,
  sanitizarCaminhoRelativoSeguro,
  sanitizarUrlExterna,
} from "../js/lib/schema.js";
import { gerarFeedAtom, gerarHtmlPaginaLivro } from "../js/lib/static-templates.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, "..");

function caminhoContidoEm(destino, diretorioBase) {
  const base = resolve(diretorioBase);
  return destino.startsWith(`${base}${sep}`);
}

async function ehArquivoRegular(caminhoAbsoluto) {
  try {
    const info = await stat(caminhoAbsoluto);
    return info.isFile();
  } catch {
    return false;
  }
}

export function analisarArgumentos(argv = []) {
  const opcoes = { check: false, help: false };
  for (const arg of argv) {
    if (arg === "--check") {
      opcoes.check = true;
    } else if (arg === "--help" || arg === "-h") {
      opcoes.help = true;
    } else {
      throw new Error(`Argumento desconhecido: "${arg}". Use --check ou --help.`);
    }
  }
  return opcoes;
}

/**
 * Valida o objeto bruto de data/catalog.json ANTES da normalização,
 * impedindo que normalizarCatalogo mascare slugs duplicados, slugs inválidos
 * ou capas locais ausentes em disco.
 */
export async function validarCatalogoBruto(dados, { rootDir = ROOT } = {}) {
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

  const permitirHttpLocal = ehAmbienteLocal();
  const slugsVistos = new Map();

  for (let i = 0; i < itensBrutos.length; i += 1) {
    const item = itensBrutos[i];
    const numero = i + 1;

    if (!item || typeof item !== "object" || Array.isArray(item)) {
      erros.push(`Item #${numero} em data/catalog.json deve ser um objeto.`);
      continue;
    }

    const titulo = String(item.title || item.nome || "").trim() || `Item #${numero}`;
    const slugInformado =
      item.slug === undefined || item.slug === null ? "" : String(item.slug).trim();

    if (slugInformado) {
      const slugCanonico = gerarSlug(slugInformado);
      if (slugInformado !== slugCanonico) {
        erros.push(
          `Item #${numero} ("${titulo}"): slug inválido ou não canônico "${slugInformado}" (esperado "${slugCanonico}").`
        );
      }
    }

    const slugEfetivo = gerarSlug(slugInformado || item.title || item.nome);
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
              `Item #${numero} ("${slugEfetivo}"): capa local ausente em disco: "${caminhoSeguro}".`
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
 * - Valida data/catalog.json bruto (JSON, schema básico, slugs únicos, capas locais existentes);
 * - Valida paridade exata de livros/*.html e feed.xml contra a saída gerada;
 * - Detecta arquivos faltantes, desatualizados (drift) ou órfãos em livros/.
 */
export async function verificarEstaticos({ rootDir = ROOT } = {}) {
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

  const validacaoBruta = await validarCatalogoBruto(dadosBrutos, { rootDir: raiz });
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

    const htmlEsperado = gerarHtmlPaginaLivro(item, catalogo.store);
    let htmlAtual;
    try {
      htmlAtual = await readFile(destino, "utf8");
    } catch (erro) {
      if (erro?.code === "ENOENT") {
        erros.push(`Arquivo ausente: livros/${nomeArquivo}`);
      } else {
        erros.push(`Erro ao ler livros/${nomeArquivo}: ${erro.message}`);
      }
      continue;
    }

    if (htmlAtual !== htmlEsperado) {
      erros.push(`Arquivo desatualizado (drift): livros/${nomeArquivo}`);
    }
  }

  try {
    const arquivosExistentes = await readdir(dirLivros, { withFileTypes: true });
    for (const entrada of arquivosExistentes) {
      if (entrada.name.endsWith(".html") && !slugsAtivos.has(entrada.name)) {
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
    const xmlAtual = await readFile(caminhoFeed, "utf8");
    if (xmlAtual !== xmlEsperado) {
      erros.push("Arquivo desatualizado (drift): feed.xml");
    }
  } catch (erro) {
    if (erro?.code === "ENOENT") {
      erros.push("Arquivo ausente: feed.xml");
    } else {
      erros.push(`Erro ao ler feed.xml: ${erro.message}`);
    }
  }

  return {
    ok: erros.length === 0,
    erros,
    totalItens: catalogo.items.length,
  };
}

export async function sincronizarEstaticos({ rootDir = ROOT } = {}) {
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

  return {
    totalItens: catalogo.items.length,
    removidos,
  };
}

export async function executarCli(
  argv = process.argv.slice(2),
  { rootDir = ROOT, log = console.log, error = console.error } = {}
) {
  const opcoes = analisarArgumentos(argv);

  if (opcoes.help) {
    log(
      "Uso: node scripts/sync-static.mjs [--check]\n" +
        "  (sem flags)  Regenera livros/*.html e feed.xml a partir de data/catalog.json.\n" +
        "  --check      Valida data/catalog.json, capas locais e paridade exata sem alterar arquivos."
    );
    return 0;
  }

  if (opcoes.check) {
    const resultado = await verificarEstaticos({ rootDir });
    if (!resultado.ok) {
      error(
        `[Cordel] Falha na verificação estática (${resultado.erros.length} divergência(s) encontrada(s)):`
      );
      for (const erro of resultado.erros) {
        error(`  - ${erro}`);
      }
      error(
        "[Cordel] Execute `node scripts/sync-static.mjs` (ou corrija data/catalog.json) e tente novamente."
      );
      return 1;
    }

    log(
      `[Cordel] Verificação estática OK: data/catalog.json válido e paridade exata confirmada para ${resultado.totalItens} páginas em livros/ + feed.xml.`
    );
    return 0;
  }

  const { totalItens } = await sincronizarEstaticos({ rootDir });
  log(
    `[Cordel] Sincronização concluída: ${totalItens} páginas em livros/ + feed.xml gerados a partir de data/catalog.json.`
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
