import {
  ehAmbienteLocal,
  sanitizarCaminhoRelativoSeguro,
  sanitizarEmail,
  sanitizarUrlExterna,
} from "./sanitize.js";

export {
  ehAmbienteLocal,
  sanitizarCaminhoRelativoSeguro,
  sanitizarEmail,
  sanitizarUrlExterna,
};

export const SCHEMA_VERSION = "1.0";
export const VOCABULARY = "solidarity-catalog-v1";

export const ROTULOS_CATEGORIA = Object.freeze({
  ficcao: "Ficção Científica",
  fantasia: "Fantasia",
  terror: "Terror",
  "nao-ficcao": "Não Ficção",
  desenvolvimento: "Desenvolvimento",
  literatura: "Literatura",
  quadrinhos: "Quadrinhos",
  poesia: "Poesia",
  tecnologia: "Tecnologia",
  outros: "Outros",
});

export const ROTULOS_OFERTA = Object.freeze({
  venda: "Venda",
  troca: "Troca",
  doacao: "Doação",
  emprestimo: "Empréstimo",
});

export const ROTULOS_CONSERVACAO = Object.freeze({
  novo: "Novo",
  seminovo: "Seminovo",
  usado: "Usado",
  desgastado: "Com marcas de uso",
});

export const ROTULOS_STATUS = Object.freeze({
  disponivel: "Disponível",
  reservado: "Reservado",
  indisponivel: "Indisponível",
});

export const SCHEMA_LIMITES = Object.freeze({
  maxCamposExtrasDetails: 32,
  maxTagsPorItem: 24,
  maxComprimentoTag: 64,
  maxSlug: 80,
  maxTitulo: 200,
  maxDescricao: 2000,
  maxNotaCuradoria: 400,
  maxTroca: 300,
  maxAlt: 240,
  maxAutor: 160,
  maxEditora: 120,
  maxIsbn: 32,
  maxIdioma: 16,
  maxCategoria: 40,
  maxKind: 32,
  maxNomeLoja: 120,
  maxCurador: 120,
  maxTagline: 280,
  maxCidade: 80,
  maxRegiao: 40,
  maxPais: 16,
  maxFediverse: 160,
  maxMatrix: 160,
  maxSchemaVersion: 16,
  maxVocabulary: 64,
});

export function gerarSlug(texto = "") {
  return (
    String(texto)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, SCHEMA_LIMITES.maxSlug)
      .replace(/-+$/g, "") || "item"
  );
}

/**
 * Resolve um slug único a partir de `slugBase` evitando colisões com `slugsUsados`.
 * Mantém o slug inalterado quando não há colisão e aplica sufixo `-2`, `-3`, ...
 * respeitando o limite máximo de caracteres (`SCHEMA_LIMITES.maxSlug`).
 */
export function resolverSlugUnico(slugBase = "", slugsUsados = new Set()) {
  const base = gerarSlug(slugBase);
  if (!slugsUsados.has(base)) {
    return base;
  }

  let n = 2;
  while (true) {
    const sufixo = `-${n}`;
    const maxPrefixo = Math.max(1, SCHEMA_LIMITES.maxSlug - sufixo.length);
    const prefixo = base.slice(0, maxPrefixo).replace(/-+$/g, "") || "item";
    const candidato = `${prefixo}${sufixo}`;
    if (!slugsUsados.has(candidato)) {
      return candidato;
    }
    n += 1;
  }
}

/**
 * Garante unicidade determinística de `slug` em uma lista de itens normalizados.
 * Preserva a primeira ocorrência de cada slug distinto (evitando renomear URLs já publicadas)
 * e resolve colisões subsequentes com sufixos `-2`, `-3`, ...
 */
export function deduplicarSlugsItens(itens = []) {
  if (!Array.isArray(itens)) return [];
  const slugsReservados = new Set();
  const indicesPrimeiraOcorrencia = new Set();

  for (let i = 0; i < itens.length; i += 1) {
    const item = itens[i];
    if (!item || typeof item !== "object") continue;
    const slugBase = String(item.slug ?? "").trim() || item.title || item.nome;
    const slug = gerarSlug(slugBase);
    if (!slugsReservados.has(slug)) {
      slugsReservados.add(slug);
      indicesPrimeiraOcorrencia.add(i);
    }
  }

  return itens.map((item, i) => {
    if (!item || typeof item !== "object") return item;
    const slugBase = String(item.slug ?? "").trim() || item.title || item.nome;
    const slugNormalizado = gerarSlug(slugBase);
    if (indicesPrimeiraOcorrencia.has(i)) {
      return item.slug === slugNormalizado ? item : { ...item, slug: slugNormalizado };
    }
    const slugUnico = resolverSlugUnico(slugNormalizado, slugsReservados);
    slugsReservados.add(slugUnico);
    return { ...item, slug: slugUnico };
  });
}

