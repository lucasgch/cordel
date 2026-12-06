import { t } from "../lib/i18n.js";
import { configurarFecharDialogBackdrop, mostrarToast } from "../lib/ui.js";
import { copiarTexto, dispararDownload, resolverCaminho } from "../lib/utils.js";
import { gerarAltTextArte } from "./copywriter.js";
import {
  FORMATOS_ARTE,
  TEMAS_ARTE,
  canvasParaBlobPng,
  carregarImagemSegura,
  garantirFontesCarregadas,
} from "./engine.js";
import { renderizarArteLivroUnico } from "./templates-single.js";

let contextoAtual = null;
let renderToken = 0;
let modalCriado = null;

function criarRadioPill(name, value, texto, swatchCor = "", checked = false) {
  const label = document.createElement("label");
  label.className = "radio-pill-publica";

  const input = document.createElement("input");
  input.type = "radio";
  input.name = name;
  input.value = value;
  input.checked = checked;

  label.appendChild(input);

  if (swatchCor) {
    const swatch = document.createElement("span");
    swatch.className = "swatch-tema-publica";
    swatch.style.background = swatchCor;
    swatch.setAttribute("aria-hidden", "true");
    label.appendChild(swatch);
  }

  const span = document.createElement("span");
  span.textContent = texto;
  label.appendChild(span);

  return { label, input, span };
}

