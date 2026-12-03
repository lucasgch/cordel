import {
  ROTULOS_CATEGORIA,
  ROTULOS_CONSERVACAO,
  ROTULOS_OFERTA,
  ROTULOS_STATUS,
  formatarLocalizacao,
} from "./schema.js";
import { escaparHtml, formatarResumoOferta, resolverUrlAbsoluta } from "./utils.js";
import { resolverUrlPerfilFediverso } from "./fediverse.js";

/**
 * Módulo isomórfico (roda no navegador na Fase 2 e no Node.js em scripts/sync-static.mjs).
 * Gera HTML estático individual com OpenGraph, Twitter Cards, JSON-LD e Microformats2
 * além do feed Atom 1.0 (feed.xml) compatível com leitores RSS e Bridgy Fed.
 */

export function gerarHtmlPaginaLivro(item, store) {
  const baseUrl = store.url || "";
  const urlPagina = resolverUrlAbsoluta(`./livros/${item.slug}.html`, baseUrl);
  const urlImagemAbs = resolverUrlAbsoluta(item.image, baseUrl);
  const urlImagemRel = `../${item.image.replace(/^\.\//, "")}`;
  const autor = item.details?.author || "";
  const resumoOferta = formatarResumoOferta(item);
  const tituloCompleto = `${item.title}${autor ? ` — ${autor}` : ""} | ${store.name}`;
  const descricaoCurta = [
    `${resumoOferta} (${ROTULOS_CONSERVACAO[item.condition] || item.condition}).`,
    item.curatorNote || item.description,
  ]
    .filter(Boolean)
    .join(" ")
    .slice(0, 220);

  const urlFedi = store.contacts?.fediverse || resolverUrlPerfilFediverso(store.fediverse);
  const local = formatarLocalizacao(store.location);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Book",
    name: item.title,
    author: autor ? { "@type": "Person", name: autor } : undefined,
    isbn: item.details?.isbn || undefined,
    publisher: item.details?.publisher || undefined,
    inLanguage: item.details?.language || "pt-BR",
    description: item.description,
    image: urlImagemAbs,
    url: urlPagina,
    offers: {
      "@type": "Offer",
      priceCurrency: item.currency || "BRL",
      price: item.price !== null ? item.price : 0,
      availability:
        item.status === "disponivel"
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
      url: urlPagina,
    },
  };

  const badgesModalidadesHtml = item.offerTypes
    .map(
      (tipo) =>
        `<li class="badge badge-${escaparHtml(tipo)}">${escaparHtml(ROTULOS_OFERTA[tipo] || tipo)}</li>`
    )
    .join("\n            ");

  const tagsUnicas = [];
  const tagsVistas = new Set();
  for (const tag of [ROTULOS_CATEGORIA[item.category] || item.category, ...item.tags]) {
    const chave = String(tag || "").trim().toLowerCase();
    if (!chave || tagsVistas.has(chave)) continue;
    tagsVistas.add(chave);
    tagsUnicas.push(tag);
  }
  const tagsHtml = tagsUnicas
    .map((tag) => `<li class="badge badge-neutro p-category">${escaparHtml(tag)}</li>`)
    .join("\n            ");

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escaparHtml(tituloCompleto)}</title>
  <meta name="description" content="${escaparHtml(descricaoCurta)}">
  <link rel="icon" type="image/svg+xml" href="../assets/favicon.svg">
  <link rel="alternate" type="application/atom+xml" title="${escaparHtml(store.name)}" href="../feed.xml">
  ${urlFedi ? `<link rel="me" href="${escaparHtml(urlFedi)}">` : ""}
  ${baseUrl ? `<link rel="canonical" href="${escaparHtml(urlPagina)}">` : ""}

  <!-- OpenGraph / Fediverso Link Card -->
  <meta property="og:type" content="book">
  <meta property="og:site_name" content="${escaparHtml(store.name)}">
  <meta property="og:title" content="${escaparHtml(`${item.title} · ${resumoOferta}`)}">
  <meta property="og:description" content="${escaparHtml(descricaoCurta)}">
  <meta property="og:image" content="${escaparHtml(urlImagemAbs)}">
  <meta property="og:image:alt" content="${escaparHtml(item.alt || item.title)}">
  ${baseUrl ? `<meta property="og:url" content="${escaparHtml(urlPagina)}">` : ""}

  <!-- Twitter / Mastodon Summary Card -->
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escaparHtml(`${item.title} · ${resumoOferta}`)}">
  <meta name="twitter:description" content="${escaparHtml(descricaoCurta)}">
  <meta name="twitter:image" content="${escaparHtml(urlImagemAbs)}">

  <script type="application/ld+json">${JSON.stringify(jsonLd).replaceAll("<", "\\u003c")}</script>

  <link rel="stylesheet" href="../css/reset.css">
  <link rel="stylesheet" href="../css/tokens.css">
  <link rel="stylesheet" href="../css/layout.css">
  <link rel="stylesheet" href="../css/vitrine.css">
  <link rel="stylesheet" href="../css/livro.css">
