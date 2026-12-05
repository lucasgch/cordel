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
