import { inicializarGeradorArtes } from "../canvas/generator-ui.js";
import { carregarCatalogo } from "../lib/catalog-loader.js";
import { analisarHandleFediverso } from "../lib/fediverse.js";
import {
  inicializarIdioma,
  obterRotuloConservacao,
  obterRotuloOferta,
  obterRotuloStatus,
  t,
} from "../lib/i18n.js";
import {
  carregarRascunho,
  limparCapasLocais,
  limparRascunho,
  listarCapasLocais,
  salvarCapaLocal,
  salvarRascunho,
} from "../lib/idb.js";
import { comprimirCapaParaWebP, formatarTamanhoArquivo } from "../lib/image-utils.js";
import { buscarLivroPorIsbn, limparIsbn } from "../lib/isbn.js";
import {
  ROTULOS_STATUS,
  gerarSlug,
  normalizarCatalogo,
  normalizarItem,
} from "../lib/schema.js";
import {
  exportarCatalogoJson,
  exportarPacoteZip,
  importarCatalogoDeArquivo,
  montarArquivosPublicacao,
  salvarNaPastaLocal,
  suportaFileSystemAccess,
} from "../lib/static-exporter.js";
import {
  aplicarIdentidadeLoja,
  configurarFecharDialogBackdrop,
  inicializarTema,
  mostrarToast,
} from "../lib/ui.js";
import { debounce, formatarResumoOferta, normalizarTexto, resolverCaminho } from "../lib/utils.js";

let geradorArtes = null;

const estado = {
  catalogo: null,
  dirty: false,
  capasLocais: new Map(),     // path -> { path, blob, size, width, height }
  objectUrls: new Map(),      // path -> blob URL
  filtroBusca: "",
  filtroStatus: "",
  slugEditadoManualmente: false,
  capaPendente: null,         // { blob, ext, width, height, size, originalSize, previewUrl }
  caminhoCapaAtual: "",
};

/* === Utilitários de capas locais (Object URLs sem vazamento de memória) === */
function registrarObjectUrl(path, blob) {
  const anterior = estado.objectUrls.get(path);
  if (anterior) URL.revokeObjectURL(anterior);
  const novaUrl = URL.createObjectURL(blob);
  estado.objectUrls.set(path, novaUrl);
  return novaUrl;
}

function obterSrcCapa(path) {
  if (!path) return "./assets/hero.jpg";
  if (estado.objectUrls.has(path)) return estado.objectUrls.get(path);
  return resolverCaminho(path, "./");
}

function limparCapaPendente() {
  if (estado.capaPendente?.previewUrl) {
    URL.revokeObjectURL(estado.capaPendente.previewUrl);
  }
  estado.capaPendente = null;
}

/* === Confirmação acessível via <dialog> (sem window.confirm) === */
function pedirConfirmacao({ titulo, texto, rotuloConfirmar = "Confirmar" }) {
  return new Promise((resolve) => {
    const dialog = document.getElementById("modal-confirmacao");
    const tituloEl = document.getElementById("modal-conf-titulo");
    const textoEl = document.getElementById("modal-conf-texto");
    const btnOk = document.getElementById("btn-conf-confirmar");
    const btnCancel = document.getElementById("btn-conf-cancelar");
    const btnFechar = document.getElementById("btn-fechar-conf");

    if (!dialog) return resolve(false);

    tituloEl.textContent = titulo;
    textoEl.textContent = texto;
    btnOk.textContent = rotuloConfirmar;

    let resolvido = false;
    const finalizar = (resultado) => {
      if (resolvido) return;
      resolvido = true;
      btnOk.removeEventListener("click", onOk);
      btnCancel.removeEventListener("click", onCancel);
      btnFechar.removeEventListener("click", onCancel);
      dialog.removeEventListener("cancel", onCancel);
      dialog.removeEventListener("close", onCancel);
      if (dialog.open) dialog.close();
      resolve(resultado);
    };

    const onOk = () => finalizar(true);
    const onCancel = () => finalizar(false);

    btnOk.addEventListener("click", onOk);
    btnCancel.addEventListener("click", onCancel);
    btnFechar.addEventListener("click", onCancel);
    dialog.addEventListener("cancel", onCancel);
    dialog.addEventListener("close", onCancel);

    dialog.showModal();
  });
}

/* === IDs e Slugs únicos === */
function gerarProximoIdItem(items) {
  let maior = 0;
  for (const item of items) {
    const match = String(item.id || "").match(/(\d+)$/);
    if (match) {
      maior = Math.max(maior, Number(match[1]));
    }
  }
  return `item-${String(maior + 1).padStart(3, "0")}`;
}