const CHAVES_BLOQUEADAS_DETAILS = new Set(["__proto__", "constructor", "prototype"]);
const CHAVES_LIVRO_DETAILS = new Set(["author", "isbn", "publisher", "year", "language"]);

function limitarTexto(valor, maxLen, fallback = "") {
  const limpo = String(valor ?? "").trim();
  const base = limpo || fallback;
  return base.length > maxLen ? base.slice(0, maxLen).trimEnd() : base;
}

function sanitizarIdItem(valor, indice = 0) {
  const bruto = String(valor ?? "").trim();
  if (
    bruto &&
    bruto.length <= 80 &&
    !bruto.includes("..") &&
    /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(bruto)
  ) {
    return bruto;
  }
  return `item-${String(indice + 1).padStart(3, "0")}`;
}

function normalizarMoedaItem(valor, fallback = "BRL") {
  const codigo = String(valor ?? "").trim().toUpperCase();
  if (/^[A-Z]{3}$/.test(codigo)) {
    return codigo;
  }
  return fallback;
}

function normalizarDataIso(valor) {
  const bruto = String(valor ?? "").trim();
  if (
    bruto &&
    bruto.length <= 40 &&
    !/[\u0000-\u001f\u007f]/.test(bruto) &&
    !Number.isNaN(Date.parse(bruto))
  ) {
    return bruto;
  }
  return new Date().toISOString();
}

function extrairCamposExtrasDetails(details) {
  const extras = Object.create(null);
  let contagem = 0;

  for (const [chave, valor] of Object.entries(details)) {
    if (
      !chave ||
      chave.length > 64 ||
      CHAVES_BLOQUEADAS_DETAILS.has(chave) ||
      CHAVES_LIVRO_DETAILS.has(chave)
    ) {
      continue;
    }
    if (contagem >= SCHEMA_LIMITES.maxCamposExtrasDetails) break;

    if (
      typeof valor === "string" ||
      typeof valor === "boolean" ||
      valor === null ||
      (typeof valor === "number" && Number.isFinite(valor))
    ) {
      extras[chave] = typeof valor === "string" ? valor.trim().slice(0, 500) : valor;
      contagem += 1;
    } else if (Array.isArray(valor)) {
      extras[chave] = valor
        .filter(
          (v) =>
            typeof v === "string" ||
            typeof v === "boolean" ||
            (typeof v === "number" && Number.isFinite(v)),
        )
        .slice(0, 32)
        .map((v) => (typeof v === "string" ? v.trim().slice(0, 200) : v));
      contagem += 1;
    }
  }

  return extras;
}

export function normalizarItem(item, indice = 0, { permitirHttpLocal = ehAmbienteLocal() } = {}) {
  const details =
    item?.details && typeof item.details === "object" && !Array.isArray(item.details)
      ? item.details
      : {};
  const id = sanitizarIdItem(item?.id, indice);
  const title = limitarTexto(
    item?.title || item?.nome,
    SCHEMA_LIMITES.maxTitulo,
    "Sem título",
  );
  // Sanitizado para [a-z0-9-], nunca aceita "/" nem ".."
  const slug = gerarSlug(String(item?.slug ?? "").trim() || title);
  const offerTypesRaw = Array.isArray(item?.offerTypes)
    ? item.offerTypes
    : ["venda"];
  const offerTypes = [
    ...new Set(offerTypesRaw.filter((t) => Object.hasOwn(ROTULOS_OFERTA, t))),
  ];
  if (offerTypes.length === 0) offerTypes.push("venda");

  const price =
    item?.price === null || item?.price === undefined || item?.price === ""
      ? null
      : Number(item.price);

  const image =
    sanitizarCaminhoRelativoSeguro(item?.image, ["capas/", "assets/"]) ||
    sanitizarUrlExterna(item?.image, { permitirHttpLocal }) ||
    "./assets/hero.jpg";

  const tags = Array.isArray(item?.tags)
    ? item.tags
        .map((tag) => limitarTexto(tag, SCHEMA_LIMITES.maxComprimentoTag))
        .filter(Boolean)
        .slice(0, SCHEMA_LIMITES.maxTagsPorItem)
    : [];

  const extrasDetails = extrairCamposExtrasDetails(details);

  return {
    id,
    kind: limitarTexto(item?.kind, SCHEMA_LIMITES.maxKind, "book"),
    slug,
    title,
    category: limitarTexto(item?.category, SCHEMA_LIMITES.maxCategoria, "outros"),
    tags,
    condition: Object.hasOwn(ROTULOS_CONSERVACAO, item?.condition)
      ? item.condition
      : "seminovo",
    offerTypes,
    price: Number.isFinite(price) && price >= 0 ? price : null,
    currency: normalizarMoedaItem(item?.currency, "BRL"),
    exchangeFor: limitarTexto(item?.exchangeFor, SCHEMA_LIMITES.maxTroca),
    status: Object.hasOwn(ROTULOS_STATUS, item?.status)
      ? item.status
      : "disponivel",
    image,
    alt: limitarTexto(item?.alt, SCHEMA_LIMITES.maxAlt, `Capa de ${title}`),
    description: limitarTexto(item?.description, SCHEMA_LIMITES.maxDescricao),
    curatorNote: limitarTexto(item?.curatorNote, SCHEMA_LIMITES.maxNotaCuradoria),
    featured: Boolean(item?.featured),
    createdAt: normalizarDataIso(item?.createdAt),
    details: {
      author: limitarTexto(
        details.author || item?.author,
        SCHEMA_LIMITES.maxAutor,
        "Autor não informado",
      ),
      isbn: limitarTexto(details.isbn, SCHEMA_LIMITES.maxIsbn),
      publisher: limitarTexto(details.publisher, SCHEMA_LIMITES.maxEditora),
      year: details.year ? Number(details.year) : null,
      language: limitarTexto(details.language, SCHEMA_LIMITES.maxIdioma, "pt-BR"),
      ...extrasDetails,
    },
  };
}

