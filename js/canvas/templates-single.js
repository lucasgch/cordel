import { ROTULOS_CONSERVACAO, ROTULOS_OFERTA } from "../lib/schema.js";
import { formatarMoeda, formatarResumoOferta } from "../lib/utils.js";
import {
  FONTE_UI,
  desenharCabecalhoCordel,
  desenharCapaComSombra,
  desenharPill,
  desenharRetanguloArredondado,
  desenharRodapeCordel,
  desenharTextoQuebrado,
} from "./engine.js";

function obterTextoOfertaArte(item, mostrarPreco) {
  if (mostrarPreco) {
    return formatarResumoOferta(item);
  }
  if (item.offerTypes.includes("doacao")) return "Doação comunitária";
  if (item.offerTypes.includes("emprestimo") && item.offerTypes.includes("troca")) {
    return "Empréstimo ou troca";
  }
  if (item.offerTypes.includes("troca") && item.offerTypes.includes("venda")) {
    return "Venda ou troca · chama na DM";
  }
  if (item.offerTypes.includes("troca")) return "Aberto para troca";
  if (item.offerTypes.includes("emprestimo")) return "Disponível para empréstimo";
  return "Disponível na estante";
}

function desenharBadgesModalidades(ctx, offerTypes, x, y, maxX, tema, { fontSize = 21, height = 38 } = {}) {
  let cursorX = x;
  let cursorY = y;
  const gap = 10;

  for (const tipo of offerTypes) {
    const rotulo = ROTULOS_OFERTA[tipo] || tipo;
    const paleta = tema.badges[tipo] || { bg: tema.accentSoft, fg: tema.accentText };
    ctx.font = `700 ${fontSize}px ${FONTE_UI}`;
    const larguraEstimada = Math.ceil(ctx.measureText(rotulo).width + 32);

    if (cursorX + larguraEstimada > maxX && cursorX > x) {
      cursorX = x;
      cursorY += height + gap;
    }

    const w = desenharPill(ctx, rotulo, cursorX, cursorY, {
      bg: paleta.bg,
      fg: paleta.fg,
      font: `700 ${fontSize}px ${FONTE_UI}`,
      padX: 16,
      height,
    });
    cursorX += w + gap;
  }

  return cursorY + height;
}

/**
 * Renderiza arte de Livro Único nos formatos Feed 1:1, Feed 4:5 ou Stories 9:16.
 */
export function renderizarArteLivroUnico(ctx, { item, store, formato, tema, opcoes, imagemCapa }) {
  const { width, height } = formato;
  const mostrarPreco = opcoes.mostrarPreco !== false;
  const mostrarNota = opcoes.mostrarNota !== false;
  const mostrarLocal = opcoes.mostrarLocal !== false;

  // Fundo principal
  ctx.fillStyle = tema.bg;
  ctx.fillRect(0, 0, width, height);

  if (formato.id === "stories-9x16") {
    renderizarSingleStories(ctx, { item, store, width, height, tema, opcoes, imagemCapa, mostrarPreco, mostrarNota, mostrarLocal });
    return;
  }

  if (formato.id === "feed-4x5") {
    renderizarSingle4x5(ctx, { item, store, width, height, tema, opcoes, imagemCapa, mostrarPreco, mostrarNota, mostrarLocal });
    return;
  }

  renderizarSingle1x1(ctx, { item, store, width, height, tema, opcoes, imagemCapa, mostrarPreco, mostrarNota, mostrarLocal });
}

