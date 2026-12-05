import {
  obterRotuloConservacao,
  obterRotuloOferta,
  obterRotuloStatus,
  t,
} from "./i18n.js";
import { formatarResumoOferta, resolverCaminho } from "./utils.js";

/**
 * Cria um <li> semântico e seguro (sem innerHTML) representando um livro na grade.
 */
export function criarCardLivro(item, { basePrefix = "./", aoCompartilhar = null, resolverImagem = null } = {}) {
  const li = document.createElement("li");
  li.className = "item-livro";

  const article = document.createElement("article");
  article.className = "card-livro";
  article.dataset.itemId = item.id;

  const urlLivro = resolverCaminho(`./livros/${item.slug}.html`, basePrefix);

  const linkCapa = document.createElement("a");
  linkCapa.className = "card-capa-link";
  linkCapa.href = urlLivro;
  linkCapa.setAttribute("aria-label", `${t("card.verExemplar")}: ${item.title}`);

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

  if (item.featured && item.status === "disponivel") {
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
  const linkTitulo = document.createElement("a");
  linkTitulo.href = urlLivro;
  linkTitulo.textContent = item.title;
  h3.appendChild(linkTitulo);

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

  const btnAbrir = document.createElement("a");
  btnAbrir.className = "btn btn-primario";
  btnAbrir.href = urlLivro;
  btnAbrir.textContent = t("card.verExemplar");
  acoes.appendChild(btnAbrir);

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
