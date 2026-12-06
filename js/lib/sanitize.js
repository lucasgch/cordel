export const EXTENSOES_IMAGEM_SEGURAS = Object.freeze([
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".avif",
]);

export const MIMES_IMAGEM_SEGUROS = Object.freeze([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);

const EXTENSOES_PADRAO_POR_PREFIXO = Object.freeze({
  "capas/": EXTENSOES_IMAGEM_SEGURAS,
  "assets/": EXTENSOES_IMAGEM_SEGURAS,
  "data/": Object.freeze([".json"]),
  "livros/": Object.freeze([".html"]),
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

/**
 * Retorna true em ambiente de desenvolvimento local (http://localhost/127.0.0.1/[::1])
 * ou em execução CLI/testes Node.js (sem window). Em páginas HTTPS de produção retorna false.
 */
export function ehAmbienteLocal() {
  if (typeof window === "undefined") return true;
  const proto = String(window.location?.protocol || "").toLowerCase();
  if (proto === "https:") return false;
  if (proto === "http:") {
    return ehHostLocal(window.location?.hostname || "");
  }
  return false;
}

export function ehBlobImagemSeguro(blob) {
  if (typeof Blob === "undefined" || !(blob instanceof Blob)) return false;
  const tipo = String(blob.type || "").trim().toLowerCase();
  return MIMES_IMAGEM_SEGUROS.includes(tipo) && blob.size > 0;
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
  { extensoesPermitidas = null, permitirSubdiretorios = false } = {},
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
  const segmentosPrefixo = prefixoValido.replace(/\/+$/, "").split("/");
  if (!permitirSubdiretorios && segmentos.length !== segmentosPrefixo.length + 1) {
    return "";
  }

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
      /[\u0000-\u001f\u007f?#"'<>:]/.test(decodificado) ||
      decodificado.trim() !== decodificado ||
      decodificado.endsWith(".")
    ) {
      return "";
    }
  }

  const exts = Array.isArray(extensoesPermitidas)
    ? extensoesPermitidas
    : EXTENSOES_PADRAO_POR_PREFIXO[prefixoValido] || null;
  if (exts && exts.length > 0) {
    const ultimoSeg = segmentos[segmentos.length - 1].toLowerCase();
    const extValida = exts.some((ext) => ultimoSeg.endsWith(String(ext).toLowerCase()));
    if (!extValida) return "";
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
