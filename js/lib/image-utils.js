import { t } from "./i18n.js";
import { MIMES_IMAGEM_SEGUROS } from "./sanitize.js";

/**
 * Utilitários de otimização de imagens de capa no navegador (redimensionamento + WebP)
 * com validação defensiva de MIME, magic bytes, tamanho e dimensões.
 */

export const LIMITE_TAMANHO_IMAGEM_BYTES = 15 * 1024 * 1024; // 15 MiB
export const LIMITE_DIMENSAO_IMAGEM_PX = 12000;
export const LIMITE_MEGAPIXELS_IMAGEM = 40_000_000;

export function formatarTamanhoArquivo(bytes = 0) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

/**
 * Identifica o tipo real da imagem pelos magic bytes do cabeçalho binário,
 * rejeitando SVGs, HTML e arquivos poli-glotas sem assinatura raster válida.
 */
export function detectarMimePorMagicBytes(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 12) return "";

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  // AVIF (ISOBMFF): ....ftyp(avif|avis|mif1)
  if (
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    const marca = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    if (marca === "avif" || marca === "avis" || marca === "mif1") {
      return "image/avif";
    }
  }

  return "";
}

export async function validarArquivoImagemCapa(arquivo) {
  if (!arquivo || typeof arquivo.size !== "number" || arquivo.size <= 0) {
    throw new Error(t("imagem.erroFormato"));
  }
  if (arquivo.size > LIMITE_TAMANHO_IMAGEM_BYTES) {
    throw new Error(t("imagem.erroTamanho"));
  }

  const mimeDeclarado = String(arquivo.type || "").trim().toLowerCase();
  if (!MIMES_IMAGEM_SEGUROS.includes(mimeDeclarado)) {
    throw new Error(t("imagem.erroFormato"));
  }

  if (typeof arquivo.slice === "function") {
    const cabecalho = new Uint8Array(await arquivo.slice(0, 32).arrayBuffer());
    const mimeDetectado = detectarMimePorMagicBytes(cabecalho);
    if (!mimeDetectado || !MIMES_IMAGEM_SEGUROS.includes(mimeDetectado)) {
      throw new Error(t("imagem.erroFormato"));
    }
    return mimeDetectado;
  }

  return mimeDeclarado;
}

function carregarImagemDeBlob(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(t("imagem.erroDecodificar")));
    };
    img.src = url;
  });
}

function canvasParaBlob(canvas, tipo, qualidade) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), tipo, qualidade);
  });
}

/**
 * Redimensiona uma imagem mantendo a proporção dentro de maxLargura x maxAltura
 * e comprime para WebP (com fallback para JPEG caso o navegador não codifique WebP).
 */
export async function comprimirCapaParaWebP(
  arquivo,
  { maxLargura = 720, maxAltura = 1080, qualidade = 0.84 } = {}
) {
  await validarArquivoImagemCapa(arquivo);

  const img = await carregarImagemDeBlob(arquivo);
  if (
    !img.naturalWidth ||
    !img.naturalHeight ||
    img.naturalWidth > LIMITE_DIMENSAO_IMAGEM_PX ||
    img.naturalHeight > LIMITE_DIMENSAO_IMAGEM_PX ||
    img.naturalWidth * img.naturalHeight > LIMITE_MEGAPIXELS_IMAGEM
  ) {
    throw new Error(t("imagem.erroDimensoes"));
  }

  const escala = Math.min(1, maxLargura / img.naturalWidth, maxAltura / img.naturalHeight);
  const largura = Math.max(1, Math.round(img.naturalWidth * escala));
  const altura = Math.max(1, Math.round(img.naturalHeight * escala));

  const canvas = document.createElement("canvas");
  canvas.width = largura;
  canvas.height = altura;

  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, largura, altura);

  let blob = await canvasParaBlob(canvas, "image/webp", qualidade);
  let ext = "webp";

  if (!blob || blob.type !== "image/webp") {
    blob = await canvasParaBlob(canvas, "image/jpeg", qualidade);
    ext = "jpg";
  }

  if (!blob) {
    throw new Error(t("imagem.erroConverter"));
  }

  return {
    blob,
    ext,
    width: largura,
    height: altura,
    originalSize: arquivo.size,
    size: blob.size,
  };
}
