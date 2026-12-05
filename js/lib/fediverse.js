import { obterIdiomaAtual, obterRotuloOferta, t } from "./i18n.js";
import { formatarResumoOferta, resolverUrlAbsoluta } from "./utils.js";

const CHAVE_INSTANCIA = "cordel:instanciaFediverso";
const CHAVE_API_SESSION = "cordel:fediApiSession";
const CHAVE_API_LOCAL = "cordel:fediApiLocal";

/**
 * Converte um handle no formato @usuario@instancia.social em { usuario, instancia, handle, url }.
 */
export function analisarHandleFediverso(handle = "") {
  const limpo = String(handle).trim().replace(/^@+/, "");
  const partes = limpo.split("@");
  if (partes.length !== 2) {
    return null;
  }
  const [usuario, instancia] = partes;
  const instanciaValida = normalizarDominioInstancia(instancia);
  if (!/^(?!\.+$)[a-zA-Z0-9._-]+$/.test(usuario) || !instanciaValida) {
    return null;
  }
  return {
    usuario,
    instancia: instanciaValida,
    handle: `@${usuario}@${instanciaValida}`,
    url: `https://${instanciaValida}/@${usuario}`,
  };
}

export function resolverUrlPerfilFediverso(handle = "") {
  return analisarHandleFediverso(handle)?.url || "";
}

export function normalizarDominioInstancia(entrada = "") {
  const limpo = String(entrada)
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "")
    .toLowerCase();
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(limpo)) {
    return "";
  }
  return limpo;
}

export function obterInstanciaSalva() {
  try {
    return localStorage.getItem(CHAVE_INSTANCIA) || "";
  } catch {
    return "";
  }
}

export function salvarInstanciaUsuario(dominio) {
  const normalizado = normalizarDominioInstancia(dominio);
  if (!normalizado) return "";
  try {
    localStorage.setItem(CHAVE_INSTANCIA, normalizado);
  } catch {
    // Ignora bloqueio de storage
  }
  return normalizado;
}

/**
 * Monta URL de Share Intent compatível com Mastodon, Pleroma, Akkoma, GoToSocial e Misskey.
 */
export function construirUrlShareIntent(dominioInstancia, texto) {
  const dominio = normalizarDominioInstancia(dominioInstancia);
  if (!dominio) return "";
  return `https://${dominio}/share?text=${encodeURIComponent(texto)}`;
}

export function resolverLinkPublicoItem(item, store) {
  if (item?.remoteUrl) return item.remoteUrl;
  const caminhoRelativo = `./livros/${item.slug}.html`;
  if (store?.url) {
    return resolverUrlAbsoluta(caminhoRelativo, store.url);
  }
  if (typeof window !== "undefined" && window.location?.origin && window.location.origin !== "null") {
    return new URL(caminhoRelativo, window.location.href).href;
  }
  return caminhoRelativo;
}

export function gerarMensagemInteresse(item, store, idioma = obterIdiomaAtual()) {
  const handle = analisarHandleFediverso(store?.fediverse)?.handle || store?.fediverse || "";
  const prefixo = handle ? `${handle} ` : "";
  const oferta = formatarResumoOferta(item, idioma);
  const link = resolverLinkPublicoItem(item, store);
  const autor = item.details?.author ? ` (${item.details.author})` : "";
  return t(
    "fedi.msgInteresse",
    {
      prefixo,
      titulo: item.title,
      autor,
      oferta,
      loja: store?.name || "Cordel",
      link,
    },
    idioma
  );
}

export function gerarTextoCompartilhamento(item, store, idioma = obterIdiomaAtual()) {
  const oferta = formatarResumoOferta(item, idioma);
  const modalidades = item.offerTypes
    .map((m) => `#${obterRotuloOferta(m, idioma).replace(/[^a-zA-Z0-9À-ÿ]+/g, "")}`)
    .join(" ");
  const link = resolverLinkPublicoItem(item, store);
  const autor = item.details?.author ? ` — ${item.details.author}` : "";
  const linhas = [
    `📚 ${item.title}${autor}`,
    t("fedi.shareOferta", { oferta }, idioma),
  ];
  if (item.curatorNote) {
    linhas.push(`"${item.curatorNote}"`);
  }
  linhas.push("", link, "", `${t("fedi.shareTagsBase", {}, idioma)} ${modalidades}`.trim());
  return linhas.join("\n");
}

/* === Publicação direta opcional via API compatível com Mastodon / Pleroma / GoToSocial === */

export function carregarCredenciaisApiFedi() {
  try {
    const sessao = sessionStorage.getItem(CHAVE_API_SESSION);
    if (sessao) return { ...JSON.parse(sessao), persistente: false };
    const local = localStorage.getItem(CHAVE_API_LOCAL);
    if (local) return { ...JSON.parse(local), persistente: true };
  } catch {
    // Ignora storage corrompido ou bloqueado
  }
  return { instancia: obterInstanciaSalva(), token: "", persistente: false };
}