</head>
<body data-base-prefix="../" data-book-slug="${escaparHtml(item.slug)}">
  <header class="container site-header">
    <a href="../index.html" class="site-logo">
      <img src="../assets/favicon.svg" alt="" width="30" height="30">
      <span>
        <span id="logo-nome-loja">${escaparHtml(store.name)}</span>
        <span id="logo-subtitulo-loja" class="logo-subtitle">${escaparHtml(local ? `${store.curator} · ${local}` : store.curator)}</span>
      </span>
    </a>

    <input type="checkbox" id="menu-toggle" class="menu-toggle">
    <label for="menu-toggle" class="botao-menu">
      <span class="sr-only">Abrir ou fechar menu</span>
      <span aria-hidden="true">&#9776;</span>
    </label>

    <nav class="site-nav" aria-label="Principal">
      <ul>
        <li><a href="../index.html">Vitrine</a></li>
        <li><a href="../comunidade.html">Comunidade</a></li>
        <li><a href="../studio.html">Estúdio</a></li>
        <li><a href="../feed.xml">RSS</a></li>
        <li><button type="button" id="btn-tema" class="btn-tema" aria-label="Alternar tema">🌙</button></li>
      </ul>
    </nav>
  </header>

  <main class="container">
    <nav class="trilha-navegacao" aria-label="Navegação estrutural">
      <a href="../index.html">Vitrine</a>
      <span aria-hidden="true">/</span>
      <span id="trilha-livro-titulo">${escaparHtml(item.title)}</span>
    </nav>

    <!-- Microformats2 (h-entry) para compatibilidade com Bridgy Fed / IndieWeb -->
    <article id="ficha-livro" class="ficha-livro h-entry">
      <div class="ficha-capa-box">
        <img id="livro-capa" class="u-photo" src="${escaparHtml(urlImagemRel)}" alt="${escaparHtml(item.alt || item.title)}">
      </div>

      <div class="ficha-conteudo">
        <header class="ficha-cabecalho">
          <ul id="livro-modalidades" class="lista-badges" aria-label="Modalidades de oferta">
            ${badgesModalidadesHtml}
          </ul>
          <h1 id="livro-titulo" class="p-name">${escaparHtml(item.title)}</h1>
          <p id="livro-autor" class="ficha-autor">${escaparHtml(autor)}</p>
        </header>

        <section class="ficha-oferta-card" aria-label="Condições da oferta">
          <div class="ficha-preco-destaque">
            <span id="livro-preco" class="ficha-preco">${escaparHtml(resumoOferta)}</span>
            <span id="livro-status" class="status-pill status-${escaparHtml(item.status)}">${escaparHtml(ROTULOS_STATUS[item.status] || item.status)}</span>
          </div>

          <p id="livro-troca" class="ficha-troca-info"${item.exchangeFor ? "" : " hidden"}>
            <strong>Interesse de troca:</strong> <span id="livro-troca-texto">${escaparHtml(item.exchangeFor)}</span>
          </p>

          <div class="ficha-acoes">
            <button type="button" id="btn-interesse-fedi" class="btn btn-primario"${item.status === "indisponivel" ? " disabled" : ""}>
              Tenho interesse (Fediverso)
            </button>
            <button type="button" id="btn-compartilhar-fedi" class="btn btn-secundario">
              Compartilhar no Fediverso
            </button>
            <button type="button" id="btn-copiar-link" class="btn btn-sutil">
              Copiar link
            </button>
          </div>
        </section>

        <aside id="livro-nota-box" class="ficha-nota-curador"${item.curatorNote ? "" : " hidden"}>
          <strong>Nota da curadoria</strong>
          <p id="livro-nota">${escaparHtml(item.curatorNote)}</p>
        </aside>

        <section class="ficha-sinopse e-content">
          <h2>Sobre o exemplar</h2>
          <p id="livro-descricao">${escaparHtml(item.description)}</p>
        </section>

        <section class="ficha-detalhes">
          <h2>Detalhes</h2>
          <dl id="livro-metadados" class="lista-metadados">
            <div><dt>Conservação</dt><dd>${escaparHtml(ROTULOS_CONSERVACAO[item.condition] || item.condition)}</dd></div>
            <div><dt>Categoria</dt><dd>${escaparHtml(ROTULOS_CATEGORIA[item.category] || item.category)}</dd></div>
            ${item.details?.publisher ? `<div><dt>Editora</dt><dd>${escaparHtml(item.details.publisher)}</dd></div>` : ""}
            ${item.details?.year ? `<div><dt>Ano</dt><dd>${escaparHtml(String(item.details.year))}</dd></div>` : ""}
            ${item.details?.isbn ? `<div><dt>ISBN</dt><dd>${escaparHtml(item.details.isbn)}</dd></div>` : ""}
          </dl>
          <ul id="livro-tags" class="lista-badges" style="margin-top: 0.85rem;" aria-label="Etiquetas">
            ${tagsHtml}
          </ul>
        </section>

        <div class="ficha-curador-rodape p-author h-card">
          <span>Anunciado por <strong class="p-name">${escaparHtml(store.curator)}</strong>${local ? ` · ${escaparHtml(local)}` : ""}</span>
          ${urlFedi ? `<a class="u-url" href="${escaparHtml(urlFedi)}" target="_blank" rel="noopener noreferrer">${escaparHtml(store.fediverse || "Ver perfil no Fediverso")}</a>` : ""}
          <a class="u-url sr-only" href="${escaparHtml(urlPagina)}">Link permanente</a>
          <time class="dt-published sr-only" datetime="${escaparHtml(item.createdAt)}">${escaparHtml(item.createdAt)}</time>
        </div>
      </div>
    </article>

    <section id="secao-relacionados" class="secao-relacionados" hidden>
      <h2>Outros livros nesta estante</h2>
      <ul id="grade-relacionados" class="grade-livros"></ul>
    </section>
  </main>

  <dialog id="modal-fediverso" class="modal-cordel" aria-labelledby="modal-fedi-titulo">
    <div class="modal-header">
      <h2 id="modal-fedi-titulo">Conectar via Fediverso</h2>
      <button type="button" id="btn-fechar-modal-fedi" class="modal-fechar" aria-label="Fechar janela">&times;</button>
    </div>
    <div class="modal-body">
      <p id="modal-fedi-subtitulo" class="campo-ajuda"></p>

      <div class="campo-grupo">
        <label for="input-instancia-fedi">Sua instância no Fediverso</label>
        <input id="input-instancia-fedi" type="text" placeholder="ex.: mastodon.social, bolha.us, ursal.zone" autocomplete="off">
        <span class="campo-ajuda">Salvamos sua instância apenas neste navegador para abrir o compositor automaticamente.</span>
      </div>

      <div class="campo-grupo">
        <label for="textarea-mensagem-fedi">Mensagem pronta</label>
        <textarea id="textarea-mensagem-fedi" rows="5"></textarea>
      </div>

      <div class="modal-acoes">
        <button type="button" id="btn-abrir-instancia" class="btn btn-primario">Abrir na minha instância</button>
        <button type="button" id="btn-copiar-mensagem" class="btn btn-secundario">Copiar mensagem</button>
        <a id="link-perfil-curador" class="btn btn-sutil" href="#" target="_blank" rel="noopener noreferrer" hidden>Abrir perfil do curador</a>
        <a id="link-email-curador" class="btn btn-sutil" href="#" hidden>Enviar e-mail</a>
      </div>
    </div>
  </dialog>

  <footer class="container site-footer">
    <div class="footer-grid">
      <div class="footer-brand">
        <strong id="rodape-nome-loja">${escaparHtml(store.name)}</strong>
        <p id="rodape-tagline">${escaparHtml(store.tagline)}</p>
      </div>
      <ul class="footer-links">
        <li><a href="../index.html">Vitrine</a></li>
        <li><a href="../comunidade.html">Comunidade</a></li>
        <li><a href="../studio.html">Estúdio</a></li>
        <li><a href="../data/catalog.json">catalog.json</a></li>
        <li><a href="../feed.xml">Feed Atom</a></li>
        <li><a id="rodape-link-fediverso" href="${escaparHtml(urlFedi || "#")}" target="_blank" rel="noopener noreferrer"${urlFedi ? "" : " hidden"}>${escaparHtml(store.fediverse || "Fediverso")}</a></li>
      </ul>
    </div>
    <div class="footer-meta">
      <span>Publicado com autonomia via <strong>Cordel</strong> (zero servidor central).</span>
      <span>Compatível com leitores RSS e Bridgy Fed.</span>
    </div>
  </footer>

  <script type="module" src="../js/pages/livro.js"></script>
