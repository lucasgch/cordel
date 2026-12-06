import {
  adicionarUrlExtraVisitante,
  carregarRedeBookring,
  normalizarUrlCatalogo,
  obterUrlsExtrasVisitante,
  removerUrlExtraVisitante,
} from "../lib/bookring.js";
import { criarCardLivro } from "../lib/cards.js";
import { carregarCatalogo } from "../lib/catalog-loader.js";
import { criarControladorModalFediverso } from "../lib/fediverse-modal.js";
import {
  gerarMensagemInteresse,
  resolverUrlPerfilFediverso,
} from "../lib/fediverse.js";
import {
  inicializarIdioma,
  obterIdiomaAtual,
  obterRotuloCategoria,
  t,
} from "../lib/i18n.js";
import {
  ehAmbienteLocal,
  formatarLocalizacao,
  sanitizarCaminhoRelativoSeguro,
  sanitizarUrlExterna,
} from "../lib/schema.js";
import {
  aplicarIdentidadeLoja,
  inicializarMenuMobile,
  inicializarTema,
  mostrarToast,
} from "../lib/ui.js";
import { copiarTexto, debounce, normalizarTexto } from "../lib/utils.js";

const URL_DEMO_LOCAL = "./data/demo-amiga.json";

let modalInteresse = null;

const estado = {
  catalogoLocal: null,
  estantes: [],
  itens: [],
  descobertas: [],
  incluirPropria: true,
  busca: "",
  filtroEstante: "",
  filtroCidade: "",
  filtroModalidade: "",
  filtroCategoria: "",
  apenasDisponiveis: true,
};

function rotuloOrigem(origem) {
  if (origem === "propria") return t("comunidade.origemPropria");
  if (origem === "curadoria") return t("comunidade.origemCuradoria");
  return t("comunidade.origemVisitante");
}

function renderizarEstantesConectadas() {
  const ul = document.getElementById("grade-estantes-rede");
  const totalEl = document.getElementById("total-estantes-rede");
  if (!ul) return;

  if (totalEl) totalEl.textContent = String(estado.estantes.length);
  ul.replaceChildren();

  for (const estante of estado.estantes) {
    const li = document.createElement("li");
    li.className = `card-estante-peer${estante.ok ? "" : " peer-erro"}`;

    const topo = document.createElement("div");
    topo.className = "peer-topo";

    const nome = document.createElement("strong");
    nome.className = "peer-nome";
    nome.textContent = estante.store?.name || t("comunidade.indisponivel");

    const badgeOrigem = document.createElement("span");
    badgeOrigem.className = `badge ${
      estante.origem === "propria"
        ? "badge-venda"
        : estante.origem === "curadoria"
        ? "badge-troca"
        : "badge-doacao"
    }`;
    badgeOrigem.textContent = rotuloOrigem(estante.origem);

    topo.append(nome, badgeOrigem);

    const meta = document.createElement("div");
    meta.className = "peer-meta";

    if (estante.ok) {
      const status = document.createElement("span");
      status.className = "status-pill status-disponivel";
      const disp = estante.items.filter((i) => i.status === "disponivel").length;
      status.textContent = t("comunidade.onlineDisp", { n: disp });
      meta.appendChild(status);

      const local = formatarLocalizacao(estante.store?.location);
      if (local) {
        const locEl = document.createElement("span");
        locEl.textContent = `📍 ${local}`;
        meta.appendChild(locEl);
      }
    } else {
      const status = document.createElement("span");
      status.className = "status-pill status-indisponivel";
      status.textContent = estante.erroKey
        ? t(estante.erroKey)
        : estante.erro || t("comunidade.indisponivel");
      meta.appendChild(status);
    }

    const urlEl = document.createElement("span");
    urlEl.className = "peer-url";
    urlEl.textContent = estante.catalogUrl;

    let destinoEl = null;
    if (estante.ok && estante.origemDivergente && estante.baseUrl) {
      destinoEl = document.createElement("span");
      destinoEl.className = "peer-url";
      destinoEl.textContent = `→ ${estante.baseUrl}`;
    }

    const rodape = document.createElement("div");
    rodape.className = "peer-rodape";

    const urlFedi = sanitizarUrlExterna(
      estante.store?.contacts?.fediverse || resolverUrlPerfilFediverso(estante.store?.fediverse || "")
    );
    if (urlFedi) {
      const aFedi = document.createElement("a");
      aFedi.href = urlFedi;
      aFedi.target = "_blank";
      aFedi.rel = "noopener noreferrer";
      aFedi.textContent = estante.store?.fediverse || t("card.fediverso");
      rodape.appendChild(aFedi);
    } else {
      const spanVazio = document.createElement("span");
      spanVazio.textContent = estante.store?.curator || "";
      rodape.appendChild(spanVazio);
    }

    if (estante.origem === "visitante") {
      const btnRem = document.createElement("button");
      btnRem.type = "button";
      btnRem.className = "btn btn-sutil";
      btnRem.style.padding = "0.25rem 0.55rem";
      btnRem.style.fontSize = "var(--text-xs)";
      btnRem.textContent = t("comunidade.deixarSeguir");
      btnRem.addEventListener("click", async () => {
        removerUrlExtraVisitante(estante.catalogUrl);
        mostrarToast(t("comunidade.toastRemovida"), "info");
        await recarregarRede();
      });
      rodape.appendChild(btnRem);
    }

    if (destinoEl) {
      li.append(topo, meta, urlEl, destinoEl, rodape);
    } else {
      li.append(topo, meta, urlEl, rodape);
    }
    ul.appendChild(li);
  }
}

