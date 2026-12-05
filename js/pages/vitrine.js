import { abrirModalArtePublica } from "../canvas/public-share-art.js";
import { criarCardLivro } from "../lib/cards.js";
import { carregarCatalogo } from "../lib/catalog-loader.js";
import {
  construirUrlShareIntent,
  gerarTextoCompartilhamento,
  obterInstanciaSalva,
  resolverUrlPerfilFediverso,
  salvarInstanciaUsuario,
} from "../lib/fediverse.js";
import { inicializarIdioma, obterIdiomaAtual, obterRotuloCategoria, t } from "../lib/i18n.js";
import { carregarRascunho, limparCapasLocais, limparRascunho, listarCapasLocais } from "../lib/idb.js";
import {
  formatarLocalizacao,
  normalizarCatalogo,
  sanitizarUrlExterna,
} from "../lib/schema.js";
import {
  aplicarIdentidadeLoja,
  configurarFecharDialogBackdrop,
  inicializarTema,
  mostrarToast,
} from "../lib/ui.js";
import { copiarTexto, debounce, normalizarTexto, resolverCaminho } from "../lib/utils.js";

const estado = {
  catalogo: null,
  catalogoPublicado: null,
  rascunhoLocal: null,
  modoPreviewRascunho: false,
  bannerDispensado: false,
  capasPreviewUrls: new Map(),
  itemCompartilhando: null,
  busca: "",
  categoria: "",
  modalidade: "",
  conservacao: "",
  ordenacao: "destaque",
  apenasDisponiveis: false,
};

function preencherHero(catalogo) {
  const { store, items } = catalogo;
  const titulo = document.getElementById("hero-titulo");
  const tagline = document.getElementById("hero-tagline");
  const chipLocal = document.getElementById("chip-localizacao");
  const chipFedi = document.getElementById("chip-fediverso");
  const chipTotal = document.getElementById("chip-total-livros");

  if (titulo) titulo.textContent = store.name;
  if (tagline) tagline.textContent = store.tagline;

  const local = formatarLocalizacao(store.location);
  if (chipLocal) {
    if (local) {
      chipLocal.textContent = `📍 ${local}`;
      chipLocal.hidden = false;
    } else {
      chipLocal.hidden = true;
    }
  }

  const urlFedi = sanitizarUrlExterna(
    store.contacts?.fediverse || resolverUrlPerfilFediverso(store.fediverse)
  );
  if (chipFedi) {
    if (urlFedi) {
      chipFedi.href = urlFedi;
      chipFedi.textContent = `🐘 ${store.fediverse || t("card.fediverso")}`;
      chipFedi.hidden = false;
    } else {
      chipFedi.hidden = true;
    }
  }

  if (chipTotal) {
    const disponiveis = items.filter((i) => i.status === "disponivel").length;
    chipTotal.textContent = t("vitrine.chipTotal", { disponiveis, total: items.length });
  }
}

function popularSelectCategorias(items) {
  const select = document.getElementById("filtro-categoria");
  if (!select) return;

  const valorAtual = select.value;
  select.replaceChildren();
  const optTodas = document.createElement("option");
  optTodas.value = "";
  optTodas.textContent = t("vitrine.todasCategorias");
  select.appendChild(optTodas);

  const categoriasPresentes = [...new Set(items.map((item) => item.category))].sort();
  for (const cat of categoriasPresentes) {
    const opt = document.createElement("option");
    opt.value = cat;
    opt.textContent = obterRotuloCategoria(cat);
    select.appendChild(opt);
  }
  select.value = valorAtual;
}

function filtrarEOrdenar(items) {
  const termo = normalizarTexto(estado.busca);

  const filtrados = items.filter((item) => {
    if (estado.apenasDisponiveis && item.status !== "disponivel") return false;
    if (estado.categoria && item.category !== estado.categoria) return false;
    if (estado.modalidade && !item.offerTypes.includes(estado.modalidade)) return false;
    if (estado.conservacao && item.condition !== estado.conservacao) return false;

    if (termo) {
      const alvo = normalizarTexto(
        [
          item.title,
          item.details?.author,
          item.description,
          item.curatorNote,
          item.details?.publisher,
          ...item.tags,
        ].join(" ")
      );
      if (!alvo.includes(termo)) return false;
    }
    return true;
  });

  const ordenados = [...filtrados];
  const locale = obterIdiomaAtual() === "en" ? "en" : "pt-BR";
  switch (estado.ordenacao) {
    case "preco-asc":
      ordenados.sort((a, b) => (a.price ?? Number.POSITIVE_INFINITY) - (b.price ?? Number.POSITIVE_INFINITY));
      break;
    case "preco-desc":
      ordenados.sort((a, b) => (b.price ?? -1) - (a.price ?? -1));
      break;
    case "titulo":
      ordenados.sort((a, b) => a.title.localeCompare(b.title, locale));
      break;
    case "recentes":
      ordenados.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      break;
    case "destaque":
    default:
      ordenados.sort((a, b) => {
        if (a.status === "disponivel" && b.status !== "disponivel") return -1;
        if (a.status !== "disponivel" && b.status === "disponivel") return 1;
        if (a.featured !== b.featured) return a.featured ? -1 : 1;
        return b.createdAt.localeCompare(a.createdAt);
      });
      break;
  }

  return ordenados;
}

