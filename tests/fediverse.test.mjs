import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  analisarHandleFediverso,
  construirUrlShareIntent,
  gerarMensagemInteresse,
  gerarTextoCompartilhamento,
  normalizarDominioInstancia,
  resolverLinkPublicoItem,
  resolverUrlPerfilFediverso,
} from "../js/lib/fediverse.js";

describe("fediverse.js — handles, domínios de instância e share intents", () => {
  it("normalizarDominioInstancia aceita domínios válidos e rejeita entradas maliciosas", () => {
    assert.equal(normalizarDominioInstancia("mastodon.social"), "mastodon.social");
    assert.equal(normalizarDominioInstancia("https://BOLHA.US/sobre"), "bolha.us");
    assert.equal(normalizarDominioInstancia("  http://livros.social.coop/  "), "livros.social.coop");

    const invalidos = [
      "",
      null,
      "localhost",
      "javascript:alert(1)",
      "mastodon.social?evil=1",
      "-invalido.social",
      "invalido-.social",
      "com espaco.social",
      "sem_ponto",
      "a..b.social",
    ];
    for (const entrada of invalidos) {
      assert.equal(
        normalizarDominioInstancia(entrada),
        "",
        `Deve rejeitar domínio inválido: ${String(entrada)}`
      );
    }
  });

  it("analisarHandleFediverso valida handles @usuario@instancia e gera URL segura de perfil", () => {
    assert.deepEqual(analisarHandleFediverso("@curadoria@mastodon.social"), {
      usuario: "curadoria",
      instancia: "mastodon.social",
      handle: "@curadoria@mastodon.social",
      url: "https://mastodon.social/@curadoria",
    });

    assert.deepEqual(analisarHandleFediverso("  ana.livros_01@BOLHA.US  "), {
      usuario: "ana.livros_01",
      instancia: "bolha.us",
      handle: "@ana.livros_01@bolha.us",
      url: "https://bolha.us/@ana.livros_01",
    });

    assert.equal(resolverUrlPerfilFediverso("@sebo@ursos.social"), "https://ursos.social/@sebo");
    assert.equal(resolverUrlPerfilFediverso("handle-invalido"), "");

    const handlesInvalidos = [
      "",
      "@sem-instancia",
      "a@b@mastodon.social",
      "..@mastodon.social",
      "../admin@mastodon.social",
      "<script>@mastodon.social",
      "@usuario@invalido",
      "@usuario@javascript:alert(1)",
    ];
    for (const h of handlesInvalidos) {
      assert.equal(analisarHandleFediverso(h), null, `Deve rejeitar handle inválido: ${h}`);
    }
  });

  it("construirUrlShareIntent codifica o texto e rejeita domínios inválidos", () => {
    const url = construirUrlShareIntent("https://Mastodon.Social/", "Livro: Drácula\n#Fediverso & #Cordel");
    assert.equal(
      url,
      "https://mastodon.social/share?text=Livro%3A%20Dr%C3%A1cula%0A%23Fediverso%20%26%20%23Cordel"
    );

    assert.equal(construirUrlShareIntent("javascript:alert(1)", "oi"), "");
    assert.equal(construirUrlShareIntent("", "oi"), "");
  });

  it("gera links públicos, mensagens de interesse e textos de compartilhamento determinísticos", () => {
    const store = {
      name: "Sebo do Sul",
      fediverse: "@sebo@bolha.us",
      url: "https://sebo.example.org/cordel",
    };
    const item = {
      slug: "dracula",
      title: "Drácula",
      offerTypes: ["venda", "troca"],
      price: 35,
      currency: "BRL",
      curatorNote: "Edição clássica bem cuidada.",
      details: { author: "Bram Stoker" },
    };

    assert.equal(
      resolverLinkPublicoItem(item, store),
      "https://sebo.example.org/cordel/livros/dracula.html"
    );

    const msgPt = gerarMensagemInteresse(item, store, "pt-BR");
    assert.match(msgPt, /^@sebo@bolha\.us /);
    assert.match(msgPt, /"Drácula" \(Bram Stoker\)/);
    assert.match(msgPt, /https:\/\/sebo\.example\.org\/cordel\/livros\/dracula\.html/);

    const shareEn = gerarTextoCompartilhamento(item, store, "en");
    assert.match(shareEn, /📚 Drácula — Bram Stoker/);
    assert.match(shareEn, /"Edição clássica bem cuidada\."/);
    assert.match(shareEn, /#Fediverse/);
    assert.match(shareEn, /#ForSale/);
    assert.match(shareEn, /#Swap/);
  });
});
