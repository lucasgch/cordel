import { ROTULOS_CONSERVACAO, ROTULOS_OFERTA } from "../lib/schema.js";
import { formatarResumoOferta } from "../lib/utils.js";
import {
  FONTE_UI,
  desenharCabecalhoCordel,
  desenharCapaComSombra,
  desenharPill,
  desenharRetanguloArredondado,
  desenharRodapeCordel,
  desenharTextoQuebrado,
} from "./engine.js";

export function paginarItensParaSlides(itens = [], itensPorSlide = 4) {
  if (!itens.length) return [];
  const slides = [];
  for (let i = 0; i < itens.length; i += itensPorSlide) {
    slides.push(itens.slice(i, i + itensPorSlide));
  }
  return slides;
}

function textoOfertaLista(item, mostrarPreco) {
  if (mostrarPreco) return formatarResumoOferta(item);
  return item.offerTypes.map((t) => ROTULOS_OFERTA[t] || t).join(" · ");
}

/**
 * Renderiza um slide de lista de livros nos formatos Feed 1:1 (grade 2×2), Feed 4:5 (lista) ou Stories 9:16 (lista vertical).
 */
export function renderizarArteListaLivros(
  ctx,
  { itensSlide, store, formato, tema, opcoes, mapaImagens, slideAtual = 1, totalSlides = 1 }
) {
  const { width, height } = formato;
  const mostrarPreco = opcoes.mostrarPreco !== false;
  const mostrarLocal = opcoes.mostrarLocal !== false;
  const tituloLista = (opcoes.tituloLista || "").trim() || "Livros disponíveis na estante";

  ctx.fillStyle = tema.bg;
  ctx.fillRect(0, 0, width, height);

  if (formato.id === "feed-1x1") {
    renderizarListaGrade1x1(ctx, {
      itensSlide,
      store,
      width,
      height,
      tema,
      opcoes,
      mapaImagens,
      slideAtual,
      totalSlides,
      tituloLista,
      mostrarPreco,
      mostrarLocal,
    });
    return;
  }

  renderizarListaVertical(ctx, {
    itensSlide,
    store,
    formato,
    tema,
    opcoes,
    mapaImagens,
    slideAtual,
    totalSlides,
    tituloLista,
    mostrarPreco,
    mostrarLocal,
  });
}

function renderizarListaGrade1x1(
  ctx,
  { itensSlide, store, width, height, tema, opcoes, mapaImagens, slideAtual, totalSlides, tituloLista, mostrarPreco, mostrarLocal }
) {
  const padX = 56;
  const yDepoisHeader = desenharCabecalhoCordel(ctx, {
    store,
    tema,
    width,
    topY: 40,
    padX,
    slideAtual,
    totalSlides,
    mostrarLocal,
  });

  // Título da lista
  ctx.fillStyle = tema.text;
  ctx.font = `700 34px ${FONTE_UI}`;
  const yTituloFim = desenharTextoQuebrado(ctx, tituloLista, padX, yDepoisHeader + 14, width - padX * 2, 42, 1);

  const areaY = yTituloFim + 20;
  const areaH = height - areaY - 118;
  const gap = 22;
  const cols = 2;
  const rows = itensSlide.length <= 2 ? 1 : 2;
  const cardW = Math.floor((width - padX * 2 - gap * (cols - 1)) / cols);
  const cardH = Math.floor((areaH - gap * (rows - 1)) / rows);

  itensSlide.forEach((item, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = padX + col * (cardW + gap);
    const y = areaY + row * (cardH + gap);

    desenharRetanguloArredondado(ctx, x, y, cardW, cardH, 20);
    ctx.fillStyle = tema.surface;
    ctx.fill();
    ctx.strokeStyle = tema.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    const innerPad = 20;
    const capaH = Math.min(cardH - innerPad * 2, rows === 1 ? 360 : 272);
    const capaW = Math.round(capaH * 0.72);
    const capaY = y + Math.round((cardH - capaH) / 2);

    desenharCapaComSombra(ctx, mapaImagens.get(item.id), x + innerPad, capaY, capaW, capaH, {
      raio: 12,
      tema,
      tituloFallback: item.title,
    });

    const tx = x + innerPad + capaW + 20;
    const tw = x + cardW - innerPad - tx;
    let ty = capaY + 4;

    // Primeira modalidade em destaque
    const modPrincipal = item.offerTypes[0] || "venda";
    const paletaMod = tema.badges[modPrincipal] || { bg: tema.accentSoft, fg: tema.accentText };
    desenharPill(ctx, ROTULOS_OFERTA[modPrincipal] || modPrincipal, tx, ty, {
      bg: paletaMod.bg,
      fg: paletaMod.fg,
      font: `700 17px ${FONTE_UI}`,
      padX: 12,
      height: 30,
    });
    ty += 42;

    ctx.fillStyle = tema.text;
    ctx.font = `700 24px ${FONTE_UI}`;
    ty = desenharTextoQuebrado(ctx, item.title, tx, ty, tw, 30, 3);
    ty += 6;

    ctx.fillStyle = tema.muted;
    ctx.font = `500 19px ${FONTE_UI}`;
    ty = desenharTextoQuebrado(ctx, item.details?.author || "", tx, ty, tw, 24, 2);

    // Preço / oferta fixado na base da coluna
    const oferta = textoOfertaLista(item, mostrarPreco);
    ctx.fillStyle = tema.accentText;
    ctx.font = `700 22px ${FONTE_UI}`;
    desenharTextoQuebrado(ctx, oferta, tx, capaY + capaH - 30, tw, 26, 1);
  });

  desenharRodapeCordel(ctx, {
    store,
    tema,
    width,
    bottomY: height - 22,
    padX,
    cta: opcoes.cta,
  });
}