function abrirModalCompartilhar(item) {
  const modal = document.getElementById("modal-compartilhar");
  if (!modal) return;

  estado.itemCompartilhando = item;

  const titulo = document.getElementById("modal-share-titulo");
  const textarea = document.getElementById("textarea-share-fedi");
  const inputInstancia = document.getElementById("input-share-instancia");
  const linkLivro = document.getElementById("link-share-pagina");

  if (titulo) titulo.textContent = t("modalShare.tituloLivro", { titulo: item.title });
  if (textarea) textarea.value = gerarTextoCompartilhamento(item, estado.catalogo.store);
  if (inputInstancia && !inputInstancia.value) {
    inputInstancia.value = obterInstanciaSalva();
  }
  if (linkLivro) {
    linkLivro.href = `./livros/${item.slug}.html`;
  }

  modal.showModal();
}

function renderizarVitrine() {
  const grade = document.getElementById("grade-livros");
  const contador = document.getElementById("contador-resultados");
  if (!grade || !estado.catalogo) return;

  const lista = filtrarEOrdenar(estado.catalogo.items);
  grade.replaceChildren();

  if (contador) {
    const total = estado.catalogo.items.length;
    contador.textContent =
      lista.length === total
        ? t("vitrine.contadorTotal", { total })
        : t("vitrine.contadorFiltrado", { visiveis: lista.length, total });
  }

  if (lista.length === 0) {
    const vazio = document.createElement("li");
    vazio.className = "mensagem-vazia";
    vazio.textContent = t("vitrine.vazio");
    grade.appendChild(vazio);
    return;
  }

  const fragmento = document.createDocumentFragment();
  const resolverImagem = estado.modoPreviewRascunho
    ? (caminho) => estado.capasPreviewUrls.get(caminho) || resolverCaminho(caminho, "./")
    : null;
  for (const item of lista) {
    fragmento.appendChild(
      criarCardLivro(item, {
        basePrefix: "./",
        aoCompartilhar: abrirModalCompartilhar,
        resolverImagem,
      })
    );
  }
  grade.appendChild(fragmento);
}

function atualizarBannerRascunho() {
  const banner = document.getElementById("banner-rascunho");
  if (!banner) return;

  const temRascunho = Boolean(estado.rascunhoLocal?.catalog);
  const mostrar = temRascunho && (estado.modoPreviewRascunho || (estado.rascunhoLocal.dirty && !estado.bannerDispensado));

  banner.hidden = !mostrar;
  if (!mostrar) return;

  banner.dataset.modo = estado.modoPreviewRascunho ? "preview" : "aviso";

  const tituloEl = document.getElementById("banner-rascunho-titulo");
  const descEl = document.getElementById("banner-rascunho-desc");
  const btnAlternar = document.getElementById("btn-alternar-preview");
  const btnFechar = document.getElementById("btn-fechar-banner-rascunho");

  if (estado.modoPreviewRascunho) {
    if (tituloEl) tituloEl.textContent = t("vitrine.bannerPreviewTitulo");
    if (descEl) descEl.textContent = t("vitrine.bannerPreviewDesc");
    if (btnAlternar) btnAlternar.textContent = t("vitrine.bannerVerPublicado");
    if (btnFechar) btnFechar.hidden = true;
  } else {
    if (tituloEl) tituloEl.textContent = t("vitrine.bannerAvisoTitulo");
    if (descEl) descEl.textContent = t("vitrine.bannerAvisoDesc");
    if (btnAlternar) btnAlternar.textContent = t("vitrine.bannerVerPreview");
    if (btnFechar) btnFechar.hidden = false;
  }
}

function aplicarCatalogoAtivo() {
  const alvo =
    estado.modoPreviewRascunho && estado.rascunhoLocal?.catalog
      ? estado.rascunhoLocal.catalog
      : estado.catalogoPublicado;
  if (!alvo) return;

  estado.catalogo = alvo;
  aplicarIdentidadeLoja(alvo.store);
  document.title = estado.modoPreviewRascunho ? `[Preview] ${alvo.store.name}` : alvo.store.name;
  preencherHero(alvo);
  popularSelectCategorias(alvo.items);
  renderizarVitrine();
  atualizarBannerRascunho();
}

