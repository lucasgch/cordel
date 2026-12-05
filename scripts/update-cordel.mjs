#!/usr/bin/env node
/**
 * Atualiza o motor do Cordel (HTML, CSS, JS, scripts e workflows) a partir do repositório
 * upstream sem sobrescrever data/catalog.json, capas/, CNAME nem assets/hero.jpg.
 *
 * Uso:
 *   node scripts/update-cordel.mjs
 *   node scripts/update-cordel.mjs --ref v1.0.0
 *   node scripts/update-cordel.mjs --repo lucasgch/cordel --ref main --dry-run
 */
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");

const ARQUIVOS_MOTOR = [
  "index.html",
  "livro.html",
  "comunidade.html",
  "studio.html",
  "LICENSE",
  "CONTRIBUTING.md",
  "CODE_OF_CONDUCT.md",
  ".gitattributes",
  ".github/workflows/pages.yml",
  ".github/workflows/update-cordel.yml",
];

const DIRETORIOS_MOTOR = ["css", "js", "scripts"];

const RE_UPSTREAM_REPO = /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/;
const RE_UPSTREAM_REF = /^[a-zA-Z0-9._/-]+$/;

function validarRepo(repo) {
  if (!RE_UPSTREAM_REPO.test(repo) || repo.includes("..")) {
    throw new Error(`Repositório inválido: "${repo}". Use o formato usuario/repositorio.`);
  }
}

function validarRef(ref) {
  if (
    !RE_UPSTREAM_REF.test(ref) ||
    ref.startsWith("-") ||
    ref.includes("..") ||
    ref.startsWith("/") ||
    ref.endsWith("/")
  ) {
    throw new Error(
      `Referência inválida: "${ref}". Informe uma branch ou tag válida (sem ".." nem "-" inicial).`
    );
  }
}

function analisarArgs(argv) {
  const opts = {
    repo: "lucasgch/cordel",
    ref: "main",
    dryRun: false,
    force: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      opts.help = true;
    } else if (arg === "--dry-run") {
      opts.dryRun = true;
    } else if (arg === "--force") {
      opts.force = true;
    } else if (arg === "--repo" && argv[i + 1]) {
      opts.repo = argv[++i].trim();
    } else if (arg === "--ref" && argv[i + 1]) {
      opts.ref = argv[++i].trim();
    } else {
      throw new Error(`Argumento desconhecido: ${arg}`);
    }
  }
  return opts;
}

function mostrarAjuda() {
  console.log(`Cordel — Atualizador seguro do motor (preserva seu catálogo e capas)

Uso:
  node scripts/update-cordel.mjs [opções]

Opções:
  --repo <usuario/repo>  Repositório de origem (padrão: lucasgch/cordel)
  --ref <branch|tag>     Branch ou tag de release (padrão: main)
  --dry-run              Simula a atualização sem alterar arquivos locais
  --force                Permite executar mesmo se origin apontar para o upstream
  -h, --help             Exibe esta ajuda
`);
}

function obterOriginUrl() {
  try {
    return execFileSync("git", ["remote", "get-url", "origin"], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
}

function sincronizarDiretorio(origem, destino, dryRun) {
  if (!existsSync(origem)) return;
  if (dryRun) {
    console.log(`  [dry-run] sincronizaria diretório: ${destino.replace(`${ROOT}/`, "")}/`);
    return;
  }
  rmSync(destino, { recursive: true, force: true });
  cpSync(origem, destino, { recursive: true });
}

function copiarArquivo(origem, destino, dryRun) {
  if (!existsSync(origem)) return;
  if (dryRun) {
    console.log(`  [dry-run] atualizaria arquivo: ${destino.replace(`${ROOT}/`, "")}`);
    return;
  }
  mkdirSync(dirname(destino), { recursive: true });
  cpSync(origem, destino);
}

function main() {
  const opts = analisarArgs(process.argv.slice(2));
  if (opts.help) {
    mostrarAjuda();
    return;
  }

  validarRepo(opts.repo);
  validarRef(opts.ref);

  const originUrl = obterOriginUrl();
  if (!opts.force && originUrl.toLowerCase().includes(opts.repo.toLowerCase())) {
    throw new Error(
      `O remote "origin" deste repositório já aponta para ${opts.repo}. Execute este script na pasta da sua estante (ou passe --force).`
    );
  }

  const dirTemp = mkdtempSync(join(tmpdir(), "cordel-update-"));
  const repoUrl = `https://github.com/${opts.repo}.git`;

  try {
    console.log(`[Cordel] Baixando ${opts.repo}@${opts.ref}…`);
    execFileSync("git", ["clone", "--depth", "1", "--branch", opts.ref, "--", repoUrl, dirTemp], {
      stdio: ["ignore", "pipe", "pipe"],
    });

    const sha = execFileSync("git", ["-C", dirTemp, "rev-parse", "--short", "HEAD"], {
      encoding: "utf8",
    }).trim();

    console.log(`[Cordel] Origem pronta (${opts.repo}@${sha}). Aplicando apenas arquivos do motor…`);

    for (const rel of ARQUIVOS_MOTOR) {
      copiarArquivo(join(dirTemp, rel), join(ROOT, rel), opts.dryRun);
    }

    for (const dir of DIRETORIOS_MOTOR) {
      sincronizarDiretorio(join(dirTemp, dir), join(ROOT, dir), opts.dryRun);
    }

    // Assets: atualiza fontes e favicon, preservando assets/hero.jpg caso personalizado
    sincronizarDiretorio(join(dirTemp, "assets/fonts"), join(ROOT, "assets/fonts"), opts.dryRun);
    copiarArquivo(join(dirTemp, "assets/favicon.svg"), join(ROOT, "assets/favicon.svg"), opts.dryRun);
    if (!existsSync(join(ROOT, "assets/hero.jpg"))) {
      copiarArquivo(join(dirTemp, "assets/hero.jpg"), join(ROOT, "assets/hero.jpg"), opts.dryRun);
    }

    if (opts.dryRun) {
      console.log("\n[Cordel] Modo --dry-run concluído. Nenhum arquivo foi modificado.");
      return;
    }

    // Regenera livros/*.html e feed.xml a partir do data/catalog.json local
    if (existsSync(join(ROOT, "data/catalog.json"))) {
      console.log("[Cordel] Regenerando livros/*.html e feed.xml a partir do seu data/catalog.json…");
      try {
        execFileSync(process.execPath, [join(ROOT, "scripts/sync-static.mjs")], {
          cwd: ROOT,
          stdio: "inherit",
        });
      } catch {
        console.warn(
          "[Cordel] Aviso: não foi possível rodar scripts/sync-static.mjs com esta versão do Node (requer Node 22+). Você pode regenerar livros/*.html abrindo o Estúdio e gravando na pasta local."
        );
      }
    }

    console.log(`
[Cordel] Motor atualizado para ${opts.repo}@${sha}!
Preservados intactos: data/catalog.json, capas/ e assets/hero.jpg.

Próximos passos:
  git status
  git add .
  git commit -m "chore: atualiza motor do Cordel (${sha})"
  git push
`);
  } finally {
    rmSync(dirTemp, { recursive: true, force: true });
  }
}

try {
  main();
} catch (erro) {
  console.error(`[Cordel] Erro: ${erro?.message || erro}`);
  process.exit(1);
}
