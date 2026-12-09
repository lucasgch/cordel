#!/usr/bin/env node
/**
 * Atualiza o motor do Cordel (HTML, CSS, JS, scripts, documentação de governança/segurança
 * e workflows de operação) a partir do repositório upstream usando o manifesto único
 * scripts/engine-manifest.json, sem sobrescrever data/catalog.json, capas/, CNAME nem
 * assets/hero.jpg personalizado.
 *
 * Nota arquitetural: `.github/workflows/ci.yml` e `tests/` ficam intencionalmente fora do
 * manifesto porque forks de estantes finais gerenciam seu próprio conteúdo e não precisam
 * executar a suíte de desenvolvimento do motor upstream a cada edição do acervo (além de
 * `update-cordel.yml` rodar com `--no-workflows` por limitação de escopo do GITHUB_TOKEN).
 *
 * Uso:
 *   node scripts/update-cordel.mjs
 *   node scripts/update-cordel.mjs --ref v1.0.0
 *   node scripts/update-cordel.mjs --repo lucasgch/cordel --ref main --dry-run
 */
import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, "..");
const MANIFEST_REL_PATH = "scripts/engine-manifest.json";

const RE_UPSTREAM_OWNER = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,38})$/;
const RE_UPSTREAM_REPO_NAME = /^[a-zA-Z0-9_.-]{1,100}$/;
const RE_UPSTREAM_REF = /^[a-zA-Z0-9._/-]+$/;
const RE_GIT_SHA = /^[0-9a-f]{4,40}$/i;
const CAMINHOS_PROTEGIDOS = new Set(["data", "capas", "CNAME", ".git"]);

export function validarRepo(repo) {
  const bruto = String(repo || "").trim();
  const partes = bruto.split("/");
  if (partes.length !== 2) {
    throw new Error(`Repositório inválido: "${repo}". Use o formato usuario/repositorio.`);
  }
  const [owner, nome] = partes;
  if (
    owner === "." ||
    owner === ".." ||
    nome === "." ||
    nome === ".." ||
    bruto.includes("..") ||
    !RE_UPSTREAM_OWNER.test(owner) ||
    !RE_UPSTREAM_REPO_NAME.test(nome)
  ) {
    throw new Error(`Repositório inválido: "${repo}". Use o formato usuario/repositorio.`);
  }
}