function configurarBannerRascunho() {
  document.getElementById("btn-alternar-preview")?.addEventListener("click", () => {
    estado.modoPreviewRascunho = !estado.modoPreviewRascunho;
    const url = new URL(window.location.href);
    if (estado.modoPreviewRascunho) {
      url.searchParams.set("preview", "rascunho");
    } else {
      url.searchParams.delete("preview");
    }
    window.history.replaceState({}, "", url.toString());
    aplicarCatalogoAtivo();
  });

  document.getElementById("btn-fechar-banner-rascunho")?.addEventListener("click", () => {
    estado.bannerDispensado = true;
    atualizarBannerRascunho();
  });
}

function atualizarBadgeFiltrosAtivos() {
  const badge = document.getElementById("badge-filtros-ativos");
  if (!badge) return;

  let ativos = 0;
  if (estado.categoria) ativos += 1;
  if (estado.modalidade) ativos += 1;
  if (estado.conservacao) ativos += 1;
  if (estado.apenasDisponiveis) ativos += 1;
  if (estado.ordenacao && estado.ordenacao !== "destaque") ativos += 1;

  badge.textContent = String(ativos);
  badge.hidden = ativos === 0;
}

function configurarFiltros() {
  const painel = document.getElementById("painel-filtros");
  const btnToggle = document.getElementById("btn-toggle-filtros");
  const inputBusca = document.getElementById("campo-busca");
  const selectCat = document.getElementById("filtro-categoria");
  const selectMod = document.getElementById("filtro-modalidade");
  const selectCond = document.getElementById("filtro-conservacao");
  const selectOrd = document.getElementById("filtro-ordenacao");
  const checkDisp = document.getElementById("filtro-disponiveis");
  const btnLimpar = document.getElementById("btn-limpar-filtros");

  painel?.addEventListener("submit", (evento) => {
    evento.preventDefault();
    if (inputBusca && estado.busca !== inputBusca.value) {
      estado.busca = inputBusca.value;
      renderizarVitrine();
    }
  });

  btnToggle?.addEventListener("click", () => {
    if (!painel) return;
    const aberto = painel.classList.toggle("filtros-abertos");
    btnToggle.setAttribute("aria-expanded", String(aberto));
  });

  if (inputBusca) {
    inputBusca.addEventListener(
      "input",
      debounce((e) => {
        estado.busca = e.target.value;
        renderizarVitrine();
      }, 150)
    );
  }

  selectCat?.addEventListener("change", (e) => {
    estado.categoria = e.target.value;
    atualizarBadgeFiltrosAtivos();
    renderizarVitrine();
  });

  selectMod?.addEventListener("change", (e) => {
    estado.modalidade = e.target.value;
    atualizarBadgeFiltrosAtivos();
    renderizarVitrine();
  });

  selectCond?.addEventListener("change", (e) => {
    estado.conservacao = e.target.value;
    atualizarBadgeFiltrosAtivos();
    renderizarVitrine();
  });

  selectOrd?.addEventListener("change", (e) => {
    estado.ordenacao = e.target.value;
    atualizarBadgeFiltrosAtivos();
    renderizarVitrine();
  });

  checkDisp?.addEventListener("change", (e) => {
    estado.apenasDisponiveis = e.target.checked;
    atualizarBadgeFiltrosAtivos();
    renderizarVitrine();
  });

  btnLimpar?.addEventListener("click", () => {
    estado.busca = "";
    estado.categoria = "";
    estado.modalidade = "";
    estado.conservacao = "";
    estado.ordenacao = "destaque";
    estado.apenasDisponiveis = false;

    if (inputBusca) inputBusca.value = "";
    if (selectCat) selectCat.value = "";
    if (selectMod) selectMod.value = "";
    if (selectCond) selectCond.value = "";
    if (selectOrd) selectOrd.value = "destaque";
    if (checkDisp) checkDisp.checked = false;

    atualizarBadgeFiltrosAtivos();
    renderizarVitrine();
  });

  atualizarBadgeFiltrosAtivos();
}

function configurarModalCompartilhar() {
  const modal = document.getElementById("modal-compartilhar");
  if (!modal) return;
  configurarFecharDialogBackdrop(modal);

  document.getElementById("btn-fechar-modal-share")?.addEventListener("click", () => modal.close());

  document.getElementById("btn-share-abrir-instancia")?.addEventListener("click", () => {
    const input = document.getElementById("input-share-instancia");
    const textarea = document.getElementById("textarea-share-fedi");
    const dominio = salvarInstanciaUsuario(input?.value || "");
    if (!dominio) {
      mostrarToast(t("modalShare.erroInstancia"), "aviso");
      input?.focus();
      return;
    }
    const url = construirUrlShareIntent(dominio, textarea?.value || "");
    window.open(url, "_blank", "noopener,noreferrer");
  });

  document.getElementById("btn-share-copiar")?.addEventListener("click", async () => {
    const textarea = document.getElementById("textarea-share-fedi");
    if (!textarea?.value) return;
    await copiarTexto(textarea.value);
    mostrarToast(t("modalShare.textoCopiado"), "sucesso");
  });

  document.getElementById("btn-share-gerar-arte")?.addEventListener("click", () => {
    if (!estado.itemCompartilhando || !estado.catalogo) return;
    modal.close();
    const resolverImagem = estado.modoPreviewRascunho
      ? (caminho) => estado.capasPreviewUrls.get(caminho) || resolverCaminho(caminho, "./")
      : null;
    abrirModalArtePublica(estado.itemCompartilhando, estado.catalogo.store, {
      basePrefix: "./",
      resolverImagem,
    });
  });
}

