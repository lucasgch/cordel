import {
  obterRotuloConservacao,
  obterRotuloOferta,
  obterRotuloStatus,
  t,
} from "./i18n.js";
import {
  ehAmbienteLocal,
  sanitizarCaminhoRelativoSeguro,
  sanitizarUrlExterna,
} from "./sanitize.js";
import { formatarResumoOferta, resolverCaminho } from "./utils.js";

function sanitizarHrefCard(href) {
  const bruto = String(href ?? "").trim();
  if (!bruto) return "";
  if (bruto.startsWith("../")) {
    const seguro = sanitizarCaminhoRelativoSeguro(bruto.slice(3), ["livros/"]);
    return seguro ? `../${seguro.slice(2)}` : "";
  }
  return (
    sanitizarCaminhoRelativoSeguro(bruto, ["livros/"]) ||
    sanitizarUrlExterna(bruto, { permitirHttpLocal: ehAmbienteLocal() })
  );
}

function configurarLink(elemento, href, abrirEmNovaAba) {
  const hrefSeguro = sanitizarHrefCard(href);
  if (!hrefSeguro) return;
  elemento.href = hrefSeguro;
  if (abrirEmNovaAba) {
    elemento.target = "_blank";
    elemento.rel = "noopener noreferrer";
  }
}

/**
 * Cria um <li> semântico e seguro (sem innerHTML) representando um livro na grade.
 * Suporta tanto cards locais (Vitrine e relacionados) quanto cards federados (Comunidade / Bookring).
 */
export function criarCardLivro(
  item,
  {
    basePrefix = "./",
    url = undefined,
    abrirEmNovaAba = false,
    mostrarDestaque = true,
    origemEstante = null,
    aoCompartilhar = null,
    acaoPrincipal = null,
    rotuloLink = null,
    resolverImagem = null,
  } = {}
) {
  const li = document.createElement("li");
  li.className = "item-livro";

  const article = document.createElement("article");
  article.className = "card-livro";
  article.dataset.itemId = item.id;

  if (origemEstante) {
    const faixaOrigem = document.createElement("div");
    faixaOrigem.className = "card-origem-estante";
    const nomeEstante = document.createElement("strong");
    nomeEstante.textContent = origemEstante.nome || "Cordel";
    const detalheSpan = document.createElement("span");
    detalheSpan.textContent = origemEstante.detalhe || "";
    faixaOrigem.append(nomeEstante, detalheSpan);
    article.appendChild(faixaOrigem);
  }

  const urlLivro = sanitizarHrefCard(
    url === undefined ? resolverCaminho(`./livros/${item.slug}.html`, basePrefix) : url
  );
  const textoLink = rotuloLink || t("card.verExemplar");

  const linkCapa = document.createElement(urlLivro ? "a" : "div");
  linkCapa.className = "card-capa-link";
  if (urlLivro) {
    configurarLink(linkCapa, urlLivro, abrirEmNovaAba);
    linkCapa.setAttribute("aria-label", `${textoLink}: ${item.title}`);
  }

  const img = document.createElement("img");
  img.src = resolverImagem ? resolverImagem(item.image) : resolverCaminho(item.image, basePrefix);
  img.alt = item.alt || item.title;
  img.loading = "lazy";
  img.decoding = "async";
  linkCapa.appendChild(img);

  if (item.status !== "disponivel") {
    const seloStatus = document.createElement("span");
    seloStatus.className = "card-selo-status";
    seloStatus.textContent = obterRotuloStatus(item.status);
    linkCapa.appendChild(seloStatus);
  }

  if (mostrarDestaque && item.featured && item.status === "disponivel") {
    const seloDestaque = document.createElement("span");
    seloDestaque.className = "card-selo-destaque";
    seloDestaque.textContent = t("card.destaque");
    linkCapa.appendChild(seloDestaque);
  }

  const corpo = document.createElement("div");
  corpo.className = "card-corpo";

  const ulModalidades = document.createElement("ul");
  ulModalidades.className = "lista-badges";
  ulModalidades.setAttribute("aria-label", t("vitrine.filtroModalidade"));
  for (const tipo of item.offerTypes) {
    const liBadge = document.createElement("li");
    liBadge.className = `badge badge-${tipo}`;
    liBadge.textContent = obterRotuloOferta(tipo);
    ulModalidades.appendChild(liBadge);
  }

  const h3 = document.createElement("h3");
  h3.className = "card-titulo";
  if (urlLivro) {
    const linkTitulo = document.createElement("a");
    configurarLink(linkTitulo, urlLivro, abrirEmNovaAba);
    linkTitulo.textContent = item.title;
    h3.appendChild(linkTitulo);
  } else {
    h3.textContent = item.title;
  }

  const autor = document.createElement("p");
  autor.className = "card-autor";
  autor.textContent = item.details?.author || "";

  const desc = document.createElement("p");
  desc.className = "card-descricao";
  desc.textContent = item.curatorNote || item.description;

  const rodape = document.createElement("div");
  rodape.className = "card-rodape";

  const linhaPreco = document.createElement("div");
  linhaPreco.className = "card-preco-linha";

  const preco = document.createElement("span");
  preco.className = "card-preco";
  preco.textContent = formatarResumoOferta(item);

  const conservacao = document.createElement("span");
  conservacao.className = "card-conservacao";
  conservacao.textContent = obterRotuloConservacao(item.condition);

  linhaPreco.append(preco, conservacao);

  const acoes = document.createElement("div");
  acoes.className = "card-acoes";

  if (acaoPrincipal && typeof acaoPrincipal.aoClicar === "function") {
    const btnPrincipal = document.createElement("button");
    btnPrincipal.type = "button";
    btnPrincipal.className = "btn btn-primario";
    btnPrincipal.textContent = acaoPrincipal.rotulo;
    if (acaoPrincipal.ariaLabel) {
      btnPrincipal.setAttribute("aria-label", acaoPrincipal.ariaLabel);
    }
    btnPrincipal.disabled = Boolean(acaoPrincipal.disabled);
    btnPrincipal.addEventListener("click", () => acaoPrincipal.aoClicar(item));
    acoes.appendChild(btnPrincipal);
  }

  if (urlLivro) {
    const btnAbrir = document.createElement("a");
    btnAbrir.className = acaoPrincipal ? "btn btn-secundario" : "btn btn-primario";
    configurarLink(btnAbrir, urlLivro, abrirEmNovaAba);
    btnAbrir.textContent = textoLink;
    acoes.appendChild(btnAbrir);
  }

  if (typeof aoCompartilhar === "function") {
    const btnFedi = document.createElement("button");
    btnFedi.type = "button";
    btnFedi.className = "btn btn-secundario";
    btnFedi.textContent = t("card.fediverso");
    btnFedi.setAttribute("aria-label", `${t("card.fediverso")}: ${item.title}`);
    btnFedi.addEventListener("click", () => aoCompartilhar(item));
    acoes.appendChild(btnFedi);
  }

  rodape.append(linhaPreco, acoes);
  corpo.append(ulModalidades, h3, autor, desc, rodape);
  article.append(linkCapa, corpo);
  li.appendChild(article);
  return li;
}
