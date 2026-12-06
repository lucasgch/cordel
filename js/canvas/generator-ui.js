import {
  carregarCredenciaisApiFedi,
  construirUrlShareIntent,
  limparCredenciaisApiFedi,
  obterInstanciaSalva,
  publicarArteNaInstancia,
  salvarCredenciaisApiFedi,
  salvarInstanciaUsuario,
  verificarCredenciaisInstancia,
} from "../lib/fediverse.js";
import { t } from "../lib/i18n.js";
import { sanitizarUrlExterna } from "../lib/schema.js";
import { mostrarToast } from "../lib/ui.js";
import { copiarTexto, debounce, dispararDownload } from "../lib/utils.js";
import { criarZipBlob } from "../lib/zip.js";
import { gerarAltTextArte, gerarLegendaArte } from "./copywriter.js";
import {
  FORMATOS_ARTE,
  TEMAS_ARTE,
  canvasParaBlobPng,
  carregarImagemSegura,
  garantirFontesCarregadas,
} from "./engine.js";
import { paginarItensParaSlides, renderizarArteListaLivros } from "./templates-list.js";
import { renderizarArteLivroUnico } from "./templates-single.js";

/**
 * Inicializa a aba "Posts & Stories" no Estúdio do Curador.
 */
export function inicializarGeradorArtes({ obterCatalogo, obterSrcCapa }) {
  const temaInicial = document.documentElement.dataset.tema === "escuro" ? "escuro" : "claro";

  const estadoArte = {
    modo: "unico",
    formatoId: "feed-1x1",
    temaId: temaInicial,
    temaEscolhidoManualmente: false,
    itemUnicoId: "",
    idsSelecionados: new Set(),
    slideIndex: 0,
    tituloLista: t("arte.tituloListaPadrao"),
    tituloListaCustomizado: false,
    cta: t("arte.ctaPadrao"),
    ctaCustomizado: false,
    mostrarPreco: true,
    mostrarNota: true,
    mostrarLocal: true,
    renderToken: 0,
  };

  const elCanvas = document.getElementById("canvas-preview-arte");
  const elSelectUnico = document.getElementById("arte-select-livro");
  const elGrupoUnico = document.getElementById("arte-grupo-unico");
  const elGrupoLista = document.getElementById("arte-grupo-lista");
  const elChecklist = document.getElementById("arte-checklist-livros");
  const elGrupoTituloLista = document.getElementById("arte-grupo-titulo-lista");
  const elGrupoNotaToggle = document.getElementById("arte-grupo-toggle-nota");
  const elInputTituloLista = document.getElementById("arte-titulo-lista");
  const elInputCta = document.getElementById("arte-cta");
  const elCheckPreco = document.getElementById("arte-mostrar-preco");
  const elCheckNota = document.getElementById("arte-mostrar-nota");
  const elCheckLocal = document.getElementById("arte-mostrar-local");
  const elControlesSlide = document.getElementById("arte-controles-slide");
  const elIndicadorSlide = document.getElementById("arte-indicador-slide");
  const elBtnSlideAnt = document.getElementById("btn-slide-anterior");
  const elBtnSlideProx = document.getElementById("btn-slide-proximo");
  const elBtnBaixarPng = document.getElementById("btn-baixar-arte-png");
  const elBtnBaixarZip = document.getElementById("btn-baixar-arte-zip");
  const elAltText = document.getElementById("arte-alt-text");
  const elLegenda = document.getElementById("arte-legenda");
  const elInstancia = document.getElementById("arte-instancia-fedi");
  const elInfoSelecao = document.getElementById("arte-info-selecao");
  const elDimensoesBadge = document.getElementById("arte-dimensoes-badge");

  function obterItensAtuais() {
    const cat = obterCatalogo();
    return cat?.items || [];
  }

  function obterItensSelecionadosLista() {
    return obterItensAtuais().filter((item) => estadoArte.idsSelecionados.has(item.id));
  }

  function obterSlidesAtuais() {
    const formato = FORMATOS_ARTE[estadoArte.formatoId] || FORMATOS_ARTE["feed-1x1"];
    if (estadoArte.modo === "unico") {
      const itens = obterItensAtuais();
      const escolhido = itens.find((i) => i.id === estadoArte.itemUnicoId) || itens[0] || null;
      return escolhido ? [[escolhido]] : [];
    }
    const selecionados = obterItensSelecionadosLista();
    return paginarItensParaSlides(selecionados, formato.itensPorSlide);
  }

  function atualizarVisibilidadeModo() {
    const isUnico = estadoArte.modo === "unico";
    if (elGrupoUnico) elGrupoUnico.hidden = !isUnico;
    if (elGrupoLista) elGrupoLista.hidden = isUnico;
    if (elGrupoTituloLista) elGrupoTituloLista.hidden = isUnico;
    if (elGrupoNotaToggle) elGrupoNotaToggle.hidden = !isUnico;
  }

  function renderizarControlesSelecao() {
    const itens = obterItensAtuais();

    if (elSelectUnico) {
      elSelectUnico.replaceChildren();
      for (const item of itens) {
        const opt = document.createElement("option");
        opt.value = item.id;
        opt.textContent = `${item.title} (${item.details?.author || ""})`;
        elSelectUnico.appendChild(opt);
      }
      if (!itens.some((i) => i.id === estadoArte.itemUnicoId)) {
        estadoArte.itemUnicoId = itens[0]?.id || "";
      }
      elSelectUnico.value = estadoArte.itemUnicoId;
    }

    const idsValidos = new Set(itens.map((i) => i.id));
    for (const id of [...estadoArte.idsSelecionados]) {
      if (!idsValidos.has(id)) estadoArte.idsSelecionados.delete(id);
    }
    if (estadoArte.idsSelecionados.size === 0 && itens.length > 0) {
      const disponiveis = itens.filter((i) => i.status === "disponivel");
      const base = disponiveis.length > 0 ? disponiveis : itens;
      for (const item of base.slice(0, 8)) {
        estadoArte.idsSelecionados.add(item.id);
      }
    }

    if (elChecklist) {
      elChecklist.replaceChildren();
      for (const item of itens) {
        const li = document.createElement("li");
        const label = document.createElement("label");
        label.className = "arte-check-item";

        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.value = item.id;
        cb.checked = estadoArte.idsSelecionados.has(item.id);
        cb.addEventListener("change", () => {
          if (cb.checked) estadoArte.idsSelecionados.add(item.id);
          else estadoArte.idsSelecionados.delete(item.id);
          estadoArte.slideIndex = 0;
          atualizarContadorSelecao();
          renderizarPreview();
        });

        const textoWrap = document.createElement("span");
        textoWrap.className = "arte-check-texto";
        const titulo = document.createElement("strong");
        titulo.textContent = item.title;
        const sub = document.createElement("small");
        sub.textContent = item.details?.author || "";
        textoWrap.append(titulo, sub);

        label.append(cb, textoWrap);
        li.appendChild(label);
        elChecklist.appendChild(li);
      }
    }

    atualizarContadorSelecao();
  }

  function atualizarContadorSelecao() {
    if (!elInfoSelecao) return;
    const qtd = obterItensSelecionadosLista().length;
    const formato = FORMATOS_ARTE[estadoArte.formatoId] || FORMATOS_ARTE["feed-1x1"];
    const slides = Math.ceil(qtd / formato.itensPorSlide);
    elInfoSelecao.textContent =
      qtd === 0
        ? t("arte.nenhumSel")
        : t("arte.selecaoResumo", { qtd, slides, slidePalavra: slides === 1 ? "slide" : "slides" });
  }

  async function desenharSlideNoCanvas(canvas, { itensSlide, slideAtual, totalSlides, mapaImagens }) {
    const catalogo = obterCatalogo();
    const formato = FORMATOS_ARTE[estadoArte.formatoId] || FORMATOS_ARTE["feed-1x1"];
    const tema = TEMAS_ARTE[estadoArte.temaId] || TEMAS_ARTE.claro;

    canvas.width = formato.width;
    canvas.height = formato.height;
    const ctx = canvas.getContext("2d");

    const opcoes = {
      tituloLista: estadoArte.tituloLista,
      cta: estadoArte.cta,
      mostrarPreco: estadoArte.mostrarPreco,
      mostrarNota: estadoArte.mostrarNota,
      mostrarLocal: estadoArte.mostrarLocal,
    };

    if (estadoArte.modo === "unico" && itensSlide[0]) {
      renderizarArteLivroUnico(ctx, {
        item: itensSlide[0],
        store: catalogo.store,
        formato,
        tema,
        opcoes,
        imagemCapa: mapaImagens.get(itensSlide[0].id),
      });
    } else {
      renderizarArteListaLivros(ctx, {
        itensSlide,
        store: catalogo.store,
        formato,
        tema,
        opcoes,
        mapaImagens,
        slideAtual,
        totalSlides,
      });
    }
  }

  const cacheImagens = new Map(); // src -> Promise<HTMLImageElement | null>

  function carregarImagemComCache(src) {
    if (!src) return Promise.resolve(null);
    if (cacheImagens.has(src)) {
      return cacheImagens.get(src);
    }
    const promessa = carregarImagemSegura(src).then((img) => {
      if (!img) {
        cacheImagens.delete(src);
      }
      return img;
    });
    cacheImagens.set(src, promessa);
    return promessa;
  }

  function limparCacheImagensObsoletas() {
    const srcsAtivos = new Set(
      obterItensAtuais()
        .map((item) => obterSrcCapa(item.image))
        .filter(Boolean)
    );
    for (const src of cacheImagens.keys()) {
      if (!srcsAtivos.has(src)) {
        cacheImagens.delete(src);
      }
    }
  }

  async function carregarMapaImagens(itens) {
    const mapa = new Map();
    await Promise.all(
      itens.map(async (item) => {
        const img = await carregarImagemComCache(obterSrcCapa(item.image));
        mapa.set(item.id, img);
      })
    );
    return mapa;
  }

  async function renderizarPreview() {
    if (!elCanvas) return;
    const catalogo = obterCatalogo();
    if (!catalogo) return;

    const tokenAtual = ++estadoArte.renderToken;
    const formato = FORMATOS_ARTE[estadoArte.formatoId] || FORMATOS_ARTE["feed-1x1"];
    const slides = obterSlidesAtuais();

    if (elDimensoesBadge) {
      elDimensoesBadge.textContent = `${formato.rotulo} · ${formato.width}×${formato.height}px`;
    }

    if (slides.length === 0) {
      elCanvas.width = formato.width;
      elCanvas.height = formato.height;
      const ctx = elCanvas.getContext("2d");
      const tema = TEMAS_ARTE[estadoArte.temaId] || TEMAS_ARTE.claro;
      ctx.fillStyle = tema.bg;
      ctx.fillRect(0, 0, formato.width, formato.height);
      ctx.fillStyle = tema.muted;
      ctx.font = '600 32px "Inter", sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(t("arte.canvasSelecione"), formato.width / 2, formato.height / 2);
      ctx.textAlign = "start";

      if (elControlesSlide) elControlesSlide.hidden = true;
      if (elBtnBaixarPng) elBtnBaixarPng.disabled = true;
      if (elBtnBaixarZip) elBtnBaixarZip.hidden = true;
      if (elAltText) elAltText.value = "";
      if (elLegenda) elLegenda.value = "";
      elCanvas.setAttribute("aria-label", t("arte.canvasSelecione"));
      return;
    }

    if (estadoArte.slideIndex >= slides.length) {
      estadoArte.slideIndex = slides.length - 1;
    }
    if (estadoArte.slideIndex < 0) estadoArte.slideIndex = 0;

    const itensSlide = slides[estadoArte.slideIndex];
    const slideAtual = estadoArte.slideIndex + 1;
    const totalSlides = slides.length;

    if (elControlesSlide) elControlesSlide.hidden = totalSlides <= 1;
    if (elIndicadorSlide) elIndicadorSlide.textContent = t("arte.slideDe", { atual: slideAtual, total: totalSlides });
    if (elBtnSlideAnt) elBtnSlideAnt.disabled = estadoArte.slideIndex <= 0;
    if (elBtnSlideProx) elBtnSlideProx.disabled = estadoArte.slideIndex >= totalSlides - 1;
    if (elBtnBaixarPng) elBtnBaixarPng.disabled = false;
    if (elBtnBaixarZip) {
      elBtnBaixarZip.hidden = totalSlides <= 1;
      elBtnBaixarZip.textContent = t("arte.baixarZip", { n: totalSlides });
    }

    await garantirFontesCarregadas();
    const mapaImagens = await carregarMapaImagens(itensSlide);
    if (tokenAtual !== estadoArte.renderToken) return; // Cancelado por renderização mais recente

    await desenharSlideNoCanvas(elCanvas, { itensSlide, slideAtual, totalSlides, mapaImagens });

    const todosItensArte = estadoArte.modo === "unico" ? itensSlide : obterItensSelecionadosLista();
    const altTextGerado = gerarAltTextArte({
      modo: estadoArte.modo,
      itensSlide,
      store: catalogo.store,
      formato,
      slideAtual,
      totalSlides,
      tituloLista: estadoArte.tituloLista,
      mostrarPreco: estadoArte.mostrarPreco,
      mostrarNota: estadoArte.mostrarNota,
      cta: estadoArte.cta,
    });
    if (elAltText) {
      elAltText.value = altTextGerado;
    }
    elCanvas.setAttribute("aria-label", altTextGerado || t("arte.previewAria"));
    if (elLegenda) {
      elLegenda.value = gerarLegendaArte({
        modo: estadoArte.modo,
        itens: todosItensArte,
        store: catalogo.store,
        tituloLista: estadoArte.tituloLista,
        mostrarPreco: estadoArte.mostrarPreco,
      });
    }
  }

  async function baixarSlideAtualPng() {
    const slides = obterSlidesAtuais();
    if (!slides.length || !elCanvas) return;
    const itensSlide = slides[estadoArte.slideIndex];
    const formato = FORMATOS_ARTE[estadoArte.formatoId];

    try {
      const blob = await canvasParaBlobPng(elCanvas);
      const nome =
        estadoArte.modo === "unico" && itensSlide[0]
          ? `cordel-${itensSlide[0].slug}-${formato.id}.png`
          : `cordel-lista-${formato.id}-slide-${String(estadoArte.slideIndex + 1).padStart(2, "0")}.png`;
      dispararDownload(blob, nome);
      mostrarToast(t("arte.toastPngBaixada", { arquivo: nome }), "sucesso");
    } catch (erro) {
      mostrarToast(erro.message || t("arte.toastErroPng"), "erro");
    }
  }

  async function baixarTodosSlidesZip() {
    const slides = obterSlidesAtuais();
    const catalogo = obterCatalogo();
    if (slides.length <= 1 || !catalogo) return;

    const formato = FORMATOS_ARTE[estadoArte.formatoId];
    if (elBtnBaixarZip) {
      elBtnBaixarZip.disabled = true;
      elBtnBaixarZip.textContent = t("arte.gerandoSlides");
    }

    try {
      await garantirFontesCarregadas();
      const todosItens = obterItensSelecionadosLista();
      const mapaImagens = await carregarMapaImagens(todosItens);

      const canvasOffscreen = document.createElement("canvas");
      const entradasZip = [];
      const blocosAltText = [];

      for (let i = 0; i < slides.length; i++) {
        const itensSlide = slides[i];
        const num = i + 1;
        await desenharSlideNoCanvas(canvasOffscreen, {
          itensSlide,
          slideAtual: num,
          totalSlides: slides.length,
          mapaImagens,
        });
        const blobPng = await canvasParaBlobPng(canvasOffscreen);
        const nomeSlide = `slide-${String(num).padStart(2, "0")}-${formato.id}.png`;
        entradasZip.push({ path: nomeSlide, data: blobPng });

        const alt = gerarAltTextArte({
          modo: "lista",
          itensSlide,
          store: catalogo.store,
          formato,
          slideAtual: num,
          totalSlides: slides.length,
          tituloLista: estadoArte.tituloLista,
          mostrarPreco: estadoArte.mostrarPreco,
          mostrarNota: estadoArte.mostrarNota,
          cta: estadoArte.cta,
        });
        blocosAltText.push(`=== ${nomeSlide} ===\n${alt}`);
      }

      entradasZip.push({ path: "alt-texts.txt", data: `${blocosAltText.join("\n\n")}\n` });
      entradasZip.push({
        path: "legenda-fediverso.txt",
        data: `${gerarLegendaArte({
          modo: "lista",
          itens: todosItens,
          store: catalogo.store,
          tituloLista: estadoArte.tituloLista,
          mostrarPreco: estadoArte.mostrarPreco,
        })}\n`,
      });

      const blobZip = await criarZipBlob(entradasZip);
      const nomeZip = `cordel-${formato.id}-${slides.length}-slides.zip`;
      dispararDownload(blobZip, nomeZip);
      mostrarToast(t("arte.toastZipBaixado", { arquivo: nomeZip }), "sucesso", 4500);
    } catch (erro) {
      mostrarToast(erro.message || t("arte.toastErroZip"), "erro");
    } finally {
      if (elBtnBaixarZip) {
        elBtnBaixarZip.disabled = false;
        elBtnBaixarZip.textContent = t("arte.baixarZip", { n: obterSlidesAtuais().length });
      }
    }
  }

  function aplicarPresetSelecao(tipoPreset) {
    const itens = obterItensAtuais();
    estadoArte.idsSelecionados.clear();
    if (tipoPreset === "disponiveis") {
      itens.filter((i) => i.status === "disponivel").forEach((i) => estadoArte.idsSelecionados.add(i.id));
    } else if (tipoPreset === "destaques") {
      itens.filter((i) => i.featured && i.status === "disponivel").forEach((i) => estadoArte.idsSelecionados.add(i.id));
    } else if (tipoPreset === "troca") {
      itens
        .filter((i) => i.status === "disponivel" && i.offerTypes.includes("troca"))
        .forEach((i) => estadoArte.idsSelecionados.add(i.id));
    }
    estadoArte.slideIndex = 0;
    renderizarControlesSelecao();
    renderizarPreview();
  }

  /* === Binding de eventos === */
  document.querySelectorAll('input[name="arte-modo"]').forEach((radio) => {
    radio.addEventListener("change", (e) => {
      estadoArte.modo = e.target.value;
      estadoArte.slideIndex = 0;
      atualizarVisibilidadeModo();
      atualizarContadorSelecao();
      renderizarPreview();
    });
  });

  document.querySelectorAll('input[name="arte-formato"]').forEach((radio) => {
    radio.addEventListener("change", (e) => {
      estadoArte.formatoId = e.target.value;
      estadoArte.slideIndex = 0;
      atualizarContadorSelecao();
      renderizarPreview();
    });
  });

  function sincronizarRadioTemaArte(temaId) {
    document.querySelectorAll('input[name="arte-tema"]').forEach((radio) => {
      radio.checked = radio.value === temaId;
    });
  }

  sincronizarRadioTemaArte(estadoArte.temaId);

  document.querySelectorAll('input[name="arte-tema"]').forEach((radio) => {
    radio.addEventListener("change", (e) => {
      estadoArte.temaId = e.target.value;
      estadoArte.temaEscolhidoManualmente = true;
      renderizarPreview();
    });
  });

  window.addEventListener("cordel:tema-alterado", (evento) => {
    if (estadoArte.temaEscolhidoManualmente) return;
    const temaSite = evento.detail?.tema === "escuro" ? "escuro" : "claro";
    if (estadoArte.temaId === temaSite) return;
    estadoArte.temaId = temaSite;
    sincronizarRadioTemaArte(temaSite);
    renderizarPreview();
  });

  elSelectUnico?.addEventListener("change", (e) => {
    estadoArte.itemUnicoId = e.target.value;
    renderizarPreview();
  });

  document.getElementById("btn-preset-disponiveis")?.addEventListener("click", () => aplicarPresetSelecao("disponiveis"));
  document.getElementById("btn-preset-destaques")?.addEventListener("click", () => aplicarPresetSelecao("destaques"));
  document.getElementById("btn-preset-troca")?.addEventListener("click", () => aplicarPresetSelecao("troca"));
  document.getElementById("btn-preset-limpar")?.addEventListener("click", () => aplicarPresetSelecao("limpar"));

  const agendarRenderPreview = debounce(() => {
    renderizarPreview();
  }, 120);

  elInputTituloLista?.addEventListener("input", (e) => {
    estadoArte.tituloLista = e.target.value;
    estadoArte.tituloListaCustomizado = true;
    agendarRenderPreview();
  });
  elInputCta?.addEventListener("input", (e) => {
    estadoArte.cta = e.target.value;
    estadoArte.ctaCustomizado = true;
    agendarRenderPreview();
  });
  elCheckPreco?.addEventListener("change", (e) => {
    estadoArte.mostrarPreco = e.target.checked;
    renderizarPreview();
  });
  elCheckNota?.addEventListener("change", (e) => {
    estadoArte.mostrarNota = e.target.checked;
    renderizarPreview();
  });
  elCheckLocal?.addEventListener("change", (e) => {
    estadoArte.mostrarLocal = e.target.checked;
    renderizarPreview();
  });

  elBtnSlideAnt?.addEventListener("click", () => {
    if (estadoArte.slideIndex > 0) {
      estadoArte.slideIndex -= 1;
      renderizarPreview();
    }
  });
  elBtnSlideProx?.addEventListener("click", () => {
    const slides = obterSlidesAtuais();
    if (estadoArte.slideIndex < slides.length - 1) {
      estadoArte.slideIndex += 1;
      renderizarPreview();
    }
  });

  elBtnBaixarPng?.addEventListener("click", baixarSlideAtualPng);
  elBtnBaixarZip?.addEventListener("click", baixarTodosSlidesZip);

  elAltText?.addEventListener("input", () => {
    if (elCanvas) {
      elCanvas.setAttribute("aria-label", elAltText.value.trim() || t("arte.previewAria"));
    }
  });

  document.getElementById("btn-copiar-alt-text")?.addEventListener("click", async () => {
    if (!elAltText?.value) return;
    await copiarTexto(elAltText.value);
    mostrarToast(t("artePublica.toastAltCopiado"), "sucesso");
  });

  document.getElementById("btn-copiar-legenda-arte")?.addEventListener("click", async () => {
    if (!elLegenda?.value) return;
    await copiarTexto(elLegenda.value);
    mostrarToast(t("arte.toastLegendaCopiada"), "sucesso");
  });

  document.getElementById("btn-arte-abrir-fediverso")?.addEventListener("click", () => {
    const dominio = salvarInstanciaUsuario(elInstancia?.value || "");
    if (!dominio) {
      mostrarToast(t("modalShare.erroInstancia"), "aviso");
      elInstancia?.focus();
      return;
    }
    const url = construirUrlShareIntent(dominio, elLegenda?.value || "");
    window.open(url, "_blank", "noopener,noreferrer");
  });

  // Publicação direta opcional via API Mastodon / Pleroma / GoToSocial
  const elApiToken = document.getElementById("arte-api-token");
  const elApiVisibilidade = document.getElementById("arte-api-visibilidade");
  const elApiLembrar = document.getElementById("arte-api-lembrar");
  const elApiStatus = document.getElementById("status-api-fedi");
  const btnApiTestar = document.getElementById("btn-api-testar-token");
  const btnApiPublicar = document.getElementById("btn-api-publicar-arte");
  const btnApiLimpar = document.getElementById("btn-api-limpar-token");

  const credSalvas = carregarCredenciaisApiFedi();
  if (elInstancia) {
    elInstancia.value = credSalvas.instancia || obterInstanciaSalva();
  }
  if (elApiToken && credSalvas.token) elApiToken.value = credSalvas.token;
  if (elApiLembrar) elApiLembrar.checked = Boolean(credSalvas.persistente);

  const atualizarStatusApi = (texto, linkUrl = "") => {
    if (!elApiStatus) return;
    elApiStatus.replaceChildren();
    elApiStatus.append(document.createTextNode(texto));
    const urlPostSegura = sanitizarUrlExterna(linkUrl, { permitirHttpLocal: true });
    if (urlPostSegura) {
      elApiStatus.append(document.createTextNode(" "));
      const a = document.createElement("a");
      a.href = urlPostSegura;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = t("arte.apiAbrirPost");
      elApiStatus.append(a);
    }
  };

  btnApiTestar?.addEventListener("click", async () => {
    const dominio = elInstancia?.value || "";
    const token = elApiToken?.value || "";
    btnApiTestar.disabled = true;
    atualizarStatusApi(t("arte.apiVerificando"));
    try {
      const conta = await verificarCredenciaisInstancia(dominio, token);
      salvarCredenciaisApiFedi({
        instancia: dominio,
        token,
        persistente: Boolean(elApiLembrar?.checked),
      });
      atualizarStatusApi(t("arte.apiConectado", { nome: conta.displayName, handle: conta.handle }));
      mostrarToast(t("arte.apiToastConectado", { handle: conta.handle }), "sucesso");
    } catch (erro) {
      atualizarStatusApi(erro.message || t("arte.apiErroVerificar"));
      mostrarToast(erro.message || t("arte.apiToastErroVerificar"), "erro", 5000);
    } finally {
      btnApiTestar.disabled = false;
    }
  });

  btnApiPublicar?.addEventListener("click", async () => {
    const slides = obterSlidesAtuais();
    if (!slides.length || !elCanvas) {
      mostrarToast(t("arte.apiErroSemLivro"), "aviso");
      return;
    }
    const dominio = elInstancia?.value || "";
    const token = elApiToken?.value || "";
    const visibilidade = elApiVisibilidade?.value || "public";

    btnApiPublicar.disabled = true;
    atualizarStatusApi(t("arte.apiPublicando"));
    try {
      const blobPng = await canvasParaBlobPng(elCanvas);
      const formato = FORMATOS_ARTE[estadoArte.formatoId];
      const resultado = await publicarArteNaInstancia({
        dominioEntrada: dominio,
        token,
        imagemBlob: blobPng,
        nomeArquivo: `cordel-${formato.id}.png`,
        altText: elAltText?.value || "",
        statusTexto: elLegenda?.value || "",
        visibilidade,
      });
      salvarCredenciaisApiFedi({
        instancia: dominio,
        token,
        persistente: Boolean(elApiLembrar?.checked),
      });
      atualizarStatusApi(t("arte.apiPublicado"), resultado.url);
      mostrarToast(t("arte.apiToastPublicado"), "sucesso", 5000);
    } catch (erro) {
      atualizarStatusApi(erro.message || t("arte.apiErroPublicar"));
      mostrarToast(erro.message || t("arte.apiToastErroPublicar"), "erro", 5500);
    } finally {
      btnApiPublicar.disabled = false;
    }
  });

  btnApiLimpar?.addEventListener("click", () => {
    limparCredenciaisApiFedi();
    if (elApiToken) elApiToken.value = "";
    if (elApiLembrar) elApiLembrar.checked = false;
    atualizarStatusApi(t("arte.apiTokenRemovido"));
    mostrarToast(t("arte.apiToastTokenApagado"), "info");
  });

  if (elInputTituloLista) {
    elInputTituloLista.value = estadoArte.tituloLista;
  }
  if (elInputCta) {
    elInputCta.value = estadoArte.cta;
  }
  atualizarVisibilidadeModo();

  window.addEventListener("cordel:idioma-alterado", () => {
    if (!estadoArte.tituloListaCustomizado) {
      estadoArte.tituloLista = t("arte.tituloListaPadrao");
      if (elInputTituloLista) elInputTituloLista.value = estadoArte.tituloLista;
    }
    if (!estadoArte.ctaCustomizado) {
      estadoArte.cta = t("arte.ctaPadrao");
      if (elInputCta) elInputCta.value = estadoArte.cta;
    }
    atualizarContadorSelecao();
    renderizarPreview();
  });

  return {
    sincronizarCatalogo() {
      limparCacheImagensObsoletas();
      renderizarControlesSelecao();
      renderizarPreview();
    },
    abrirParaLivro(itemId) {
      estadoArte.modo = "unico";
      estadoArte.itemUnicoId = itemId;
      estadoArte.slideIndex = 0;
      const radioUnico = document.querySelector('input[name="arte-modo"][value="unico"]');
      if (radioUnico) radioUnico.checked = true;
      atualizarVisibilidadeModo();
      renderizarControlesSelecao();
      renderizarPreview();
    },
    limparCache() {
      cacheImagens.clear();
    },
    renderizar: renderizarPreview,
  };
}
