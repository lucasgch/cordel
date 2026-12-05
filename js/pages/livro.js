import { abrirModalArtePublica } from "../canvas/public-share-art.js";
import { criarCardLivro } from "../lib/cards.js";
import { carregarCatalogo } from "../lib/catalog-loader.js";
import {
  construirUrlShareIntent,
  gerarMensagemInteresse,
  gerarTextoCompartilhamento,
  obterInstanciaSalva,
  resolverLinkPublicoItem,
  resolverUrlPerfilFediverso,
  salvarInstanciaUsuario,
} from "../lib/fediverse.js";
import {
  inicializarIdioma,
  obterRotuloCategoria,
  obterRotuloConservacao,
  obterRotuloOferta,
  obterRotuloStatus,
  t,
} from "../lib/i18n.js";
import { sanitizarEmail, sanitizarUrlExterna } from "../lib/schema.js";
import {
  aplicarIdentidadeLoja,
  configurarFecharDialogBackdrop,
  inicializarTema,
  mostrarToast,
} from "../lib/ui.js";
import { copiarTexto, formatarResumoOferta, resolverCaminho } from "../lib/utils.js";

let catalogoAtual = null;
let itemAtual = null;

function obterSlugAtual() {
  const slugBody = document.body.dataset.bookSlug;
  if (slugBody) return slugBody;
  const params = new URLSearchParams(window.location.search);
  return params.get("slug") || params.get("id") || "";
}

function renderizarFichaDinamica(item, store, basePrefix) {
  const autor = item.details?.author || "";
  document.title = `${item.title}${autor ? ` — ${autor}` : ""} | ${store.name}`;

  const setTexto = (id, valor) => {
    const el = document.getElementById(id);
    if (el) el.textContent = valor;
  };

  setTexto("trilha-livro-titulo", item.title);
  setTexto("livro-titulo", item.title);
  setTexto("livro-autor", autor);
  setTexto("livro-preco", formatarResumoOferta(item));
  setTexto("livro-descricao", item.description);

  const img = document.getElementById("livro-capa");
  if (img) {
    img.src = resolverCaminho(item.image, basePrefix);
    img.alt = item.alt || item.title;
  }

  const statusEl = document.getElementById("livro-status");
  if (statusEl) {
    statusEl.className = `status-pill status-${item.status}`;
    statusEl.textContent = obterRotuloStatus(item.status);
  }

  const btnInteresse = document.getElementById("btn-interesse-fedi");
  if (btnInteresse) {
    btnInteresse.disabled = item.status === "indisponivel";
  }

  const trocaBox = document.getElementById("livro-troca");
  const trocaTexto = document.getElementById("livro-troca-texto");
  if (trocaBox && trocaTexto) {
    trocaBox.hidden = !item.exchangeFor;
    trocaTexto.textContent = item.exchangeFor;
  }

  const notaBox = document.getElementById("livro-nota-box");
  const notaEl = document.getElementById("livro-nota");
  if (notaBox && notaEl) {
    notaBox.hidden = !item.curatorNote;
    notaEl.textContent = item.curatorNote;
  }

  const ulModalidades = document.getElementById("livro-modalidades");
  if (ulModalidades) {
    ulModalidades.replaceChildren();
    for (const tipo of item.offerTypes) {
      const li = document.createElement("li");
      li.className = `badge badge-${tipo}`;
      li.textContent = obterRotuloOferta(tipo);
      ulModalidades.appendChild(li);
    }
  }

  const dl = document.getElementById("livro-metadados");
  if (dl) {
    dl.replaceChildren();
    const campos = [
      [t("livro.conservacao"), obterRotuloConservacao(item.condition)],
      [t("livro.categoria"), obterRotuloCategoria(item.category)],
      [t("livro.editora"), item.details?.publisher],
      [t("livro.ano"), item.details?.year ? String(item.details.year) : ""],
      [t("livro.isbn"), item.details?.isbn],
    ];
    for (const [rotulo, valor] of campos) {
      if (!valor) continue;
      const div = document.createElement("div");
      const dt = document.createElement("dt");
      dt.textContent = rotulo;
      const dd = document.createElement("dd");
      dd.textContent = valor;
      div.append(dt, dd);
      dl.appendChild(div);
    }
  }

  const ulTags = document.getElementById("livro-tags");
  if (ulTags) {
    ulTags.replaceChildren();
    const vistas = new Set();
    for (const tag of [obterRotuloCategoria(item.category), ...item.tags]) {
      const chave = String(tag || "").trim().toLowerCase();
      if (!chave || vistas.has(chave)) continue;
      vistas.add(chave);
      const li = document.createElement("li");
      li.className = "badge badge-neutro p-category";
      li.textContent = tag;
      ulTags.appendChild(li);
    }
  }
}

function renderizarRelacionados(catalogo, item, basePrefix) {
  const secao = document.getElementById("secao-relacionados");
  const grade = document.getElementById("grade-relacionados");
  if (!secao || !grade) return;

  const candidatos = catalogo.items
    .filter((i) => i.slug !== item.slug && i.status === "disponivel")
    .sort((a, b) => {
      const aMesmaCat = a.category === item.category ? 1 : 0;
      const bMesmaCat = b.category === item.category ? 1 : 0;
      return bMesmaCat - aMesmaCat;
    })
    .slice(0, 3);

  if (candidatos.length === 0) return;

  grade.replaceChildren();
  const frag = document.createDocumentFragment();
  for (const rel of candidatos) {
    frag.appendChild(criarCardLivro(rel, { basePrefix }));
  }
  grade.appendChild(frag);
  secao.hidden = false;
}

