import { obterIdiomaAtual, t } from "./i18n.js";
export {
  sanitizarCaminhoRelativoSeguro,
  sanitizarEmail,
  sanitizarUrlExterna,
} from "./sanitize.js";

const formatadoresMoeda = new Map();

const SIMBOLOS_MOEDA = Object.freeze({
  BRL: "R$",
  USD: "$",
  EUR: "€",
  GBP: "£",
});

export function obterSimboloMoeda(moeda = "BRL") {
  const codigo = String(moeda || "BRL").trim().toUpperCase();
  return SIMBOLOS_MOEDA[codigo] || codigo;
}

export function formatarMoeda(valor, moeda = "BRL", idioma = obterIdiomaAtual()) {
  if (valor === null || valor === undefined || !Number.isFinite(Number(valor))) {
    return "";
  }
  const locale = idioma === "en" ? "en-US" : "pt-BR";
  const chave = `${locale}:${moeda}`;
  if (!formatadoresMoeda.has(chave)) {
    formatadoresMoeda.set(
      chave,
      new Intl.NumberFormat(locale, {
        style: "currency",
        currency: moeda,
      })
    );
  }
  return formatadoresMoeda.get(chave).format(Number(valor));
}

export function formatarResumoOferta(item, idioma = obterIdiomaAtual()) {
  const temVenda = item.offerTypes.includes("venda") && item.price !== null;
  if (temVenda && item.offerTypes.includes("troca")) {
    return t("resumo.ouTroca", { preco: formatarMoeda(item.price, item.currency, idioma) }, idioma);
  }
  if (temVenda) {
    return formatarMoeda(item.price, item.currency, idioma);
  }
  if (item.offerTypes.includes("doacao")) {
    return t("resumo.doacao", {}, idioma);
  }
  if (item.offerTypes.includes("emprestimo") && item.offerTypes.includes("troca")) {
    return t("resumo.emprestimoOuTroca", {}, idioma);
  }
  if (item.offerTypes.includes("emprestimo")) {
    return t("resumo.emprestimo", {}, idioma);
  }
  if (item.offerTypes.includes("troca")) {
    return t("resumo.troca", {}, idioma);
  }
  return t("resumo.combinar", {}, idioma);
}

export function formatarData(isoString, idioma = obterIdiomaAtual()) {
  if (!isoString) return "";
  const data = new Date(isoString);
  if (Number.isNaN(data.getTime())) return "";
  const locale = idioma === "en" ? "en-US" : "pt-BR";
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(data);
}

export function normalizarTexto(texto = "") {
  return String(texto)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function debounce(fn, atrasoMs = 200) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), atrasoMs);
  };
}

/**
 * Resolve um caminho de ativo relativo à raiz do projeto (ex: "./capas/produto-01.jpg")
 * considerando o prefixo da página atual ("./" na raiz, "../" dentro de "/livros/").
 */
export function resolverCaminho(caminho, basePrefix = "./") {
  if (!caminho) return "";
  if (/^(https?:|data:|blob:|\/)/i.test(caminho)) {
    return caminho;
  }
  const limpo = caminho.replace(/^\.\//, "");
  return `${basePrefix}${limpo}`;
}

export function resolverUrlAbsoluta(caminho, baseUrl = "") {
  if (!caminho) return "";
  if (/^https?:\/\//i.test(caminho)) return caminho;
  const limpo = caminho.replace(/^\.\//, "");
  if (!baseUrl) return `./${limpo}`;
  return `${baseUrl.replace(/\/+$/, "")}/${limpo}`;
}

export function escaparHtml(texto = "") {
  return String(texto)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export async function copiarTexto(texto) {
  const conteudo = String(texto ?? "");
  if (navigator.clipboard?.writeText && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(conteudo);
      return true;
    } catch {
      // Permissão negada, aba sem foco ou restrição do navegador — tenta fallback legado
    }
  }

  const focoAnterior = document.activeElement;
  const container = document.querySelector("dialog[open]") || document.body;
  if (!container) return false;

  const area = document.createElement("textarea");
  area.value = conteudo;
  area.setAttribute("readonly", "");
  area.setAttribute("aria-hidden", "true");
  area.style.position = "fixed";
  area.style.top = "0";
  area.style.left = "-9999px";
  area.style.opacity = "0";
  container.appendChild(area);

  try {
    area.focus({ preventScroll: true });
    area.select();
    area.setSelectionRange(0, conteudo.length);
    return Boolean(document.execCommand("copy"));
  } catch {
    return false;
  } finally {
    area.remove();
    if (typeof HTMLElement !== "undefined" && focoAnterior instanceof HTMLElement && focoAnterior.isConnected) {
      focoAnterior.focus({ preventScroll: true });
    }
  }
}

export function dispararDownload(blob, nomeArquivo) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nomeArquivo;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