function garantirModalDom() {
  if (modalCriado) return modalCriado;

  const dialog = document.createElement("dialog");
  dialog.id = "modal-arte-publica";
  dialog.className = "modal-cordel modal-arte-publica";
  dialog.setAttribute("aria-labelledby", "modal-arte-pub-titulo");

  const header = document.createElement("div");
  header.className = "modal-header";

  const titulo = document.createElement("h2");
  titulo.id = "modal-arte-pub-titulo";

  const btnFechar = document.createElement("button");
  btnFechar.type = "button";
  btnFechar.className = "modal-fechar";
  btnFechar.setAttribute("aria-label", t("comum.fechar"));
  btnFechar.textContent = "×";
  btnFechar.addEventListener("click", () => dialog.close());

  header.append(titulo, btnFechar);

  const body = document.createElement("div");
  body.className = "modal-body modal-arte-pub-body";

  const intro = document.createElement("p");
  intro.className = "campo-ajuda";
  intro.id = "modal-arte-pub-desc";

  // Controles de formato (somente leitura do livro)
  const grupoFormato = document.createElement("fieldset");
  grupoFormato.className = "campo-grupo fieldset-grupo";
  const labelFormato = document.createElement("legend");
  labelFormato.className = "rotulo-grupo-arte-pub";
  const opcoesFormato = document.createElement("div");
  opcoesFormato.className = "grupo-opcoes-publica";

  const radiosFormato = [
    criarRadioPill("arte-pub-formato", "stories-9x16", "Stories 9:16 (1080×1920)", "", true),
    criarRadioPill("arte-pub-formato", "feed-1x1", "Post 1:1 (1080×1080)"),
    criarRadioPill("arte-pub-formato", "feed-4x5", "Post 4:5 (1080×1350)"),
  ];
  for (const r of radiosFormato) opcoesFormato.appendChild(r.label);
  grupoFormato.append(labelFormato, opcoesFormato);

  // Controles de tema visual
  const grupoTema = document.createElement("fieldset");
  grupoTema.className = "campo-grupo fieldset-grupo";
  const labelTema = document.createElement("legend");
  labelTema.className = "rotulo-grupo-arte-pub";
  const opcoesTema = document.createElement("div");
  opcoesTema.className = "grupo-opcoes-publica";

  const radiosTema = [
    { key: "arte.temaClaro", ...criarRadioPill("arte-pub-tema", "claro", t("arte.temaClaro"), "#fafaf9") },
    { key: "arte.temaEscuro", ...criarRadioPill("arte-pub-tema", "escuro", t("arte.temaEscuro"), "#141210") },
    { key: "arte.temaCordel", ...criarRadioPill("arte-pub-tema", "cordel", t("arte.temaCordel"), "#f4ede0") },
    { key: "arte.temaContraste", ...criarRadioPill("arte-pub-tema", "contraste", t("arte.temaContraste"), "#facc15") },
  ];
  for (const r of radiosTema) opcoesTema.appendChild(r.label);
  grupoTema.append(labelTema, opcoesTema);

  // Palco Canvas
  const palco = document.createElement("div");
  palco.className = "canvas-palco-publica";
  const canvas = document.createElement("canvas");
  canvas.id = "canvas-arte-publica";
  canvas.width = 1080;
  canvas.height = 1920;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", t("arte.previewAria"));
  palco.appendChild(canvas);

  // Ações
  const acoes = document.createElement("div");
  acoes.className = "modal-acoes";

  const btnBaixar = document.createElement("button");
  btnBaixar.type = "button";
  btnBaixar.className = "btn btn-primario";

  const btnCompartilharNativo = document.createElement("button");
  btnCompartilharNativo.type = "button";
  btnCompartilharNativo.className = "btn btn-secundario";
  btnCompartilharNativo.hidden = typeof navigator.share !== "function" || typeof navigator.canShare !== "function";

  const btnCopiarAlt = document.createElement("button");
  btnCopiarAlt.type = "button";
  btnCopiarAlt.className = "btn btn-sutil";

  acoes.append(btnBaixar, btnCompartilharNativo, btnCopiarAlt);
  body.append(intro, grupoFormato, grupoTema, palco, acoes);
  dialog.append(header, body);
  document.body.appendChild(dialog);
  configurarFecharDialogBackdrop(dialog);

  const estadoModal = {
    formatoId: "stories-9x16",
    temaId: "claro",
    altTextAtual: "",
  };

  async function renderizar() {
    if (!contextoAtual) return;
    const tokenAtual = ++renderToken;
    const { item, store, basePrefix, resolverImagem } = contextoAtual;
    const formato = FORMATOS_ARTE[estadoModal.formatoId] || FORMATOS_ARTE["stories-9x16"];
    const tema = TEMAS_ARTE[estadoModal.temaId] || TEMAS_ARTE.claro;

    await garantirFontesCarregadas();
    if (tokenAtual !== renderToken) return;

    const srcCapa = resolverImagem ? resolverImagem(item.image) : resolverCaminho(item.image, basePrefix);
    const imagemCapa = await carregarImagemSegura(srcCapa);
    if (tokenAtual !== renderToken) return;

    canvas.width = formato.width;
    canvas.height = formato.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const cta = t("arte.ctaPadrao");
    renderizarArteLivroUnico(ctx, {
      item,
      store,
      formato,
      tema,
      opcoes: {
        cta,
        mostrarPreco: true,
        mostrarNota: true,
        mostrarLocal: true,
      },
      imagemCapa,
    });

    estadoModal.altTextAtual = gerarAltTextArte({
      modo: "unico",
      itensSlide: [item],
      store,
      formato,
      mostrarPreco: true,
      mostrarNota: true,
      cta,
    });
    canvas.setAttribute("aria-label", estadoModal.altTextAtual || t("arte.previewAria"));
  }

  for (const r of radiosFormato) {
    r.input.addEventListener("change", () => {
      estadoModal.formatoId = r.input.value;
      renderizar().catch(console.error);
    });
  }

  for (const r of radiosTema) {
    r.input.addEventListener("change", () => {
      estadoModal.temaId = r.input.value;
      renderizar().catch(console.error);
    });
  }

  btnBaixar.addEventListener("click", async () => {
    if (!contextoAtual) return;
    try {
      const blob = await canvasParaBlobPng(canvas);
      const nome = `cordel-${contextoAtual.item.slug}-${estadoModal.formatoId}.png`;
      dispararDownload(blob, nome);
      mostrarToast(t("artePublica.toastBaixada"), "sucesso");
    } catch (erro) {
      console.error(erro);
      mostrarToast(t("artePublica.toastErro"), "erro");
    }
  });

  btnCompartilharNativo.addEventListener("click", async () => {
    if (!contextoAtual) return;
    try {
      const blob = await canvasParaBlobPng(canvas);
      const nome = `cordel-${contextoAtual.item.slug}-${estadoModal.formatoId}.png`;
      const arquivo = new File([blob], nome, { type: "image/png" });
      if (navigator.canShare?.({ files: [arquivo] })) {
        await navigator.share({
          files: [arquivo],
          title: contextoAtual.item.title,
          text: estadoModal.altTextAtual,
        });
      } else {
        dispararDownload(blob, nome);
        mostrarToast(t("artePublica.toastBaixada"), "sucesso");
      }
    } catch (erro) {
      if (erro?.name === "AbortError") return;
      console.error(erro);
      mostrarToast(t("artePublica.toastErro"), "erro");
    }
  });

  btnCopiarAlt.addEventListener("click", async () => {
    if (!estadoModal.altTextAtual) return;
    await copiarTexto(estadoModal.altTextAtual);
    mostrarToast(t("artePublica.toastAltCopiado"), "sucesso");
  });

  function atualizarTextos() {
    if (contextoAtual) {
      titulo.textContent = t("artePublica.tituloLivro", { titulo: contextoAtual.item.title });
    } else {
      titulo.textContent = t("artePublica.titulo");
    }
    btnFechar.setAttribute("aria-label", t("comum.fechar"));
    intro.textContent = t("artePublica.desc");
    labelFormato.textContent = t("arte.formatoLabel");
    labelTema.textContent = t("arte.temaLabel");
    for (const r of radiosTema) r.span.textContent = t(r.key);
    btnBaixar.textContent = t("arte.baixarPng");
    btnCompartilharNativo.textContent = t("artePublica.compartilharNativo");
    btnCopiarAlt.textContent = t("arte.copiarAlt");
  }

  window.addEventListener("cordel:idioma-alterado", () => {
    atualizarTextos();
    if (dialog.open) renderizar().catch(console.error);
  });

  modalCriado = {
    dialog,
    estadoModal,
    radiosFormato,
    radiosTema,
    atualizarTextos,
    renderizar,
  };
  return modalCriado;
}

/**
 * Abre o gerador público (somente leitura) de Post / Story para um livro específico.
 */
export function abrirModalArtePublica(item, store, { basePrefix = "./", resolverImagem = null } = {}) {
  if (!item || !store) return;
  const ui = garantirModalDom();

  contextoAtual = { item, store, basePrefix, resolverImagem };

  // Acompanha automaticamente o tema ativo do site (Noturno no escuro, Editorial Claro no claro)
  const temaPadrao = document.documentElement.dataset.tema === "escuro" ? "escuro" : "claro";
  ui.estadoModal.temaId = temaPadrao;
  for (const r of ui.radiosTema) {
    r.input.checked = r.input.value === temaPadrao;
  }

  ui.atualizarTextos();
  ui.dialog.showModal();
  ui.renderizar().catch(console.error);
}