function garantirSlugUnico(slugBase, items, ignoreId = "") {
  const limpo = gerarSlug(slugBase);
  const usados = new Set(items.filter((i) => i.id !== ignoreId).map((i) => i.slug));
  if (!usados.has(limpo)) return limpo;
  let n = 2;
  while (usados.has(`${limpo}-${n}`)) n += 1;
  return `${limpo}-${n}`;
}

/* === Persistência e atualização geral da interface === */
async function persistirEstado({ dirty = true } = {}) {
  estado.dirty = dirty;
  await salvarRascunho(estado.catalogo, { dirty });
  atualizarResumoTopo();
  atualizarMetricasExportacao();
  geradorArtes?.sincronizarCatalogo();
}

function atualizarResumoTopo() {
  if (!estado.catalogo) return;
  const { items } = estado.catalogo;
  const disponiveis = items.filter((i) => i.status === "disponivel").length;

  const indicador = document.getElementById("indicador-rascunho");
  if (indicador) {
    indicador.dataset.dirty = String(estado.dirty);
    indicador.textContent = estado.dirty ? t("studio.statusDirty") : t("studio.statusClean");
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

function atualizarMetricasExportacao() {
  if (!estado.catalogo) return;
  const { resumo } = montarArquivosPublicacao(estado.catalogo, estado.capasLocais);
  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = String(val);
  };
  setText("exp-total-livros", resumo.paginasLivros);
  setText("exp-total-capas", resumo.capasNovas);
  setText("exp-total-arquivos", resumo.totalArquivos);
}

/* === Navegação por abas === */
function ativarAba(nomeAba) {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    const ativa = btn.dataset.tab === nomeAba;
    btn.setAttribute("aria-selected", String(ativa));
  });
  document.querySelectorAll(".tab-painel").forEach((painel) => {
    painel.hidden = painel.id !== `painel-${nomeAba}`;
  });
  if (nomeAba === "exportar") {
    atualizarMetricasExportacao();
  }
  if (nomeAba === "artes") {
    geradorArtes?.renderizar();
  }
}

function configurarAbas() {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => ativarAba(btn.dataset.tab));
  });
  document.getElementById("btn-atalho-exportar")?.addEventListener("click", () => ativarAba("exportar"));
}

/* === Renderização da lista de livros no Estúdio === */
function criarLinhaLivroStudio(item) {
  const li = document.createElement("li");
  li.className = "item-studio-livro";
  li.dataset.itemId = item.id;

  const img = document.createElement("img");
  img.className = "studio-thumb";
  img.src = obterSrcCapa(item.image);
  img.alt = item.alt || item.title;
  img.loading = "lazy";

  const info = document.createElement("div");
  info.className = "studio-livro-info";

  const cabecalho = document.createElement("div");
  cabecalho.className = "studio-livro-cabecalho";

  const titulo = document.createElement("strong");
  titulo.className = "studio-livro-titulo";
  titulo.textContent = item.title;
  cabecalho.appendChild(titulo);

  if (item.featured) {
    const selo = document.createElement("span");
    selo.className = "badge badge-troca";
    selo.textContent = t("card.destaque");
    cabecalho.appendChild(selo);
  }

  for (const tipo of item.offerTypes) {
    const badge = document.createElement("span");
    badge.className = `badge badge-${tipo}`;
    badge.textContent = obterRotuloOferta(tipo);
    cabecalho.appendChild(badge);
  }

  const sub = document.createElement("div");
  sub.className = "studio-livro-sub";
  sub.textContent = `${item.details?.author || ""} · livros/${item.slug}.html`;

  const meta = document.createElement("div");
  meta.className = "studio-livro-meta";

  const precoEl = document.createElement("strong");
  precoEl.textContent = formatarResumoOferta(item);
  const condEl = document.createElement("span");
  condEl.textContent = obterRotuloConservacao(item.condition);
  meta.append(precoEl, condEl);

  if (estado.capasLocais.has(item.image)) {
    const badgeCapa = document.createElement("span");
    badgeCapa.className = "badge badge-doacao";
    badgeCapa.textContent = t("studio.capaLocalBadge");
    meta.appendChild(badgeCapa);
  }

  info.append(cabecalho, sub, meta);

  const controles = document.createElement("div");
  controles.className = "studio-livro-controles";

  const selectStatus = document.createElement("select");
  selectStatus.className = "select-status-rapido";
  selectStatus.setAttribute("aria-label", `Status: ${item.title}`);
  for (const valor of Object.keys(ROTULOS_STATUS)) {
    const opt = document.createElement("option");
    opt.value = valor;
    opt.textContent = obterRotuloStatus(valor);
    if (item.status === valor) opt.selected = true;
    selectStatus.appendChild(opt);
  }
  selectStatus.addEventListener("change", async (e) => {
    item.status = e.target.value;
    await persistirEstado({ dirty: true });
    mostrarToast(`${item.title}: ${obterRotuloStatus(item.status)}.`, "info", 2400);
  });

  const btnArte = document.createElement("button");
  btnArte.type = "button";
  btnArte.className = "btn btn-sutil btn-compacto";
  btnArte.textContent = t("studio.btnArte");
  btnArte.addEventListener("click", () => {
    ativarAba("artes");
    geradorArtes?.abrirParaLivro(item.id);
  });

  const btnEditar = document.createElement("button");
  btnEditar.type = "button";
  btnEditar.className = "btn btn-secundario btn-compacto";
  btnEditar.textContent = t("studio.btnEditar");
  btnEditar.addEventListener("click", () => abrirEditorLivro(item));

  const btnDuplicar = document.createElement("button");
  btnDuplicar.type = "button";
  btnDuplicar.className = "btn btn-sutil btn-compacto";
  btnDuplicar.textContent = t("studio.btnDuplicar");
  btnDuplicar.addEventListener("click", () => duplicarLivro(item));

  const btnExcluir = document.createElement("button");
  btnExcluir.type = "button";
  btnExcluir.className = "btn btn-perigo btn-compacto";
  btnExcluir.textContent = t("studio.btnExcluir");
  btnExcluir.addEventListener("click", () => excluirLivro(item));

  controles.append(selectStatus, btnArte, btnEditar, btnDuplicar, btnExcluir);
  li.append(img, info, controles);
  return li;
}

