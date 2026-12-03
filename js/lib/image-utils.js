/**
 * Utilitários de otimização de imagens de capa no navegador (redimensionamento + WebP).
 */

export function formatarTamanhoArquivo(bytes = 0) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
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
      reject(new Error("Não foi possível decodificar a imagem selecionada."));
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
  if (!arquivo || !arquivo.type?.startsWith("image/")) {
    throw new Error("Selecione um arquivo de imagem válido (JPG, PNG, WebP ou AVIF).");
  }

  const img = await carregarImagemDeBlob(arquivo);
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
    throw new Error("Falha ao converter a imagem de capa.");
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