function renderizarSingle1x1(ctx, { item, store, width, height, tema, opcoes, imagemCapa, mostrarPreco, mostrarNota, mostrarLocal }) {
  const padX = 64;
  const yDepoisHeader = desenharCabecalhoCordel(ctx, {
    store,
    tema,
    width,
    topY: 46,
    padX,
    mostrarLocal,
  });

  // Card principal
  const cardY = yDepoisHeader + 22;
  const cardH = height - cardY - 126;
  desenharRetanguloArredondado(ctx, padX, cardY, width - padX * 2, cardH, 26);
  ctx.fillStyle = tema.surface;
  ctx.fill();
  ctx.strokeStyle = tema.border;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Capa à esquerda
  const capaX = padX + 40;
  const capaW = 360;
  const capaH = 480;
  const capaY = cardY + Math.round((cardH - capaH) / 2);
  desenharCapaComSombra(ctx, imagemCapa, capaX, capaY, capaW, capaH, {
    raio: 16,
    tema,
    tituloFallback: item.title,
  });

  // Coluna direita de informações
  const colX = capaX + capaW + 44;
  const colW = width - padX - 40 - colX;
  let y = capaY + 4;

  y = desenharBadgesModalidades(ctx, item.offerTypes, colX, y, colX + colW, tema, { fontSize: 20, height: 36 });
  y += 22;

  ctx.fillStyle = tema.text;
  ctx.font = `700 42px ${FONTE_UI}`;
  y = desenharTextoQuebrado(ctx, item.title, colX, y, colW, 50, 3);
  y += 12;

  ctx.fillStyle = tema.muted;
  ctx.font = `500 26px ${FONTE_UI}`;
  y = desenharTextoQuebrado(ctx, item.details?.author || "", colX, y, colW, 34, 2);
  y += 14;

  // Conservação + editora/ano
  const detalhesLinha = [
    ROTULOS_CONSERVACAO[item.condition] || item.condition,
    item.details?.publisher,
    item.details?.year ? String(item.details.year) : "",
  ]
    .filter(Boolean)
    .join(" · ");
  if (detalhesLinha) {
    ctx.fillStyle = tema.tertiary;
    ctx.font = `500 21px ${FONTE_UI}`;
    y = desenharTextoQuebrado(ctx, detalhesLinha, colX, y, colW, 28, 1);
    y += 22;
  }

  // Caixa de preço / oferta
  const ofertaTexto = obterTextoOfertaArte(item, mostrarPreco);
  desenharPill(ctx, ofertaTexto, colX, y, {
    bg: tema.accent,
    fg: tema.id === "contraste" ? "#09090b" : "#ffffff",
    font: `700 28px ${FONTE_UI}`,
    padX: 24,
    height: 56,
  });
  y += 78;

  // Nota da curadoria ou sinopse curta
  const textoApoio = mostrarNota && item.curatorNote ? `“${item.curatorNote}”` : item.description;
  const espacoRestante = cardY + cardH - 36 - y;
  if (textoApoio && espacoRestante >= 60) {
    ctx.fillStyle = tema.muted;
    ctx.font = `400 22px ${FONTE_UI}`;
    const maxLinhas = Math.max(2, Math.min(4, Math.floor(espacoRestante / 30)));
    desenharTextoQuebrado(ctx, textoApoio, colX, y, colW, 30, maxLinhas);
  }

  desenharRodapeCordel(ctx, {
    store,
    tema,
    width,
    bottomY: height - 26,
    padX,
    cta: opcoes.cta,
  });
}

function renderizarSingle4x5(ctx, { item, store, width, height, tema, opcoes, imagemCapa, mostrarPreco, mostrarNota, mostrarLocal }) {
  const padX = 64;
  const yDepoisHeader = desenharCabecalhoCordel(ctx, {
    store,
    tema,
    width,
    topY: 50,
    padX,
    mostrarLocal,
  });

  const cardY = yDepoisHeader + 26;
  const cardH = height - cardY - 132;
  desenharRetanguloArredondado(ctx, padX, cardY, width - padX * 2, cardH, 28);
  ctx.fillStyle = tema.surface;
  ctx.fill();
  ctx.strokeStyle = tema.border;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Faixa superior do card: Capa + Título/Autor/Preço
  const capaX = padX + 44;
  const capaY = cardY + 48;
  const capaW = 370;
  const capaH = 494;
  desenharCapaComSombra(ctx, imagemCapa, capaX, capaY, capaW, capaH, {
    raio: 18,
    tema,
    tituloFallback: item.title,
  });

  const colX = capaX + capaW + 44;
  const colW = width - padX - 44 - colX;
  let y = capaY + 6;

  y = desenharBadgesModalidades(ctx, item.offerTypes, colX, y, colX + colW, tema, { fontSize: 22, height: 40 });
  y += 24;

  ctx.fillStyle = tema.text;
  ctx.font = `700 44px ${FONTE_UI}`;
  y = desenharTextoQuebrado(ctx, item.title, colX, y, colW, 54, 4);
  y += 14;

  ctx.fillStyle = tema.muted;
  ctx.font = `500 28px ${FONTE_UI}`;
  y = desenharTextoQuebrado(ctx, item.details?.author || "", colX, y, colW, 36, 2);
  y += 18;

  const detalhes = [
    ROTULOS_CONSERVACAO[item.condition] || item.condition,
    item.details?.publisher,
    item.details?.year ? String(item.details.year) : "",
  ]
    .filter(Boolean)
    .join(" · ");
  if (detalhes) {
    ctx.fillStyle = tema.tertiary;
    ctx.font = `500 22px ${FONTE_UI}`;
    y = desenharTextoQuebrado(ctx, detalhes, colX, y, colW, 30, 1);
    y += 26;
  }

  const ofertaTexto = obterTextoOfertaArte(item, mostrarPreco);
  desenharPill(ctx, ofertaTexto, colX, y, {
    bg: tema.accent,
    fg: tema.id === "contraste" ? "#09090b" : "#ffffff",
    font: `700 30px ${FONTE_UI}`,
    padX: 26,
    height: 60,
  });

  // Faixa inferior dentro do card: Nota da curadoria / Troca / Sinopse
  let yBaixo = capaY + capaH + 44;
  const xBaixo = padX + 44;
  const wBaixo = width - padX * 2 - 88;

  if (mostrarNota && item.curatorNote) {
    const notaH = 152;
    desenharRetanguloArredondado(ctx, xBaixo, yBaixo, wBaixo, notaH, 16);
    ctx.fillStyle = tema.surfaceAlt;
    ctx.fill();

    // Barra lateral de destaque
    desenharRetanguloArredondado(ctx, xBaixo, yBaixo, 8, notaH, 4);
    ctx.fillStyle = tema.accent;
    ctx.fill();

    ctx.fillStyle = tema.accentText;
    ctx.font = `700 18px ${FONTE_UI}`;
    ctx.textBaseline = "top";
    ctx.fillText("NOTA DA CURADORIA", xBaixo + 28, yBaixo + 22);

    ctx.fillStyle = tema.text;
    ctx.font = `500 25px ${FONTE_UI}`;
    desenharTextoQuebrado(ctx, `“${item.curatorNote}”`, xBaixo + 28, yBaixo + 52, wBaixo - 52, 34, 3);
    yBaixo += notaH + 26;
  }

  if (item.offerTypes.includes("troca") && item.exchangeFor && yBaixo + 90 < cardY + cardH - 28) {
    ctx.fillStyle = tema.muted;
    ctx.font = `600 22px ${FONTE_UI}`;
    desenharTextoQuebrado(ctx, `Aceito troca por: ${item.exchangeFor}`, xBaixo, yBaixo, wBaixo, 32, 2);
  } else if (item.description && yBaixo + 90 < cardY + cardH - 28) {
    ctx.fillStyle = tema.muted;
    ctx.font = `400 23px ${FONTE_UI}`;
    const linhas = Math.max(2, Math.min(4, Math.floor((cardY + cardH - 32 - yBaixo) / 33)));
    desenharTextoQuebrado(ctx, item.description, xBaixo, yBaixo, wBaixo, 33, linhas);
  }

  desenharRodapeCordel(ctx, {
    store,
    tema,
    width,
    bottomY: height - 30,
    padX,
    cta: opcoes.cta,
  });
}