export function salvarCredenciaisApiFedi({ instancia, token, persistente = false }) {
  const dominio = normalizarDominioInstancia(instancia);
  const payload = JSON.stringify({ instancia: dominio, token: String(token || "").trim() });
  try {
    sessionStorage.removeItem(CHAVE_API_SESSION);
    localStorage.removeItem(CHAVE_API_LOCAL);
    if (dominio) salvarInstanciaUsuario(dominio);
    if (persistente) {
      localStorage.setItem(CHAVE_API_LOCAL, payload);
    } else {
      sessionStorage.setItem(CHAVE_API_SESSION, payload);
    }
  } catch {
    // Ignora bloqueio de storage
  }
}

export function limparCredenciaisApiFedi() {
  try {
    sessionStorage.removeItem(CHAVE_API_SESSION);
    localStorage.removeItem(CHAVE_API_LOCAL);
  } catch {
    // Ignora
  }
}

async function lerErroApi(resposta) {
  try {
    const dados = await resposta.json();
    if (dados?.error) return String(dados.error);
  } catch {
    // Ignora
  }
  return `HTTP ${resposta.status}`;
}

/**
 * Verifica credenciais pessoais na instância (Mastodon / Pleroma / Akkoma / GoToSocial).
 */
export async function verificarCredenciaisInstancia(dominioEntrada, token) {
  const dominio = normalizarDominioInstancia(dominioEntrada);
  if (!dominio) throw new Error("Informe o domínio da instância (ex.: mastodon.social).");
  const tokenLimpo = String(token || "").trim();
  if (!tokenLimpo) throw new Error("Informe o token pessoal de acesso da sua instância.");

  let resposta;
  try {
    resposta = await fetch(`https://${dominio}/api/v1/accounts/verify_credentials`, {
      headers: { Authorization: `Bearer ${tokenLimpo}` },
    });
  } catch {
    throw new Error(
      `Não foi possível conectar a https://${dominio} a partir do navegador (verifique domínio ou política CORS da instância).`
    );
  }

  if (!resposta.ok) {
    throw new Error(`Token rejeitado por ${dominio} (${await lerErroApi(resposta)}).`);
  }

  const conta = await resposta.json();
  return {
    username: conta.username || conta.acct || "",
    displayName: conta.display_name || conta.username || "",
    handle: `@${conta.username || conta.acct}@${dominio}`,
    url: conta.url || `https://${dominio}/@${conta.username || ""}`,
  };
}

/**
 * Faz upload de uma imagem (PNG Blob) com Alt Text e publica um status diretamente na instância do usuário.
 */
export async function publicarArteNaInstancia({
  dominioEntrada,
  token,
  imagemBlob,
  nomeArquivo = "cordel-post.png",
  altText = "",
  statusTexto = "",
  visibilidade = "public",
}) {
  const dominio = normalizarDominioInstancia(dominioEntrada);
  if (!dominio) throw new Error("Informe o domínio da sua instância.");
  const tokenLimpo = String(token || "").trim();
  if (!tokenLimpo) throw new Error("Informe o token pessoal de acesso.");
  if (!imagemBlob) throw new Error("Nenhuma imagem pronta para enviar.");

  const headersAuth = { Authorization: `Bearer ${tokenLimpo}` };

  // 1. Upload de mídia com Alt Text (tenta v2/media e cai para v1/media se necessário)
  const formData = new FormData();
  formData.append("file", imagemBlob, nomeArquivo);
  if (altText.trim()) {
    formData.append("description", altText.trim().slice(0, 1500));
  }

  let respMidia;
  try {
    respMidia = await fetch(`https://${dominio}/api/v2/media`, {
      method: "POST",
      headers: headersAuth,
      body: formData,
    });
    if (respMidia.status === 404) {
      respMidia = await fetch(`https://${dominio}/api/v1/media`, {
        method: "POST",
        headers: headersAuth,
        body: formData,
      });
    }
  } catch {
    throw new Error(
      `A instância ${dominio} bloqueou a requisição direta (CORS) ou está inacessível. Baixe o PNG e use o botão "Abrir no Fediverso".`
    );
  }

  if (!respMidia.ok) {
    throw new Error(`Falha ao enviar imagem para ${dominio} (${await lerErroApi(respMidia)}).`);
  }

  const midia = await respMidia.json();
  const mediaId = midia?.id;
  if (!mediaId) {
    throw new Error("A instância não retornou o ID da imagem enviada.");
  }

  // Se v2/media retornou 202 (processando assíncrono), aguarda brevemente antes de publicar
  if (respMidia.status === 202) {
    for (let tentativa = 0; tentativa < 6; tentativa++) {
      await new Promise((r) => setTimeout(r, 900));
      const check = await fetch(`https://${dominio}/api/v1/media/${encodeURIComponent(mediaId)}`, {
        headers: headersAuth,
      });
      if (check.status === 200) break;
    }
  }

  // 2. Publica o status anexando a imagem
  const respStatus = await fetch(`https://${dominio}/api/v1/statuses`, {
    method: "POST",
    headers: {
      ...headersAuth,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      status: statusTexto.trim() || "Confira minha estante no Cordel!",
      media_ids: [mediaId],
      visibility: ["public", "unlisted", "private"].includes(visibilidade) ? visibilidade : "public",
    }),
  });

  if (!respStatus.ok) {
    throw new Error(`Falha ao publicar post em ${dominio} (${await lerErroApi(respStatus)}).`);
  }

  const post = await respStatus.json();
  return {
    id: post.id,
    url: post.url || `https://${dominio}`,
  };
}
