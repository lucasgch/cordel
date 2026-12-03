import { t } from "../lib/i18n.js";

/**
 * Motor Canvas 2D nativo para geração determinística de Posts (1:1, 4:5) e Stories (9:16).
 * 100% client-side, zero dependências externas, com suporte às fontes locais Inter.
 */

export const FORMATOS_ARTE = Object.freeze({
  "feed-1x1": {
    id: "feed-1x1",
    rotulo: "Post 1:1",
    descricao: "Quadrado (1080 × 1080)",
    width: 1080,
    height: 1080,
    itensPorSlide: 4,
  },
  "feed-4x5": {
    id: "feed-4x5",
    rotulo: "Post 4:5",
    descricao: "Retrato (1080 × 1350)",
    width: 1080,
    height: 1350,
    itensPorSlide: 4,
  },
  "stories-9x16": {
    id: "stories-9x16",
    rotulo: "Stories 9:16",
    descricao: "Vertical (1080 × 1920)",
    width: 1080,
    height: 1920,
    itensPorSlide: 4,
  },
});

export const TEMAS_ARTE = Object.freeze({
  claro: {
    id: "claro",
    rotulo: "Editorial Claro",
    bg: "#fafaf9",
    surface: "#ffffff",
    surfaceAlt: "#f5f5f4",
    text: "#1c1917",
    muted: "#57534e",
    tertiary: "#78716c",
    accent: "#0284c7",
    accentSoft: "#e0f2fe",
    accentText: "#0369a1",
    border: "#e7e5e4",
    cordao: "#d6d3d1",
    shadow: "rgba(28, 25, 23, 0.14)",
    badges: {
      venda: { bg: "#e0f2fe", fg: "#0369a1" },
      troca: { bg: "#fef3c7", fg: "#b45309" },
      doacao: { bg: "#dcfce7", fg: "#15803d" },
      emprestimo: { bg: "#ede9fe", fg: "#6d28d9" },
    },
  },
  escuro: {
    id: "escuro",
    rotulo: "Noturno",
    bg: "#141210",
    surface: "#1f1c19",
    surfaceAlt: "#292524",
    text: "#f5f5f4",
    muted: "#a8a29e",
    tertiary: "#78716c",
    accent: "#38bdf8",
    accentSoft: "rgba(56, 189, 248, 0.16)",
    accentText: "#7dd3fc",
    border: "#342f2b",
    cordao: "#44403c",
    shadow: "rgba(0, 0, 0, 0.45)",
    badges: {
      venda: { bg: "rgba(56, 189, 248, 0.18)", fg: "#7dd3fc" },
      troca: { bg: "rgba(251, 191, 36, 0.18)", fg: "#fcd34d" },
      doacao: { bg: "rgba(74, 222, 128, 0.16)", fg: "#86efac" },
      emprestimo: { bg: "rgba(196, 181, 253, 0.18)", fg: "#ddd6fe" },
    },
  },
  cordel: {
    id: "cordel",
    rotulo: "Papel Cordel",
    bg: "#f4ede0",
    surface: "#fdfaf3",
    surfaceAlt: "#ece2cf",
    text: "#1f1812",
    muted: "#5c4d3e",
    tertiary: "#85715d",
    accent: "#b45309",
    accentSoft: "#fde68a",
    accentText: "#92400e",
    border: "#ddd0b8",
    cordao: "#b89f7d",
    shadow: "rgba(31, 24, 18, 0.15)",
    badges: {
      venda: { bg: "#fef3c7", fg: "#92400e" },
      troca: { bg: "#ffedd5", fg: "#9a3412" },
      doacao: { bg: "#dcfce7", fg: "#166534" },
      emprestimo: { bg: "#e0e7ff", fg: "#3730a3" },
    },
  },
  contraste: {
    id: "contraste",
    rotulo: "Alto Contraste",
    bg: "#09090b",
    surface: "#18181b",
    surfaceAlt: "#27272a",
    text: "#ffffff",
    muted: "#d4d4d8",
    tertiary: "#a1a1aa",
    accent: "#facc15",
    accentSoft: "rgba(250, 204, 21, 0.18)",
    accentText: "#fde047",
    border: "#3f3f46",
    cordao: "#52525b",
    shadow: "rgba(0, 0, 0, 0.6)",
    badges: {
      venda: { bg: "#facc15", fg: "#09090b" },
      troca: { bg: "#38bdf8", fg: "#09090b" },
      doacao: { bg: "#4ade80", fg: "#09090b" },
      emprestimo: { bg: "#c084fc", fg: "#09090b" },
    },
  },
});

