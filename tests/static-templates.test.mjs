import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { normalizarCatalogo } from "../js/lib/schema.js";
import {
  MARCADOR_META_LOJA_FIM,
  MARCADOR_META_LOJA_INICIO,
  gerarBlocoMetaLoja,
  gerarFeedAtom,
  gerarHtmlPaginaLivro,
  injetarMetaLojaNoIndexHtml,
} from "../js/lib/static-templates.js";

function criarCatalogoMalicioso(language = "pt-BR") {
  return normalizarCatalogo({
    store: {
      name: 'Sebo <script>alert("x")</script> & Cia',
      tagline: 'Livros "livres" & <abertos>',
      curator: "Ana <img src=x onerror=alert(1)>",
      location: { city: "Florianópolis", region: "SC", country: "BR" },
      fediverse: "@ana@bolha.us",
      url: "https://sebo.example.org/cordel",
      contacts: { fediverse: "https://bolha.us/@ana" },
      language,
      currency: "BRL",
    },
    items: [
      {
        id: "item-001",
        slug: "../livro-perigoso",
        title: 'Dom </script><script>alert(1)</script> "Quixote" & Cia',
        category: "literatura",
        tags: ['<tag>"teste"', "Clássicos & Poesia"],
        condition: "seminovo",
        offerTypes: ["venda", "troca"],
        price: 45,
        currency: "BRL",
        exchangeFor: "Livros de <ficção> & poesia",
        status: "disponivel",
        image: "./capas/produto-01.jpg",
        alt: 'Capa "especial" <1>',
        description: "Descrição com <script>alert(1)</script>, \u2028 e \u2029.",
        curatorNote: 'Nota com "aspas" & <tags>',
        createdAt: "2026-06-01T12:00:00.000Z",
        details: {
          author: "Miguel de <Cervantes>",
          publisher: "Editora & Filhos",
          year: 2020,
          isbn: "9788535902778",
          language,
        },
      },
    ],
  });
}

describe("static-templates.js — gerarHtmlPaginaLivro (escape HTML, JSON-LD e acessibilidade)", () => {
  it("escapa HTML perigoso e gera JSON-LD válido sem quebra de </script>", () => {
    const catalogo = criarCatalogoMalicioso("pt-BR");
    const html = gerarHtmlPaginaLivro(catalogo.items[0], catalogo.store);

    assert.ok(html.startsWith("<!DOCTYPE html>\n<html lang=\"pt-BR\">"));
    assert.ok(!html.includes("<script>alert("), "Não pode haver <script> não escapado no HTML");
    assert.ok(!html.includes("<img src=x onerror="), "Não pode haver handler inline injetado");
    assert.ok(html.includes("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;"));
    assert.ok(html.includes('href="#conteudo-principal" class="skip-link"'));
    assert.ok(html.includes('id="modal-fediverso"'));
    assert.ok(html.includes('class="ficha-livro h-entry"'));

    const matchLd = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    assert.ok(matchLd, "Deve incluir bloco JSON-LD");
    assert.ok(!matchLd[1].includes("</script>"), "JSON-LD deve escapar < e > para impedir fechamento de tag");
    assert.ok(!matchLd[1].includes("\u2028") && !matchLd[1].includes("\u2029"), "Deve escapar separadores Unicode");

    const jsonLd = JSON.parse(matchLd[1]);
    assert.equal(jsonLd["@context"], "https://schema.org");
    assert.equal(jsonLd["@type"], "Book");
    assert.equal(jsonLd.name, catalogo.items[0].title);
    assert.equal(jsonLd.author.name, "Miguel de <Cervantes>");
    assert.equal(jsonLd.offers.price, 45);
    assert.equal(jsonLd.offers.priceCurrency, "BRL");
    assert.equal(jsonLd.offers.availability, "https://schema.org/InStock");
    assert.equal(jsonLd.url, "https://sebo.example.org/cordel/livros/livro-perigoso.html");
    assert.equal(jsonLd.image, "https://sebo.example.org/cordel/capas/produto-01.jpg");
  });

  it("aplica fallback seguro para imagem/URL inválidas e respeita idioma en", () => {
    const catalogo = criarCatalogoMalicioso("en");
    const itemInseguro = {
      ...catalogo.items[0],
      image: "javascript:alert(1)",
      status: "indisponivel",
    };
    const storeInsegura = {
      ...catalogo.store,
      url: "javascript:alert(1)",
      contacts: { fediverse: "javascript:alert(1)" },
      fediverse: "invalido",
    };

    const html = gerarHtmlPaginaLivro(itemInseguro, storeInsegura);
    assert.ok(html.includes('<html lang="en">'));
    assert.ok(!html.includes("javascript:"), "Nenhum atributo pode conter javascript:");
    assert.ok(html.includes('src="../assets/hero.jpg"'));
    assert.ok(html.includes('id="btn-interesse-fedi" class="btn btn-primario" data-i18n="livro.interesseBtn" disabled'));
  });
});