function renderizarListaVertical(
  ctx,
  { itensSlide, store, formato, tema, opcoes, mapaImagens, slideAtual, totalSlides, tituloLista, mostrarPreco, mostrarLocal }
) {
  const { width, height, id } = formato;
  const isStories = id === "stories-9x16";
  const padX = isStories ? 64 : 56;
  const topY = isStories ? 124 : 44;
  const bottomMargin = isStories ? 94 : 26;

  const yDepoisHeader = desenharCabecalhoCordel(ctx, {
    store,
    tema,
    width,
    topY,
    padX,
    slideAtual,
    totalSlides,
    mostrarLocal,
  });

  ctx.fillStyle = tema.text;
  ctx.font = `700 ${isStories ? 42 : 36}px ${FONTE_UI}`;
  const yTituloFim = desenharTextoQuebrado(
    ctx,
    tituloLista,
    padX,
    yDepoisHeader + (isStories ? 26 : 16),
    width - padX * 2,
    isStories ? 50 : 44,
    2
  );

  const areaY = yTituloFim + (isStories ? 28 : 22);
  const rodapeTopo = height - bottomMargin - 96;
  const areaH = rodapeTopo - areaY;
  const gap = isStories ? 26 : 18;
  const totalLinhas = Math.max(itensSlide.length, 1);
  const maxCardH = isStories ? 320 : 230;
  const cardH = Math.min(maxCardH, Math.floor((areaH - gap * (totalLinhas - 1)) / totalLinhas));
  const cardW = width - padX * 2;

  itensSlide.forEach((item, idx) => {
    const y = areaY + idx * (cardH + gap);

    desenharRetanguloArredondado(ctx, padX, y, cardW, cardH, 22);
    ctx.fillStyle = tema.surface;
    ctx.fill();
    ctx.strokeStyle = tema.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    const innerPad = isStories ? 24 : 18;
    const capaH = cardH - innerPad * 2;
    const capaW = Math.round(capaH * 0.72);
    const capaX = padX + innerPad;
    const capaY = y + innerPad;

    desenharCapaComSombra(ctx, mapaImagens.get(item.id), capaX, capaY, capaW, capaH, {
      raio: 14,
      tema,
      tituloFallback: item.title,
    });

    const tx = capaX + capaW + (isStories ? 30 : 24);
    const tw = padX + cardW - innerPad - tx;
    let ty = capaY + 4;

    // Badges de modalidade em linha
    let bx = tx;
    for (const tipo of item.offerTypes.slice(0, 3)) {
      const paleta = tema.badges[tipo] || { bg: tema.accentSoft, fg: tema.accentText };
      const wBadge = desenharPill(ctx, ROTULOS_OFERTA[tipo] || tipo, bx, ty, {
        bg: paleta.bg,
        fg: paleta.fg,
        font: `700 ${isStories ? 20 : 18}px ${FONTE_UI}`,
        padX: 14,
        height: isStories ? 36 : 32,
      });
      bx += wBadge + 10;
    }
    ty += isStories ? 50 : 42;

    // Título
    ctx.fillStyle = tema.text;
    ctx.font = `700 ${isStories ? 32 : 27}px ${FONTE_UI}`;
    ty = desenharTextoQuebrado(ctx, item.title, tx, ty, tw, isStories ? 39 : 33, 2);
    ty += 6;

    // Autor + conservação
    const subTexto = [
      item.details?.author,
      ROTULOS_CONSERVACAO[item.condition] || item.condition,
    ]
      .filter(Boolean)
      .join(" · ");
    ctx.fillStyle = tema.muted;
    ctx.font = `500 ${isStories ? 24 : 20}px ${FONTE_UI}`;
    desenharTextoQuebrado(ctx, subTexto, tx, ty, tw, isStories ? 30 : 26, 1);

    // Preço/oferta na base do card
    const ofertaTexto = textoOfertaLista(item, mostrarPreco);
    desenharPill(ctx, ofertaTexto, tx, capaY + capaH - (isStories ? 48 : 40), {
      bg: tema.accentSoft,
      fg: tema.accentText,
      font: `700 ${isStories ? 25 : 22}px ${FONTE_UI}`,
      padX: 18,
      height: isStories ? 46 : 38,
    });
  });

  desenharRodapeCordel(ctx, {
    store,
    tema,
    width,
    bottomY: height - bottomMargin,
    padX,
    cta: opcoes.cta,
  });
}