export const FONTE_UI = '"Inter", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

export async function garantirFontesCarregadas() {
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }
}

export function carregarImagemSegura(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    if (/^https?:\/\//i.test(src)) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function desenharRetanguloArredondado(ctx, x, y, w, h, r = 16) {
  const raio = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + raio, y);
  ctx.arcTo(x + w, y, x + w, y + h, raio);
  ctx.arcTo(x + w, y + h, x, y + h, raio);
  ctx.arcTo(x, y + h, x, y, raio);
  ctx.arcTo(x, y, x + w, y, raio);
  ctx.closePath();
}

export function desenharCapaComSombra(ctx, img, x, y, w, h, { raio = 18, tema, tituloFallback = "" } = {}) {
  ctx.save();
  ctx.shadowColor = tema?.shadow || "rgba(0,0,0,0.2)";
  ctx.shadowBlur = 28;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 12;
  desenharRetanguloArredondado(ctx, x, y, w, h, raio);
  ctx.fillStyle = tema?.surfaceAlt || "#e7e5e4";
  ctx.fill();
  ctx.restore();

  ctx.save();
  desenharRetanguloArredondado(ctx, x, y, w, h, raio);
  ctx.clip();

  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const proporcaoImg = img.naturalWidth / img.naturalHeight;
    const proporcaoBox = w / h;
    let drawW = w;
    let drawH = h;
    let offsetX = x;
    let offsetY = y;

    if (proporcaoImg > proporcaoBox) {
      drawH = h;
      drawW = h * proporcaoImg;
      offsetX = x - (drawW - w) / 2;
    } else {
      drawW = w;
      drawH = w / proporcaoImg;
      offsetY = y - (drawH - h) / 2;
    }
    ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
  } else {
    // Fallback tipográfico elegante caso a imagem falhe
    ctx.fillStyle = tema?.surfaceAlt || "#e7e5e4";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = tema?.muted || "#57534e";
    ctx.font = `600 ${Math.max(16, Math.round(w * 0.08))}px ${FONTE_UI}`;
    desenharTextoQuebrado(ctx, tituloFallback || "Livro", x + 16, y + h * 0.42, w - 32, Math.round(w * 0.11), 4);
  }

  ctx.restore();

  // Borda sutil sobre a capa
  ctx.save();
  desenharRetanguloArredondado(ctx, x, y, w, h, raio);
  ctx.strokeStyle = tema?.border || "rgba(0,0,0,0.12)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

export function quebrarLinhas(ctx, texto = "", maxWidth = 400, maxLines = 3) {
  const limpo = String(texto).replace(/\s+/g, " ").trim();
  if (!limpo) return [];
  const palavras = limpo.split(" ");
  const linhas = [];
  let atual = "";

  for (const palavra of palavras) {
    const teste = atual ? `${atual} ${palavra}` : palavra;
    if (ctx.measureText(teste).width <= maxWidth) {
      atual = teste;
    } else {
      if (atual) {
        linhas.push(atual);
        atual = palavra;
      } else {
        // Palavra maior que maxWidth: corta com reticências
        let cortada = palavra;
        while (cortada.length > 1 && ctx.measureText(`${cortada}…`).width > maxWidth) {
          cortada = cortada.slice(0, -1);
        }
        linhas.push(`${cortada}…`);
        atual = "";
      }
      if (linhas.length >= maxLines) break;
    }
  }

  if (atual && linhas.length < maxLines) {
    linhas.push(atual);
  } else if (atual && linhas.length === maxLines) {
    let ultima = linhas[maxLines - 1];
    while (ultima.length > 1 && ctx.measureText(`${ultima}…`).width > maxWidth) {
      ultima = ultima.slice(0, -1).trimEnd();
    }
    linhas[maxLines - 1] = `${ultima}…`;
  }

  return linhas.slice(0, maxLines);
}

export function desenharTextoQuebrado(ctx, texto, x, y, maxWidth, lineHeight, maxLines = 3) {
  const linhas = quebrarLinhas(ctx, texto, maxWidth, maxLines);
  ctx.textBaseline = "top";
  for (let i = 0; i < linhas.length; i++) {
    ctx.fillText(linhas[i], x, y + i * lineHeight);
  }
  return y + linhas.length * lineHeight;
}

