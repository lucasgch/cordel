import { inicializarGeradorArtes } from "../canvas/generator-ui.js";
import { inicializarIdioma, t } from "../lib/i18n.js";
import {
  aplicarIdentidadeLoja,
  inicializarMenuMobile,
  inicializarTema,
  mostrarToast,
} from "../lib/ui.js";
import { inicializarControladorLivros } from "../studio/books-controller.js";
import { configurarDialogConfirmacao, pedirConfirmacao } from "../studio/confirm-dialog.js";
import { inicializarControladorPerfil } from "../studio/profile-controller.js";
import { inicializarControladorPublicacao } from "../studio/publish-controller.js";
import {
  carregarEstadoInicial,
  estado,
  obterSrcCapa,
  registrarOuvinteEstado,
  restaurarCatalogoPublicado,
  revogarTodasObjectUrls,
} from "../studio/state.js";

let geradorArtes = null;
let booksController = null;
let profileController = null;
let publishController = null;

function atualizarResumoTopo() {
  if (!estado.catalogo) return;
  const { items } = estado.catalogo;
  const disponiveis = items.filter((i) => i.status === "disponivel").length;

  const indicador = document.getElementById("indicador-rascunho");
  if (indicador) {
    indicador.dataset.dirty = String(estado.dirty);
    indicador.textContent = estado.dirty ? t("studio.statusDirty") : t("studio.statusClean");
  }

  const btnRestaurar = document.getElementById("btn-restaurar-publicado");
  if (btnRestaurar) {
    btnRestaurar.hidden = !estado.dirty;
  }

  const contTopo = document.getElementById("resumo-contadores-topo");
  if (contTopo) {
    contTopo.textContent = t("studio.contadoresTopo", { total: items.length, disponiveis });
  }

  const caminhosAtivos = new Set(items.map((i) => i.image));
  let capasAtivasLocais = 0;
  for (const caminho of estado.capasLocais.keys()) {
    if (caminhosAtivos.has(caminho)) capasAtivasLocais += 1;
  }

  const capasTopo = document.getElementById("resumo-capas-topo");
  if (capasTopo) {
    capasTopo.textContent =
      capasAtivasLocais === 1 ? t("studio.capasSing") : t("studio.capasPlur", { n: capasAtivasLocais });
  }

  const badgeTab = document.getElementById("badge-tab-livros");
  if (badgeTab) badgeTab.textContent = String(items.length);
}

function ativarAba(nomeAba, { focar = false } = {}) {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    const ativa = btn.dataset.tab === nomeAba;
    btn.setAttribute("aria-selected", String(ativa));
    btn.tabIndex = ativa ? 0 : -1;
    if (ativa && focar) btn.focus();
  });
  document.querySelectorAll(".tab-painel").forEach((painel) => {
    painel.hidden = painel.id !== `painel-${nomeAba}`;
  });
  if (nomeAba === "exportar") {
    publishController?.atualizarMetricas();
  }
  if (nomeAba === "artes") {
    geradorArtes?.renderizar();
  }
}

function configurarAbas() {
  const botoes = [...document.querySelectorAll(".tab-btn")];
  botoes.forEach((btn, indice) => {
    const selecionada = btn.getAttribute("aria-selected") === "true";
    btn.tabIndex = selecionada ? 0 : -1;
    btn.addEventListener("click", () => ativarAba(btn.dataset.tab));
    btn.addEventListener("keydown", (evento) => {
      if (botoes.length === 0) return;
      let proximoIndice = -1;
      if (evento.key === "ArrowRight") {
        proximoIndice = (indice + 1) % botoes.length;
      } else if (evento.key === "ArrowLeft") {
        proximoIndice = (indice - 1 + botoes.length) % botoes.length;
      } else if (evento.key === "Home") {
        proximoIndice = 0;
      } else if (evento.key === "End") {
        proximoIndice = botoes.length - 1;
      }
      if (proximoIndice >= 0) {
        evento.preventDefault();
        ativarAba(botoes[proximoIndice].dataset.tab, { focar: true });
      }
    });
  });
  document.getElementById("btn-atalho-exportar")?.addEventListener("click", () => ativarAba("exportar"));
}

