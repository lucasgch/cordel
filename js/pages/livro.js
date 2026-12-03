import { carregarCatalogo } from "../lib/catalog-loader.js";
import { criarCardLivro } from "../lib/cards.js";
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
  ROTULOS_CATEGORIA,
  ROTULOS_CONSERVACAO,
  ROTULOS_OFERTA,
  ROTULOS_STATUS,
} from "../lib/schema.js";
import {
  aplicarIdentidadeLoja,
  configurarFecharDialogBackdrop,
  inicializarTema,
  mostrarToast,
} from "../lib/ui.js";
import { copiarTexto, formatarResumoOferta, resolverCaminho } from "../lib/utils.js";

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
    img.alt = item.alt || `Capa de ${item.title}`;
  }

  const statusEl = document.getElementById("livro-status");
  if (statusEl) {
    statusEl.className = `status-pill status-${item.status}`;
    statusEl.textContent = ROTULOS_STATUS[item.status] || item.status;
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
      li.textContent = ROTULOS_OFERTA[tipo] || tipo;
      ulModalidades.appendChild(li);
    }
  }

  const dl = document.getElementById("livro-metadados");
  if (dl) {
    dl.replaceChildren();
    const campos = [
      ["Conservação", ROTULOS_CONSERVACAO[item.condition] || item.condition],
      ["Categoria", ROTULOS_CATEGORIA[item.category] || item.category],
      ["Editora", item.details?.publisher],
      ["Ano", item.details?.year ? String(item.details.year) : ""],
      ["ISBN", item.details?.isbn],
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
    for (const tag of [ROTULOS_CATEGORIA[item.category] || item.category, ...item.tags]) {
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

function renderizarRelacionados(catalogo, itemAtual, basePrefix) {
  const secao = document.getElementById("secao-relacionados");
  const grade = document.getElementById("grade-relacionados");
  if (!secao || !grade) return;

  const candidatos = catalogo.items
    .filter((i) => i.slug !== itemAtual.slug && i.status === "disponivel")
    .sort((a, b) => {
      const aMesmaCat = a.category === itemAtual.category ? 1 : 0;
      const bMesmaCat = b.category === itemAtual.category ? 1 : 0;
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

    const urlPerfil = store.contacts?.fediverse || resolverUrlPerfilFediverso(store.fediverse);

    if (modo === "interesse") {
      if (tituloModal) tituloModal.textContent = "Demonstrar interesse via Fediverso";
      if (subtituloModal) {
        subtituloModal.textContent =
          "Envie uma menção ou mensagem direta a partir da sua conta no Fediverso para combinar a retirada, envio ou troca diretamente com a curadoria.";
      }
      if (textarea) textarea.value = gerarMensagemInteresse(item, store);
      if (linkPerfil) {
        linkPerfil.href = urlPerfil || "#";
        linkPerfil.hidden = !urlPerfil;
      }
      if (linkEmail) {
        if (store.contacts?.email) {
          linkEmail.href = `mailto:${store.contacts.email}?subject=${encodeURIComponent(
            `Interesse no livro: ${item.title}`
          )}&body=${encodeURIComponent(gerarMensagemInteresse(item, store))}`;
          linkEmail.hidden = false;
        } else {
          linkEmail.hidden = true;
        }
      }
    } else {
      if (tituloModal) tituloModal.textContent = "Compartilhar no Fediverso";
      if (subtituloModal) {
        subtituloModal.textContent =
          "Publique este livro no seu microblog (Mastodon, Pleroma, GoToSocial, Misskey) com preview automático da capa.";
      }
      if (textarea) textarea.value = gerarTextoCompartilhamento(item, store);
      if (linkPerfil) linkPerfil.hidden = true;
      if (linkEmail) linkEmail.hidden = true;
    }

    modal.showModal();
  };

  document.getElementById("btn-interesse-fedi")?.addEventListener("click", () => abrirModal("interesse"));
  document.getElementById("btn-compartilhar-fedi")?.addEventListener("click", () => abrirModal("compartilhar"));

  document.getElementById("btn-copiar-link")?.addEventListener("click", async () => {
    const link = resolverLinkPublicoItem(item, store);
    await copiarTexto(link);
    mostrarToast("Link permanente copiado!", "sucesso");
  });

  document.getElementById("btn-fechar-modal-fedi")?.addEventListener("click", () => modal?.close());

  document.getElementById("btn-abrir-instancia")?.addEventListener("click", () => {
    const dominio = salvarInstanciaUsuario(inputInstancia?.value || "");
    if (!dominio) {
      mostrarToast("Informe o domínio da sua instância (ex.: mastodon.social).", "aviso");
      inputInstancia?.focus();
      return;
    }
    const url = construirUrlShareIntent(dominio, textarea?.value || "");
    window.open(url, "_blank", "noopener,noreferrer");
  });

  document.getElementById("btn-copiar-mensagem")?.addEventListener("click", async () => {
    if (!textarea?.value) return;
    await copiarTexto(textarea.value);
    mostrarToast("Mensagem copiada para a área de transferência!", "sucesso");
  });
}

async function iniciar() {
  const basePrefix = document.body.dataset.basePrefix || "./";
  inicializarTema("claro");

  try {
    const catalogo = await carregarCatalogo(basePrefix);
    aplicarIdentidadeLoja(catalogo.store);

    const slug = obterSlugAtual();
    const item = catalogo.items.find((i) => i.slug === slug || i.id === slug);

    if (!item) {
      const ficha = document.getElementById("ficha-livro");
      if (ficha) {
        ficha.replaceChildren();
        const aviso = document.createElement("div");
        aviso.className = "em-breve-card";
        const h1 = document.createElement("h1");
        h1.textContent = "Exemplar não encontrado";
        const p = document.createElement("p");
        p.textContent = "Este livro pode ter sido removido ou teve seu endereço alterado.";
        const link = document.createElement("a");
        link.className = "btn btn-primario";
        link.href = `${basePrefix}index.html`;
        link.textContent = "Voltar para a vitrine";
        aviso.append(h1, p, link);
        ficha.appendChild(aviso);
      }
      return;
    }

    // Se estiver na página genérica livro.html?slug=..., preenche a ficha inteira
    if (!document.body.dataset.bookSlug) {
      renderizarFichaDinamica(item, catalogo.store, basePrefix);
    }

    configurarInteracoesFediverso(item, catalogo.store);
    renderizarRelacionados(catalogo, item, basePrefix);
  } catch (erro) {
    console.error(erro);
    mostrarToast("Não foi possível carregar os dados atualizados do catálogo.", "aviso");
  }
}

iniciar();
