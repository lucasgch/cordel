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

export function gerarSlug(texto = "") {
  return (
    String(texto)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "item"
  );
}

const CHAVES_BLOQUEADAS_DETAILS = new Set(["__proto__", "constructor", "prototype"]);
const CHAVES_LIVRO_DETAILS = new Set(["author", "isbn", "publisher", "year", "language"]);
const MAX_CAMPOS_EXTRAS_DETAILS = 32;
const MAX_TAGS_POR_ITEM = 24;
const MAX_COMPRIMENTO_TAG = 64;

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
    if (contagem >= MAX_CAMPOS_EXTRAS_DETAILS) break;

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
  const title = String(item?.title || item?.nome || "Sem título").trim();
  // Sanitizado para [a-z0-9-], nunca aceita "/" nem ".."
  const slug = gerarSlug(item?.slug || title);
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
        .map((tag) => String(tag ?? "").trim().slice(0, MAX_COMPRIMENTO_TAG))
        .filter(Boolean)
        .slice(0, MAX_TAGS_POR_ITEM)
    : [];

  const extrasDetails = extrairCamposExtrasDetails(details);

  return {
    id,
    kind: String(item?.kind || "book"),
    slug,
    title,
    category: String(item?.category || "outros"),
    tags,
    condition: Object.hasOwn(ROTULOS_CONSERVACAO, item?.condition)
      ? item.condition
      : "seminovo",
    offerTypes,
    price: Number.isFinite(price) && price >= 0 ? price : null,
    currency: normalizarMoedaItem(item?.currency, "BRL"),
    exchangeFor: String(item?.exchangeFor || "").trim(),
    status: Object.hasOwn(ROTULOS_STATUS, item?.status)
      ? item.status
      : "disponivel",
    image,
    alt: String(item?.alt || `Capa de ${title}`),
    description: String(item?.description || "").trim(),
    curatorNote: String(item?.curatorNote || "").trim(),
    featured: Boolean(item?.featured),
    createdAt: normalizarDataIso(item?.createdAt),
    details: {
      author: String(
        details.author || item?.author || "Autor não informado",
      ).trim(),
      isbn: String(details.isbn || "").trim(),
      publisher: String(details.publisher || "").trim(),
      year: details.year ? Number(details.year) : null,
      language: String(details.language || "pt-BR").trim(),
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
    schemaVersion: String(dados?.schemaVersion || SCHEMA_VERSION),
    vocabulary: String(dados?.vocabulary || VOCABULARY),
    store: {
      name: String(storeRaw.name || "Cordel — Estante Comunitária").trim(),
      tagline: String(
        storeRaw.tagline ||
          "Livros cuidados e abertos à venda acessível, troca e circulação no Fediverso.",
      ).trim(),
      curator: String(storeRaw.curator || "Curadoria Independente").trim(),
      location: {
        city: String(locRaw.city || "").trim(),
        region: String(locRaw.region || "").trim(),
        country: String(locRaw.country || "BR").trim(),
      },
      fediverse: String(storeRaw.fediverse || "").trim(),
      url: sanitizarUrlExterna(storeRaw.url, {
        permitirHttpLocal,
      }).replace(/\/+$/, ""),
      contacts: {
        fediverse: sanitizarUrlExterna(contactsRaw.fediverse),
        email: sanitizarEmail(contactsRaw.email),
        matrix: String(contactsRaw.matrix || "").trim(),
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
    items: itensBrutos.map((item, idx) =>
      normalizarItem(item, idx, { permitirHttpLocal }),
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
