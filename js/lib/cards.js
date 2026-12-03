import {
  ROTULOS_CONSERVACAO,
  ROTULOS_OFERTA,
  ROTULOS_STATUS,
} from "./schema.js";
import { formatarResumoOferta, resolverCaminho } from "./utils.js";

/**
 * Cria um <li> semântico e seguro (sem innerHTML) representando um livro na grade.
 */
export function criarCardLivro(item, { basePrefix = "./", aoCompartilhar = null } = {}) {
  const li = document.createElement("li");
  li.className = "item-livro";

  const article = document.createElement("article");
  article.className = "card-livro";
  article.dataset.itemId = item.id;

  const urlLivro = resolverCaminho(`./livros/${item.slug}.html`, basePrefix);

  // Capa clicável
  const linkCapa = document.createElement("a");
  linkCapa.className = "card-capa-link";
  linkCapa.href = urlLivro;
  linkCapa.setAttribute("aria-label", `Abrir ficha de ${item.title}`);

  const img = document.createElement("img");
  img.src = resolverCaminho(item.image, basePrefix);
  img.alt = item.alt || `Capa de ${item.title}`;
  img.loading = "lazy";
  linkCapa.appendChild(img);

  if (item.status !== "disponivel") {
    const seloStatus = document.createElement("span");
    seloStatus.className = "card-selo-status";
    seloStatus.textContent = ROTULOS_STATUS[item.status] || item.status;
    linkCapa.appendChild(seloStatus);
  }

  if (item.featured && item.status === "disponivel") {
    const seloDestaque = document.createElement("span");
    seloDestaque.className = "card-selo-destaque";
    seloDestaque.textContent = "Destaque";
    linkCapa.appendChild(seloDestaque);
  }

  // Corpo do card
  const corpo = document.createElement("div");
  corpo.className = "card-corpo";

  const ulModalidades = document.createElement("ul");
  ulModalidades.className = "lista-badges";
  ulModalidades.setAttribute("aria-label", "Modalidades de oferta");
  for (const tipo of item.offerTypes) {
    const liBadge = document.createElement("li");
    liBadge.className = `badge badge-${tipo}`;
    liBadge.textContent = ROTULOS_OFERTA[tipo] || tipo;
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

  // Rodapé do card
  const rodape = document.createElement("div");
  rodape.className = "card-rodape";

  const linhaPreco = document.createElement("div");
  linhaPreco.className = "card-preco-linha";

  const preco = document.createElement("span");
  preco.className = "card-preco";
  preco.textContent = formatarResumoOferta(item);

  const conservacao = document.createElement("span");
  conservacao.className = "card-conservacao";
  conservacao.textContent = ROTULOS_CONSERVACAO[item.condition] || item.condition;

  linhaPreco.append(preco, conservacao);

  const acoes = document.createElement("div");
  acoes.className = "card-acoes";

  const btnAbrir = document.createElement("a");
  btnAbrir.className = "btn btn-primario";
  btnAbrir.href = urlLivro;
  btnAbrir.textContent = "Ver exemplar";
  acoes.appendChild(btnAbrir);

  if (typeof aoCompartilhar === "function") {
    const btnFedi = document.createElement("button");
    btnFedi.type = "button";
    btnFedi.className = "btn btn-secundario";
    btnFedi.textContent = "Fediverso";
    btnFedi.setAttribute("aria-label", `Compartilhar ou demonstrar interesse em ${item.title} no Fediverso`);
    btnFedi.addEventListener("click", () => aoCompartilhar(item));
    acoes.appendChild(btnFedi);
  }

  rodape.append(linhaPreco, acoes);
  corpo.append(ulModalidades, h3, autor, desc, rodape);
  article.append(linkCapa, corpo);
  li.appendChild(article);
  return li;
}