function renderizarListaLivros() {
  const ul = document.getElementById("lista-studio-livros");
  if (!ul || !estado.catalogo) return;

  const termo = normalizarTexto(estado.filtroBusca);
  const filtrados = estado.catalogo.items.filter((item) => {
    if (estado.filtroStatus && item.status !== estado.filtroStatus) return false;
    if (termo) {
      const alvo = normalizarTexto(
        [item.title, item.details?.author, item.slug, item.details?.isbn, ...item.tags].join(" ")
      );
      if (!alvo.includes(termo)) return false;
    }
    return true;
  });

  ul.replaceChildren();
  if (filtrados.length === 0) {
    const vazio = document.createElement("li");
    vazio.className = "mensagem-vazia";
    vazio.textContent = t("studio.semLivros");
    ul.appendChild(vazio);
    return;
  }

  const frag = document.createDocumentFragment();
  for (const item of filtrados) {
    frag.appendChild(criarLinhaLivroStudio(item));
  }
  ul.appendChild(frag);
}

/* === CRUD de Livros === */
function atualizarVisibilidadeCamposOferta() {
  const marcados = new Set(
    [...document.querySelectorAll('input[name="offerTypes"]:checked')].map((el) => el.value)
  );
  const grupoPreco = document.getElementById("grupo-preco-livro");
  const grupoTroca = document.getElementById("grupo-troca-livro");
  if (grupoPreco) grupoPreco.style.opacity = marcados.has("venda") ? "1" : "0.6";
  if (grupoTroca) grupoTroca.style.opacity = marcados.has("troca") ? "1" : "0.6";
}

function abrirEditorLivro(item = null) {
  const modal = document.getElementById("modal-livro");
  const form = document.getElementById("form-livro");
  if (!modal || !form) return;

  limparCapaPendente();
  form.reset();

  const editando = Boolean(item);
  estado.slugEditadoManualmente = editando;

  document.getElementById("modal-livro-titulo").textContent = editando
    ? `Editar "${item.title}"`
    : "Cadastrar novo livro";

  document.getElementById("livro-edit-id").value = editando ? item.id : "";
  document.getElementById("livro-isbn").value = editando ? item.details?.isbn || "" : "";
  document.getElementById("livro-titulo-input").value = editando ? item.title : "";
  document.getElementById("livro-autor-input").value = editando ? item.details?.author || "" : "";
  document.getElementById("livro-slug-input").value = editando ? item.slug : "";
  document.getElementById("livro-categoria-input").value = editando ? item.category : "ficcao";
  document.getElementById("livro-preco-input").value =
    editando && item.price !== null ? String(item.price) : "";
  document.getElementById("livro-conservacao-input").value = editando ? item.condition : "seminovo";
  document.getElementById("livro-status-input").value = editando ? item.status : "disponivel";
  document.getElementById("livro-troca-input").value = editando ? item.exchangeFor || "" : "";
  document.getElementById("livro-editora-input").value = editando ? item.details?.publisher || "" : "";
  document.getElementById("livro-ano-input").value =
    editando && item.details?.year ? String(item.details.year) : "";
  document.getElementById("livro-tags-input").value = editando ? item.tags.join(", ") : "";
  document.getElementById("livro-nota-input").value = editando ? item.curatorNote || "" : "";
  document.getElementById("livro-descricao-input").value = editando ? item.description || "" : "";
  document.getElementById("livro-destaque-input").checked = editando ? Boolean(item.featured) : false;

  const ofertasAtuais = new Set(editando ? item.offerTypes : ["venda", "troca"]);
  document.querySelectorAll('input[name="offerTypes"]').forEach((checkbox) => {
    checkbox.checked = ofertasAtuais.has(checkbox.value);
  });

  estado.caminhoCapaAtual = editando ? item.image : "./assets/hero.jpg";
  const preview = document.getElementById("preview-capa-livro");
  const statusCapa = document.getElementById("status-capa-livro");
  const infoCaminho = document.getElementById("info-caminho-capa");
  if (preview) preview.src = obterSrcCapa(estado.caminhoCapaAtual);
  if (statusCapa) {
    statusCapa.textContent =
      "Arraste uma imagem aqui ou selecione um arquivo. A capa é redimensionada e otimizada para WebP automaticamente.";
  }
  if (infoCaminho) {
    infoCaminho.textContent = editando ? `Atual: ${item.image}` : "Usando capa padrão até enviar uma imagem.";
  }

  atualizarVisibilidadeCamposOferta();
  modal.showModal();
  document.getElementById("livro-titulo-input")?.focus();
}

