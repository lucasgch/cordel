import { t } from "./i18n.js";
import {
  ehAmbienteLocal,
  normalizarCatalogo,
  sanitizarCaminhoRelativoSeguro,
  sanitizarUrlExterna,
} from "./schema.js";

const CHAVE_SEGUIDAS_LOCAL = "cordel:bookringExtra";

export const BOOKRING_LIMITES = Object.freeze({
  maxEstantesRemotas: 50,
  maxConcorrencia: 6,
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

function criarErroTamanhoExcedido() {
  const erroTamanho = new Error(t("bookring.erroTamanhoExcedido"));
  erroTamanho.erroKey = "bookring.erroTamanhoExcedido";
  return erroTamanho;
}

async function lerTextoRespostaComLimite(resposta, maxBytes, controller) {
  if (resposta.body && typeof resposta.body.getReader === "function") {
    const reader = resposta.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let totalBytes = 0;
    let texto = "";
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          totalBytes += value.byteLength;
          if (totalBytes > maxBytes) {
            await reader.cancel().catch(() => {});
            controller?.abort();
            throw criarErroTamanhoExcedido();
          }
          texto += decoder.decode(value, { stream: true });
        }
      }
      texto += decoder.decode();
      return texto;
    } finally {
      reader.releaseLock?.();
    }
  }

  if (typeof resposta.text === "function") {
    const texto = await resposta.text();
    const bytes = new TextEncoder().encode(texto).byteLength;
    if (bytes > maxBytes) {
      throw criarErroTamanhoExcedido();
    }
    return texto;
  }

  return null;
}

/**
 * Resolve a URL base de uma loja a partir da URL do seu arquivo catalog.json.
 * Ex.: "https://ana.github.io/cordel/data/catalog.json" -> "https://ana.github.io/cordel/"
 */