describe("static-templates.js — gerarFeedAtom (XML válido e escape seguro)", () => {
  it("gera feed Atom 1.0 bem-formado com escape XML completo", () => {
    const catalogo = criarCatalogoMalicioso("pt-BR");
    const xml = gerarFeedAtom(catalogo);

    assert.ok(xml.startsWith('<?xml version="1.0" encoding="utf-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="pt-BR">'));
    assert.ok(xml.trimEnd().endsWith("</feed>"));

    // Não deve existir '&' solto fora de entidades XML conhecidas
    const ampersandsSoltos = xml.match(/&(?!amp;|lt;|gt;|quot;|#39;|#\d+;|#x[0-9a-fA-F]+;)/g);
    assert.equal(ampersandsSoltos, null, `Encontrados '&' sem escape XML: ${ampersandsSoltos}`);

    // Não deve haver tag <script> crua no XML
    assert.ok(!xml.includes("<script>"), "XML não pode conter <script> cru");

    // Tags essenciais balanceadas
    for (const tag of ["feed", "entry", "author", "content", "summary"]) {
      const abertas = (xml.match(new RegExp(`<${tag}(?:\\s|>)`, "g")) || []).length;
      const fechadas = (xml.match(new RegExp(`</${tag}>`, "g")) || []).length;
      assert.equal(abertas, fechadas, `Tag <${tag}> desbalanceada no XML`);
      assert.ok(abertas >= 1, `Tag <${tag}> deve estar presente no feed Atom`);
    }

    assert.ok(xml.includes("<id>https://sebo.example.org/cordel/</id>"));
    assert.ok(xml.includes("<id>https://sebo.example.org/cordel/livros/livro-perigoso.html</id>"));
    assert.ok(xml.includes("<updated>2026-06-01T12:00:00.000Z</updated>"));
  });

  it("usa fallback https://example.org quando store.url é ausente ou insegura", () => {
    const catalogo = normalizarCatalogo({
      store: { name: "Sem URL", url: "javascript:alert(1)" },
      items: [{ id: "1", title: "Livro", createdAt: "2026-01-01T00:00:00.000Z" }],
    });
    const xml = gerarFeedAtom(catalogo);
    assert.ok(!xml.includes("javascript:"));
    assert.ok(xml.includes("<id>https://example.org/</id>"));
  });

  it("remove caracteres de controle inválidos no XML 1.0, normaliza createdAt e inclui CSP/Referrer sem style inline", () => {
    const catalogo = normalizarCatalogo({
      store: { name: "Loja\u0000\u000BTeste", url: "https://sebo.example.org" },
      items: [
        {
          id: "1",
          title: "Livro\u0007\u001F <!-- comentario -->",
          description: "Texto\u000C\uFFFE válido",
          createdAt: "zzzz-data-invalida",
          offerTypes: ["venda"],
          price: 20,
          currency: "INVALID",
        },
      ],
    });
    const xml = gerarFeedAtom(catalogo);
    assert.equal(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/.test(xml), false);
    assert.ok(!xml.includes("<updated>zzzz-data-invalida</updated>"));

    const html = gerarHtmlPaginaLivro(catalogo.items[0], catalogo.store);
    assert.ok(html.includes('http-equiv="Content-Security-Policy"'));
    assert.ok(html.includes('name="referrer"'));
    assert.ok(!html.includes('style="'));
    const matchLd = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    assert.ok(matchLd);
    assert.ok(!matchLd[1].includes("<!--") && !matchLd[1].includes("-->"));
  });

  it("rejeita http://localhost em gerarHtmlPaginaLivro e gerarFeedAtom quando executados em produção HTTPS", () => {
    const catalogoLocal = {
      store: {
        name: "Estante Teste",
        tagline: "",
        curator: "Curador",
        location: { city: "", region: "", country: "BR" },
        fediverse: "",
        url: "http://localhost:8000/estante",
        contacts: { fediverse: "", email: "", matrix: "" },
        language: "pt-BR",
        currency: "BRL",
      },
      items: [
        {
          id: "item-local",
          slug: "livro-local",
          title: "Livro Local",
          category: "literatura",
          tags: [],
          condition: "bom",
          offerTypes: ["venda"],
          price: 30,
          currency: "BRL",
          exchangeFor: "",
          status: "disponivel",
          image: "http://127.0.0.1:8000/capas/teste.jpg",
          alt: "Capa local",
          description: "Descrição",
          curatorNote: "",
          createdAt: "2026-06-01T12:00:00.000Z",
          details: { author: "Autora", publisher: "", year: 2024, isbn: "", language: "pt-BR" },
        },
      ],
    };

    // Em Node/ambiente local, http://localhost continua aceito para desenvolvimento
    const htmlLocal = gerarHtmlPaginaLivro(catalogoLocal.items[0], catalogoLocal.store);
    assert.ok(htmlLocal.includes("http://localhost:8000/estante/livros/livro-local.html"));
    assert.ok(htmlLocal.includes('src="http://127.0.0.1:8000/capas/teste.jpg"'));

    const windowOriginal = globalThis.window;
    globalThis.window = {
      location: { protocol: "https:", hostname: "usuario.github.io" },
    };
    try {
      const htmlProd = gerarHtmlPaginaLivro(catalogoLocal.items[0], catalogoLocal.store);
      assert.ok(!htmlProd.includes("localhost:8000"), "Produção HTTPS não pode emitir store.url http://localhost");
      assert.ok(!htmlProd.includes("127.0.0.1:8000"), "Produção HTTPS não pode emitir imagem http://127.0.0.1");
      assert.ok(htmlProd.includes('src="../assets/hero.jpg"'));

      const xmlProd = gerarFeedAtom(catalogoLocal);
      assert.ok(!xmlProd.includes("localhost:8000"));
      assert.ok(!xmlProd.includes("127.0.0.1:8000"));
      assert.ok(xmlProd.includes("<id>https://example.org/</id>"));
    } finally {
      if (windowOriginal === undefined) {
        delete globalThis.window;
      } else {
        globalThis.window = windowOriginal;
      }
    }
  });

  it("tolera entradas não normalizadas (offerTypes/tags não-array, store parcial ou items inválidos) sem lançar exceção", () => {
    const xmlBruto = gerarFeedAtom({
      store: { name: "Estante Bruta", url: "https://sebo.example.org" },
      items: [
        null,
        {
          id: "cru-1",
          title: "Sem offerTypes",
          offerTypes: undefined,
          tags: "poesia",
        },
        {
          id: "cru-2",
          title: "offerTypes string e objeto",
          offerTypes: "venda",
          price: 25,
          tags: { invalido: true },
        },
        {
          id: "cru-3",
          title: "offerTypes com valores desconhecidos e duplicados",
          offerTypes: ["venda", "venda", "invalido", "__proto__"],
          price: 40,
          currency: "BRL",
          tags: ["clássico", "clássico", ""],
        },
      ],
    });

    assert.ok(xmlBruto.includes("<entry>"));
    assert.ok(!xmlBruto.includes("undefined"), "Não deve serializar 'undefined' literal no XML");
    assert.ok(!xmlBruto.includes('<category term="v" />'), "String em offerTypes não pode ser espalhada caractere a caractere");
    assert.ok(!xmlBruto.includes('<category term="p" />'), "String em tags não pode ser espalhada caractere a caractere");
    assert.ok(!xmlBruto.includes('term="__proto__"'), "offerTypes desconhecidos devem ser descartados");
    assert.equal((xmlBruto.match(/<category term="venda" \/>/g) || []).length, 1);

    const xmlVazio = gerarFeedAtom({ store: null, items: "nao-array" });
    assert.ok(xmlVazio.includes("<feed "));
    assert.ok(xmlVazio.includes("</feed>"));

    const htmlCru = gerarHtmlPaginaLivro(
      {
        title: "Livro Cru",
        offerTypes: "venda",
        tags: "poesia",
        price: null,
      },
      { name: "Estante Bruta", url: "https://sebo.example.org" }
    );
    assert.ok(htmlCru.includes("Livro Cru"));
    assert.ok(!htmlCru.includes(">p</li>"), "String em tags não pode virar badges por caractere");
  });

  it("emite <id> únicos por <entry> mesmo quando recebe catálogo não normalizado com títulos colidentes", () => {
    const xml = gerarFeedAtom({
      store: { name: "Sebo Colisão", url: "https://sebo.example.org/cordel" },
      items: [
        { id: "1", title: "Drácula", createdAt: "2026-06-01T12:00:00.000Z" },
        { id: "2", title: "Drácula", createdAt: "2026-06-02T12:00:00.000Z" },
        { id: "3", title: "Drácula", createdAt: "2026-06-03T12:00:00.000Z" },
      ],
    });

    const ids = [...xml.matchAll(/<entry>[\s\S]*?<id>([^<]+)<\/id>/g)].map((m) => m[1]);
    assert.deepEqual(ids, [
      "https://sebo.example.org/cordel/livros/dracula.html",
      "https://sebo.example.org/cordel/livros/dracula-2.html",
      "https://sebo.example.org/cordel/livros/dracula-3.html",
    ]);
  });
});

describe("static-templates.js — gerarBlocoMetaLoja e injetarMetaLojaNoIndexHtml (rel='me' e OpenGraph)", () => {
  const HTML_BASE = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self'">
  ${MARCADOR_META_LOJA_INICIO}
  <meta property="og:type" content="website">
  <meta property="og:title" content="Cordel">
  ${MARCADOR_META_LOJA_FIM}
  <link rel="stylesheet" href="./css/reset.css">
</head>
<body></body>
</html>
`;

  it("gera rel='me', canonical, OpenGraph e Twitter Cards com URLs HTTPS absolutas e escapa HTML/$&/$1", () => {
    const store = {
      name: 'Sebo <script>alert(1)</script> & "$&" $1',
      tagline: 'Livros "livres" --> <img src=x onerror=1> por $10',
      fediverse: "@au@mastodon.com.br",
      url: "https://lucasgch.github.io/cordel///",
      contacts: { fediverse: "https://mastodon.com.br/@au" },
    };

    const resultado = injetarMetaLojaNoIndexHtml(HTML_BASE, store);

    assert.ok(resultado.includes('<link rel="me" href="https://mastodon.com.br/@au">'));
    assert.ok(resultado.includes('<link rel="canonical" href="https://lucasgch.github.io/cordel/">'));
    assert.ok(resultado.includes('<meta property="og:url" content="https://lucasgch.github.io/cordel/">'));
    assert.ok(
      resultado.includes(
        '<meta property="og:image" content="https://lucasgch.github.io/cordel/assets/hero.jpg">'
      )
    );
    assert.ok(
      resultado.includes(
        '<meta property="og:title" content="Sebo &lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;$&amp;&quot; $1">'
      )
    );
    assert.ok(
      resultado.includes(
        '<meta property="og:description" content="Livros &quot;livres&quot; --&gt; &lt;img src=x onerror=1&gt; por $10">'
      )
    );
    assert.ok(!resultado.includes("<script>alert(1)</script>"), "HTML malicioso deve ser escapado");
    assert.ok(!resultado.includes('style="'), "Não pode emitir estilos inline");
    assert.ok(
      resultado.includes("script-src 'self'; style-src 'self'"),
      "CSP existente no head deve permanecer intocada"
    );

    // Substitui o bloco sem duplicar tags og:type/og:title
    assert.equal((resultado.match(/property="og:type"/g) || []).length, 1);
    assert.equal((resultado.match(/property="og:title"/g) || []).length, 1);
  });

  it("bloqueia URLs inseguras (javascript:, data:, http://localhost) e usa handle válido como fallback de contacts.fediverse", () => {
    const blocoInseguro = gerarBlocoMetaLoja({
      name: "Estante Teste",
      tagline: "Descrição",
      url: "http://localhost:8000/cordel",
      fediverse: "@curadora@ursal.zone",
      contacts: { fediverse: "javascript:alert(1)" },
    });

    assert.ok(!blocoInseguro.includes("javascript:"), "Nunca pode emitir javascript:");
    assert.ok(!blocoInseguro.includes("localhost:8000"), "Deve bloquear http://localhost por padrão");
    assert.ok(!blocoInseguro.includes('rel="canonical"'));
    assert.ok(!blocoInseguro.includes('property="og:url"'));
    assert.ok(blocoInseguro.includes('<meta property="og:image" content="./assets/hero.jpg">'));
    assert.ok(
      blocoInseguro.includes('<link rel="me" href="https://ursal.zone/@curadora">'),
      "Deve aproveitar handle fediverse válido quando contacts.fediverse for inseguro"
    );

    const blocoTudoInseguro = gerarBlocoMetaLoja({
      url: "data:text/html,<script>1</script>",
      fediverse: "handle-invalido",
      contacts: { fediverse: "http://evil.example.com/@x" },
    });
    assert.ok(!blocoTudoInseguro.includes('rel="me"'));
    assert.ok(!blocoTudoInseguro.includes("data:"));
    assert.ok(!blocoTudoInseguro.includes("evil.example.com"));
  });

  it("omite rel='me' e canonical quando fediverse e url estão vazios e garante idempotência estrita", () => {
    const storeVazia = {
      name: "Estante Mínima",
      tagline: "Sem Fediverso configurado",
      url: "",
      fediverse: "",
      contacts: { fediverse: "" },
    };

    const primeiraPassada = injetarMetaLojaNoIndexHtml(HTML_BASE, storeVazia);
    assert.ok(!primeiraPassada.includes('rel="me"'), "Não deve emitir rel='me' com fediverse vazio");
    assert.ok(!primeiraPassada.includes('rel="canonical"'), "Não deve emitir canonical com url vazia");
    assert.ok(primeiraPassada.includes('<meta property="og:image" content="./assets/hero.jpg">'));

    const segundaPassada = injetarMetaLojaNoIndexHtml(primeiraPassada, storeVazia);
    assert.equal(segundaPassada, primeiraPassada, "Injeção repetida deve ser 100% idempotente");

    // Também idempotente com store completa
    const storeCompleta = {
      name: "Cordel",
      tagline: "Estante comunitária",
      url: "https://lucasgch.github.io/cordel",
      fediverse: "@au@mastodon.com.br",
    };
    const p1 = injetarMetaLojaNoIndexHtml(HTML_BASE, storeCompleta);
    const p2 = injetarMetaLojaNoIndexHtml(p1, storeCompleta);
    assert.equal(p2, p1);
  });

  it("lança erro explícito quando os marcadores delimitados estão ausentes, invertidos ou duplicados", () => {
    assert.throws(() => injetarMetaLojaNoIndexHtml("<html></html>", {}), /Marcador inicial ausente/);
    assert.throws(
      () => injetarMetaLojaNoIndexHtml(`${MARCADOR_META_LOJA_INICIO}\n`, {}),
      /Marcador final ausente/
    );
    assert.throws(
      () =>
        injetarMetaLojaNoIndexHtml(
          `${MARCADOR_META_LOJA_FIM}\n${MARCADOR_META_LOJA_INICIO}`,
          {}
        ),
      /fora de ordem/
    );
    assert.throws(
      () =>
        injetarMetaLojaNoIndexHtml(
          `${MARCADOR_META_LOJA_INICIO}\n${MARCADOR_META_LOJA_INICIO}\n${MARCADOR_META_LOJA_FIM}`,
          {}
        ),
      /Marcador inicial duplicado/
    );
    assert.throws(
      () =>
        injetarMetaLojaNoIndexHtml(
          `${MARCADOR_META_LOJA_INICIO}\n${MARCADOR_META_LOJA_FIM}\n${MARCADOR_META_LOJA_FIM}`,
          {}
        ),
      /Marcador final duplicado/
    );
  });

  it("remove query string e fragmento de store.url e preserva quebras de linha CRLF", () => {
    const htmlCrlf = HTML_BASE.replaceAll("\n", "\r\n");
    const store = {
      name: "Sebo CRLF",
      tagline: "Teste com query e hash",
      url: "https://sebo.example.org/cordel/?ref=bio#topo",
      fediverse: "@sebo@ursal.zone",
    };

    const injetado = injetarMetaLojaNoIndexHtml(htmlCrlf, store);
    assert.ok(injetado.includes('<link rel="canonical" href="https://sebo.example.org/cordel/">'));
    assert.ok(injetado.includes('<meta property="og:url" content="https://sebo.example.org/cordel/">'));
    assert.ok(
      injetado.includes(
        '<meta property="og:image" content="https://sebo.example.org/cordel/assets/hero.jpg">'
      )
    );
    assert.equal(injetado.includes("?ref=bio"), false);
    assert.equal(injetado.includes("#topo"), false);
    assert.equal(
      /(?<!\r)\n/.test(injetado),
      false,
      "Arquivo CRLF não pode receber quebras LF soltas"
    );
    assert.equal(injetarMetaLojaNoIndexHtml(injetado, store), injetado);
  });
});
