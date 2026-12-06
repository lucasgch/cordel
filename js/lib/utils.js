import { obterIdiomaAtual, t } from "./i18n.js";
import { ehAmbienteLocal, sanitizarUrlExterna } from "./sanitize.js";
export {
  ehAmbienteLocal,
  sanitizarCaminhoRelativoSeguro,
  sanitizarEmail,
  sanitizarUrlExterna,
} from "./sanitize.js";

const formatadoresMoeda = new Map();
const MAX_FORMATADORES_MOEDA = 64;

const SIMBOLOS_MOEDA = Object.freeze({
  BRL: "R$",
  USD: "$",
  EUR: "€",
  GBP: "£",
});

export function obterSimboloMoeda(moeda = "BRL") {
  const codigo = String(moeda || "BRL").trim().toUpperCase();
  return Object.hasOwn(SIMBOLOS_MOEDA, codigo) ? SIMBOLOS_MOEDA[codigo] : codigo;
}

export function formatarMoeda(valor, moeda = "BRL", idioma = obterIdiomaAtual()) {
  if (valor === null || valor === undefined || !Number.isFinite(Number(valor))) {
    return "";
  }
  const locale = idioma === "en" ? "en-US" : "pt-BR";
  const codigoBruto = String(moeda || "BRL").trim().toUpperCase();
  const codigo = /^[A-Z]{3}$/.test(codigoBruto) ? codigoBruto : "BRL";
  const chave = `${locale}:${codigo}`;
  if (!formatadoresMoeda.has(chave)) {
    let formatador;
    try {
      formatador = new Intl.NumberFormat(locale, {
        style: "currency",
        currency: codigo,
      });
    } catch {
      formatador = new Intl.NumberFormat(locale, {
        style: "currency",
        currency: "BRL",
      });
    }
    if (formatadoresMoeda.size >= MAX_FORMATADORES_MOEDA) {
      formatadoresMoeda.clear();
    }
    formatadoresMoeda.set(chave, formatador);
  }
  return formatadoresMoeda.get(chave).format(Number(valor));
}

export function formatarResumoOferta(item, idioma = obterIdiomaAtual()) {
  const tipos = Array.isArray(item?.offerTypes) ? item.offerTypes : [];
  const preco = item?.price;
  const temPrecoValido =
    preco !== null &&
    preco !== undefined &&
    preco !== "" &&
    Number.isFinite(Number(preco));
  const temVenda = tipos.includes("venda") && temPrecoValido;
  if (temVenda && tipos.includes("troca")) {
    return t("resumo.ouTroca", { preco: formatarMoeda(preco, item?.currency, idioma) }, idioma);
  }
  if (temVenda) {
    return formatarMoeda(preco, item?.currency, idioma);
  }
  if (tipos.includes("doacao")) {
    return t("resumo.doacao", {}, idioma);
  }
  if (tipos.includes("emprestimo") && tipos.includes("troca")) {
    return t("resumo.emprestimoOuTroca", {}, idioma);
  }
  if (tipos.includes("emprestimo")) {
    return t("resumo.emprestimo", {}, idioma);
  }
  if (tipos.includes("troca")) {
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
 * Rejeita esquemas perigosos (javascript:, data:, vbscript:) e URLs protocol-relative (//).
 */
export function resolverCaminho(caminho, basePrefix = "./") {
  if (!caminho) return "";
  const limpo = String(caminho).trim();
  if (!limpo || /[\u0000-\u001f\u007f]/.test(limpo)) return "";
  if (/^blob:/i.test(limpo)) {
    return limpo;
  }
  if (/^https?:/i.test(limpo)) {
    return sanitizarUrlExterna(limpo, { permitirHttpLocal: ehAmbienteLocal() });
  }
  if (limpo.startsWith("//") || /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(limpo)) {
    return "";
  }
  if (limpo.startsWith("/")) {
    return limpo;
  }
  const semPrefixo = limpo.replace(/^\.\//, "");
  return `${basePrefix}${semPrefixo}`;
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

/**
 * Remove caracteres ilegais no XML 1.0 (controles C0 exceto TAB/LF/CR, U+FFFE, U+FFFF e surrogates isolados)
 * antes de aplicar o escape de entidades XML.
 */
export function escaparXml(texto = "") {
  const limpo = String(texto)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "");
  return escaparHtml(limpo);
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