export function deduzirBaseUrlDeCatalogo(
  catalogUrl,
  storeUrl = "",
  { permitirHttpLocal = ehAmbienteLocal() } = {}
) {
  const catalogEhHttps = /^https:\/\//i.test(String(catalogUrl || "").trim());
  const permitirLocalParaStore = permitirHttpLocal && !catalogEhHttps;

  const storeUrlSegura = sanitizarUrlExterna(storeUrl, {
    permitirHttpLocal: permitirLocalParaStore,
  });
  if (storeUrlSegura) {
    try {
      const u = new URL(storeUrlSegura);
      u.search = "";
      u.hash = "";
      const caminho = u.pathname.replace(/\/+$/, "");
      u.pathname = `${caminho}/`;
      return u.href;
    } catch {
      // Segue para dedução a partir da catalogUrl
    }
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

function resolverRecursoRemoto(caminho, baseUrl, { permitirHttpLocal = false } = {}) {
  if (!caminho) return "";
  const limpo = String(caminho).trim();
  if (!limpo) return "";
  try {
    const resolvido = /^https?:\/\//i.test(limpo)
      ? limpo
      : new URL(limpo.replace(/^\.\//, ""), baseUrl).href;
    return sanitizarUrlExterna(resolvido, { permitirHttpLocal });
  } catch {
    return "";
  }
}

function extrairHostSeguro(url) {
  try {
    const u = new URL(url);
    return /^https?:$/i.test(u.protocol) ? u.host : "";
  } catch {
    return "";
  }
}

function ehOrigemDivergente(catalogUrl, baseUrl) {
  try {
    const baseAtual = typeof window !== "undefined" ? window.location?.href : undefined;
    if (!baseAtual && /^\.\//.test(String(catalogUrl || ""))) {
      return /^https?:\/\//i.test(String(baseUrl || ""));
    }
    const uCatalog = new URL(catalogUrl, baseAtual);
    const uBase = new URL(baseUrl, baseAtual);
    if (!/^https?:$/i.test(uCatalog.protocol) || !/^https?:$/i.test(uBase.protocol)) {
      return false;
    }
    return uCatalog.origin !== uBase.origin;
  } catch {
    return false;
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

export function normalizarUrlCatalogo(
  entrada = "",
  { permitirHttpLocal = ehAmbienteLocal() } = {}
) {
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
    return sanitizarUrlExterna(u.href, { permitirHttpLocal });
  } catch {
    return "";
  }
}

/**
 * Busca e normaliza uma estante remota (ou local de demonstração) com timeout seguro,
 * sem envio de credenciais e com leitura limitada em streaming contra payloads excessivos.
 */
export async function carregarEstanteRemota(catalogUrl, { origem = "seguida", timeoutMs = 8000 } = {}) {
  const ambienteLocal = ehAmbienteLocal();
  const urlSegura = normalizarUrlCatalogo(catalogUrl, { permitirHttpLocal: ambienteLocal });
  if (!urlSegura) {
    return {
      ok: false,
      catalogUrl: String(catalogUrl || ""),
      baseUrl: "",
      destinoHost: "",
      origemDivergente: false,
      origem,
      store: null,
      following: [],
      items: [],
      erroKey: "bookring.erroUrlInvalida",
      erro: t("bookring.erroUrlInvalida"),
    };
  }

  // Estantes remotas HTTPS nunca podem rebaixar recursos/links para http://localhost
  const permitirHttpLocalPeer = ambienteLocal && !/^https:\/\//i.test(urlSegura);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resposta = await fetch(urlSegura, {
      cache: "no-cache",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!resposta.ok) {
      throw new Error(`HTTP ${resposta.status}`);
    }

    const contentLength = Number(resposta.headers?.get?.("content-length"));
    if (Number.isFinite(contentLength) && contentLength > BOOKRING_LIMITES.maxBytesCatalogo) {
      throw criarErroTamanhoExcedido();
    }

    const texto = await lerTextoRespostaComLimite(
      resposta,
      BOOKRING_LIMITES.maxBytesCatalogo,
      controller
    );
    const bruto = texto !== null ? JSON.parse(texto) : await resposta.json();

    const catalogo = normalizarCatalogo(limitarCatalogoBruto(bruto), {
      permitirHttpLocal: permitirHttpLocalPeer,
    });
    const baseUrl = deduzirBaseUrlDeCatalogo(urlSegura, catalogo.store.url, {
      permitirHttpLocal: permitirHttpLocalPeer,
    });
    const origemDivergente = ehOrigemDivergente(urlSegura, baseUrl);
    const destinoHost = extrairHostSeguro(baseUrl);

    // Enriquecemos cada item com URLs absolutas resolvidas contra a estante de origem
    const items = catalogo.items
      .slice(0, BOOKRING_LIMITES.maxItensPorEstante)
      .map((item) => {
        const remoteUrl = resolverRecursoRemoto(`./livros/${item.slug}.html`, baseUrl, {
          permitirHttpLocal: permitirHttpLocalPeer,
        });
        return {
          ...item,
          resolvedImage: resolverRecursoRemoto(item.image, baseUrl, {
            permitirHttpLocal: permitirHttpLocalPeer,
          }),
          remoteUrl,
          remoteHost: extrairHostSeguro(remoteUrl) || destinoHost,
          sourceStore: catalogo.store,
          sourceCatalogUrl: urlSegura,
          sourceBaseUrl: baseUrl,
          sourceOrigin: origem,
          sourceOriginDivergente: origemDivergente,
        };
      });

    return {
      ok: true,
      catalogUrl: urlSegura,
      baseUrl,
      destinoHost,
      origemDivergente,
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
      destinoHost: "",
      origemDivergente: false,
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

async function mapearComConcorrencia(itens, limite, worker) {
  if (!Array.isArray(itens) || itens.length === 0) return [];
  const maxWorkers = Math.max(1, Math.min(Math.floor(limite) || 1, itens.length));
  const resultados = new Array(itens.length);
  let proximoIndice = 0;

  async function executarWorker() {
    while (proximoIndice < itens.length) {
      const idx = proximoIndice;
      proximoIndice += 1;
      resultados[idx] = await worker(itens[idx], idx);
    }
  }

  await Promise.all(Array.from({ length: maxWorkers }, () => executarWorker()));
  return resultados;
}

/**
 * Carrega com concorrência limitada todas as estantes da rede (própria opcional + following do catalog.json + extras locais)
 * e calcula descobertas transitivas (estantes seguidas pelos contatos que ainda não estão na sua rede).
 */
export async function carregarRedeBookring({
  catalogoLocal,
  incluirPropria = true,
  urlsExtras = [],
  concorrencia = BOOKRING_LIMITES.maxConcorrencia,
} = {}) {
  const ambienteLocal = ehAmbienteLocal();
  const entradas = [];
  const vistas = new Set();

  const registrar = (url, origem) => {
    if (entradas.length >= BOOKRING_LIMITES.maxEstantesRemotas) return;
    const chave = normalizarUrlCatalogo(url, { permitirHttpLocal: ambienteLocal });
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

  const limiteConcorrencia = Math.max(
    1,
    Math.min(Number(concorrencia) || BOOKRING_LIMITES.maxConcorrencia, BOOKRING_LIMITES.maxConcorrencia)
  );
  const resultadosRemotos = await mapearComConcorrencia(
    entradas,
    limiteConcorrencia,
    ({ url, origem }) => carregarEstanteRemota(url, { origem })
  );

  const estantes = [];

  if (incluirPropria && catalogoLocal) {
    const basePropria = deduzirBaseUrlDeCatalogo("./data/catalog.json", "", {
      permitirHttpLocal: ambienteLocal,
    });
    const itensProprios = catalogoLocal.items.map((item) => ({
      ...item,
      resolvedImage: resolverRecursoRemoto(item.image, basePropria, {
        permitirHttpLocal: ambienteLocal,
      }),
      remoteUrl: `./livros/${item.slug}.html`,
      remoteHost: "",
      sourceStore: catalogoLocal.store,
      sourceCatalogUrl: "./data/catalog.json",
      sourceBaseUrl: basePropria,
      sourceOrigin: "propria",
      sourceOriginDivergente: false,
    }));
    estantes.push({
      ok: true,
      catalogUrl: "./data/catalog.json",
      baseUrl: basePropria,
      destinoHost: "",
      origemDivergente: false,
      origem: "propria",
      store: catalogoLocal.store,
      following: catalogoLocal.following,
      items: itensProprios,
      erro: "",
    });
  }

  estantes.push(...resultadosRemotos);

  // Descoberta transitiva (webring): coleta apenas URLs HTTPS (ou locais se o próprio peer for local)
  const descobertas = [];
  const urlsJaConhecidas = new Set(vistas);
  if (catalogoLocal?.store?.url) {
    urlsJaConhecidas.add(`${catalogoLocal.store.url.replace(/\/+$/, "")}/data/catalog.json`);
  }

  for (const estante of resultadosRemotos) {
    if (descobertas.length >= BOOKRING_LIMITES.maxDescobertas) break;
    if (!estante.ok) continue;
    const permitirLocalPeer = ambienteLocal && !/^https:\/\//i.test(estante.catalogUrl);
    for (const urlIndicada of estante.following) {
      if (descobertas.length >= BOOKRING_LIMITES.maxDescobertas) break;
      const urlNorm = normalizarUrlCatalogo(urlIndicada, {
        permitirHttpLocal: permitirLocalPeer,
      });
      const urlExternaSegura = sanitizarUrlExterna(urlNorm, {
        permitirHttpLocal: permitirLocalPeer,
      });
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