function renderizarDescobertas() {
  const secao = document.getElementById("secao-descobertas");
  const ul = document.getElementById("lista-descobertas");
  if (!secao || !ul) return;

  if (estado.descobertas.length === 0) {
    secao.hidden = true;
    return;
  }

  secao.hidden = false;
  ul.replaceChildren();

  for (const desc of estado.descobertas) {
    const li = document.createElement("li");
    li.className = "item-descoberta";

    const info = document.createElement("div");
    info.className = "item-descoberta-info";

    const urlSpan = document.createElement("span");
    urlSpan.className = "item-descoberta-url";
    urlSpan.textContent = desc.url;

    const origemSpan = document.createElement("span");
    origemSpan.className = "item-descoberta-origem";
    origemSpan.textContent = t("comunidade.indicadaPor", { nome: desc.recomendadaPor });

    info.append(urlSpan, origemSpan);

    const btnSeguir = document.createElement("button");
    btnSeguir.type = "button";
    btnSeguir.className = "btn btn-secundario";
    btnSeguir.style.padding = "0.4rem 0.75rem";
    btnSeguir.style.fontSize = "var(--text-xs)";
    btnSeguir.textContent = t("comunidade.seguirBtn");
    btnSeguir.addEventListener("click", async () => {
      adicionarUrlExtraVisitante(desc.url);
      mostrarToast(t("comunidade.toastAdicionada"), "sucesso");
      await recarregarRede();
    });

    li.append(info, btnSeguir);
    ul.appendChild(li);
  }
}

function popularFiltrosDinamicos() {
  const selEstante = document.getElementById("rede-filtro-estante");
  const selCidade = document.getElementById("rede-filtro-cidade");
  const selCat = document.getElementById("rede-filtro-categoria");
  const locale = obterIdiomaAtual() === "en" ? "en" : "pt-BR";

  if (selEstante) {
    const atual = selEstante.value;
    selEstante.replaceChildren();
    const optTodos = document.createElement("option");
    optTodos.value = "";
    optTodos.textContent = t("comunidade.todasEstantes");
    selEstante.appendChild(optTodos);

    for (const est of estado.estantes) {
      if (!est.ok || !est.store) continue;
      const opt = document.createElement("option");
      opt.value = est.catalogUrl;
      opt.textContent = est.store.name;
      selEstante.appendChild(opt);
    }
    selEstante.value = atual;
  }

  if (selCidade) {
    const atual = selCidade.value;
    selCidade.replaceChildren();
    const optTodas = document.createElement("option");
    optTodas.value = "";
    optTodas.textContent = t("comunidade.qualquerRegiao");
    selCidade.appendChild(optTodas);

    const cidades = [
      ...new Set(
        estado.estantes
          .filter((e) => e.ok && e.store)
          .map((e) => formatarLocalizacao(e.store.location))
          .filter(Boolean)
      ),
    ].sort((a, b) => a.localeCompare(b, locale));

    for (const cid of cidades) {
      const opt = document.createElement("option");
      opt.value = cid;
      opt.textContent = cid;
      selCidade.appendChild(opt);
    }
    selCidade.value = atual;
  }

  if (selCat) {
    const atual = selCat.value;
    selCat.replaceChildren();
    const optTodas = document.createElement("option");
    optTodas.value = "";
    optTodas.textContent = t("vitrine.todasCategorias");
    selCat.appendChild(optTodas);

    const cats = [...new Set(estado.itens.map((i) => i.category))].sort();
    for (const cat of cats) {
      const opt = document.createElement("option");
      opt.value = cat;
      opt.textContent = obterRotuloCategoria(cat);
      selCat.appendChild(opt);
    }
    selCat.value = atual;
  }
}