async function sincronizarEstadoRascunho() {
  try {
    const [rascunho, capasLocais] = await Promise.all([
      carregarRascunho(),
      listarCapasLocais(),
    ]);

    for (const url of estado.capasPreviewUrls.values()) URL.revokeObjectURL(url);
    estado.capasPreviewUrls.clear();

    if (rascunho?.catalog) {
      const rascunhoNormalizado = normalizarCatalogo(rascunho.catalog);
      const publicadoNormalizado = estado.catalogoPublicado
        ? normalizarCatalogo(estado.catalogoPublicado)
        : null;
      const semCapasPendentes = !capasLocais || capasLocais.length === 0;
      const jaSincronizadoComPublicado =
        Boolean(publicadoNormalizado) &&
        semCapasPendentes &&
        JSON.stringify(rascunhoNormalizado) === JSON.stringify(publicadoNormalizado);

      if (jaSincronizadoComPublicado) {
        // O data/catalog.json publicado já reflete exatamente o rascunho — limpa o estado stale automaticamente
        await limparRascunho().catch(() => {});
        await limparCapasLocais().catch(() => {});
        estado.rascunhoLocal = null;
      } else {
        estado.rascunhoLocal = {
          catalog: rascunhoNormalizado,
          dirty: Boolean(rascunho.dirty),
        };
      }
    } else {
      estado.rascunhoLocal = null;
    }

    for (const reg of capasLocais || []) {
      if (reg?.path && reg?.blob) {
        estado.capasPreviewUrls.set(reg.path, URL.createObjectURL(reg.blob));
      }
    }
  } catch {
    // IndexedDB indisponível ou bloqueado — segue exibindo o catálogo publicado normalmente
    estado.rascunhoLocal = null;
  }
}

async function carregarERenderizarVitrine({ forcarRecarga = false } = {}) {
  const catalogoPublicado = await carregarCatalogo("./", { forcarRecarga });
  estado.catalogoPublicado = catalogoPublicado;

  const querPreview = new URLSearchParams(window.location.search).get("preview") === "rascunho";

  // Renderiza o publicado primeiro (sem bloquear em IndexedDB), salvo se já pediu ?preview=rascunho
  if (!querPreview) {
    estado.modoPreviewRascunho = false;
    inicializarIdioma(catalogoPublicado.store.language);
    aplicarCatalogoAtivo();
  }

  await sincronizarEstadoRascunho();

  estado.modoPreviewRascunho = Boolean(querPreview && estado.rascunhoLocal?.catalog);
  const catalogoInicial = estado.modoPreviewRascunho
    ? estado.rascunhoLocal.catalog
    : estado.catalogoPublicado;

  inicializarIdioma(catalogoInicial.store.language);
  aplicarCatalogoAtivo();
}

async function iniciar() {
  inicializarIdioma("pt-BR");
  inicializarTema("claro");
  configurarFiltros();
  configurarModalCompartilhar();
  configurarBannerRascunho();

  window.addEventListener("cordel:idioma-alterado", () => {
    if (!estado.catalogo) return;
    preencherHero(estado.catalogo);
    popularSelectCategorias(estado.catalogo.items);
    renderizarVitrine();
    atualizarBannerRascunho();
  });

  // Garante atualização ao voltar para a Vitrine pelo botão "Voltar" do navegador (bfcache)
  window.addEventListener("pageshow", (evento) => {
    if (evento.persisted) {
      carregarERenderizarVitrine({ forcarRecarga: true }).catch(console.error);
    }
  });

  try {
    await carregarERenderizarVitrine({ forcarRecarga: true });
  } catch (erro) {
    console.error(erro);
    const grade = document.getElementById("grade-livros");
    if (grade) {
      grade.replaceChildren();
      const aviso = document.createElement("li");
      aviso.className = "mensagem-vazia";
      aviso.textContent = t("vitrine.erroCarregar");
      grade.appendChild(aviso);
    }
    mostrarToast(t("vitrine.erroCarregar"), "erro");
  }
}

iniciar();
