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

function ehHostLocal(hostname = "") {
  const host = String(hostname || "").toLowerCase();
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host === "[::1]" ||
    host.endsWith(".localhost")
  );
}

export function sanitizarUrlExterna(
  valor = "",
  { permitirHttpLocal = false } = {},
) {
  const bruto = String(valor ?? "").trim();
  if (!bruto || /[\u0000-\u001f\u007f]/.test(bruto)) return "";

  let url;
  try {
    url = new URL(bruto);
  } catch {
    return "";
  }

  if (!url.hostname || url.username || url.password) return "";
  if (url.protocol === "https:") {
    return url.href;
  }
  if (
    permitirHttpLocal &&
    url.protocol === "http:" &&
    ehHostLocal(url.hostname)
  ) {
    return url.href;
  }
  return "";
}

export function sanitizarCaminhoRelativoSeguro(
  caminho = "",
  prefixosPermitidos = ["capas/", "assets/"],
) {
  const bruto = String(caminho ?? "").trim();
  if (!bruto) return "";
  if (/[\u0000-\u001f\u007f\\?#"'<>:]/.test(bruto)) return "";
  if (bruto.startsWith("/")) return "";

  const semPontoBarra = bruto.replace(/^\.\//, "");
  if (!semPontoBarra || semPontoBarra.startsWith("/")) return "";

  const prefixos = Array.isArray(prefixosPermitidos)
    ? prefixosPermitidos
        .map((p) => {
          const limpo = String(p || "").replace(/^\.\//, "").replace(/^\/+/, "");
          if (!limpo) return "";
          return limpo.endsWith("/") ? limpo : `${limpo}/`;
        })
        .filter(Boolean)
    : [];
  const prefixoValido = prefixos.find((prefixo) =>
    semPontoBarra.startsWith(prefixo),
  );
  if (!prefixoValido || semPontoBarra === prefixoValido) return "";

  const segmentos = semPontoBarra.split("/");
  for (const seg of segmentos) {
    if (!seg || seg === "." || seg === "..") return "";
    let decodificado = seg;
    try {
      decodificado = decodeURIComponent(seg);
    } catch {
      return "";
    }
    if (
      !decodificado ||
      decodificado === "." ||
      decodificado === ".." ||
      decodificado.includes("%") ||
      /[/\\]/.test(decodificado) ||
      /[\u0000-\u001f\u007f]/.test(decodificado)
    ) {
      return "";
    }
  }

  return `./${semPontoBarra}`;
}

export function sanitizarEmail(valor = "") {
  const limpo = String(valor ?? "").trim();
  if (!limpo || limpo.length > 254) return "";
  if (/[\u0000-\u001f\u007f\s?&#"'<>\\]/.test(limpo)) return "";
  if (!/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/.test(limpo)) {
    return "";
  }
  return limpo;
}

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

export function normalizarItem(item, indice = 0) {
  const details =
    item?.details && typeof item.details === "object" ? item.details : {};
  const id = String(item?.id || `item-${String(indice + 1).padStart(3, "0")}`);
  const title = String(item?.title || item?.nome || "Sem título").trim();
  // Sanitizado para [a-z0-9-], nunca aceita "/" nem ".."
  const slug = gerarSlug(item?.slug || title);
  const offerTypesRaw = Array.isArray(item?.offerTypes)
    ? item.offerTypes
    : ["venda"];
  const offerTypes = offerTypesRaw.filter((t) =>
    Object.hasOwn(ROTULOS_OFERTA, t),
  );
  if (offerTypes.length === 0) offerTypes.push("venda");

  const price =
    item?.price === null || item?.price === undefined || item?.price === ""
      ? null
      : Number(item.price);

  const image =
    sanitizarCaminhoRelativoSeguro(item?.image, ["capas/", "assets/"]) ||
    sanitizarUrlExterna(item?.image, { permitirHttpLocal: true }) ||
    "./assets/hero.jpg";

  return {
    id,
    kind: String(item?.kind || "book"),
    slug,
    title,
    category: String(item?.category || "outros"),
    tags: Array.isArray(item?.tags)
      ? item.tags.map(String).filter(Boolean)
      : [],
    condition: Object.hasOwn(ROTULOS_CONSERVACAO, item?.condition)
      ? item.condition
      : "seminovo",
    offerTypes,
    price: Number.isFinite(price) && price >= 0 ? price : null,
    currency: String(item?.currency || "BRL"),
    exchangeFor: String(item?.exchangeFor || "").trim(),
    status: Object.hasOwn(ROTULOS_STATUS, item?.status)
      ? item.status
      : "disponivel",
    image,
    alt: String(item?.alt || `Capa de ${title}`),
    description: String(item?.description || "").trim(),
    curatorNote: String(item?.curatorNote || "").trim(),
    featured: Boolean(item?.featured),
    createdAt: String(item?.createdAt || new Date().toISOString()),
    details: {
      author: String(
        details.author || item?.author || "Autor não informado",
      ).trim(),
      isbn: String(details.isbn || "").trim(),
      publisher: String(details.publisher || "").trim(),
      year: details.year ? Number(details.year) : null,
      language: String(details.language || "pt-BR").trim(),
    },
  };
}

export function normalizarCatalogo(dados) {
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
        permitirHttpLocal: true,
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
              sanitizarUrlExterna(u, { permitirHttpLocal: true }) ||
              sanitizarCaminhoRelativoSeguro(u, ["data/"]),
          )
          .filter(Boolean)
      : [],
    items: itensBrutos.map((item, idx) => normalizarItem(item, idx)),
  };
}

export function formatarLocalizacao(location) {
  if (!location) return "";
  return [location.city, location.region].filter(Boolean).join(", ");
}
