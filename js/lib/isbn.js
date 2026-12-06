import { t } from "./i18n.js";
import { sanitizarUrlExterna } from "./sanitize.js";

/**
 * Consulta assistida de metadados de livros por ISBN usando a API pública da Open Library.
 * Sem chave de API, 100% client-side e opcional.
 */

export function limparIsbn(entrada = "") {
  return String(entrada).replace(/[^0-9Xx]/g, "").toUpperCase();
}

export function validarFormatoIsbn(isbnLimpo) {
  return isbnLimpo.length === 10 || isbnLimpo.length === 13;
}

function extrairAno(texto = "") {
  const match = String(texto).match(/\b(1[5-9]\d{2}|20\d{2})\b/);
  return match ? Number(match[1]) : null;
}

function sugerirCategoria(subjects = []) {
  const texto = subjects.join(" ").toLowerCase();
  if (/science fiction|ficção científica|cyberpunk|dystop/.test(texto)) return "ficcao";
  if (/fantasy|fantasia|magic|dragons/.test(texto)) return "fantasia";
  if (/horror|terror|gothic|vampire/.test(texto)) return "terror";
  if (/poetry|poesia|poems/.test(texto)) return "poesia";
  if (/comic|graphic novel|manga|quadrinho/.test(texto)) return "quadrinhos";
  if (/computer|programming|software|tecnologia|technology/.test(texto)) return "tecnologia";
  if (/self-help|personal development|habits|leadership/.test(texto)) return "desenvolvimento";
  if (/history|biography|politics|economics|sociology|história|filosofia/.test(texto)) return "nao-ficcao";
  if (/fiction|novel|romance|literature/.test(texto)) return "literatura";
  return "";
}

export async function buscarLivroPorIsbn(isbnEntrada, { timeoutMs = 10000 } = {}) {
  const isbn = limparIsbn(isbnEntrada);
  if (!validarFormatoIsbn(isbn)) {
    throw new Error(t("isbn.erroFormato"));
  }

  const key = `ISBN:${isbn}`;
  const url = `https://openlibrary.org/api/books?bibkeys=${encodeURIComponent(key)}&format=json&jscmd=data`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let resposta;
  try {
    resposta = await fetch(url, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
  } finally {
    clearTimeout(timer);
  }
  if (!resposta.ok) {
    throw new Error(t("isbn.erroHttp", { status: resposta.status }));
  }

  const dados = await resposta.json();
  const livro = dados?.[key];
  if (!livro) {
    throw new Error(t("isbn.erroNaoEncontrado", { isbn }));
  }

  const autores = Array.isArray(livro.authors)
    ? livro.authors.map((a) => a.name).filter(Boolean).join(", ")
    : "";

  const editora = Array.isArray(livro.publishers)
    ? livro.publishers.map((p) => p.name).filter(Boolean)[0] || ""
    : "";

  const subjects = Array.isArray(livro.subjects)
    ? livro.subjects.map((s) => s.name).filter(Boolean)
    : [];

  const tags = subjects
    .filter((s) => s.length <= 28)
    .slice(0, 4);

  const sinopse =
    typeof livro.notes === "string"
      ? livro.notes
      : livro.excerpts?.[0]?.text || "";

  const capaUrl = sanitizarUrlExterna(livro.cover?.large || livro.cover?.medium || "");

  return {
    isbn,
    title: livro.title || "",
    author: autores,
    publisher: editora,
    year: extrairAno(livro.publish_date),
    category: sugerirCategoria(subjects),
    tags,
    description: sinopse,
    coverUrl: capaUrl,
  };
}