async function processarArquivoCapa(arquivo) {
  if (!arquivo) return;
  const statusCapa = document.getElementById("status-capa-livro");
  const preview = document.getElementById("preview-capa-livro");
  const infoCaminho = document.getElementById("info-caminho-capa");

  try {
    if (statusCapa) statusCapa.textContent = "Otimizando capa para WebP…";
    const resultado = await comprimirCapaParaWebP(arquivo);

    limparCapaPendente();
    const previewUrl = URL.createObjectURL(resultado.blob);
    estado.capaPendente = { ...resultado, previewUrl };

    if (preview) preview.src = previewUrl;
    if (statusCapa) {
      statusCapa.textContent = `Otimizada (${resultado.width}×${resultado.height}px, .${resultado.ext}): ${formatarTamanhoArquivo(
        resultado.originalSize
      )} → ${formatarTamanhoArquivo(resultado.size)}.`;
    }
    if (infoCaminho) infoCaminho.textContent = "Será salva ao clicar em Salvar livro.";
    mostrarToast("Capa comprimida e pronta para salvar!", "sucesso", 2600);
  } catch (erro) {
    mostrarToast(erro.message || "Não foi possível processar a imagem.", "erro");
  }
}

async function salvarFormularioLivro(evento) {
  evento.preventDefault();

  const offerTypes = [...document.querySelectorAll('input[name="offerTypes"]:checked')].map(
    (el) => el.value
  );
  if (offerTypes.length === 0) {
    mostrarToast("Selecione pelo menos uma modalidade (Venda, Troca, Doação ou Empréstimo).", "aviso");
    return;
  }

  const idExistente = document.getElementById("livro-edit-id").value.trim();
  const id = idExistente || gerarProximoIdItem(estado.catalogo.items);
  const title = document.getElementById("livro-titulo-input").value.trim();
  const author = document.getElementById("livro-autor-input").value.trim();
  const slugDigitado = document.getElementById("livro-slug-input").value.trim() || title;
  const slug = garantirSlugUnico(slugDigitado, estado.catalogo.items, idExistente);

  const precoBruto = document.getElementById("livro-preco-input").value.trim();
  const price = offerTypes.includes("venda") && precoBruto !== "" ? Number(precoBruto) : null;

  const tags = document
    .getElementById("livro-tags-input")
    .value.split(",")
    .map((t) => t.trim())
    .filter(Boolean);

  let caminhoCapa = estado.caminhoCapaAtual || "./assets/hero.jpg";

  if (estado.capaPendente?.blob) {
    caminhoCapa = `./capas/${id}.${estado.capaPendente.ext}`;
    const registroCapa = await salvarCapaLocal(caminhoCapa, estado.capaPendente.blob, {
      width: estado.capaPendente.width,
      height: estado.capaPendente.height,
    });
    estado.capasLocais.set(caminhoCapa, registroCapa);
    registrarObjectUrl(caminhoCapa, registroCapa.blob);
    limparCapaPendente();
  }

  const itemAnterior = idExistente
    ? estado.catalogo.items.find((i) => i.id === idExistente)
    : null;

  const anoBruto = document.getElementById("livro-ano-input").value.trim();
  const novoItem = normalizarItem({
    id,
    kind: "book",
    slug,
    title,
    category: document.getElementById("livro-categoria-input").value,
    tags,
    condition: document.getElementById("livro-conservacao-input").value,
    offerTypes,
    price,
    currency: itemAnterior?.currency || estado.catalogo.store.currency || "BRL",
    exchangeFor: document.getElementById("livro-troca-input").value.trim(),
    status: document.getElementById("livro-status-input").value,
    image: caminhoCapa,
    alt: `Capa do livro ${title}`,
    description: document.getElementById("livro-descricao-input").value.trim(),
    curatorNote: document.getElementById("livro-nota-input").value.trim(),
    featured: document.getElementById("livro-destaque-input").checked,
    createdAt: itemAnterior?.createdAt || new Date().toISOString(),
    details: {
      author,
      isbn: limparIsbn(document.getElementById("livro-isbn").value),
      publisher: document.getElementById("livro-editora-input").value.trim(),
      year: anoBruto ? Number(anoBruto) : null,
      language: itemAnterior?.details?.language || "pt-BR",
    },
  });

  if (idExistente) {
    const idx = estado.catalogo.items.findIndex((i) => i.id === idExistente);
    if (idx >= 0) estado.catalogo.items[idx] = novoItem;
  } else {
    estado.catalogo.items.unshift(novoItem);
  }

  await persistirEstado({ dirty: true });
  renderizarListaLivros();
  document.getElementById("modal-livro")?.close();
  mostrarToast(
    idExistente ? `Livro "${novoItem.title}" atualizado no rascunho.` : `Livro "${novoItem.title}" adicionado!`,
    "sucesso"
  );
}