export function normalizarCatalogo(dados, { permitirHttpLocal = ehAmbienteLocal() } = {}) {
  const storeRaw =
    dados?.store && typeof dados.store === "object" ? dados.store : {};
  const locRaw =
    storeRaw.location && typeof storeRaw.location === "object"
      ? storeRaw.location
      : {};
  const contactsRaw =
    storeRaw.contacts && typeof storeRaw.contacts === "object"
      ? storeRaw.contacts
      : {};
  const itensBrutos = Array.isArray(dados?.items)
    ? dados.items
    : Array.isArray(dados?.books)
      ? dados.books
      : [];

  return {
    schemaVersion: limitarTexto(
      dados?.schemaVersion,
      SCHEMA_LIMITES.maxSchemaVersion,
      SCHEMA_VERSION,
    ),
    vocabulary: limitarTexto(
      dados?.vocabulary,
      SCHEMA_LIMITES.maxVocabulary,
      VOCABULARY,
    ),
    store: {
      name: limitarTexto(
        storeRaw.name,
        SCHEMA_LIMITES.maxNomeLoja,
        "Cordel — Estante Comunitária",
      ),
      tagline: limitarTexto(
        storeRaw.tagline,
        SCHEMA_LIMITES.maxTagline,
        "Livros cuidados e abertos à venda acessível, troca e circulação no Fediverso.",
      ),
      curator: limitarTexto(
        storeRaw.curator,
        SCHEMA_LIMITES.maxCurador,
        "Curadoria Independente",
      ),
      location: {
        city: limitarTexto(locRaw.city, SCHEMA_LIMITES.maxCidade),
        region: limitarTexto(locRaw.region, SCHEMA_LIMITES.maxRegiao),
        country: limitarTexto(locRaw.country, SCHEMA_LIMITES.maxPais, "BR"),
      },
      fediverse: limitarTexto(storeRaw.fediverse, SCHEMA_LIMITES.maxFediverse),
      url: sanitizarUrlExterna(storeRaw.url, {
        permitirHttpLocal,
      }).replace(/\/+$/, ""),
      contacts: {
        fediverse: sanitizarUrlExterna(contactsRaw.fediverse),
        email: sanitizarEmail(contactsRaw.email),
        matrix: limitarTexto(contactsRaw.matrix, SCHEMA_LIMITES.maxMatrix),
      },
      theme: storeRaw.theme === "escuro" ? "escuro" : "claro",
      language: String(storeRaw.language || "pt-BR")
        .toLowerCase()
        .startsWith("en")
        ? "en"
        : "pt-BR",
      currency: ["BRL", "USD", "EUR", "GBP"].includes(
        String(storeRaw.currency || "").toUpperCase(),
      )
        ? String(storeRaw.currency).toUpperCase()
        : "BRL",
      showStudioNav: storeRaw.showStudioNav !== false,
    },
    following: Array.isArray(dados?.following)
      ? dados.following
          .map(
            (u) =>
              sanitizarUrlExterna(u, { permitirHttpLocal }) ||
              sanitizarCaminhoRelativoSeguro(u, ["data/"]),
          )
          .filter(Boolean)
      : [],
    items: deduplicarSlugsItens(
      itensBrutos.map((item, idx) =>
        normalizarItem(item, idx, { permitirHttpLocal }),
      ),
    ),
  };
}

export function formatarLocalizacao(location) {
  if (!location) return "";
  return [location.city, location.region].filter(Boolean).join(", ");
}

export function catalogosIguais(a, b) {
  if (!a || !b) return false;
  return (
    JSON.stringify(normalizarCatalogo(a)) ===
    JSON.stringify(normalizarCatalogo(b))
  );
}