export function desenharPill(
  ctx,
  texto,
  x,
  y,
  { bg, fg, font = `600 22px ${FONTE_UI}`, padX = 18, padY = 9, height = 40 } = {}
) {
  ctx.save();
  ctx.font = font;
  const larguraTexto = ctx.measureText(texto).width;
  const w = Math.ceil(larguraTexto + padX * 2);
  const h = height;

  desenharRetanguloArredondado(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = bg;
  ctx.fill();

  ctx.fillStyle = fg;
  ctx.textBaseline = "middle";
  ctx.fillText(texto, x + padX, y + h / 2 + 1);
  ctx.restore();
  return w;
}

/**
 * Desenha o cabeçalho característico do Cordel (cordão decorativo + nome da estante + contador de slides).
 */
export function desenharCabecalhoCordel(ctx, { store, tema, width, topY, padX, slideAtual = 1, totalSlides = 1, mostrarLocal = true }) {
  // Linha sutil evocando o cordão de literatura de cordel
  ctx.save();
  ctx.strokeStyle = tema.cordao;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(padX, topY);
  ctx.quadraticCurveTo(width / 2, topY + 14, width - padX, topY);
  ctx.stroke();

  // Pequeno prendedor dourado/acento no centro do cordão
  desenharRetanguloArredondado(ctx, width / 2 - 12, topY - 4, 24, 16, 4);
  ctx.fillStyle = tema.accent;
  ctx.fill();
  ctx.restore();

  const yTexto = topY + 26;
  ctx.save();
  ctx.fillStyle = tema.text;
  ctx.font = `700 28px ${FONTE_UI}`;
  ctx.textBaseline = "top";

  const maxLarguraTitulo = totalSlides > 1 ? width - padX * 2 - 160 : width - padX * 2;
  const nomeLinhas = quebrarLinhas(ctx, store.name || "Cordel", maxLarguraTitulo, 1);
  ctx.fillText(nomeLinhas[0] || "Cordel", padX, yTexto);

  const localTexto =
    mostrarLocal && (store.location?.city || store.location?.region)
      ? [store.location.city, store.location.region].filter(Boolean).join(", ")
      : "";
  const subtitulo = [store.fediverse, localTexto].filter(Boolean).join(" · ");
  if (subtitulo) {
    ctx.fillStyle = tema.muted;
    ctx.font = `500 21px ${FONTE_UI}`;
    const subLinha = quebrarLinhas(ctx, subtitulo, maxLarguraTitulo, 1);
    ctx.fillText(subLinha[0] || "", padX, yTexto + 36);
  }

  if (totalSlides > 1) {
    const labelSlide = `${slideAtual} / ${totalSlides}`;
    ctx.font = `700 22px ${FONTE_UI}`;
    const wBadge = Math.ceil(ctx.measureText(labelSlide).width + 34);
    desenharPill(ctx, labelSlide, width - padX - wBadge, yTexto + 4, {
      bg: tema.accentSoft,
      fg: tema.accentText,
      font: `700 22px ${FONTE_UI}`,
      padX: 17,
      height: 42,
    });
  }

  ctx.restore();
  return yTexto + 78;
}

export function desenharRodapeCordel(ctx, { store, tema, width, bottomY, padX, cta }) {
  const yLinha = bottomY - 76;
  ctx.save();
  ctx.strokeStyle = tema.border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padX, yLinha);
  ctx.lineTo(width - padX, yLinha);
  ctx.stroke();

  const yConteudo = yLinha + 18;
  ctx.fillStyle = tema.text;
  ctx.font = `600 23px ${FONTE_UI}`;
  ctx.textBaseline = "top";
  const ctaTexto = (cta || "").trim() || t("arte.ctaPadrao");
  const ctaLinhas = quebrarLinhas(ctx, ctaTexto, width - padX * 2 - 140, 1);
  ctx.fillText(ctaLinhas[0] || "", padX, yConteudo);

  const linkTexto = store.url
    ? store.url.replace(/^https?:\/\//i, "")
    : store.fediverse || "Cordel · Estante Comunitária";
  ctx.fillStyle = tema.muted;
  ctx.font = `500 20px ${FONTE_UI}`;
  const linkLinhas = quebrarLinhas(ctx, linkTexto, width - padX * 2 - 140, 1);
  ctx.fillText(linkLinhas[0] || "", padX, yConteudo + 32);

  // Marca discreta no canto direito
  ctx.fillStyle = tema.tertiary;
  ctx.font = `700 20px ${FONTE_UI}`;
  ctx.textAlign = "right";
  ctx.fillText("CORDEL", width - padX, yConteudo + 14);
  ctx.restore();
}

export function canvasParaBlobPng(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Não foi possível exportar a imagem PNG."));
    }, "image/png");
  });
}