</body>
</html>
`;
}

export function gerarFeedAtom(catalogo) {
  const { store, items } = catalogo;
  const baseUrl = store.url || "https://example.org";
  const atualizadoEm =
    items.reduce((maior, item) => (item.createdAt > maior ? item.createdAt : maior), "") ||
    new Date().toISOString();

  const entries = items
    .map((item) => {
      const urlItem = resolverUrlAbsoluta(`./livros/${item.slug}.html`, baseUrl);
      const urlImg = resolverUrlAbsoluta(item.image, baseUrl);
      const oferta = formatarResumoOferta(item);
      const autor = item.details?.author ? ` — ${item.details.author}` : "";
      const resumo = `${oferta} (${ROTULOS_CONSERVACAO[item.condition] || item.condition}). ${item.curatorNote || item.description}`;
      const categoriasXml = [item.category, ...item.offerTypes, ...item.tags]
        .filter(Boolean)
        .map((cat) => `    <category term="${escaparHtml(cat)}" />`)
        .join("\n");

      const conteudoHtml = [
        `<p><img src="${escaparHtml(urlImg)}" alt="${escaparHtml(item.alt || item.title)}" /></p>`,
        `<p><strong>${escaparHtml(item.title)}${escaparHtml(autor)}</strong> — ${escaparHtml(oferta)}</p>`,
        item.curatorNote ? `<p><em>Nota:</em> ${escaparHtml(item.curatorNote)}</p>` : "",
        item.description ? `<p>${escaparHtml(item.description)}</p>` : "",
        `<p><a href="${escaparHtml(urlItem)}">Ver exemplar na estante</a></p>`,
      ]
        .filter(Boolean)
        .join("");

      return `  <entry>
    <id>${escaparHtml(urlItem)}</id>
    <title>${escaparHtml(`${item.title}${autor} (${oferta})`)}</title>
    <link href="${escaparHtml(urlItem)}" rel="alternate" type="text/html" />
    <updated>${escaparHtml(item.createdAt)}</updated>
    <summary>${escaparHtml(resumo)}</summary>
    <content type="html">${escaparHtml(conteudoHtml)}</content>
${categoriasXml}
  </entry>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <id>${escaparHtml(`${baseUrl}/`)}</id>
  <title>${escaparHtml(store.name)}</title>
  <subtitle>${escaparHtml(store.tagline)}</subtitle>
  <link href="${escaparHtml(`${baseUrl}/feed.xml`)}" rel="self" type="application/atom+xml" />
  <link href="${escaparHtml(`${baseUrl}/`)}" rel="alternate" type="text/html" />
  <updated>${escaparHtml(atualizadoEm)}</updated>
  <author>
    <name>${escaparHtml(store.curator)}</name>
    <uri>${escaparHtml(store.contacts?.fediverse || resolverUrlPerfilFediverso(store.fediverse) || baseUrl)}</uri>
  </author>
  <generator>Cordel Static Generator v1.0</generator>
${entries}
</feed>
`;
}