export function extrairRepoDeOriginUrl(originUrl) {
  const limpo = String(originUrl || "").trim();
  if (!limpo) return "";
  const matchHttps = limpo.match(
    /^https?:\/\/(?:[^/@]+@)?github\.com\/([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/i
  );
  if (matchHttps) {
    return `${matchHttps[1]}/${matchHttps[2]}`.toLowerCase();
  }
  const matchSsh = limpo.match(
    /^(?:ssh:\/\/)?git@github\.com[:/]([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/i
  );
  if (matchSsh) {
    return `${matchSsh[1]}/${matchSsh[2]}`.toLowerCase();
  }
  return "";
}

export function ehMesmoRepositorio(repoA, repoB) {
  const a = String(repoA || "").trim().toLowerCase();
  const b = String(repoB || "").trim().toLowerCase();
  return Boolean(a && b && a === b);
}

export function validarRef(ref) {
  const limpa = String(ref || "");
  if (
    !RE_UPSTREAM_REF.test(limpa) ||
    limpa.startsWith("-") ||
    limpa.includes("..") ||
    limpa.startsWith("/") ||
    limpa.endsWith("/")
  ) {
    throw new Error(
      `Referência inválida: "${ref}". Informe uma branch ou tag válida (sem ".." nem "-" inicial).`
    );
  }
}

export function validarCaminhoManifesto(caminho, { permitirGithub = false } = {}) {
  const limpo = String(caminho || "").trim();
  if (
    !limpo ||
    limpo.startsWith("/") ||
    limpo.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(limpo)
  ) {
    throw new Error(`Caminho inválido no manifesto do motor: "${caminho}".`);
  }
  const segmentos = limpo.split("/");
  if (segmentos.some((seg) => !seg || seg === "." || seg === "..")) {
    throw new Error(`Caminho inseguro no manifesto do motor: "${caminho}".`);
  }
  if (CAMINHOS_PROTEGIDOS.has(segmentos[0])) {
    throw new Error(
      `Caminho protegido de conteúdo do usuário não pode constar no manifesto do motor: "${caminho}".`
    );
  }
  if (segmentos[0] === ".github") {
    if (!permitirGithub || segmentos[1] !== "workflows" || segmentos.length !== 3) {
      throw new Error(
        `Caminho em .github/ só é permitido em workflowFiles (.github/workflows/<arquivo>): "${caminho}".`
      );
    }
  }
  const destino = resolve(ROOT, limpo);
  if (!destino.startsWith(`${ROOT}${sep}`)) {
    throw new Error(`Caminho fora da raiz do projeto bloqueado: "${caminho}".`);
  }
  return limpo;
}

export function garantirSemSymlinks(caminhoOrigem) {
  if (!existsSync(caminhoOrigem)) return;
  const stat = lstatSync(caminhoOrigem);
  if (stat.isSymbolicLink()) {
    throw new Error(`Symlink bloqueado por segurança na origem: "${caminhoOrigem}".`);
  }
  if (stat.isDirectory()) {
    for (const entrada of readdirSync(caminhoOrigem, { withFileTypes: true })) {
      const filho = join(caminhoOrigem, entrada.name);
      if (entrada.isSymbolicLink()) {
        throw new Error(`Symlink bloqueado por segurança na origem: "${filho}".`);
      }
      if (entrada.isDirectory()) {
        garantirSemSymlinks(filho);
      }
    }
  }
}

export function carregarManifesto(baseDir = ROOT) {
  const caminhoManifesto = join(baseDir, MANIFEST_REL_PATH);
  const bruto = JSON.parse(readFileSync(caminhoManifesto, "utf8"));

  const lerLista = (chave, { permitirGithub = false } = {}) => {
    const lista = bruto?.[chave];
    if (!Array.isArray(lista)) {
      throw new Error(`Manifesto inválido (${MANIFEST_REL_PATH}): campo "${chave}" deve ser um array.`);
    }
    return lista.map((item) => validarCaminhoManifesto(item, { permitirGithub }));
  };

  return {
    files: lerLista("files"),
    workflowFiles: lerLista("workflowFiles", { permitirGithub: true }),
    directories: lerLista("directories"),
    assetDirectories: lerLista("assetDirectories"),
    assetFiles: lerLista("assetFiles"),
    defaultOnlyFiles: lerLista("defaultOnlyFiles"),
    generatedPaths: lerLista("generatedPaths"),
  };
}

export function listarCaminhosGit(manifesto, { noWorkflows = false, baseDir = ROOT } = {}) {
  const candidatos = [
    ...manifesto.files,
    ...(noWorkflows ? [] : manifesto.workflowFiles),
    ...manifesto.directories,
    ...manifesto.assetDirectories,
    ...manifesto.assetFiles,
    ...manifesto.defaultOnlyFiles,
    ...manifesto.generatedPaths,
  ];
  return [...new Set(candidatos)].filter((rel) => existsSync(join(baseDir, rel)));
}

function analisarArgs(argv) {
  const opts = {
    repo: "lucasgch/cordel",
    ref: "main",
    dryRun: false,
    force: false,
    noWorkflows: false,
    githubEnv: false,
    printGitPaths: false,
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
    } else if (arg === "--no-workflows") {
      opts.noWorkflows = true;
    } else if (arg === "--github-env") {
      opts.githubEnv = true;
    } else if (arg === "--print-git-paths") {
      opts.printGitPaths = true;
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
  --no-workflows         Não atualiza .github/workflows/* (usado no GitHub Actions)
  --github-env           Exporta UPSTREAM_SHA para $GITHUB_ENV quando disponível
  --print-git-paths      Lista os caminhos do motor existentes para git add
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
  garantirSemSymlinks(origem);
  if (dryRun) {
    console.log(`  [dry-run] sincronizaria diretório: ${destino.replace(`${ROOT}/`, "")}/`);
    return;
  }
  rmSync(destino, { recursive: true, force: true });
  cpSync(origem, destino, { recursive: true, verbatimSymlinks: true });
}

function copiarArquivo(origem, destino, dryRun) {
  if (!existsSync(origem)) return;
  garantirSemSymlinks(origem);
  if (dryRun) {
    console.log(`  [dry-run] atualizaria arquivo: ${destino.replace(`${ROOT}/`, "")}`);
    return;
  }
  mkdirSync(dirname(destino), { recursive: true });
  cpSync(origem, destino, { verbatimSymlinks: true });
}

function main() {
  const opts = analisarArgs(process.argv.slice(2));
  if (opts.help) {
    mostrarAjuda();
    return;
  }

  if (opts.printGitPaths) {
    const manifestoLocal = carregarManifesto(ROOT);
    for (const caminho of listarCaminhosGit(manifestoLocal, { noWorkflows: opts.noWorkflows })) {
      console.log(caminho);
    }
    return;
  }

  validarRepo(opts.repo);
  validarRef(opts.ref);

  const originRepo = extrairRepoDeOriginUrl(obterOriginUrl());
  const ciRepo = String(process.env.GITHUB_REPOSITORY || "").trim();
  if (
    !opts.force &&
    (ehMesmoRepositorio(originRepo, opts.repo) || ehMesmoRepositorio(ciRepo, opts.repo))
  ) {
    throw new Error(
      `O repositório atual já corresponde a ${opts.repo}. Execute este script na pasta da sua estante (ou passe --force).`
    );
  }

  const dirTemp = mkdtempSync(join(tmpdir(), "cordel-update-"));
  const repoUrl = `https://github.com/${opts.repo}.git`;

  try {
    console.log(`[Cordel] Baixando ${opts.repo}@${opts.ref}…`);
    execFileSync(
      "git",
      ["clone", "-c", "core.symlinks=false", "--depth", "1", "--branch", opts.ref, "--", repoUrl, dirTemp],
      {
        stdio: ["ignore", "pipe", "pipe"],
      }
    );

    const sha = execFileSync("git", ["-C", dirTemp, "rev-parse", "--short", "HEAD"], {
      encoding: "utf8",
    }).trim();

    if (opts.githubEnv && process.env.GITHUB_ENV) {
      if (!RE_GIT_SHA.test(sha)) {
        throw new Error(`SHA inválido retornado pelo upstream: "${sha}".`);
      }
      appendFileSync(process.env.GITHUB_ENV, `UPSTREAM_SHA=${sha}\n`, "utf8");
    }

    const baseManifesto = existsSync(join(dirTemp, MANIFEST_REL_PATH)) ? dirTemp : ROOT;
    const manifesto = carregarManifesto(baseManifesto);

    console.log(`[Cordel] Origem pronta (${opts.repo}@${sha}). Aplicando apenas arquivos do motor…`);

    const arquivosParaCopiar = [
      ...manifesto.files,
      ...(opts.noWorkflows ? [] : manifesto.workflowFiles),
    ];
    for (const rel of arquivosParaCopiar) {
      copiarArquivo(join(dirTemp, rel), join(ROOT, rel), opts.dryRun);
    }

    for (const dir of manifesto.directories) {
      sincronizarDiretorio(join(dirTemp, dir), join(ROOT, dir), opts.dryRun);
    }

    // Assets: atualiza fontes e favicon, preservando assets/hero.jpg caso personalizado
    for (const dir of manifesto.assetDirectories) {
      sincronizarDiretorio(join(dirTemp, dir), join(ROOT, dir), opts.dryRun);
    }
    for (const rel of manifesto.assetFiles) {
      copiarArquivo(join(dirTemp, rel), join(ROOT, rel), opts.dryRun);
    }
    for (const rel of manifesto.defaultOnlyFiles) {
      if (!existsSync(join(ROOT, rel))) {
        copiarArquivo(join(dirTemp, rel), join(ROOT, rel), opts.dryRun);
      }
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
      } catch (erroSync) {
        if (process.env.CI) {
          throw erroSync;
        }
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

if (process.argv[1] && resolve(process.argv[1]) === __filename) {
  try {
    main();
  } catch (erro) {
    console.error(`[Cordel] Erro: ${erro?.message || erro}`);
    process.exit(1);
  }
}
