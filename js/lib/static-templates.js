import { resolverUrlPerfilFediverso } from "./fediverse.js";
import {
  obterRotuloCategoria,
  obterRotuloConservacao,
  obterRotuloOferta,
  obterRotuloStatus,
  t,
} from "./i18n.js";
import {
  ROTULOS_OFERTA,
  ROTULOS_STATUS,
  deduplicarSlugsItens,
  ehAmbienteLocal,
  formatarLocalizacao,
  gerarSlug,
  sanitizarCaminhoRelativoSeguro,
  sanitizarUrlExterna,
} from "./schema.js";
import {
  escaparHtml,
  escaparXml,
  formatarResumoOferta,
  resolverUrlAbsoluta,
} from "./utils.js";

/**
 * Módulo isomórfico (roda no navegador e no Node.js em scripts/sync-static.mjs).
 * Gera HTML estático individual com OpenGraph, Twitter Cards, JSON-LD, Microformats2
 * e suporte bilíngue (pt-BR / en) + feed Atom 1.0 (feed.xml).
 */

const CSP_PAGINA_LIVRO =
  "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' https: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'";

export function gerarHtmlPaginaLivro(item, store) {
  const lang = store.language === "en" ? "en" : "pt-BR";
  const slugSeguro = gerarSlug(item.slug || item.title);
  const permitirHttpLocal = ehAmbienteLocal();
  const baseUrl = sanitizarUrlExterna(store.url, { permitirHttpLocal }).replace(/\/+$/, "");
  const imagemSegura =
    sanitizarCaminhoRelativoSeguro(item.image, ["capas/", "assets/"]) ||
    sanitizarUrlExterna(item.image, { permitirHttpLocal }) ||
    "./assets/hero.jpg";
  const urlPagina = resolverUrlAbsoluta(`./livros/${slugSeguro}.html`, baseUrl);
  const urlImagemAbs = resolverUrlAbsoluta(imagemSegura, baseUrl);
  const urlImagemRel = /^https?:\/\//i.test(imagemSegura)
    ? imagemSegura
    : `../${imagemSegura.replace(/^\.\//, "")}`;
  const autor = item.details?.author || "";
  const statusSeguro = Object.hasOwn(ROTULOS_STATUS, item.status) ? item.status : "disponivel";
  const offerTypesSeguros = [
    ...new Set(
      (Array.isArray(item.offerTypes) ? item.offerTypes : []).filter((tipo) =>
        Object.hasOwn(ROTULOS_OFERTA, tipo)
      )
    ),
  ];
  const itemSeguro = {
    ...item,
    status: statusSeguro,
    offerTypes: offerTypesSeguros.length > 0 ? offerTypesSeguros : ["venda"],
  };
  const resumoOferta = formatarResumoOferta(itemSeguro, lang);
  const tituloCompleto = `${item.title}${autor ? ` — ${autor}` : ""} | ${store.name}`;
  const descricaoCurta = [
    `${resumoOferta} (${obterRotuloConservacao(item.condition || "bom", lang)}).`,
    item.curatorNote || item.description,
  ]
    .filter(Boolean)
    .join(" ")
    .slice(0, 220);

  const urlFedi = sanitizarUrlExterna(
    store.contacts?.fediverse || resolverUrlPerfilFediverso(store.fediverse)
  );
  const local = formatarLocalizacao(store.location);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Book",
    name: item.title,
    author: autor ? { "@type": "Person", name: autor } : undefined,
    isbn: item.details?.isbn || undefined,
    publisher: item.details?.publisher || undefined,
    inLanguage: item.details?.language || lang,
    description: item.description,
    image: urlImagemAbs,
    url: urlPagina,
    offers: {
      "@type": "Offer",
      priceCurrency: item.currency || store.currency || "BRL",
      price: item.price !== null ? item.price : 0,
      availability:
        statusSeguro === "disponivel"
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
      url: urlPagina,
    },
  };

  const badgesModalidadesHtml = itemSeguro.offerTypes
    .map(
      (tipo) =>
        `<li class="badge badge-${escaparHtml(tipo)}">${escaparHtml(obterRotuloOferta(tipo, lang))}</li>`
    )
    .join("\n            ");

  const tagsUnicas = [];
  const tagsVistas = new Set();
  const tagsLista = Array.isArray(item.tags) ? item.tags : [];
  for (const tag of [obterRotuloCategoria(item.category, lang), ...tagsLista]) {
    const chave = String(tag || "").trim().toLowerCase();
    if (!chave || tagsVistas.has(chave)) continue;
    tagsVistas.add(chave);
    tagsUnicas.push(tag);
  }
  const tagsHtml = tagsUnicas
    .map((tag) => `<li class="badge badge-neutro p-category">${escaparHtml(tag)}</li>`)
    .join("\n            ");

  return `<!DOCTYPE html>
<html lang="${escaparHtml(lang)}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="${CSP_PAGINA_LIVRO}">
  <meta name="referrer" content="strict-origin-when-cross-origin">
  <title>${escaparHtml(tituloCompleto)}</title>
  <meta name="description" content="${escaparHtml(descricaoCurta)}">
  <link rel="icon" type="image/svg+xml" href="../assets/favicon.svg">
  <link rel="alternate" type="application/atom+xml" title="${escaparHtml(store.name)}" href="../feed.xml">
  ${urlFedi ? `<link rel="me" href="${escaparHtml(urlFedi)}">` : ""}
  ${baseUrl ? `<link rel="canonical" href="${escaparHtml(urlPagina)}">` : ""}

  <!-- OpenGraph / Fediverse Link Card -->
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

  <script type="application/ld+json">${JSON.stringify(jsonLd)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("&", "\\u0026")
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029")}</script>

  <link rel="stylesheet" href="../css/reset.css">
  <link rel="stylesheet" href="../css/tokens.css">
  <link rel="stylesheet" href="../css/layout.css">
  <link rel="stylesheet" href="../css/vitrine.css">
  <link rel="stylesheet" href="../css/livro.css">
</head>
<body data-base-prefix="../" data-book-slug="${escaparHtml(slugSeguro)}">
  <a href="#conteudo-principal" class="skip-link" data-i18n="nav.pularConteudo">${escaparHtml(t("nav.pularConteudo", {}, lang))}</a>

  <header class="container site-header">
    <a href="../index.html" class="site-logo">
      <img src="../assets/favicon.svg" alt="" width="30" height="30">
      <span>
        <span id="logo-nome-loja">${escaparHtml(store.name)}</span>
        <span id="logo-subtitulo-loja" class="logo-subtitle">${escaparHtml(local ? `${store.curator} · ${local}` : store.curator)}</span>
      </span>
    </a>

    <button
      type="button"
      id="btn-menu-mobile"
      class="botao-menu"
      aria-expanded="false"
      aria-controls="nav-principal"
      data-i18n-aria="nav.menuAbrirAria"
      aria-label="${escaparHtml(t("nav.menuAbrirAria", {}, lang))}"
    >
      <span aria-hidden="true">&#9776;</span>
    </button>

    <nav id="nav-principal" class="site-nav" data-i18n-aria="nav.principalAria" aria-label="${escaparHtml(t("nav.principalAria", {}, lang))}">
      <ul>
        <li><a href="../index.html" data-i18n="nav.vitrine">${escaparHtml(t("nav.vitrine", {}, lang))}</a></li>
        <li><a href="../comunidade.html" data-i18n="nav.comunidade">${escaparHtml(t("nav.comunidade", {}, lang))}</a></li>
        <li${store.showStudioNav === false ? " hidden" : ""}><a href="../studio.html" data-i18n="nav.studio">${escaparHtml(t("nav.studio", {}, lang))}</a></li>
        <li><a href="../feed.xml" data-i18n="nav.rss">RSS</a></li>
        <li><button type="button" id="btn-idioma" class="btn-idioma" aria-label="${escaparHtml(t("nav.idiomaAria", {}, lang))}">${escaparHtml(t("nav.idiomaLabel", {}, lang))}</button></li>
        <li><button type="button" id="btn-tema" class="btn-tema" aria-label="${escaparHtml(t("nav.temaEscuro", {}, lang))}">🌙</button></li>
      </ul>
    </nav>
  </header>

  <main id="conteudo-principal" class="container" tabindex="-1">
    <nav class="trilha-navegacao" data-i18n-aria="livro.trilhaAria" aria-label="${escaparHtml(t("livro.trilhaAria", {}, lang))}">
      <a href="../index.html" data-i18n="nav.vitrine">${escaparHtml(t("nav.vitrine", {}, lang))}</a>
      <span aria-hidden="true">/</span>
      <span id="trilha-livro-titulo">${escaparHtml(item.title)}</span>
    </nav>

    <!-- Microformats2 (h-entry) for Bridgy Fed / IndieWeb -->
    <article id="ficha-livro" class="ficha-livro h-entry">
      <div class="ficha-capa-box">
        <img id="livro-capa" class="u-photo" src="${escaparHtml(urlImagemRel)}" alt="${escaparHtml(item.alt || item.title)}" decoding="async">
      </div>

      <div class="ficha-conteudo">
        <header class="ficha-cabecalho">
          <ul id="livro-modalidades" class="lista-badges" data-i18n-aria="livro.modalidadesAria" aria-label="${escaparHtml(t("livro.modalidadesAria", {}, lang))}">
            ${badgesModalidadesHtml}
          </ul>
          <h1 id="livro-titulo" class="p-name">${escaparHtml(item.title)}</h1>
          <p id="livro-autor" class="ficha-autor">${escaparHtml(autor)}</p>
        </header>

        <section class="ficha-oferta-card" data-i18n-aria="livro.ofertaAria" aria-label="${escaparHtml(t("livro.ofertaAria", {}, lang))}">
          <div class="ficha-preco-destaque">
            <span id="livro-preco" class="ficha-preco">${escaparHtml(resumoOferta)}</span>
            <span id="livro-status" class="status-pill status-${escaparHtml(statusSeguro)}">${escaparHtml(obterRotuloStatus(statusSeguro, lang))}</span>
          </div>

          <p id="livro-troca" class="ficha-troca-info"${item.exchangeFor ? "" : " hidden"}>
            <strong data-i18n="livro.interesseTroca">${escaparHtml(t("livro.interesseTroca", {}, lang))}</strong> <span id="livro-troca-texto">${escaparHtml(item.exchangeFor)}</span>
          </p>

          <div class="ficha-acoes">
            <button type="button" id="btn-interesse-fedi" class="btn btn-primario" data-i18n="livro.interesseBtn"${statusSeguro === "indisponivel" ? " disabled" : ""}>
              ${escaparHtml(t("livro.interesseBtn", {}, lang))}
            </button>
            <button type="button" id="btn-compartilhar-fedi" class="btn btn-secundario" data-i18n="livro.compartilharBtn">
              ${escaparHtml(t("livro.compartilharBtn", {}, lang))}
            </button>
            <button type="button" id="btn-gerar-arte-livro" class="btn btn-secundario" data-i18n="artePublica.btnGerar">
              ${escaparHtml(t("artePublica.btnGerar", {}, lang))}
            </button>
            <button type="button" id="btn-copiar-link" class="btn btn-sutil" data-i18n="livro.copiarLinkBtn">
              ${escaparHtml(t("livro.copiarLinkBtn", {}, lang))}
            </button>
          </div>
        </section>

        <aside id="livro-nota-box" class="ficha-nota-curador"${item.curatorNote ? "" : " hidden"}>
          <strong data-i18n="livro.notaCuradoria">${escaparHtml(t("livro.notaCuradoria", {}, lang))}</strong>
          <p id="livro-nota">${escaparHtml(item.curatorNote)}</p>
        </aside>

        <section class="ficha-sinopse e-content">
          <h2 data-i18n="livro.sobreExemplar">${escaparHtml(t("livro.sobreExemplar", {}, lang))}</h2>
          <p id="livro-descricao">${escaparHtml(item.description)}</p>
        </section>

        <section class="ficha-detalhes">
          <h2 data-i18n="livro.detalhes">${escaparHtml(t("livro.detalhes", {}, lang))}</h2>
          <dl id="livro-metadados" class="lista-metadados">
            <div><dt>${escaparHtml(t("livro.conservacao", {}, lang))}</dt><dd>${escaparHtml(obterRotuloConservacao(item.condition, lang))}</dd></div>
            <div><dt>${escaparHtml(t("livro.categoria", {}, lang))}</dt><dd>${escaparHtml(obterRotuloCategoria(item.category, lang))}</dd></div>
            ${item.details?.publisher ? `<div><dt>${escaparHtml(t("livro.editora", {}, lang))}</dt><dd>${escaparHtml(item.details.publisher)}</dd></div>` : ""}
            ${item.details?.year ? `<div><dt>${escaparHtml(t("livro.ano", {}, lang))}</dt><dd>${escaparHtml(String(item.details.year))}</dd></div>` : ""}
            ${item.details?.isbn ? `<div><dt>ISBN</dt><dd>${escaparHtml(item.details.isbn)}</dd></div>` : ""}
          </dl>
          <ul id="livro-tags" class="lista-badges ficha-tags" data-i18n-aria="livro.tagsAria" aria-label="${escaparHtml(t("livro.tagsAria", {}, lang))}">
            ${tagsHtml}
          </ul>
        </section>

        <div class="ficha-curador-rodape p-author h-card">
          <span><span data-i18n="livro.anunciadoPor">${escaparHtml(t("livro.anunciadoPor", {}, lang))}</span> <strong class="p-name">${escaparHtml(store.curator)}</strong>${local ? ` · ${escaparHtml(local)}` : ""}</span>
          ${urlFedi ? `<a class="u-url" href="${escaparHtml(urlFedi)}" target="_blank" rel="noopener noreferrer">${escaparHtml(store.fediverse || t("livro.verPerfilFedi", {}, lang))}</a>` : ""}
          <a class="u-url sr-only" href="${escaparHtml(urlPagina)}">Permalink</a>
          <time class="dt-published sr-only" datetime="${escaparHtml(item.createdAt)}">${escaparHtml(item.createdAt)}</time>
        </div>
      </div>
    </article>

    <section id="secao-relacionados" class="secao-relacionados" hidden>
      <h2 data-i18n="livro.outrosLivros">${escaparHtml(t("livro.outrosLivros", {}, lang))}</h2>
      <ul id="grade-relacionados" class="grade-livros"></ul>
    </section>
  </main>

  <dialog id="modal-fediverso" class="modal-cordel" aria-labelledby="modal-fedi-titulo">
    <div class="modal-header">
      <h2 id="modal-fedi-titulo" data-i18n="livro.modalInteresseTitulo">${escaparHtml(t("livro.modalInteresseTitulo", {}, lang))}</h2>
      <button type="button" id="btn-fechar-modal-fedi" class="modal-fechar" data-i18n-aria="comum.fechar" aria-label="${escaparHtml(t("comum.fechar", {}, lang))}">&times;</button>
    </div>
    <div class="modal-body">
      <p id="modal-fedi-subtitulo" class="campo-ajuda"></p>

      <div class="campo-grupo">
        <label for="input-instancia-fedi" data-i18n="modalShare.instanciaLabel">${escaparHtml(t("modalShare.instanciaLabel", {}, lang))}</label>
        <input id="input-instancia-fedi" type="text" data-i18n-placeholder="modalShare.instanciaPlaceholder" placeholder="${escaparHtml(t("modalShare.instanciaPlaceholder", {}, lang))}" autocomplete="off">
        <span class="campo-ajuda" data-i18n="modalShare.instanciaAjuda">${escaparHtml(t("modalShare.instanciaAjuda", {}, lang))}</span>
      </div>

      <div class="campo-grupo">
        <label for="textarea-mensagem-fedi" data-i18n="livro.mensagemPronta">${escaparHtml(t("livro.mensagemPronta", {}, lang))}</label>
        <textarea id="textarea-mensagem-fedi" rows="5"></textarea>
      </div>

      <div class="modal-acoes">
        <button type="button" id="btn-abrir-instancia" class="btn btn-primario" data-i18n="modalShare.abrirInstancia">${escaparHtml(t("modalShare.abrirInstancia", {}, lang))}</button>
        <button type="button" id="btn-copiar-mensagem" class="btn btn-secundario" data-i18n="livro.copiarMensagem">${escaparHtml(t("livro.copiarMensagem", {}, lang))}</button>
        <a id="link-perfil-curador" class="btn btn-sutil" href="#" target="_blank" rel="noopener noreferrer" data-i18n="livro.abrirPerfilCurador" hidden>${escaparHtml(t("livro.abrirPerfilCurador", {}, lang))}</a>
        <a id="link-email-curador" class="btn btn-sutil" href="#" data-i18n="livro.enviarEmail" hidden>${escaparHtml(t("livro.enviarEmail", {}, lang))}</a>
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
        <li><a href="../index.html" data-i18n="nav.vitrine">${escaparHtml(t("nav.vitrine", {}, lang))}</a></li>
        <li><a href="../comunidade.html" data-i18n="nav.comunidade">${escaparHtml(t("nav.comunidade", {}, lang))}</a></li>
        <li${store.showStudioNav === false ? " hidden" : ""}><a href="../studio.html" data-i18n="nav.studio">${escaparHtml(t("nav.studio", {}, lang))}</a></li>
        <li><a href="../data/catalog.json" data-i18n="footer.dadosAbertos" data-i18n-title="footer.dadosAbertosTitle" title="${escaparHtml(t("footer.dadosAbertosTitle", {}, lang))}">${escaparHtml(t("footer.dadosAbertos", {}, lang))}</a></li>
        <li><a href="../feed.xml">Feed Atom</a></li>
        <li><a id="rodape-link-fediverso" href="${escaparHtml(urlFedi || "#")}" target="_blank" rel="noopener noreferrer"${urlFedi ? "" : " hidden"}>${escaparHtml(store.fediverse || "Fediverse")}</a></li>
      </ul>
    </div>
    <div class="footer-meta">
      <span data-i18n="footer.autonomia">${escaparHtml(t("footer.autonomia", {}, lang))}</span>
      <span data-i18n="footer.schema">${escaparHtml(t("footer.schema", {}, lang))}</span>
    </div>
  </footer>

  <script type="module" src="../js/pages/livro.js"></script>
</body>
</html>
`;
}