async function duplicarLivro(item) {
  const novoId = gerarProximoIdItem(estado.catalogo.items);
  const copia = normalizarItem({
    ...item,
    id: novoId,
    title: `${item.title} (cópia)`,
    slug: garantirSlugUnico(`${item.slug}-copia`, estado.catalogo.items),
    createdAt: new Date().toISOString(),
    details: { ...item.details },
  });
  estado.catalogo.items.unshift(copia);
  await persistirEstado({ dirty: true });
  renderizarListaLivros();
  mostrarToast(`Cópia de "${item.title}" criada.`, "info");
}

async function excluirLivro(item) {
  const confirmou = await pedirConfirmacao({
    titulo: "Excluir livro do rascunho",
    texto: `Tem certeza de que deseja remover "${item.title}" da estante? Ao exportar, a página livros/${item.slug}.html deixará de ser incluída.`,
    rotuloConfirmar: "Excluir livro",
  });
  if (!confirmou) return;

  estado.catalogo.items = estado.catalogo.items.filter((i) => i.id !== item.id);
  await persistirEstado({ dirty: true });
  renderizarListaLivros();
  mostrarToast(`"${item.title}" removido do rascunho.`, "aviso");
}

/* === Busca assistida por ISBN === */
async function aoBuscarIsbn() {
  const inputIsbn = document.getElementById("livro-isbn");
  const btn = document.getElementById("btn-buscar-isbn");
  if (!inputIsbn || !btn) return;

  const textoOriginal = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Buscando…";

  try {
    const dados = await buscarLivroPorIsbn(inputIsbn.value);
    inputIsbn.value = dados.isbn;

    if (dados.title) {
      const tituloInput = document.getElementById("livro-titulo-input");
      tituloInput.value = dados.title;
      if (!estado.slugEditadoManualmente) {
        document.getElementById("livro-slug-input").value = gerarSlug(dados.title);
      }
    }
    if (dados.author) document.getElementById("livro-autor-input").value = dados.author;
    if (dados.publisher) document.getElementById("livro-editora-input").value = dados.publisher;
    if (dados.year) document.getElementById("livro-ano-input").value = String(dados.year);
    if (dados.category) document.getElementById("livro-categoria-input").value = dados.category;
    if (dados.tags.length > 0) document.getElementById("livro-tags-input").value = dados.tags.join(", ");
    if (dados.description && !document.getElementById("livro-descricao-input").value.trim()) {
      document.getElementById("livro-descricao-input").value = dados.description;
    }

    mostrarToast(`Metadados de "${dados.title || dados.isbn}" preenchidos via Open Library!`, "sucesso");
  } catch (erro) {
    mostrarToast(erro.message || "Erro ao consultar ISBN.", "erro");
  } finally {
    btn.disabled = false;
    btn.textContent = textoOriginal;
  }
}

/* === Aba 2: Perfil da Loja & Following (Bookring) === */
function atualizarPreviewHandle() {
  const input = document.getElementById("perfil-fediverso");
  const preview = document.getElementById("preview-handle-fedi");
  if (!input || !preview) return;

  const valor = input.value.trim();
  if (!valor) {
    preview.textContent = 'Formato: @usuario@instancia.tld (ativa verificação rel="me").';
    return;
  }
  const analisado = analisarHandleFediverso(valor);
  preview.textContent = analisado
    ? `Perfil válido: ${analisado.url}`
    : "Formato inválido — use @usuario@instancia.tld (ex.: @lucas@mastodon.social).";
}

