import {
  adicionarUrlExtraVisitante,
  carregarRedeBookring,
  normalizarUrlCatalogo,
  obterUrlsExtrasVisitante,
  removerUrlExtraVisitante,
} from "../lib/bookring.js";
import { carregarCatalogo } from "../lib/catalog-loader.js";
import {
  construirUrlShareIntent,
  gerarMensagemInteresse,
  obterInstanciaSalva,
  resolverUrlPerfilFediverso,
  salvarInstanciaUsuario,
} from "../lib/fediverse.js";
import {
  ROTULOS_CATEGORIA,
  ROTULOS_CONSERVACAO,
  ROTULOS_OFERTA,
  ROTULOS_STATUS,
  formatarLocalizacao,
} from "../lib/schema.js";
import {
  aplicarIdentidadeLoja,
  configurarFecharDialogBackdrop,
  inicializarTema,
  mostrarToast,
} from "../lib/ui.js";
import { copiarTexto, debounce, formatarResumoOferta, normalizarTexto } from "../lib/utils.js";

const URL_DEMO_LOCAL = "./data/demo-amiga.json";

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
  if (origem === "propria") return "Esta estante";
  if (origem === "curadoria") return "Seguida pela loja";
  return "Adicionada por você";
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
    nome.textContent = estante.store?.name || "Estante indisponível";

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
      status.textContent = `Online · ${disp} disponíveis`;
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
      status.textContent = estante.erro || "Indisponível";
      meta.appendChild(status);
    }

    const urlEl = document.createElement("span");
    urlEl.className = "peer-url";
    urlEl.textContent = estante.catalogUrl;

    const rodape = document.createElement("div");
    rodape.className = "peer-rodape";

    const urlFedi =
      estante.store?.contacts?.fediverse || resolverUrlPerfilFediverso(estante.store?.fediverse || "");
    if (urlFedi) {
      const aFedi = document.createElement("a");
      aFedi.href = urlFedi;
      aFedi.target = "_blank";
      aFedi.rel = "noopener noreferrer";
      aFedi.textContent = estante.store?.fediverse || "Fediverso";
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
      btnRem.textContent = "Deixar de seguir";
      btnRem.addEventListener("click", async () => {
        removerUrlExtraVisitante(estante.catalogUrl);
        mostrarToast("Estante removida da sua rede local.", "info");
        await recarregarRede();
      });
      rodape.appendChild(btnRem);
    }

    li.append(topo, meta, urlEl, rodape);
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
    origemSpan.textContent = `Indicada por ${desc.recomendadaPor}`;

    info.append(urlSpan, origemSpan);

    const btnSeguir = document.createElement("button");
    btnSeguir.type = "button";
    btnSeguir.className = "btn btn-secundario";
    btnSeguir.style.padding = "0.4rem 0.75rem";
    btnSeguir.style.fontSize = "var(--text-xs)";
    btnSeguir.textContent = "+ Seguir estante";
    btnSeguir.addEventListener("click", async () => {
      adicionarUrlExtraVisitante(desc.url);
      mostrarToast("Estante adicionada à sua rede local!", "sucesso");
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

  if (selEstante) {
    const atual = selEstante.value;
    selEstante.replaceChildren();
    const optTodos = document.createElement("option");
    optTodos.value = "";
    optTodos.textContent = "Todas as estantes";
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
    optTodas.textContent = "Qualquer região";
    selCidade.appendChild(optTodas);

    const cidades = [
      ...new Set(
        estado.estantes
          .filter((e) => e.ok && e.store)
          .map((e) => formatarLocalizacao(e.store.location))
          .filter(Boolean)
      ),
    ].sort((a, b) => a.localeCompare(b, "pt-BR"));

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
    optTodas.textContent = "Todas as categorias";
    selCat.appendChild(optTodas);

    const cats = [...new Set(estado.itens.map((i) => i.category))].sort();
    for (const cat of cats) {
      const opt = document.createElement("option");
      opt.value = cat;
      opt.textContent = ROTULOS_CATEGORIA[cat] || cat;
      selCat.appendChild(opt);
    }
    selCat.value = atual;
  }
}

function abrirModalInteresseRemoto(item) {
  const modal = document.getElementById("modal-rede-fedi");
  if (!modal) return;

  const titulo = document.getElementById("modal-rede-titulo");
  const sub = document.getElementById("modal-rede-subtitulo");
  const inputInst = document.getElementById("input-rede-instancia");
  const textarea = document.getElementById("textarea-rede-mensagem");
  const linkPerfil = document.getElementById("link-rede-perfil");

  const loja = item.sourceStore;
  if (titulo) titulo.textContent = `Interesse em "${item.title}"`;
  if (sub) {
    const local = formatarLocalizacao(loja?.location);
    sub.textContent = `Anunciado por ${loja?.name || "Estante parceira"}${local ? ` (${local})` : ""}. Envie uma menção ou DM pela sua instância do Fediverso.`;
  }
  if (inputInst && !inputInst.value) {
    inputInst.value = obterInstanciaSalva();
  }
  if (textarea) {
    textarea.value = gerarMensagemInteresse(item, loja);
  }

  const urlPerfil = loja?.contacts?.fediverse || resolverUrlPerfilFediverso(loja?.fediverse || "");
  if (linkPerfil) {
    linkPerfil.href = urlPerfil || "#";
    linkPerfil.hidden = !urlPerfil;
  }

  modal.showModal();
}

function criarCardFederado(item) {
  const li = document.createElement("li");
  li.className = "item-livro";

  const article = document.createElement("article");
  article.className = "card-livro";

  // Faixa de origem da estante
  const faixaOrigem = document.createElement("div");
  faixaOrigem.className = "card-origem-estante";
  const nomeEstante = document.createElement("strong");
  nomeEstante.textContent = item.sourceStore?.name || "Estante";
  const localSpan = document.createElement("span");
  localSpan.textContent = formatarLocalizacao(item.sourceStore?.location) || item.sourceStore?.fediverse || "";
  faixaOrigem.append(nomeEstante, localSpan);

  // Capa
  const linkCapa = document.createElement("a");
  linkCapa.className = "card-capa-link";
  linkCapa.href = item.remoteUrl;
  if (item.sourceOrigin !== "propria" && /^https?:\/\//i.test(item.remoteUrl)) {
    linkCapa.target = "_blank";
    linkCapa.rel = "noopener noreferrer";
  }

  const img = document.createElement("img");
  img.src = item.resolvedImage;
  img.alt = item.alt || `Capa de ${item.title}`;
  img.loading = "lazy";
  linkCapa.appendChild(img);

  if (item.status !== "disponivel") {
    const selo = document.createElement("span");
    selo.className = "card-selo-status";
    selo.textContent = ROTULOS_STATUS[item.status] || item.status;
    linkCapa.appendChild(selo);
  }

  // Corpo
  const corpo = document.createElement("div");
  corpo.className = "card-corpo";

  const ulMod = document.createElement("ul");
  ulMod.className = "lista-badges";
  for (const tipo of item.offerTypes) {
    const b = document.createElement("li");
    b.className = `badge badge-${tipo}`;
    b.textContent = ROTULOS_OFERTA[tipo] || tipo;
    ulMod.appendChild(b);
  }

  const h3 = document.createElement("h3");
  h3.className = "card-titulo";
  const aTit = document.createElement("a");
  aTit.href = item.remoteUrl;
  if (item.sourceOrigin !== "propria" && /^https?:\/\//i.test(item.remoteUrl)) {
    aTit.target = "_blank";
    aTit.rel = "noopener noreferrer";
  }
  aTit.textContent = item.title;
  h3.appendChild(aTit);

  const autor = document.createElement("p");
  autor.className = "card-autor";
  autor.textContent = item.details?.author || "";

  const desc = document.createElement("p");
  desc.className = "card-descricao";
  desc.textContent = item.curatorNote || item.description;

  const rodape = document.createElement("div");
  rodape.className = "card-rodape";

  const precoLinha = document.createElement("div");
  precoLinha.className = "card-preco-linha";
  const preco = document.createElement("span");
  preco.className = "card-preco";
  preco.textContent = formatarResumoOferta(item);
  const cond = document.createElement("span");
  cond.className = "card-conservacao";
  cond.textContent = ROTULOS_CONSERVACAO[item.condition] || item.condition;
  precoLinha.append(preco, cond);

  const acoes = document.createElement("div");
  acoes.className = "card-acoes";

  const btnFedi = document.createElement("button");
  btnFedi.type = "button";
  btnFedi.className = "btn btn-primario";
  btnFedi.textContent = "Tenho interesse";
  btnFedi.disabled = item.status === "indisponivel";
  btnFedi.addEventListener("click", () => abrirModalInteresseRemoto(item));

  const btnVer = document.createElement("a");
  btnVer.className = "btn btn-secundario";
  btnVer.href = item.remoteUrl;
  if (item.sourceOrigin !== "propria" && /^https?:\/\//i.test(item.remoteUrl)) {
    btnVer.target = "_blank";
    btnVer.rel = "noopener noreferrer";
  }
  btnVer.textContent = "Ver ficha";

  acoes.append(btnFedi, btnVer);
  rodape.append(precoLinha, acoes);
  corpo.append(ulMod, h3, autor, desc, rodape);
  article.append(faixaOrigem, linkCapa, corpo);
  li.appendChild(article);
  return li;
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
    contador.textContent = `${filtrados.length} ${
      filtrados.length === 1 ? "exemplar" : "exemplares"
    } em ${estantesOnline} ${estantesOnline === 1 ? "estante conectada" : "estantes conectadas"}`;
  }

  grade.replaceChildren();
  if (filtrados.length === 0) {
    const vazio = document.createElement("li");
    vazio.className = "mensagem-vazia";
    vazio.textContent =
      "Nenhum exemplar encontrado na rede com esses filtros. Experimente limpar os filtros ou seguir novas estantes.";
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
  if (contador) contador.textContent = "Consultando estantes da rede…";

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

function configurarEventos() {
  const modal = document.getElementById("modal-rede-fedi");
  configurarFecharDialogBackdrop(modal);

  document.getElementById("btn-fechar-modal-rede")?.addEventListener("click", () => modal?.close());

  document.getElementById("btn-rede-abrir-instancia")?.addEventListener("click", () => {
    const input = document.getElementById("input-rede-instancia");
    const textarea = document.getElementById("textarea-rede-mensagem");
    const dominio = salvarInstanciaUsuario(input?.value || "");
    if (!dominio) {
      mostrarToast("Informe o domínio da sua instância (ex.: mastodon.social).", "aviso");
      input?.focus();
      return;
    }
    const url = construirUrlShareIntent(dominio, textarea?.value || "");
    window.open(url, "_blank", "noopener,noreferrer");
  });

  document.getElementById("btn-rede-copiar-msg")?.addEventListener("click", async () => {
    const textarea = document.getElementById("textarea-rede-mensagem");
    if (!textarea?.value) return;
    await copiarTexto(textarea.value);
    mostrarToast("Mensagem copiada!", "sucesso");
  });

  // Seguir nova estante
  document.getElementById("form-seguir-estante")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = document.getElementById("input-seguir-url");
    const urlNorm = normalizarUrlCatalogo(input?.value || "");
    if (!urlNorm) {
      mostrarToast("Informe uma URL válida (ex.: https://amiga.github.io/cordel).", "aviso");
      input?.focus();
      return;
    }
    adicionarUrlExtraVisitante(urlNorm);
    input.value = "";
    mostrarToast("Estante adicionada! Buscando catálogo…", "info");
    await recarregarRede();
  });

  // Carregar estante demo local
  document.getElementById("btn-carregar-demo")?.addEventListener("click", async () => {
    const jaTem = obterUrlsExtrasVisitante().includes(URL_DEMO_LOCAL);
    if (jaTem) {
      mostrarToast("A estante de demonstração já está conectada na sua rede.", "info");
      return;
    }
    adicionarUrlExtraVisitante(URL_DEMO_LOCAL);
    mostrarToast("Estante de demonstração conectada (Sebo do Quintal)!", "sucesso");
    await recarregarRede();
  });

  document.getElementById("btn-atualizar-rede")?.addEventListener("click", async () => {
    await recarregarRede();
    mostrarToast("Rede de estantes atualizada!", "sucesso", 2200);
  });

  document.getElementById("btn-copiar-meu-catalog")?.addEventListener("click", async () => {
    const base = estado.catalogoLocal?.store?.url;
    const link = base
      ? `${base.replace(/\/+$/, "")}/data/catalog.json`
      : new URL("./data/catalog.json", window.location.href).href;
    await copiarTexto(link);
    mostrarToast("Link do seu catalog.json copiado! Compartilhe no Fediverso.", "sucesso");
  });

  // Filtros
  document.getElementById("rede-busca")?.addEventListener(
    "input",
    debounce((e) => {
      estado.busca = e.target.value;
      renderizarLivrosRede();
    }, 150)
  );
  document.getElementById("rede-filtro-estante")?.addEventListener("change", (e) => {
    estado.filtroEstante = e.target.value;
    renderizarLivrosRede();
  });
  document.getElementById("rede-filtro-cidade")?.addEventListener("change", (e) => {
    estado.filtroCidade = e.target.value;
    renderizarLivrosRede();
  });
  document.getElementById("rede-filtro-modalidade")?.addEventListener("change", (e) => {
    estado.filtroModalidade = e.target.value;
    renderizarLivrosRede();
  });
  document.getElementById("rede-filtro-categoria")?.addEventListener("change", (e) => {
    estado.filtroCategoria = e.target.value;
    renderizarLivrosRede();
  });
  document.getElementById("rede-apenas-disponiveis")?.addEventListener("change", (e) => {
    estado.apenasDisponiveis = e.target.checked;
    renderizarLivrosRede();
  });
  document.getElementById("rede-incluir-propria")?.addEventListener("change", async (e) => {
    estado.incluirPropria = e.target.checked;
    await recarregarRede();
  });

  document.getElementById("btn-rede-limpar")?.addEventListener("click", () => {
    estado.busca = "";
    estado.filtroEstante = "";
    estado.filtroCidade = "";
    estado.filtroModalidade = "";
    estado.filtroCategoria = "";
    estado.apenasDisponiveis = true;

    const setVal = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.value = v;
    };
    setVal("rede-busca", "");
    setVal("rede-filtro-estante", "");
    setVal("rede-filtro-cidade", "");
    setVal("rede-filtro-modalidade", "");
    setVal("rede-filtro-categoria", "");
    const chk = document.getElementById("rede-apenas-disponiveis");
    if (chk) chk.checked = true;
    renderizarLivrosRede();
  });
}

async function iniciar() {
  inicializarTema("claro");
  configurarEventos();

  try {
    estado.catalogoLocal = await carregarCatalogo("./");
    aplicarIdentidadeLoja(estado.catalogoLocal.store);
    await recarregarRede();
  } catch (erro) {
    console.error(erro);
    mostrarToast("Não foi possível carregar o catálogo local para iniciar a rede.", "erro");
  }
}

iniciar();
