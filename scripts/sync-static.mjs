#!/usr/bin/env node
import { readFile, writeFile, mkdir, readdir, unlink } from "node:fs/promises";
import { resolve, dirname, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { normalizarCatalogo } from "../js/lib/schema.js";
import { gerarHtmlPaginaLivro, gerarFeedAtom } from "../js/lib/static-templates.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");

async function main() {
  const caminhoCatalogo = resolve(ROOT, "data/catalog.json");
  const conteudoBruto = await readFile(caminhoCatalogo, "utf8");
  const catalogo = normalizarCatalogo(JSON.parse(conteudoBruto));

  const dirLivros = resolve(ROOT, "livros");
  await mkdir(dirLivros, { recursive: true });

  const slugsAtivos = new Set();
  for (const item of catalogo.items) {
    const nomeArquivo = `${item.slug}.html`;
    slugsAtivos.add(nomeArquivo);
    const html = gerarHtmlPaginaLivro(item, catalogo.store);
    const destino = resolve(dirLivros, nomeArquivo);
    if (!destino.startsWith(`${dirLivros}${sep}`)) {
      throw new Error(`Caminho de saída bloqueado por segurança: ${nomeArquivo}`);
    }
    await writeFile(destino, html, "utf8");
  }

  // Remove páginas antigas de livros removidos do catálogo
  const arquivosExistentes = await readdir(dirLivros);
  for (const arquivo of arquivosExistentes) {
    if (arquivo.endsWith(".html") && !slugsAtivos.has(arquivo)) {
      await unlink(resolve(dirLivros, arquivo));
    }
  }

  const xmlFeed = gerarFeedAtom(catalogo);
  await writeFile(resolve(ROOT, "feed.xml"), xmlFeed, "utf8");

  console.log(
    `[Cordel] Sincronização concluída: ${catalogo.items.length} páginas em livros/ + feed.xml gerados a partir de data/catalog.json.`
  );
}

main().catch((erro) => {
  console.error("[Cordel] Erro ao sincronizar arquivos estáticos:", erro);
  process.exit(1);
});