function preencherFormularioPerfil() {
  const { store } = estado.catalogo;
  document.getElementById("perfil-nome").value = store.name;
  document.getElementById("perfil-curador").value = store.curator;
  document.getElementById("perfil-tagline").value = store.tagline;
  document.getElementById("perfil-cidade").value = store.location?.city || "";
  document.getElementById("perfil-regiao").value = store.location?.region || "";
  document.getElementById("perfil-pais").value = store.location?.country || "BR";
  document.getElementById("perfil-fediverso").value = store.fediverse || "";
  document.getElementById("perfil-url").value = store.url || "";
  document.getElementById("perfil-email").value = store.contacts?.email || "";
  document.getElementById("perfil-matrix").value = store.contacts?.matrix || "";
  document.getElementById("perfil-tema").value = store.theme || "claro";
  const selIdioma = document.getElementById("perfil-idioma");
  if (selIdioma) selIdioma.value = store.language || "pt-BR";
  const selMoeda = document.getElementById("perfil-moeda");
  if (selMoeda) selMoeda.value = store.currency || "BRL";
  atualizarPreviewHandle();
  renderizarListaFollowing();
}

function renderizarListaFollowing() {
  const ul = document.getElementById("lista-following");
  if (!ul) return;
  ul.replaceChildren();

  if (estado.catalogo.following.length === 0) {
    const li = document.createElement("li");
    li.style.color = "var(--text-muted)";
    li.textContent = t("studio.followingVazio");
    ul.appendChild(li);
    return;
  }

  for (const url of estado.catalogo.following) {
    const li = document.createElement("li");
    const span = document.createElement("span");
    span.textContent = url;

    const btnRemover = document.createElement("button");
    btnRemover.type = "button";
    btnRemover.className = "btn btn-perigo btn-compacto";
    btnRemover.textContent = t("studio.followingRemover");
    btnRemover.addEventListener("click", async () => {
      estado.catalogo.following = estado.catalogo.following.filter((u) => u !== url);
      await persistirEstado({ dirty: true });
      renderizarListaFollowing();
      mostrarToast(t("comunidade.toastRemovida"), "info");
    });

    li.append(span, btnRemover);
    ul.appendChild(li);
  }
}

async function salvarPerfil(evento) {
  evento.preventDefault();
  const handleBruto = document.getElementById("perfil-fediverso").value.trim();
  const analisado = handleBruto ? analisarHandleFediverso(handleBruto) : null;
  if (handleBruto && !analisado) {
    mostrarToast("Verifique o formato do handle do Fediverso (@usuario@instancia.tld).", "aviso");
    return;
  }

  estado.catalogo.store = {
    name: document.getElementById("perfil-nome").value.trim() || "Cordel — Estante Comunitária",
    curator: document.getElementById("perfil-curador").value.trim() || "Curadoria Independente",
    tagline: document.getElementById("perfil-tagline").value.trim(),
    location: {
      city: document.getElementById("perfil-cidade").value.trim(),
      region: document.getElementById("perfil-regiao").value.trim(),
      country: document.getElementById("perfil-pais").value.trim() || "BR",
    },
    fediverse: analisado ? analisado.handle : "",
    url: document.getElementById("perfil-url").value.trim().replace(/\/+$/, ""),
    contacts: {
      fediverse: analisado ? analisado.url : "",
      email: document.getElementById("perfil-email").value.trim(),
      matrix: document.getElementById("perfil-matrix").value.trim(),
    },
    theme: document.getElementById("perfil-tema").value === "escuro" ? "escuro" : "claro",
    language: document.getElementById("perfil-idioma")?.value === "en" ? "en" : "pt-BR",
    currency: document.getElementById("perfil-moeda")?.value || "BRL",
  };

  aplicarIdentidadeLoja(estado.catalogo.store);
  await persistirEstado({ dirty: true });
  mostrarToast("Configurações da loja salvas no rascunho!", "sucesso");
}