function configurarBotaoRestaurar() {
  document.getElementById("btn-restaurar-publicado")?.addEventListener("click", async () => {
    const confirmou = await pedirConfirmacao({
      titulo: t("studio.restaurarTitulo"),
      texto: t("studio.restaurarTexto"),
      rotuloConfirmar: t("studio.restaurarConfirmar"),
    });
    if (!confirmou) return;

    try {
      await restaurarCatalogoPublicado();
      aplicarIdentidadeLoja(estado.catalogo.store);
      profileController?.preencherFormulario();
      booksController?.atualizarRotuloPreco(estado.catalogo.store.currency);
      booksController?.renderizarLista();
      ativarAba("livros");
      mostrarToast(t("studio.toastRestaurado"), "info");
    } catch (erro) {
      console.error(erro);
      mostrarToast(t("studio.toastErroRestaurar", { erro: erro?.message || erro }), "erro", 6000);
    }
  });
}

async function iniciar() {
  inicializarIdioma("pt-BR");
  inicializarTema("claro");
  inicializarMenuMobile();
  configurarDialogConfirmacao();
  configurarAbas();
  configurarBotaoRestaurar();

  booksController = inicializarControladorLivros({
    ativarAba,
    aoAbrirArteLivro: (itemId) => {
      ativarAba("artes");
      geradorArtes?.abrirParaLivro(itemId);
    },
  });

  profileController = inicializarControladorPerfil({
    aoSalvarPerfil: () => {
      booksController?.atualizarRotuloPreco(estado.catalogo?.store?.currency);
      publishController?.preencherSugestaoRepoGitHub();
      publishController?.abrirModalPublicarAgora();
    },
  });

  publishController = inicializarControladorPublicacao({
    ativarAba,
    aoImportarCatalogo: () => {
      aplicarIdentidadeLoja(estado.catalogo.store);
      profileController?.preencherFormulario();
      booksController?.atualizarRotuloPreco(estado.catalogo.store.currency);
      booksController?.renderizarLista();
    },
  });

  registrarOuvinteEstado(({ tipo }) => {
    atualizarResumoTopo();
    publishController?.atualizarBarraSincronizacao();
    publishController?.atualizarMetricas();
    if (tipo === "publicado") {
      booksController?.renderizarLista();
    }
    geradorArtes?.sincronizarCatalogo();
  });

  const atualizarTitulo = () => {
    document.title = `${t("studio.titulo")} | Cordel`;
  };
  atualizarTitulo();

  window.addEventListener("cordel:idioma-alterado", () => {
    atualizarTitulo();
    if (!estado.catalogo) return;
    atualizarResumoTopo();
    publishController?.atualizarIdioma();
    booksController?.atualizarIdioma();
    profileController?.atualizarIdioma();
  });

  window.addEventListener("pagehide", (evento) => {
    if (!evento.persisted) {
      booksController?.limparRecursos?.();
      geradorArtes?.limparCache?.();
      revogarTodasObjectUrls();
    }
  });

  try {
    await carregarEstadoInicial();

    inicializarIdioma(estado.catalogo.store.language);
    atualizarTitulo();
    aplicarIdentidadeLoja(estado.catalogo.store);
    publishController.preencherFormularioGitHub();
    publishController.atualizarUiPastaLocal();
    atualizarResumoTopo();
    publishController.atualizarBarraSincronizacao();
    publishController.atualizarMetricas();
    profileController.preencherFormulario();
    booksController.atualizarIdioma();

    if (window.location.hash === "#exportar" || window.location.hash === "#github") {
      ativarAba("exportar");
      if (window.location.hash === "#github") {
        document.getElementById("card-publicar-github")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }

    geradorArtes = inicializarGeradorArtes({
      obterCatalogo: () => estado.catalogo,
      obterSrcCapa,
    });
    geradorArtes.sincronizarCatalogo();
  } catch (erro) {
    console.error(erro);
    mostrarToast(t("studio.toastErroIniciar"), "erro", 6000);
  }
}

iniciar();