function renderizarSingleStories(ctx, { item, store, width, height, tema, opcoes, imagemCapa, mostrarPreco, mostrarNota, mostrarLocal }) {
  const padX = 72;
  // Zona segura superior para Stories (não colidir com avatar/barra superior)
  const yDepoisHeader = desenharCabecalhoCordel(ctx, {
    store,
    tema,
    width,
    topY: 130,
    padX,
    mostrarLocal,
  });

  // Card central vertical
  const cardY = yDepoisHeader + 34;
  const cardH = height - cardY - 220; // Zona segura inferior para Stories
  desenharRetanguloArredondado(ctx, padX, cardY, width - padX * 2, cardH, 32);
  ctx.fillStyle = tema.surface;
  ctx.fill();
  ctx.strokeStyle = tema.border;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Capa grande centralizada
  const capaW = 480;
  const capaH = 640;
  const capaX = Math.round((width - capaW) / 2);
  const capaY = cardY + 54;
  desenharCapaComSombra(ctx, imagemCapa, capaX, capaY, capaW, capaH, {
    raio: 22,
    tema,
    tituloFallback: item.title,
  });

  const innerX = padX + 52;
  const innerW = width - padX * 2 - 104;
  let y = capaY + capaH + 46;

  // Badges de oferta
  y = desenharBadgesModalidades(ctx, item.offerTypes, innerX, y, innerX + innerW, tema, { fontSize: 24, height: 44 });
  y += 26;

  // Título e autor
  ctx.fillStyle = tema.text;
  ctx.font = `700 48px ${FONTE_UI}`;
  y = desenharTextoQuebrado(ctx, item.title, innerX, y, innerW, 58, 3);
  y += 14;

  ctx.fillStyle = tema.muted;
  ctx.font = `500 30px ${FONTE_UI}`;
  y = desenharTextoQuebrado(ctx, item.details?.author || "", innerX, y, innerW, 40, 2);
  y += 24;

  // Oferta em destaque + conservação
  const ofertaTexto = obterTextoOfertaArte(item, mostrarPreco);
  const wPill = desenharPill(ctx, ofertaTexto, innerX, y, {
    bg: tema.accent,
    fg: tema.id === "contraste" ? "#09090b" : "#ffffff",
    font: `700 32px ${FONTE_UI}`,
    padX: 28,
    height: 64,
  });

  const condLabel = ROTULOS_CONSERVACAO[item.condition] || item.condition;
  if (innerX + wPill + 220 < innerX + innerW) {
    desenharPill(ctx, condLabel, innerX + wPill + 16, y + 8, {
      bg: tema.surfaceAlt,
      fg: tema.muted,
      font: `600 24px ${FONTE_UI}`,
      padX: 20,
      height: 48,
    });
  }
  y += 92;

  // Nota da curadoria ou sinopse
  const textoApoio = mostrarNota && item.curatorNote ? `“${item.curatorNote}”` : item.description;
  const espacoRestante = cardY + cardH - 40 - y;
  if (textoApoio && espacoRestante >= 80) {
    ctx.fillStyle = tema.muted;
    ctx.font = `400 26px ${FONTE_UI}`;
    const maxLinhas = Math.max(2, Math.min(4, Math.floor(espacoRestante / 38)));
    desenharTextoQuebrado(ctx, textoApoio, innerX, y, innerW, 38, maxLinhas);
  }

  desenharRodapeCordel(ctx, {
    store,
    tema,
    width,
    bottomY: height - 96,
    padX,
    cta: opcoes.cta,
  });
}

export { formatarMoeda };