/* === Aba 3: Exportar, Gravar na Pasta e Importar === */
function configurarExportacao() {
  const btnPasta = document.getElementById("btn-exportar-pasta");
  const avisoFs = document.getElementById("aviso-fs-access");

  if (!suportaFileSystemAccess() && btnPasta) {
    btnPasta.disabled = true;
    if (avisoFs) {
      avisoFs.textContent =
        "Indisponível neste navegador (suportado em Chrome, Edge e Brave). Use o download do pacote .zip ao lado.";
      avisoFs.hidden = false;
    }
  }

  btnPasta?.addEventListener("click", async () => {
    try {
      const resultado = await salvarNaPastaLocal(estado.catalogo, estado.capasLocais);
      await persistirEstado({ dirty: false });
      const msgRemovidas = resultado.paginasRemovidas
        ? ` (${resultado.paginasRemovidas} página(s) antiga(s) removida(s))`
        : "";
      mostrarToast(
        `Gravado na pasta "${resultado.pasta}": ${resultado.totalArquivos} arquivos atualizados${msgRemovidas}.`,
        "sucesso",
        5000
      );
    } catch (erro) {
      if (erro?.name === "AbortError") return;
      mostrarToast(erro.message || "Erro ao gravar na pasta local.", "erro");
    }
  });

  document.getElementById("btn-exportar-zip")?.addEventListener("click", async () => {
    try {
      const resultado = await exportarPacoteZip(estado.catalogo, estado.capasLocais);
      await persistirEstado({ dirty: false });
      mostrarToast(
        `Pacote ${resultado.nomeArquivo} baixado (${resultado.paginasLivros} páginas + feed.xml + ${resultado.capasNovas} capa(s) nova(s)).`,
        "sucesso",
        5000
      );
    } catch (erro) {
      mostrarToast(erro.message || "Erro ao gerar o pacote .zip.", "erro");
    }
  });

  document.getElementById("btn-exportar-json")?.addEventListener("click", () => {
    const res = exportarCatalogoJson(estado.catalogo);
    mostrarToast(`${res.nomeArquivo} baixado (${res.totalItens} livros).`, "sucesso");
  });

  document.getElementById("input-importar-json")?.addEventListener("change", async (e) => {
    const arquivo = e.target.files?.[0];
    e.target.value = "";
    if (!arquivo) return;

    try {
      const importado = await importarCatalogoDeArquivo(arquivo);
      const confirmou = await pedirConfirmacao({
        titulo: "Importar catalog.json",
        texto: `Deseja substituir o rascunho atual pelos ${importado.items.length} livros de "${arquivo.name}"?`,
        rotuloConfirmar: "Importar e substituir",
      });
      if (!confirmou) return;

      estado.catalogo = importado;
      await persistirEstado({ dirty: true });
      aplicarIdentidadeLoja(estado.catalogo.store);
      preencherFormularioPerfil();
      renderizarListaLivros();
      mostrarToast(`Catálogo importado com ${importado.items.length} livros!`, "sucesso");
    } catch (erro) {
      mostrarToast(erro.message || "Não foi possível importar o arquivo JSON.", "erro");
    }
  });
}

