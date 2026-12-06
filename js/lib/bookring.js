import { t } from "./i18n.js";
import {
  normalizarCatalogo,
  sanitizarCaminhoRelativoSeguro,
  sanitizarUrlExterna,
} from "./schema.js";

const CHAVE_SEGUIDAS_LOCAL = "cordel:bookringExtra";

export const BOOKRING_LIMITES = Object.freeze({
  maxEstantesRemotas: 50,
  maxItensPorEstante: 500,
  maxFollowingPorEstante: 100,
  maxDescobertas: 50,
  maxBytesCatalogo: 2 * 1024 * 1024, // 2 MiB
});

function limitarCatalogoBruto(bruto) {
  if (!bruto || typeof bruto !== "object" || Array.isArray(bruto)) {
    return {};
  }
  const limitado = { ...bruto };
  if (Array.isArray(bruto.items)) {
    limitado.items = bruto.items.slice(0, BOOKRING_LIMITES.maxItensPorEstante);
  } else if (Array.isArray(bruto.books)) {
    limitado.books = bruto.books.slice(0, BOOKRING_LIMITES.maxItensPorEstante);
  }
  if (Array.isArray(bruto.following)) {
    limitado.following = bruto.following.slice(0, BOOKRING_LIMITES.maxFollowingPorEstante);
  }
  return limitado;
}

/**
 * Resolve a URL base de uma loja a partir da URL do seu arquivo catalog.json.
 * Ex.: "https://ana.github.io/cordel/data/catalog.json" -> "https://ana.github.io/cordel/"
 */
export function deduzirBaseUrlDeCatalogo(catalogUrl, storeUrl = "") {
  const storeUrlSegura = sanitizarUrlExterna(storeUrl, {
    permitirHttpLocal: true,
  });
  if (storeUrlSegura) {
    return `${storeUrlSegura.replace(/\/+$/, "")}/`;
  }
  try {
    const baseAtual = typeof window !== "undefined" ? window.location?.href : undefined;
    const abs = new URL(catalogUrl, baseAtual);
    const pathname = abs.pathname;
    if (/\/data\/[^/]+\.json$/i.test(pathname)) {
      abs.pathname = pathname.replace(/\/data\/[^/]+\.json$/i, "/");
    } else {
      abs.pathname = pathname.replace(/\/[^/]*$/, "/");
    }
    abs.search = "";
    abs.hash = "";
    return abs.href;
  } catch {
    return "./";
  }
}

