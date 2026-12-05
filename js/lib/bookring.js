import {
  normalizarCatalogo,
  sanitizarCaminhoRelativoSeguro,
  sanitizarUrlExterna,
} from "./schema.js";

const CHAVE_SEGUIDAS_LOCAL = "cordel:bookringExtra";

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
    const abs = new URL(catalogUrl, window.location.href);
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
    return Array.isArray(lista) ? lista.map(String).filter(Boolean) : [];
  } catch {
    return [];
  }
}

export function salvarUrlsExtrasVisitante(urls) {
  const unicas = [...new Set(urls.map((u) => String(u).trim()).filter(Boolean))];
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
 * Busca e normaliza uma estante remota (ou local de demonstração) com timeout seguro.
 */
export async function carregarEstanteRemota(catalogUrl, { origem = "seguida", timeoutMs = 8000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resposta = await fetch(catalogUrl, {
      cache: "no-cache",
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!resposta.ok) {
      throw new Error(`HTTP ${resposta.status}`);
    }
    const bruto = await resposta.json();
    const catalogo = normalizarCatalogo(bruto);
    const baseUrl = deduzirBaseUrlDeCatalogo(catalogUrl, catalogo.store.url);

    // Enriquecemos cada item com URLs absolutas resolvidas contra a estante de origem
    const items = catalogo.items.map((item) => ({
      ...item,
      resolvedImage: resolverRecursoRemoto(item.image, baseUrl),
      remoteUrl: resolverRecursoRemoto(`./livros/${item.slug}.html`, baseUrl),
      sourceStore: catalogo.store,
      sourceCatalogUrl: catalogUrl,
      sourceBaseUrl: baseUrl,
      sourceOrigin: origem,
    }));

    return {
      ok: true,
      catalogUrl,
      baseUrl,
      origem,
      store: catalogo.store,
      following: catalogo.following,
      items,
      erro: "",
    };
  } catch (erro) {
    const mensagem =
      erro?.name === "AbortError"
        ? "Tempo esgotado ao carregar a estante."
        : erro?.message || "Estante indisponível ou bloqueada por CORS.";
    return {
      ok: false,
      catalogUrl,
      baseUrl: "",
      origem,
      store: null,
      following: [],
      items: [],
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
    const chave = String(url || "").trim();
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

  // Descoberta transitiva (webring): coleta URLs indicadas nas listas `following` das estantes seguidas
  const descobertas = [];
  const urlsJaConhecidas = new Set(vistas);
  if (catalogoLocal?.store?.url) {
    urlsJaConhecidas.add(`${catalogoLocal.store.url.replace(/\/+$/, "")}/data/catalog.json`);
  }

  for (const estante of resultadosRemotos) {
    if (!estante.ok) continue;
    for (const urlIndicada of estante.following) {
      if (!urlIndicada || urlsJaConhecidas.has(urlIndicada)) continue;
      urlsJaConhecidas.add(urlIndicada);
      descobertas.push({
        url: urlIndicada,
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
