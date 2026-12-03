import { ROTULOS_OFERTA } from "./schema.js";
import { formatarResumoOferta, resolverUrlAbsoluta } from "./utils.js";

const CHAVE_INSTANCIA = "cordel:instanciaFediverso";

/**
 * Converte um handle no formato @usuario@instancia.social em { usuario, instancia, url }.
 */
export function analisarHandleFediverso(handle = "") {
  const limpo = String(handle).trim().replace(/^@+/, "");
  const partes = limpo.split("@");
  if (partes.length !== 2 || !partes[0] || !partes[1] || !partes[1].includes(".")) {
    return null;
  }
  const [usuario, instancia] = partes;
  return {
    usuario,
    instancia: instancia.toLowerCase(),
    handle: `@${usuario}@${instancia.toLowerCase()}`,
    url: `https://${instancia.toLowerCase()}/@${usuario}`,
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
  if (!limpo || !limpo.includes(".") || /\s/.test(limpo)) {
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
  const caminhoRelativo = `./livros/${item.slug}.html`;
  if (store?.url) {
    return resolverUrlAbsoluta(caminhoRelativo, store.url);
  }
  if (typeof window !== "undefined" && window.location?.origin && window.location.origin !== "null") {
    return new URL(caminhoRelativo, window.location.href).href;
  }
  return caminhoRelativo;
}

export function gerarMensagemInteresse(item, store) {
  const handle = analisarHandleFediverso(store?.fediverse)?.handle || store?.fediverse || "";
  const prefixo = handle ? `${handle} ` : "";
  const oferta = formatarResumoOferta(item);
  const link = resolverLinkPublicoItem(item, store);
  const autor = item.details?.author ? ` (${item.details.author})` : "";
  return `${prefixo}Olá! Tenho interesse no livro "${item.title}"${autor} [${oferta}] da estante ${store?.name || "Cordel"}. Ainda está disponível?\n\n${link}`;
}

export function gerarTextoCompartilhamento(item, store) {
  const oferta = formatarResumoOferta(item);
  const modalidades = item.offerTypes.map((m) => `#${ROTULOS_OFERTA[m].replace(/\s+/g, "")}`).join(" ");
  const link = resolverLinkPublicoItem(item, store);
  const autor = item.details?.author ? ` — ${item.details.author}` : "";
  const linhas = [
    `📚 ${item.title}${autor}`,
    `Oferta: ${oferta}`,
  ];
  if (item.curatorNote) {
    linhas.push(`"${item.curatorNote}"`);
  }
  linhas.push("", link, "", `#Cordel #Livros #Fediverso ${modalidades}`.trim());
  return linhas.join("\n");
}