function configurarInteracoesFediverso(item, store) {
  const modal = document.getElementById("modal-fediverso");
  const tituloModal = document.getElementById("modal-fedi-titulo");
  const subtituloModal = document.getElementById("modal-fedi-subtitulo");
  const inputInstancia = document.getElementById("input-instancia-fedi");
  const textarea = document.getElementById("textarea-mensagem-fedi");
  const linkPerfil = document.getElementById("link-perfil-curador");
  const linkEmail = document.getElementById("link-email-curador");

  if (modal) configurarFecharDialogBackdrop(modal);

  const abrirModal = (modo) => {
    if (!modal) return;
    if (inputInstancia && !inputInstancia.value) {
      inputInstancia.value = obterInstanciaSalva();
    }

    const urlPerfil = sanitizarUrlExterna(
      store.contacts?.fediverse || resolverUrlPerfilFediverso(store.fediverse)
    );

    if (modo === "interesse") {
      if (tituloModal) tituloModal.textContent = t("livro.modalInteresseTitulo");
      if (subtituloModal) subtituloModal.textContent = t("livro.modalInteresseSub");
      if (textarea) textarea.value = gerarMensagemInteresse(item, store);
      if (linkPerfil) {
        linkPerfil.href = urlPerfil || "#";
        linkPerfil.hidden = !urlPerfil;
      }
      if (linkEmail) {
        const emailSeguro = sanitizarEmail(store.contacts?.email);
        if (emailSeguro) {
          linkEmail.href = `mailto:${emailSeguro}?subject=${encodeURIComponent(
            `${item.title}`
          )}&body=${encodeURIComponent(gerarMensagemInteresse(item, store))}`;
          linkEmail.hidden = false;
        } else {
          linkEmail.hidden = true;
        }
      }
    } else {
      if (tituloModal) tituloModal.textContent = t("livro.modalCompartilharTitulo");
      if (subtituloModal) subtituloModal.textContent = t("livro.modalCompartilharSub");
      if (textarea) textarea.value = gerarTextoCompartilhamento(item, store);
      if (linkPerfil) linkPerfil.hidden = true;
      if (linkEmail) linkEmail.hidden = true;
    }

    modal.showModal();
  };

  document.getElementById("btn-interesse-fedi")?.addEventListener("click", () => abrirModal("interesse"));
  document.getElementById("btn-compartilhar-fedi")?.addEventListener("click", () => abrirModal("compartilhar"));
  document.getElementById("btn-gerar-arte-livro")?.addEventListener("click", () => {
    const basePrefix = document.body.dataset.basePrefix || "./";
    abrirModalArtePublica(item, store, { basePrefix });
  });

  document.getElementById("btn-copiar-link")?.addEventListener("click", async () => {
    const link = resolverLinkPublicoItem(item, store);
    await copiarTexto(link);
    mostrarToast(t("livro.linkCopiado"), "sucesso");
  });

  document.getElementById("btn-fechar-modal-fedi")?.addEventListener("click", () => modal?.close());

  document.getElementById("btn-abrir-instancia")?.addEventListener("click", () => {
    const dominio = salvarInstanciaUsuario(inputInstancia?.value || "");
    if (!dominio) {
      mostrarToast(t("modalShare.erroInstancia"), "aviso");
      inputInstancia?.focus();
      return;
    }
    const url = construirUrlShareIntent(dominio, textarea?.value || "");
    window.open(url, "_blank", "noopener,noreferrer");
  });

  document.getElementById("btn-copiar-mensagem")?.addEventListener("click", async () => {
    if (!textarea?.value) return;
    await copiarTexto(textarea.value);
    mostrarToast(t("livro.msgCopiada"), "sucesso");
  });
}

async function iniciar() {
  const basePrefix = document.body.dataset.basePrefix || "./";
  inicializarIdioma("pt-BR");
  inicializarTema("claro");

  window.addEventListener("cordel:idioma-alterado", () => {
    if (catalogoAtual && itemAtual) {
      renderizarFichaDinamica(itemAtual, catalogoAtual.store, basePrefix);
      renderizarRelacionados(catalogoAtual, itemAtual, basePrefix);
    }
  });

  try {
    const catalogo = await carregarCatalogo(basePrefix);
    catalogoAtual = catalogo;
    inicializarIdioma(catalogo.store.language);
    aplicarIdentidadeLoja(catalogo.store);

    const slug = obterSlugAtual();
    const item = catalogo.items.find((i) => i.slug === slug || i.id === slug);
    itemAtual = item || null;

    if (!item) {
      const ficha = document.getElementById("ficha-livro");
      if (ficha) {
        ficha.replaceChildren();
        const aviso = document.createElement("div");
        aviso.className = "em-breve-card";
        const h1 = document.createElement("h1");
        h1.textContent = t("livro.naoEncontradoTitulo");
        const p = document.createElement("p");
        p.textContent = t("livro.naoEncontradoTexto");
        const link = document.createElement("a");
        link.className = "btn btn-primario";
        link.href = `${basePrefix}index.html`;
        link.textContent = t("livro.voltarVitrine");
        aviso.append(h1, p, link);
        ficha.appendChild(aviso);
      }
      return;
    }

    renderizarFichaDinamica(item, catalogo.store, basePrefix);
    configurarInteracoesFediverso(item, catalogo.store);
    renderizarRelacionados(catalogo, item, basePrefix);
  } catch (erro) {
    console.error(erro);
    mostrarToast(t("vitrine.erroCarregar"), "aviso");
  }
}

iniciar();
