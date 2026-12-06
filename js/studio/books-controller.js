import {
  obterRotuloConservacao,
  obterRotuloOferta,
  obterRotuloStatus,
  t,
} from "../lib/i18n.js";
import { salvarCapaLocal } from "../lib/idb.js";
import { comprimirCapaParaWebP, formatarTamanhoArquivo } from "../lib/image-utils.js";
import { buscarLivroPorIsbn, limparIsbn } from "../lib/isbn.js";
import { ROTULOS_STATUS, gerarSlug, normalizarItem } from "../lib/schema.js";
import { configurarFecharDialogBackdrop, mostrarToast } from "../lib/ui.js";
import {
  debounce,
  formatarResumoOferta,
  normalizarTexto,
  obterSimboloMoeda,
} from "../lib/utils.js";
import { pedirConfirmacao } from "./confirm-dialog.js";
import {
  estado,
  limparCapasLocaisOrfas,
  obterSrcCapa,
  persistirEstado,
  registrarObjectUrl,
} from "./state.js";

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

/**
 * Inicializa o controlador da aba "Acervo" (listagem, filtros, CRUD, upload de capa e busca ISBN).
 */
export function inicializarControladorLivros({ aoAbrirArteLivro, ativarAba }) {
  const uiEstado = {
    filtroBusca: "",
    filtroStatus: "",
    slugEditadoManualmente: false,
    capaPendente: null, // { blob, ext, width, height, size, originalSize, previewUrl }
    caminhoCapaAtual: "",
    itemEditando: null, // { id, title, currency } | null
    moedaAtual: "BRL",
    buscandoIsbn: false,
  };

  function limparCapaPendente() {
    if (uiEstado.capaPendente?.previewUrl) {
      URL.revokeObjectURL(uiEstado.capaPendente.previewUrl);
    }
    uiEstado.capaPendente = null;
  }

  function atualizarRotuloPreco(moeda = estado.catalogo?.store?.currency || "BRL") {
    const labelPreco = document.getElementById("label-preco-livro");
    if (!labelPreco) return;
    labelPreco.textContent = t("livroModal.precoLabel", {
      simbolo: obterSimboloMoeda(moeda),
    });
  }

  function atualizarTextosModal() {
    const modal = document.getElementById("modal-livro");
    const editando = Boolean(uiEstado.itemEditando);
    const moeda = modal?.open
      ? uiEstado.moedaAtual
      : estado.catalogo?.store?.currency || "BRL";

    atualizarRotuloPreco(moeda);

    const tituloEl = document.getElementById("modal-livro-titulo");
    if (tituloEl) {
      tituloEl.textContent = editando
        ? t("livroModal.tituloEditar", { titulo: uiEstado.itemEditando.title })
        : t("livroModal.tituloNovo");
    }

    const statusCapa = document.getElementById("status-capa-livro");
    const infoCaminho = document.getElementById("info-caminho-capa");
    if (uiEstado.capaPendente) {
      if (statusCapa) {
        statusCapa.textContent = t("livroModal.capaOtimizada", {
          largura: uiEstado.capaPendente.width,
          altura: uiEstado.capaPendente.height,
          ext: uiEstado.capaPendente.ext,
          antes: formatarTamanhoArquivo(uiEstado.capaPendente.originalSize),
          depois: formatarTamanhoArquivo(uiEstado.capaPendente.size),
        });
      }
      if (infoCaminho) {
        infoCaminho.textContent = t("livroModal.capaPendenteInfo");
      }
    } else {
      if (statusCapa) {
        statusCapa.textContent = t("livroModal.capaAjuda");
      }
      if (infoCaminho) {
        infoCaminho.textContent = editando
          ? t("livroModal.capaAtual", { caminho: uiEstado.caminhoCapaAtual })
          : t("livroModal.capaPadrao");
      }
    }

    const btnIsbn = document.getElementById("btn-buscar-isbn");
    if (btnIsbn && uiEstado.buscandoIsbn) {
      btnIsbn.textContent = t("livroModal.buscandoIsbn");
    }
  }

  function atualizarVisibilidadeCamposOferta() {
    const marcados = new Set(
      [...document.querySelectorAll('input[name="offerTypes"]:checked')].map((el) => el.value)
    );
    const grupoPreco = document.getElementById("grupo-preco-livro");
    const grupoTroca = document.getElementById("grupo-troca-livro");
    if (grupoPreco) grupoPreco.classList.toggle("campo-oferta-inativo", !marcados.has("venda"));
    if (grupoTroca) grupoTroca.classList.toggle("campo-oferta-inativo", !marcados.has("troca"));
  }

  function criarLinhaLivroStudio(item) {
    const li = document.createElement("li");
    li.className = "item-studio-livro";
    li.dataset.itemId = item.id;

    const img = document.createElement("img");
    img.className = "studio-thumb";
    img.src = obterSrcCapa(item.image);
    img.alt = item.alt || item.title;
    img.loading = "lazy";
    img.decoding = "async";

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
    selectStatus.setAttribute("aria-label", t("livroModal.statusItemAria", { titulo: item.title }));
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
    btnArte.addEventListener("click", () => aoAbrirArteLivro?.(item.id));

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
    const contador = document.getElementById("studio-contador-livros");
    if (!ul || !estado.catalogo) return;

    const total = estado.catalogo.items.length;
    const termo = normalizarTexto(uiEstado.filtroBusca);
    const filtrados = estado.catalogo.items.filter((item) => {
      if (uiEstado.filtroStatus && item.status !== uiEstado.filtroStatus) return false;
      if (termo) {
        const alvo = normalizarTexto(
          [item.title, item.details?.author, item.slug, item.details?.isbn, ...item.tags].join(" ")
        );
        if (!alvo.includes(termo)) return false;
      }
      return true;
    });

    if (contador) {
      const temFiltro = Boolean(termo || uiEstado.filtroStatus);
      contador.textContent = temFiltro
        ? t("studio.contadorFiltrado", { visiveis: filtrados.length, total })
        : t("studio.contadorTotal", { total });
    }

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

  function abrirEditorLivro(item = null) {
    const modal = document.getElementById("modal-livro");
    const form = document.getElementById("form-livro");
    if (!modal || !form) return;

    limparCapaPendente();
    form.reset();

    const editando = Boolean(item);
    uiEstado.slugEditadoManualmente = editando;
    uiEstado.itemEditando = editando ? { id: item.id, title: item.title, currency: item.currency } : null;
    uiEstado.moedaAtual = (editando ? item.currency : null) || estado.catalogo?.store?.currency || "BRL";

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

    uiEstado.caminhoCapaAtual = editando ? item.image : "./assets/hero.jpg";
    const preview = document.getElementById("preview-capa-livro");
    if (preview) preview.src = obterSrcCapa(uiEstado.caminhoCapaAtual);

    atualizarVisibilidadeCamposOferta();
    modal.showModal();
    atualizarTextosModal();
    document.getElementById("livro-titulo-input")?.focus();
  }

  async function processarArquivoCapa(arquivo) {
    if (!arquivo) return;
    const statusCapa = document.getElementById("status-capa-livro");
    const preview = document.getElementById("preview-capa-livro");
    const infoCaminho = document.getElementById("info-caminho-capa");

    try {
      if (statusCapa) statusCapa.textContent = t("livroModal.capaOtimizando");
      const resultado = await comprimirCapaParaWebP(arquivo);

      limparCapaPendente();
      const previewUrl = URL.createObjectURL(resultado.blob);
      uiEstado.capaPendente = { ...resultado, previewUrl };

      if (preview) preview.src = previewUrl;
      if (statusCapa) {
        statusCapa.textContent = t("livroModal.capaOtimizada", {
          largura: resultado.width,
          altura: resultado.height,
          ext: resultado.ext,
          antes: formatarTamanhoArquivo(resultado.originalSize),
          depois: formatarTamanhoArquivo(resultado.size),
        });
      }
      if (infoCaminho) infoCaminho.textContent = t("livroModal.capaPendenteInfo");
      mostrarToast(t("livroModal.toastCapaComprimida"), "sucesso", 2600);
    } catch (erro) {
      atualizarTextosModal();
      mostrarToast(erro.message || t("livroModal.toastCapaErro"), "erro");
    }
  }

  async function salvarFormularioLivro(evento) {
    evento.preventDefault();

    const offerTypes = [...document.querySelectorAll('input[name="offerTypes"]:checked')].map(
      (el) => el.value
    );
    if (offerTypes.length === 0) {
      mostrarToast(t("livroModal.toastModalidadeObrigatoria"), "aviso");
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
      .map((tag) => tag.trim())
      .filter(Boolean);

    let caminhoCapa = uiEstado.caminhoCapaAtual || "./assets/hero.jpg";

    if (uiEstado.capaPendente?.blob) {
      const idCapa = gerarSlug(id);
      const extCapa = uiEstado.capaPendente.ext === "jpg" ? "jpg" : "webp";
      caminhoCapa = `./capas/${idCapa}.${extCapa}`;
      const registroCapa = await salvarCapaLocal(caminhoCapa, uiEstado.capaPendente.blob, {
        width: uiEstado.capaPendente.width,
        height: uiEstado.capaPendente.height,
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
      kind: itemAnterior?.kind || "book",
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
      alt: t("livroModal.capaAlt", { titulo: title }),
      description: document.getElementById("livro-descricao-input").value.trim(),
      curatorNote: document.getElementById("livro-nota-input").value.trim(),
      featured: document.getElementById("livro-destaque-input").checked,
      createdAt: itemAnterior?.createdAt || new Date().toISOString(),
      details: {
        ...(itemAnterior?.details || {}),
        author,
        isbn: limparIsbn(document.getElementById("livro-isbn").value),
        publisher: document.getElementById("livro-editora-input").value.trim(),
        year: anoBruto ? Number(anoBruto) : null,
        language: itemAnterior?.details?.language || estado.catalogo.store.language || "pt-BR",
      },
    });

    if (idExistente) {
      const idx = estado.catalogo.items.findIndex((i) => i.id === idExistente);
      if (idx >= 0) estado.catalogo.items[idx] = novoItem;
    } else {
      estado.catalogo.items.unshift(novoItem);
    }

    await limparCapasLocaisOrfas();
    await persistirEstado({ dirty: true });
    renderizarListaLivros();
    document.getElementById("modal-livro")?.close();
    mostrarToast(
      idExistente
        ? t("livroModal.toastAtualizado", { titulo: novoItem.title })
        : t("livroModal.toastAdicionado", { titulo: novoItem.title }),
      "sucesso"
    );
  }

  async function duplicarLivro(item) {
    const novoId = gerarProximoIdItem(estado.catalogo.items);
    const copia = normalizarItem({
      ...item,
      id: novoId,
      title: t("livroModal.tituloCopia", { titulo: item.title }),
      slug: garantirSlugUnico(`${item.slug}-copia`, estado.catalogo.items),
      createdAt: new Date().toISOString(),
      details: { ...item.details },
    });
    estado.catalogo.items.unshift(copia);
    await persistirEstado({ dirty: true });
    renderizarListaLivros();
    mostrarToast(t("livroModal.toastCopiaCriada", { titulo: item.title }), "info");
  }

  async function excluirLivro(item) {
    const confirmou = await pedirConfirmacao({
      titulo: t("livroModal.excluirTitulo"),
      texto: t("livroModal.excluirTexto", { titulo: item.title, slug: item.slug }),
      rotuloConfirmar: t("livroModal.excluirConfirmar"),
    });
    if (!confirmou) return;

    estado.catalogo.items = estado.catalogo.items.filter((i) => i.id !== item.id);
    await limparCapasLocaisOrfas();
    await persistirEstado({ dirty: true });
    renderizarListaLivros();
    mostrarToast(t("livroModal.toastRemovido", { titulo: item.title }), "aviso");
  }

  async function aoBuscarIsbn() {
    const inputIsbn = document.getElementById("livro-isbn");
    const btn = document.getElementById("btn-buscar-isbn");
    if (!inputIsbn || !btn) return;

    uiEstado.buscandoIsbn = true;
    btn.disabled = true;
    btn.textContent = t("livroModal.buscandoIsbn");

    try {
      const dados = await buscarLivroPorIsbn(inputIsbn.value);
      inputIsbn.value = dados.isbn;

      if (dados.title) {
        const tituloInput = document.getElementById("livro-titulo-input");
        tituloInput.value = dados.title;
        if (!uiEstado.slugEditadoManualmente) {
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

      mostrarToast(t("livroModal.toastIsbnSucesso", { alvo: dados.title || dados.isbn }), "sucesso");
    } catch (erro) {
      mostrarToast(erro.message || t("livroModal.toastIsbnErro"), "erro");
    } finally {
      uiEstado.buscandoIsbn = false;
      btn.disabled = false;
      btn.textContent = t("livroModal.buscarIsbn");
    }
  }

  /* === Binding de eventos === */
  const modalLivro = document.getElementById("modal-livro");
  configurarFecharDialogBackdrop(modalLivro);
  modalLivro?.addEventListener("close", () => {
    limparCapaPendente();
    uiEstado.itemEditando = null;
    uiEstado.moedaAtual = estado.catalogo?.store?.currency || "BRL";
    atualizarRotuloPreco(uiEstado.moedaAtual);
  });

  document.getElementById("btn-novo-livro")?.addEventListener("click", () => abrirEditorLivro(null));
  document.getElementById("btn-atalho-novo-livro")?.addEventListener("click", () => {
    ativarAba?.("livros");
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
    if (!uiEstado.slugEditadoManualmente) {
      document.getElementById("livro-slug-input").value = gerarSlug(e.target.value);
    }
  });
  document.getElementById("livro-slug-input")?.addEventListener("input", () => {
    uiEstado.slugEditadoManualmente = true;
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
      uiEstado.filtroBusca = e.target.value;
      renderizarListaLivros();
    }, 150)
  );
  document.getElementById("studio-filtro-status")?.addEventListener("change", (e) => {
    uiEstado.filtroStatus = e.target.value;
    renderizarListaLivros();
  });

  atualizarTextosModal();

  return {
    renderizarLista: renderizarListaLivros,
    abrirEditor: abrirEditorLivro,
    atualizarRotuloPreco,
    limparRecursos: limparCapaPendente,
    atualizarIdioma() {
      renderizarListaLivros();
      atualizarTextosModal();
    },
  };
}