function abrirModalInteresseRemoto(item) {
  const loja = item.sourceStore;
  const local = formatarLocalizacao(loja?.location);
  modalInteresse?.abrir({
    titulo: t("comunidade.modalTitulo", { titulo: item.title }),
    subtitulo: t("comunidade.modalSub", {
      loja: loja?.name || "Cordel",
      local: local ? ` (${local})` : "",
    }),
    mensagem: gerarMensagemInteresse(item, loja),
    urlPerfil: loja?.contacts?.fediverse || resolverUrlPerfilFediverso(loja?.fediverse || ""),
  });
}

function criarCardFederado(item) {
  const permitirLocal =
    ehAmbienteLocal() && !/^https:\/\//i.test(String(item.sourceCatalogUrl || ""));
  const urlRemota =
    item.sourceOrigin === "propria"
      ? sanitizarCaminhoRelativoSeguro(item.remoteUrl, ["livros/"])
      : sanitizarUrlExterna(item.remoteUrl, { permitirHttpLocal: permitirLocal });
  const abrirEmNovaAba = Boolean(urlRemota) && item.sourceOrigin !== "propria";
  const rotuloLink =
    abrirEmNovaAba && item.sourceOriginDivergente && item.remoteHost
      ? `${t("card.verFicha")} (${item.remoteHost})`
      : t("card.verFicha");

  return criarCardLivro(item, {
    url: urlRemota,
    abrirEmNovaAba,
    mostrarDestaque: false,
    origemEstante: {
      nome: item.sourceStore?.name || "Cordel",
      detalhe:
        formatarLocalizacao(item.sourceStore?.location) ||
        item.sourceStore?.fediverse ||
        "",
    },
    resolverImagem: () =>
      sanitizarUrlExterna(item.resolvedImage, { permitirHttpLocal: permitirLocal }) ||
      "./assets/hero.jpg",
    rotuloLink,
    acaoPrincipal: {
      rotulo: t("card.tenhoInteresse"),
      disabled: item.status === "indisponivel",
      aoClicar: () => abrirModalInteresseRemoto(item),
    },
  });
}

function renderizarLivrosRede() {
  const grade = document.getElementById("grade-livros-rede");
  const contador = document.getElementById("contador-rede");
  if (!grade) return;

  const termo = normalizarTexto(estado.busca);
  const filtrados = estado.itens.filter((item) => {
    if (estado.apenasDisponiveis && item.status !== "disponivel") return false;
    if (estado.filtroEstante && item.sourceCatalogUrl !== estado.filtroEstante) return false;
    if (estado.filtroCidade && formatarLocalizacao(item.sourceStore?.location) !== estado.filtroCidade) {
      return false;
    }
    if (estado.filtroModalidade && !item.offerTypes.includes(estado.filtroModalidade)) return false;
    if (estado.filtroCategoria && item.category !== estado.filtroCategoria) return false;

    if (termo) {
      const alvo = normalizarTexto(
        [
          item.title,
          item.details?.author,
          item.description,
          item.curatorNote,
          item.sourceStore?.name,
          formatarLocalizacao(item.sourceStore?.location),
          ...item.tags,
        ].join(" ")
      );
      if (!alvo.includes(termo)) return false;
    }
    return true;
  });

  filtrados.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  if (contador) {
    const estantesOnline = estado.estantes.filter((e) => e.ok).length;
    contador.textContent = t("comunidade.contadorRede", {
      itens: filtrados.length,
      itemPalavra: filtrados.length === 1 ? t("comunidade.exemplarSing") : t("comunidade.exemplarPlur"),
      lojas: estantesOnline,
      lojaPalavra: estantesOnline === 1 ? t("comunidade.estanteSing") : t("comunidade.estantePlur"),
    });
  }

  grade.replaceChildren();
  if (filtrados.length === 0) {
    const vazio = document.createElement("li");
    vazio.className = "mensagem-vazia";
    vazio.textContent = t("comunidade.vazio");
    grade.appendChild(vazio);
    return;
  }

  const frag = document.createDocumentFragment();
  for (const item of filtrados) {
    frag.appendChild(criarCardFederado(item));
  }
  grade.appendChild(frag);
}