function resolverRecursoRemoto(caminho, baseUrl) {
  if (!caminho) return "";
  const limpo = String(caminho).trim();
  if (!limpo) return "";
  try {
    const resolvido = /^https?:\/\//i.test(limpo)
      ? limpo
      : new URL(limpo.replace(/^\.\//, ""), baseUrl).href;
    return sanitizarUrlExterna(resolvido, { permitirHttpLocal: true });
  } catch {
    return "";
  }
}

export function obterUrlsExtrasVisitante() {
  try {
    const bruto = localStorage.getItem(CHAVE_SEGUIDAS_LOCAL);
    const lista = bruto ? JSON.parse(bruto) : [];
    return Array.isArray(lista)
      ? [...new Set(lista.map((u) => normalizarUrlCatalogo(u)).filter(Boolean))].slice(
          0,
          BOOKRING_LIMITES.maxEstantesRemotas
        )
      : [];
  } catch {
    return [];
  }
}

export function salvarUrlsExtrasVisitante(urls) {
  const unicas = [...new Set(urls.map((u) => normalizarUrlCatalogo(u)).filter(Boolean))].slice(
    0,
    BOOKRING_LIMITES.maxEstantesRemotas
  );
  try {
    localStorage.setItem(CHAVE_SEGUIDAS_LOCAL, JSON.stringify(unicas));
  } catch {
    // Ignora storage bloqueado
  }
  return unicas;
}

export function adicionarUrlExtraVisitante(url) {
  const atual = obterUrlsExtrasVisitante();
  return salvarUrlsExtrasVisitante([...atual, url]);
}

export function removerUrlExtraVisitante(url) {
  const atual = obterUrlsExtrasVisitante();
  return salvarUrlsExtrasVisitante(atual.filter((u) => u !== url));
}

export function normalizarUrlCatalogo(entrada = "") {
  const limpo = String(entrada).trim();
  if (!limpo) return "";
  // Aceita caminho relativo local seguro em data/ (ex.: ./data/demo-amiga.json) ou URL externa válida
  if (/^\.\//.test(limpo)) {
    return sanitizarCaminhoRelativoSeguro(limpo, ["data/"]);
  }
  if (!/^https?:\/\//i.test(limpo)) return "";
  try {
    const u = new URL(limpo);
    if (!u.pathname.endsWith(".json")) {
      u.pathname = `${u.pathname.replace(/\/+$/, "")}/data/catalog.json`;
    }
    return sanitizarUrlExterna(u.href, { permitirHttpLocal: true });
  } catch {
    return "";
  }
}

/**
 * Busca e normaliza uma estante remota (ou local de demonstração) com timeout seguro
 * e limites defensivos contra payloads excessivamente grandes.
 */
export async function carregarEstanteRemota(catalogUrl, { origem = "seguida", timeoutMs = 8000 } = {}) {
  const urlSegura = normalizarUrlCatalogo(catalogUrl);
  if (!urlSegura) {
    return {
      ok: false,
      catalogUrl: String(catalogUrl || ""),
      baseUrl: "",
      origem,
      store: null,
      following: [],
      items: [],
      erroKey: "bookring.erroUrlInvalida",
      erro: t("bookring.erroUrlInvalida"),
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resposta = await fetch(urlSegura, {
      cache: "no-cache",
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!resposta.ok) {
      throw new Error(`HTTP ${resposta.status}`);
    }

    const contentLength = Number(resposta.headers?.get?.("content-length"));
    if (Number.isFinite(contentLength) && contentLength > BOOKRING_LIMITES.maxBytesCatalogo) {
      const erroTamanho = new Error(t("bookring.erroTamanhoExcedido"));
      erroTamanho.erroKey = "bookring.erroTamanhoExcedido";
      throw erroTamanho;
    }

    let bruto;
    if (typeof resposta.text === "function") {
      const texto = await resposta.text();
      if (texto.length > BOOKRING_LIMITES.maxBytesCatalogo) {
        const erroTamanho = new Error(t("bookring.erroTamanhoExcedido"));
        erroTamanho.erroKey = "bookring.erroTamanhoExcedido";
        throw erroTamanho;
      }
      bruto = JSON.parse(texto);
    } else {
      bruto = await resposta.json();
    }

    const catalogo = normalizarCatalogo(limitarCatalogoBruto(bruto));
    const baseUrl = deduzirBaseUrlDeCatalogo(urlSegura, catalogo.store.url);

    // Enriquecemos cada item com URLs absolutas resolvidas contra a estante de origem
    const items = catalogo.items
      .slice(0, BOOKRING_LIMITES.maxItensPorEstante)
      .map((item) => ({
        ...item,
        resolvedImage: resolverRecursoRemoto(item.image, baseUrl),
        remoteUrl: resolverRecursoRemoto(`./livros/${item.slug}.html`, baseUrl),
        sourceStore: catalogo.store,
        sourceCatalogUrl: urlSegura,
        sourceBaseUrl: baseUrl,
        sourceOrigin: origem,
      }));

    return {
      ok: true,
      catalogUrl: urlSegura,
      baseUrl,
      origem,
      store: catalogo.store,
      following: catalogo.following.slice(0, BOOKRING_LIMITES.maxFollowingPorEstante),
      items,
      erro: "",
    };
  } catch (erro) {
    const erroKey =
      erro?.erroKey ||
      (erro?.name === "AbortError"
        ? "bookring.erroTimeout"
        : erro?.message
        ? ""
        : "bookring.erroIndisponivel");
    const mensagem = erroKey ? t(erroKey) : erro.message;
    return {
      ok: false,
      catalogUrl: urlSegura,
      baseUrl: "",
      origem,
      store: null,
      following: [],
      items: [],
      erroKey,
      erro: mensagem,
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Carrega em paralelo todas as estantes da rede (própria opcional + following do catalog.json + extras locais)
 * e calcula descobertas transitivas (estantes seguidas pelos contatos que ainda não estão na sua rede).
 */
export async function carregarRedeBookring({
  catalogoLocal,
  incluirPropria = true,
  urlsExtras = [],
} = {}) {
  const entradas = [];
  const vistas = new Set();

  const registrar = (url, origem) => {
    if (entradas.length >= BOOKRING_LIMITES.maxEstantesRemotas) return;
    const chave = normalizarUrlCatalogo(url);
    if (!chave || vistas.has(chave)) return;
    vistas.add(chave);
    entradas.push({ url: chave, origem });
  };

  for (const url of catalogoLocal?.following || []) {
    registrar(url, "curadoria");
  }
  for (const url of urlsExtras) {
    registrar(url, "visitante");
  }

  const resultadosRemotos = await Promise.all(
    entradas.map(({ url, origem }) => carregarEstanteRemota(url, { origem }))
  );

  const estantes = [];

  if (incluirPropria && catalogoLocal) {
    const basePropria = deduzirBaseUrlDeCatalogo("./data/catalog.json", "");
    const itensProprios = catalogoLocal.items.map((item) => ({
      ...item,
      resolvedImage: resolverRecursoRemoto(item.image, basePropria),
      remoteUrl: `./livros/${item.slug}.html`,
      sourceStore: catalogoLocal.store,
      sourceCatalogUrl: "./data/catalog.json",
      sourceBaseUrl: basePropria,
      sourceOrigin: "propria",
    }));
    estantes.push({
      ok: true,
      catalogUrl: "./data/catalog.json",
      baseUrl: basePropria,
      origem: "propria",
      store: catalogoLocal.store,
      following: catalogoLocal.following,
      items: itensProprios,
      erro: "",
    });
  }

  estantes.push(...resultadosRemotos);

  // Descoberta transitiva (webring): coleta apenas URLs externas indicadas nas listas `following` das estantes seguidas
  const descobertas = [];
  const urlsJaConhecidas = new Set(vistas);
  if (catalogoLocal?.store?.url) {
    urlsJaConhecidas.add(`${catalogoLocal.store.url.replace(/\/+$/, "")}/data/catalog.json`);
  }

  for (const estante of resultadosRemotos) {
    if (descobertas.length >= BOOKRING_LIMITES.maxDescobertas) break;
    if (!estante.ok) continue;
    for (const urlIndicada of estante.following) {
      if (descobertas.length >= BOOKRING_LIMITES.maxDescobertas) break;
      const urlNorm = normalizarUrlCatalogo(urlIndicada);
      const urlExternaSegura = sanitizarUrlExterna(urlNorm, { permitirHttpLocal: true });
      if (!urlExternaSegura || urlsJaConhecidas.has(urlExternaSegura)) continue;
      urlsJaConhecidas.add(urlExternaSegura);
      descobertas.push({
        url: urlExternaSegura,
        recomendadaPor: estante.store?.name || estante.catalogUrl,
      });
    }
  }

  const todosItens = estantes.flatMap((e) => (e.ok ? e.items : []));

  return {
    estantes,
    itens: todosItens,
    descobertas,
  };
}
