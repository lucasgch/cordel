import { t } from "./i18n.js";
import { montarArquivosPublicacao } from "./static-exporter.js";

const CHAVE_GH_CONFIG = "cordel:github-config";
const CHAVE_GH_TOKEN = "cordel:github-token";
const API_BASE = "https://api.github.com";

/**
 * Aceita "owner/repo" ou URL completa "https://github.com/owner/repo(.git)".
 * Retorna { owner, repo, fullName } ou null, bloqueando segmentos "." e "..".
 */
export function analisarRepositorioGitHub(valor) {
  const limpo = String(valor || "")
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, "")
    .replace(/\.git$/i, "")
    .replace(/^\/+|\/+$/g, "");

  const partes = limpo.split("/").filter(Boolean);
  if (partes.length < 2) return null;

  const [owner, repo] = partes;
  if (
    owner === "." ||
    owner === ".." ||
    repo === "." ||
    repo === ".." ||
    !/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,38})$/.test(owner) ||
    !/^[a-zA-Z0-9_.-]{1,100}$/.test(repo)
  ) {
    return null;
  }
  return { owner, repo, fullName: `${owner}/${repo}` };
}

export function validarBranchGitHub(branch) {
  const limpa = String(branch ?? "").trim();
  if (
    !limpa ||
    limpa.length > 120 ||
    limpa.startsWith("-") ||
    limpa.startsWith("/") ||
    limpa.endsWith("/") ||
    limpa.endsWith(".") ||
    limpa.includes("..") ||
    limpa.includes("@{") ||
    /[\u0000-\u0020\u007f~^:?*[\]\\]/.test(limpa)
  ) {
    return "";
  }
  const segmentos = limpa.split("/");
  if (segmentos.some((seg) => !seg || seg === "." || seg === "..")) {
    return "";
  }
  return limpa;
}

/**
 * Infere "owner/repo" a partir de uma URL de GitHub Pages (ex.: https://lucasgch.github.io/cordel).
 */
export function sugerirRepositorioDeUrl(storeUrl) {
  try {
    const u = new URL(String(storeUrl || "").trim());
    const match = u.hostname.match(/^([a-zA-Z0-9-]+)\.github\.io$/i);
    if (!match) return "";
    const owner = match[1];
    const primeiroSegmento = u.pathname.replace(/^\/+|\/+$/g, "").split("/")[0];
    const repo = primeiroSegmento || `${owner}.github.io`;
    return `${owner}/${repo}`;
  } catch {
    return "";
  }
}

export function carregarConfigGitHub() {
  const padrao = {
    repo: "",
    branch: "main",
    rememberToken: false,
    token: "",
  };

  try {
    const bruto = localStorage.getItem(CHAVE_GH_CONFIG);
    if (bruto) {
      const parsed = JSON.parse(bruto);
      if (parsed && typeof parsed === "object") {
        padrao.repo = String(parsed.repo || "").trim();
        padrao.branch = validarBranchGitHub(parsed.branch) || "main";
        padrao.rememberToken = Boolean(parsed.rememberToken);
      }
    }
  } catch {
    // Ignora falha de leitura de localStorage
  }

  try {
    const tokenSessao = sessionStorage.getItem(CHAVE_GH_TOKEN);
    const tokenLocal = padrao.rememberToken ? localStorage.getItem(CHAVE_GH_TOKEN) : "";
    padrao.token = String(tokenSessao || tokenLocal || "").trim();
  } catch {
    // Ignora bloqueio de storage
  }

  return padrao;
}

export function salvarConfigGitHub({ repo = "", branch = "main", token = "", rememberToken = false } = {}) {
  const analisado = analisarRepositorioGitHub(repo);
  const configLimpa = {
    repo: analisado ? analisado.fullName : String(repo || "").trim(),
    branch: validarBranchGitHub(branch) || "main",
    rememberToken: Boolean(rememberToken),
  };

  try {
    localStorage.setItem(CHAVE_GH_CONFIG, JSON.stringify(configLimpa));
  } catch {
    // Ignora bloqueio de storage
  }

  const tokenLimpo = String(token || "").trim();
  try {
    if (tokenLimpo) {
      sessionStorage.setItem(CHAVE_GH_TOKEN, tokenLimpo);
      if (configLimpa.rememberToken) {
        localStorage.setItem(CHAVE_GH_TOKEN, tokenLimpo);
      } else {
        localStorage.removeItem(CHAVE_GH_TOKEN);
      }
    } else {
      sessionStorage.removeItem(CHAVE_GH_TOKEN);
      localStorage.removeItem(CHAVE_GH_TOKEN);
    }
  } catch {
    // Ignora bloqueio de storage
  }

  return { ...configLimpa, token: tokenLimpo };
}