async function recarregarRede() {
  const contador = document.getElementById("contador-rede");
  if (contador) contador.textContent = t("comunidade.consultando");

  const urlsExtras = obterUrlsExtrasVisitante();
  const resultado = await carregarRedeBookring({
    catalogoLocal: estado.catalogoLocal,
    incluirPropria: estado.incluirPropria,
    urlsExtras,
  });

  estado.estantes = resultado.estantes;
  estado.itens = resultado.itens;
  estado.descobertas = resultado.descobertas;

  renderizarEstantesConectadas();
  renderizarDescobertas();
  popularFiltrosDinamicos();
  renderizarLivrosRede();
}

function atualizarBadgeFiltrosRede() {
  const badge = document.getElementById("badge-rede-filtros-ativos");
  if (!badge) return;

  let ativos = 0;
  if (estado.filtroEstante) ativos += 1;
  if (estado.filtroCidade) ativos += 1;
  if (estado.filtroModalidade) ativos += 1;
  if (estado.filtroCategoria) ativos += 1;
  if (!estado.apenasDisponiveis) ativos += 1;
  if (!estado.incluirPropria) ativos += 1;

  badge.textContent = String(ativos);
  badge.hidden = ativos === 0;
}

function configurarEventos() {
  modalInteresse = criarControladorModalFediverso({
    modalId: "modal-rede-fedi",
    tituloId: "modal-rede-titulo",
    subtituloId: "modal-rede-subtitulo",
    inputInstanciaId: "input-rede-instancia",
    textareaId: "textarea-rede-mensagem",
    btnFecharId: "btn-fechar-modal-rede",
    btnAbrirInstanciaId: "btn-rede-abrir-instancia",
    btnCopiarId: "btn-rede-copiar-msg",
    linkPerfilId: "link-rede-perfil",
    toastCopiadoChave: "livro.msgCopiada",
  });

  const painelFiltros = document.getElementById("rede-painel-filtros");
  painelFiltros?.addEventListener("submit", (evento) => {
    evento.preventDefault();
    const inputBusca = document.getElementById("rede-busca");
    if (inputBusca && estado.busca !== inputBusca.value) {
      estado.busca = inputBusca.value;
      renderizarLivrosRede();
    }
  });

  const btnToggleFiltros = document.getElementById("btn-rede-toggle-filtros");
  btnToggleFiltros?.addEventListener("click", () => {
    if (!painelFiltros) return;
    const aberto = painelFiltros.classList.toggle("filtros-abertos");
    btnToggleFiltros.setAttribute("aria-expanded", String(aberto));
  });

  document.getElementById("form-seguir-estante")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = document.getElementById("input-seguir-url");
    const urlNorm = normalizarUrlCatalogo(input?.value || "");
    if (!urlNorm) {
      mostrarToast(t("comunidade.toastUrlInvalida"), "aviso");
      input?.focus();
      return;
    }
    adicionarUrlExtraVisitante(urlNorm);
    input.value = "";
    mostrarToast(t("comunidade.toastBuscando"), "info");
    await recarregarRede();
  });

  document.getElementById("btn-carregar-demo")?.addEventListener("click", async () => {
    const jaTem = obterUrlsExtrasVisitante().includes(URL_DEMO_LOCAL);
    if (jaTem) {
      mostrarToast(t("comunidade.toastDemoJa"), "info");
      return;
    }
    adicionarUrlExtraVisitante(URL_DEMO_LOCAL);
    mostrarToast(t("comunidade.toastDemoOk"), "sucesso");
    await recarregarRede();
  });

  document.getElementById("btn-atualizar-rede")?.addEventListener("click", async () => {
    await recarregarRede();
    mostrarToast(t("comunidade.toastAtualizada"), "sucesso", 2200);
  });

  document.getElementById("btn-copiar-meu-catalog")?.addEventListener("click", async () => {
    const base = estado.catalogoLocal?.store?.url;
    const link = base
      ? `${base.replace(/\/+$/, "")}/data/catalog.json`
      : new URL("./data/catalog.json", window.location.href).href;
    await copiarTexto(link);
    mostrarToast(t("comunidade.toastLinkCopiado"), "sucesso");
  });

  document.getElementById("rede-busca")?.addEventListener(
    "input",
    debounce((e) => {
      estado.busca = e.target.value;
      renderizarLivrosRede();
    }, 150)
  );
  document.getElementById("rede-filtro-estante")?.addEventListener("change", (e) => {
    estado.filtroEstante = e.target.value;
    atualizarBadgeFiltrosRede();
    renderizarLivrosRede();
  });
  document.getElementById("rede-filtro-cidade")?.addEventListener("change", (e) => {
    estado.filtroCidade = e.target.value;
    atualizarBadgeFiltrosRede();
    renderizarLivrosRede();
  });
  document.getElementById("rede-filtro-modalidade")?.addEventListener("change", (e) => {
    estado.filtroModalidade = e.target.value;
    atualizarBadgeFiltrosRede();
    renderizarLivrosRede();
  });
  document.getElementById("rede-filtro-categoria")?.addEventListener("change", (e) => {
    estado.filtroCategoria = e.target.value;
    atualizarBadgeFiltrosRede();
    renderizarLivrosRede();
  });
  document.getElementById("rede-apenas-disponiveis")?.addEventListener("change", (e) => {
    estado.apenasDisponiveis = e.target.checked;
    atualizarBadgeFiltrosRede();
    renderizarLivrosRede();
  });
  document.getElementById("rede-incluir-propria")?.addEventListener("change", async (e) => {
    estado.incluirPropria = e.target.checked;
    atualizarBadgeFiltrosRede();
    await recarregarRede();
  });

  document.getElementById("btn-rede-limpar")?.addEventListener("click", async () => {
    const precisavaRecarregar = !estado.incluirPropria;
    estado.busca = "";
    estado.filtroEstante = "";
    estado.filtroCidade = "";
    estado.filtroModalidade = "";
    estado.filtroCategoria = "";
    estado.apenasDisponiveis = true;
    estado.incluirPropria = true;

    const setVal = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.value = v;
    };
    setVal("rede-busca", "");
    setVal("rede-filtro-estante", "");
    setVal("rede-filtro-cidade", "");
    setVal("rede-filtro-modalidade", "");
    setVal("rede-filtro-categoria", "");
    const chkDisp = document.getElementById("rede-apenas-disponiveis");
    if (chkDisp) chkDisp.checked = true;
    const chkPropria = document.getElementById("rede-incluir-propria");
    if (chkPropria) chkPropria.checked = true;

    atualizarBadgeFiltrosRede();
    if (precisavaRecarregar) {
      await recarregarRede();
    } else {
      renderizarLivrosRede();
    }
  });

  atualizarBadgeFiltrosRede();
}

async function iniciar() {
  inicializarIdioma("pt-BR");
  inicializarTema("claro");
  inicializarMenuMobile();
  configurarEventos();

  const atualizarTitulo = () => {
    document.title = `${t("nav.comunidade")} (Bookring) | Cordel`;
  };
  atualizarTitulo();

  window.addEventListener("cordel:idioma-alterado", () => {
    atualizarTitulo();
    renderizarEstantesConectadas();
    renderizarDescobertas();
    popularFiltrosDinamicos();
    renderizarLivrosRede();
  });

  try {
    estado.catalogoLocal = await carregarCatalogo("./");
    inicializarIdioma(estado.catalogoLocal.store.language);
    atualizarTitulo();
    aplicarIdentidadeLoja(estado.catalogoLocal.store);
    await recarregarRede();
  } catch (erro) {
    console.error(erro);
    mostrarToast(t("vitrine.erroCarregar"), "erro");
  }
}

iniciar();
