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
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(texto);
    return true;
  }
  const area = document.createElement("textarea");
  area.value = texto;
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  const ok = document.execCommand("copy");
  area.remove();
  return ok;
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