/* === Eventos gerais === */
function configurarEventos() {
  configurarAbas();
  configurarExportacao();

  const modalLivro = document.getElementById("modal-livro");
  const modalConf = document.getElementById("modal-confirmacao");
  configurarFecharDialogBackdrop(modalLivro);
  configurarFecharDialogBackdrop(modalConf);

  document.getElementById("btn-novo-livro")?.addEventListener("click", () => abrirEditorLivro(null));
  document.getElementById("btn-atalho-novo-livro")?.addEventListener("click", () => {
    ativarAba("livros");
    abrirEditorLivro(null);
  });

  document.getElementById("btn-fechar-modal-livro")?.addEventListener("click", () => {
    limparCapaPendente();
    modalLivro?.close();
  });
  document.getElementById("btn-cancelar-livro")?.addEventListener("click", () => {
    limparCapaPendente();
    modalLivro?.close();
  });

  document.getElementById("form-livro")?.addEventListener("submit", salvarFormularioLivro);
  document.getElementById("btn-buscar-isbn")?.addEventListener("click", aoBuscarIsbn);

  document.getElementById("livro-titulo-input")?.addEventListener("input", (e) => {
    if (!estado.slugEditadoManualmente) {
      document.getElementById("livro-slug-input").value = gerarSlug(e.target.value);
    }
  });
  document.getElementById("livro-slug-input")?.addEventListener("input", () => {
    estado.slugEditadoManualmente = true;
  });

  document.querySelectorAll('input[name="offerTypes"]').forEach((checkbox) => {
    checkbox.addEventListener("change", atualizarVisibilidadeCamposOferta);
  });

  // Upload por seleção ou arrastar e soltar
  document.getElementById("input-arquivo-capa")?.addEventListener("change", (e) => {
    const arquivo = e.target.files?.[0];
    e.target.value = "";
    if (arquivo) processarArquivoCapa(arquivo);
  });

  const zonaUpload = document.getElementById("zona-upload-capa");
  if (zonaUpload) {
    zonaUpload.addEventListener("dragover", (e) => {
      e.preventDefault();
      zonaUpload.classList.add("arrastando");
    });
    zonaUpload.addEventListener("dragleave", () => zonaUpload.classList.remove("arrastando"));
    zonaUpload.addEventListener("drop", (e) => {
      e.preventDefault();
      zonaUpload.classList.remove("arrastando");
      const arquivo = e.dataTransfer?.files?.[0];
      if (arquivo) processarArquivoCapa(arquivo);
    });
  }

  // Filtros do acervo
  document.getElementById("studio-busca")?.addEventListener(
    "input",
    debounce((e) => {
      estado.filtroBusca = e.target.value;
      renderizarListaLivros();
    }, 150)
  );
  document.getElementById("studio-filtro-status")?.addEventListener("change", (e) => {
    estado.filtroStatus = e.target.value;
    renderizarListaLivros();
  });

  // Perfil e rede following
  document.getElementById("form-perfil")?.addEventListener("submit", salvarPerfil);
  document.getElementById("perfil-fediverso")?.addEventListener("input", atualizarPreviewHandle);

  document.getElementById("btn-adicionar-following")?.addEventListener("click", async () => {
    const input = document.getElementById("input-nova-loja-rede");
    const valor = input?.value.trim() || "";
    if (!valor || !/^https?:\/\/.+/i.test(valor)) {
      mostrarToast("Informe uma URL completa começando com https:// (ex.: .../data/catalog.json).", "aviso");
      input?.focus();
      return;
    }
    if (estado.catalogo.following.includes(valor)) {
      mostrarToast("Esta estante já está na sua lista.", "info");
      return;
    }
    estado.catalogo.following.push(valor);
    input.value = "";
    await persistirEstado({ dirty: true });
    renderizarListaFollowing();
    mostrarToast("Estante adicionada à sua rede!", "sucesso");
  });

  // Recarregar do data/catalog.json publicado (descartar rascunho local)
  document.getElementById("btn-restaurar-publicado")?.addEventListener("click", async () => {
    const confirmou = await pedirConfirmacao({
      titulo: "Recarregar catálogo publicado",
      texto:
        "Isso descartará as alterações locais não exportadas e as capas temporárias salvas neste navegador, recarregando diretamente o data/catalog.json publicado.",
      rotuloConfirmar: "Descartar e recarregar",
    });
    if (!confirmou) return;

    try {
      const publicado = await carregarCatalogo("./", { forcarRecarga: true });
      await limparRascunho();
      await limparCapasLocais();
      for (const url of estado.objectUrls.values()) URL.revokeObjectURL(url);
      estado.objectUrls.clear();
      estado.capasLocais.clear();

      estado.catalogo = normalizarCatalogo(publicado);
      await persistirEstado({ dirty: false });
      aplicarIdentidadeLoja(estado.catalogo.store);
      preencherFormularioPerfil();
      renderizarListaLivros();
      ativarAba("livros");
      mostrarToast("Rascunho restaurado a partir do catálogo publicado.", "info");
    } catch (erro) {
      console.error(erro);
      mostrarToast(`Não foi possível recarregar data/catalog.json: ${erro?.message || erro}`, "erro", 6000);
    }
  });
}

/* === Inicialização === */
async function iniciar() {
  inicializarIdioma("pt-BR");
  inicializarTema("claro");
  configurarEventos();

  const atualizarTitulo = () => {
    document.title = `${t("studio.titulo")} | Cordel`;
  };
  atualizarTitulo();

  window.addEventListener("cordel:idioma-alterado", () => {
    atualizarTitulo();
    if (!estado.catalogo) return;
    atualizarResumoTopo();
    renderizarListaLivros();
    renderizarListaFollowing();
  });

  try {
    // 1. Carrega capas locais salvas em IndexedDB
    const capasSalvas = await listarCapasLocais();
    for (const reg of capasSalvas) {
      estado.capasLocais.set(reg.path, reg);
      if (reg.blob) registrarObjectUrl(reg.path, reg.blob);
    }

    // 2. Carrega rascunho do IndexedDB ou inicializa a partir de data/catalog.json
    const rascunho = await carregarRascunho();
    if (rascunho?.catalog) {
      estado.catalogo = normalizarCatalogo(rascunho.catalog);
      estado.dirty = Boolean(rascunho.dirty);
    } else {
      const publicado = await carregarCatalogo("./");
      estado.catalogo = normalizarCatalogo(publicado);
      await salvarRascunho(estado.catalogo, { dirty: false });
      estado.dirty = false;
    }

    inicializarIdioma(estado.catalogo.store.language);
    atualizarTitulo();
    aplicarIdentidadeLoja(estado.catalogo.store);
    atualizarResumoTopo();
    atualizarMetricasExportacao();
    preencherFormularioPerfil();
    renderizarListaLivros();

    geradorArtes = inicializarGeradorArtes({
      obterCatalogo: () => estado.catalogo,
      obterSrcCapa,
    });
    geradorArtes.sincronizarCatalogo();
  } catch (erro) {
    console.error(erro);
    mostrarToast("Não foi possível inicializar o Estúdio. Verifique se está rodando via servidor HTTP.", "erro", 6000);
  }
}

iniciar();