function normalizarTimestampAtom(valor) {
  const bruto = String(valor ?? "").trim();
  const ms = Date.parse(bruto);
  if (!bruto || Number.isNaN(ms)) {
    return new Date().toISOString();
  }
  return bruto;
}

export function gerarFeedAtom(catalogo) {
  const store = catalogo?.store && typeof catalogo.store === "object" ? catalogo.store : {};
  const itemsBrutos = Array.isArray(catalogo?.items)
    ? catalogo.items.filter((item) => item && typeof item === "object")
    : [];
  const items = deduplicarSlugsItens(itemsBrutos);
  const lang = store.language === "en" ? "en" : "pt-BR";
  const permitirHttpLocal = ehAmbienteLocal();
  const baseUrl =
    sanitizarUrlExterna(store.url, { permitirHttpLocal }).replace(/\/+$/, "") ||
    "https://example.org";
  const authorUri =
    sanitizarUrlExterna(
      store.contacts?.fediverse || resolverUrlPerfilFediverso(store.fediverse)
    ) || baseUrl;

  let maiorMs = -Infinity;
  let atualizadoEm = "";
  for (const item of items) {
    const ts = normalizarTimestampAtom(item.createdAt);
    const ms = Date.parse(ts);
    if (ms > maiorMs) {
      maiorMs = ms;
      atualizadoEm = ts;
    }
  }
  if (!atualizadoEm) {
    atualizadoEm = new Date().toISOString();
  }

  const entries = items
    .map((item) => {
      const tituloItem = String(item.title ?? "").trim();
      const slugSeguro = gerarSlug(item.slug || tituloItem);
      const imagemSegura =
        sanitizarCaminhoRelativoSeguro(item.image, ["capas/", "assets/"]) ||
        sanitizarUrlExterna(item.image, { permitirHttpLocal }) ||
        "./assets/hero.jpg";
      const urlItem = resolverUrlAbsoluta(`./livros/${slugSeguro}.html`, baseUrl);
      const urlImg = resolverUrlAbsoluta(imagemSegura, baseUrl);
      const offerTypesSeguros = [
        ...new Set(
          (Array.isArray(item.offerTypes) ? item.offerTypes : []).filter((tipo) =>
            Object.hasOwn(ROTULOS_OFERTA, tipo)
          )
        ),
      ];
      const tagsSeguras = Array.isArray(item.tags)
        ? [...new Set(item.tags.map((tag) => String(tag ?? "").trim()).filter(Boolean))]
        : [];
      const itemSeguro = {
        ...item,
        offerTypes: offerTypesSeguros,
        tags: tagsSeguras,
      };
      const oferta = formatarResumoOferta(itemSeguro, lang);
      const autor = item.details?.author ? ` — ${item.details.author}` : "";
      const notaOuDesc = String(item.curatorNote || item.description || "");
      const conservacao = obterRotuloConservacao(item.condition || "bom", lang) || "";
      const resumo = `${oferta}${conservacao ? ` (${conservacao})` : ""}. ${notaOuDesc}`;
      const categoriasXml = [item.category, ...offerTypesSeguros, ...tagsSeguras]
        .filter(Boolean)
        .map((cat) => `    <category term="${escaparXml(cat)}" />`)
        .join("\n");

      const conteudoHtml = [
        `<p><img src="${escaparXml(urlImg)}" alt="${escaparXml(item.alt || tituloItem)}" /></p>`,
        `<p><strong>${escaparXml(tituloItem)}${escaparXml(autor)}</strong> — ${escaparXml(oferta)}</p>`,
        item.curatorNote ? `<p><em>${escaparXml(t("livro.notaCuradoria", {}, lang))}:</em> ${escaparXml(item.curatorNote)}</p>` : "",
        item.description ? `<p>${escaparXml(item.description)}</p>` : "",
        `<p><a href="${escaparXml(urlItem)}">${escaparXml(t("card.verExemplar", {}, lang))}</a></p>`,
      ]
        .filter(Boolean)
        .join("");

      const updatedItem = normalizarTimestampAtom(item.createdAt);
      const blocoCategorias = categoriasXml ? `\n${categoriasXml}` : "";

      return `  <entry>
    <id>${escaparXml(urlItem)}</id>
    <title>${escaparXml(`${tituloItem}${autor} (${oferta})`)}</title>
    <link href="${escaparXml(urlItem)}" rel="alternate" type="text/html" />
    <updated>${escaparXml(updatedItem)}</updated>
    <summary>${escaparXml(resumo)}</summary>
    <content type="html">${escaparXml(conteudoHtml)}</content>${blocoCategorias}
  </entry>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="${escaparXml(lang)}">
  <id>${escaparXml(`${baseUrl}/`)}</id>
  <title>${escaparXml(store.name || "")}</title>
  <subtitle>${escaparXml(store.tagline || "")}</subtitle>
  <link href="${escaparXml(`${baseUrl}/feed.xml`)}" rel="self" type="application/atom+xml" />
  <link href="${escaparXml(`${baseUrl}/`)}" rel="alternate" type="text/html" />
  <updated>${escaparXml(atualizadoEm)}</updated>
  <author>
    <name>${escaparXml(store.curator || "")}</name>
    <uri>${escaparXml(authorUri)}</uri>
  </author>
  <generator>Cordel Static Generator v1.0</generator>
${entries}
</feed>
`;
}

export const MARCADOR_META_LOJA_INICIO = "<!-- cordel:store-meta:start -->";
export const MARCADOR_META_LOJA_FIM = "<!-- cordel:store-meta:end -->";

function normalizarUrlBaseLoja(urlBruta, { permitirHttpLocal = false } = {}) {
  const segura = sanitizarUrlExterna(urlBruta, { permitirHttpLocal });
  if (!segura) return "";
  const url = new URL(segura);
  url.search = "";
  url.hash = "";
  return url.href.replace(/\/+$/, "");
}

/**
 * Gera o bloco delimitado de metadados estáticos da loja (<link rel="me">,
 * <link rel="canonical">, OpenGraph e Twitter Cards) para injeção no index.html.
 * Exige HTTPS por padrão (`permitirHttpLocal = false`) para não vazar http://localhost
 * em builds de publicação (GitHub Pages / --sync-root-meta).
 */
export function gerarBlocoMetaLoja(
  store,
  { permitirHttpLocal = false, indentacao = "  ", eol = "\n" } = {}
) {
  const loja = store && typeof store === "object" ? store : {};
  const nome = String(loja.name ?? "").trim() || "Cordel — Estante Comunitária";
  const descricao =
    String(loja.tagline ?? "").trim() ||
    "Livros cuidados e abertos à venda acessível, troca e circulação no Fediverso.";
  const baseUrl = normalizarUrlBaseLoja(loja.url, { permitirHttpLocal });
  const urlCanonico = baseUrl ? `${baseUrl}/` : "";
  const urlImagem = resolverUrlAbsoluta("./assets/hero.jpg", baseUrl);
  const urlFedi =
    sanitizarUrlExterna(loja.contacts?.fediverse) ||
    sanitizarUrlExterna(resolverUrlPerfilFediverso(loja.fediverse));

  const linhas = [MARCADOR_META_LOJA_INICIO];
  if (urlFedi) {
    linhas.push(`${indentacao}<link rel="me" href="${escaparHtml(urlFedi)}">`);
  }
  if (urlCanonico) {
    linhas.push(`${indentacao}<link rel="canonical" href="${escaparHtml(urlCanonico)}">`);
  }
  linhas.push(
    `${indentacao}<meta property="og:type" content="website">`,
    `${indentacao}<meta property="og:site_name" content="${escaparHtml(nome)}">`,
    `${indentacao}<meta property="og:title" content="${escaparHtml(nome)}">`,
    `${indentacao}<meta property="og:description" content="${escaparHtml(descricao)}">`,
    `${indentacao}<meta property="og:image" content="${escaparHtml(urlImagem)}">`
  );
  if (urlCanonico) {
    linhas.push(`${indentacao}<meta property="og:url" content="${escaparHtml(urlCanonico)}">`);
  }
  linhas.push(
    `${indentacao}<meta name="twitter:card" content="summary_large_image">`,
    `${indentacao}<meta name="twitter:title" content="${escaparHtml(nome)}">`,
    `${indentacao}<meta name="twitter:description" content="${escaparHtml(descricao)}">`,
    `${indentacao}<meta name="twitter:image" content="${escaparHtml(urlImagem)}">`,
    `${indentacao}${MARCADOR_META_LOJA_FIM}`
  );
  return linhas.join(eol);
}

/**
 * Substitui de forma linear e idempotente (via indexOf + slice, imune a padrões $&/$1)
 * o bloco delimitado entre <!-- cordel:store-meta:start --> e <!-- cordel:store-meta:end -->,
 * preservando a indentação e o estilo de quebra de linha (LF ou CRLF).
 */
export function injetarMetaLojaNoIndexHtml(html, store, opcoes = {}) {
  if (typeof html !== "string") {
    throw new TypeError("HTML de entrada deve ser uma string.");
  }

  const idxInicio = html.indexOf(MARCADOR_META_LOJA_INICIO);
  if (idxInicio === -1) {
    throw new Error(`Marcador inicial ausente no index.html: ${MARCADOR_META_LOJA_INICIO}`);
  }
  if (
    html.indexOf(MARCADOR_META_LOJA_INICIO, idxInicio + MARCADOR_META_LOJA_INICIO.length) !== -1
  ) {
    throw new Error(`Marcador inicial duplicado no index.html: ${MARCADOR_META_LOJA_INICIO}`);
  }

  const idxFim = html.indexOf(MARCADOR_META_LOJA_FIM);
  if (idxFim === -1) {
    throw new Error(`Marcador final ausente no index.html: ${MARCADOR_META_LOJA_FIM}`);
  }
  if (html.indexOf(MARCADOR_META_LOJA_FIM, idxFim + MARCADOR_META_LOJA_FIM.length) !== -1) {
    throw new Error(`Marcador final duplicado no index.html: ${MARCADOR_META_LOJA_FIM}`);
  }
  if (idxFim < idxInicio) {
    throw new Error("Marcadores de metadados da loja estão fora de ordem no index.html.");
  }

  const inicioLinha = html.lastIndexOf("\n", idxInicio) + 1;
  const prefixoLinha = html.slice(inicioLinha, idxInicio);
  const indentacaoDetectada = /^[ \t]*$/.test(prefixoLinha) ? prefixoLinha : "  ";
  const eolDetectado = html.includes("\r\n") ? "\r\n" : "\n";

  const bloco = gerarBlocoMetaLoja(store, {
    ...opcoes,
    indentacao: opcoes.indentacao ?? indentacaoDetectada,
    eol: opcoes.eol ?? eolDetectado,
  });

  return (
    html.slice(0, idxInicio) +
    bloco +
    html.slice(idxFim + MARCADOR_META_LOJA_FIM.length)
  );
}
