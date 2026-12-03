const formatadoresMoeda = new Map();

export function formatarMoeda(valor, moeda = "BRL") {
  if (valor === null || valor === undefined || !Number.isFinite(Number(valor))) {
    return "";
  }
  if (!formatadoresMoeda.has(moeda)) {
    formatadoresMoeda.set(
      moeda,
      new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: moeda,
      })
    );
  }
  return formatadoresMoeda.get(moeda).format(Number(valor));
}

export function formatarResumoOferta(item) {
  const temVenda = item.offerTypes.includes("venda") && item.price !== null;
  if (temVenda && item.offerTypes.includes("troca")) {
    return `${formatarMoeda(item.price, item.currency)} · ou troca`;
  }
  if (temVenda) {
    return formatarMoeda(item.price, item.currency);
  }
  if (item.offerTypes.includes("doacao")) {
    return "Doação comunitária";
  }
  if (item.offerTypes.includes("emprestimo") && item.offerTypes.includes("troca")) {
    return "Empréstimo ou troca";
  }
  if (item.offerTypes.includes("emprestimo")) {
    return "Empréstimo";
  }
  if (item.offerTypes.includes("troca")) {
    return "Aberto para troca";
  }
  return "A combinar";
}

const formatadorData = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

export function formatarData(isoString) {
  if (!isoString) return "";
  const data = new Date(isoString);
  if (Number.isNaN(data.getTime())) return "";
  return formatadorData.format(data);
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