export function limparTokenGitHub() {
  try {
    sessionStorage.removeItem(CHAVE_GH_TOKEN);
    localStorage.removeItem(CHAVE_GH_TOKEN);
    const atual = carregarConfigGitHub();
    localStorage.setItem(
      CHAVE_GH_CONFIG,
      JSON.stringify({
        repo: atual.repo,
        branch: atual.branch,
        rememberToken: false,
      })
    );
  } catch {
    // Ignora bloqueio de storage
  }
}

export function possuiConfigGitHubCompleta(config) {
  if (!config) return false;
  return Boolean(
    analisarRepositorioGitHub(config.repo) &&
      validarBranchGitHub(config.branch) &&
      String(config.token || "").trim()
  );
}

async function blobParaBase64(blob) {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const tamanhoBloco = 0x8000;
  let binario = "";
  for (let i = 0; i < bytes.length; i += tamanhoBloco) {
    const fatia = bytes.subarray(i, i + tamanhoBloco);
    binario += String.fromCharCode(...fatia);
  }
  return btoa(binario);
}

async function requisitarGitHub(caminho, { method = "GET", token, body = null, timeoutMs = 20000 } = {}) {
  const headers = {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (body !== null) {
    headers["Content-Type"] = "application/json";
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let resposta;
  try {
    resposta = await fetch(`${API_BASE}${caminho}`, {
      method,
      headers,
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: controller.signal,
      body: body !== null ? JSON.stringify(body) : undefined,
    });
  } finally {
    clearTimeout(timer);
  }

  if (!resposta.ok) {
    let detalhe = "";
    try {
      const jsonErro = await resposta.json();
      detalhe = jsonErro?.message || "";
    } catch {
      detalhe = "";
    }

    if (resposta.status === 401) {
      throw new Error(t("gh.erro401"));
    }
    if (resposta.status === 403) {
      throw new Error(t("gh.erro403", { detalhe: detalhe ? ` (${detalhe})` : "" }));
    }
    if (resposta.status === 404) {
      throw new Error(t("gh.erro404", { detalhe: detalhe ? ` (${detalhe})` : "" }));
    }
    if (resposta.status === 409 || resposta.status === 422) {
      throw new Error(
        t("gh.erroConflito", { status: resposta.status, detalhe: detalhe ? ` (${detalhe})` : "" })
      );
    }
    throw new Error(
      t("gh.erroApi", { status: resposta.status, detalhe: detalhe ? `: ${detalhe}` : "." })
    );
  }

  return resposta.json();
}

export async function testarConexaoGitHub({ repo, branch = "main", token }) {
  const analisado = analisarRepositorioGitHub(repo);
  if (!analisado) {
    throw new Error(t("gh.erroRepoFormato"));
  }
  const tokenLimpo = String(token || "").trim();
  if (!tokenLimpo) {
    throw new Error(t("gh.erroTokenAusente"));
  }
  const branchLimpa = validarBranchGitHub(branch || "main");
  if (!branchLimpa) {
    throw new Error(t("gh.erroBranchInvalida"));
  }

  const infoRepo = await requisitarGitHub(`/repos/${analisado.owner}/${analisado.repo}`, {
    token: tokenLimpo,
  });

  if (infoRepo.permissions && infoRepo.permissions.push === false) {
    throw new Error(t("gh.erroSemPush", { repo: analisado.fullName }));
  }

  const infoBranch = await requisitarGitHub(
    `/repos/${analisado.owner}/${analisado.repo}/branches/${encodeURIComponent(branchLimpa)}`,
    { token: tokenLimpo }
  );

  return {
    repoFullName: infoRepo.full_name || analisado.fullName,
    branch: infoBranch.name || branchLimpa,
    defaultBranch: infoRepo.default_branch || "main",
    htmlUrl: infoRepo.html_url || `https://github.com/${analisado.fullName}`,
  };
}

/**
 * Publica data/catalog.json, feed.xml, livros/*.html e capas novas em um único commit
 * atômico no repositório GitHub configurado, removendo páginas de livros excluídos.
 */
export async function publicarNoGitHub(
  catalogo,
  capasMap = new Map(),
  { repo, branch = "main", token, commitMessage = "" } = {}
) {
  const analisado = analisarRepositorioGitHub(repo);
  if (!analisado) {
    throw new Error(t("gh.erroRepoInvalido"));
  }
  const tokenLimpo = String(token || "").trim();
  if (!tokenLimpo) {
    throw new Error(t("gh.erroTokenPublicar"));
  }
  const branchLimpa = validarBranchGitHub(branch || "main");
  if (!branchLimpa) {
    throw new Error(t("gh.erroBranchInvalida"));
  }
  const basePath = `/repos/${analisado.owner}/${analisado.repo}`;

  const { entradas, slugsAtivos, resumo } = montarArquivosPublicacao(catalogo, capasMap);

  // 1. Referência atual da branch
  const refData = await requisitarGitHub(`${basePath}/git/ref/heads/${encodeURIComponent(branchLimpa)}`, {
    token: tokenLimpo,
  });
  const baseCommitSha = refData?.object?.sha;
  if (!baseCommitSha) {
    throw new Error(t("gh.erroCommitAtual", { branch: branchLimpa }));
  }

  // 2. Commit base e árvore base
  const commitBase = await requisitarGitHub(`${basePath}/git/commits/${baseCommitSha}`, {
    token: tokenLimpo,
  });
  const baseTreeSha = commitBase?.tree?.sha;
  if (!baseTreeSha) {
    throw new Error(t("gh.erroArvoreBase"));
  }

  // 3. Inspeciona livros/*.html existentes para remover páginas de livros excluídos
  let paginasRemovidas = 0;
  const itensRemocao = [];
  try {
    const arvoreAtual = await requisitarGitHub(`${basePath}/git/trees/${baseTreeSha}?recursive=1`, {
      token: tokenLimpo,
    });
    for (const no of arvoreAtual?.tree || []) {
      if (no.type === "blob" && /^livros\/[^/]+\.html$/.test(no.path)) {
        const nomeArquivo = no.path.slice("livros/".length);
        if (!slugsAtivos.has(nomeArquivo)) {
          itensRemocao.push({
            path: no.path,
            mode: "100644",
            type: "blob",
            sha: null,
          });
          paginasRemovidas += 1;
        }
      }
    }
  } catch {
    // Se a árvore for grande/truncada ou falhar, segue sem remover arquivos antigos
  }

  // 4. Monta entradas da nova árvore (texto inline UTF-8; binários via /git/blobs em base64)
  const treeItems = [];
  for (const entrada of entradas) {
    if (typeof entrada.data === "string") {
      treeItems.push({
        path: entrada.path,
        mode: "100644",
        type: "blob",
        content: entrada.data,
      });
    } else if (entrada.data instanceof Blob) {
      const base64 = await blobParaBase64(entrada.data);
      const blobCriado = await requisitarGitHub(`${basePath}/git/blobs`, {
        method: "POST",
        token: tokenLimpo,
        body: {
          content: base64,
          encoding: "base64",
        },
      });
      treeItems.push({
        path: entrada.path,
        mode: "100644",
        type: "blob",
        sha: blobCriado.sha,
      });
    }
  }

  treeItems.push(...itensRemocao);

  // 5. Cria nova árvore Git
  const novaArvore = await requisitarGitHub(`${basePath}/git/trees`, {
    method: "POST",
    token: tokenLimpo,
    body: {
      base_tree: baseTreeSha,
      tree: treeItems,
    },
  });

  // 6. Cria commit único apontando para a nova árvore
  const mensagemFinal =
    String(commitMessage || "").trim() ||
    t("gh.commitPadrao", { total: resumo.paginasLivros });

  const novoCommit = await requisitarGitHub(`${basePath}/git/commits`, {
    method: "POST",
    token: tokenLimpo,
    body: {
      message: mensagemFinal,
      tree: novaArvore.sha,
      parents: [baseCommitSha],
    },
  });

  // 7. Atualiza o ponteiro da branch
  await requisitarGitHub(`${basePath}/git/refs/heads/${encodeURIComponent(branchLimpa)}`, {
    method: "PATCH",
    token: tokenLimpo,
    body: {
      sha: novoCommit.sha,
      force: false,
    },
  });

  return {
    ...resumo,
    paginasRemovidas,
    commitSha: novoCommit.sha,
    commitShortSha: String(novoCommit.sha || "").slice(0, 7),
    commitUrl: `https://github.com/${analisado.fullName}/commit/${novoCommit.sha}`,
    repoFullName: analisado.fullName,
    branch: branchLimpa,
  };
}
