import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import {
  analisarRepositorioGitHub,
  testarConexaoGitHub,
  validarBranchGitHub,
} from "../js/lib/github-publisher.js";
import { t } from "../js/lib/i18n.js";
import {
  LIMITE_TAMANHO_IMAGEM_BYTES,
  detectarMimePorMagicBytes,
  validarArquivoImagemCapa,
} from "../js/lib/image-utils.js";
import { ehAmbienteLocal } from "../js/lib/sanitize.js";
import { normalizarItem } from "../js/lib/schema.js";
import {
  importarCatalogoDeArquivo,
  montarArquivosPublicacao,
} from "../js/lib/static-exporter.js";
import {
  ehMesmoRepositorio,
  extrairRepoDeOriginUrl,
  garantirSemSymlinks,
  validarCaminhoManifesto,
  validarRef,
  validarRepo,
} from "../scripts/update-cordel.mjs";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const originais = {
  window: globalThis.window,
  fetch: globalThis.fetch,
};

afterEach(() => {
  globalThis.window = originais.window;
  globalThis.fetch = originais.fetch;
});

describe("Regressão de segurança — schema, sanitize e i18n", () => {
  it("normalizarItem sanitiza id, moeda inválida, offerTypes duplicados, tags excessivas e createdAt inválido", () => {
    const item = normalizarItem({
      id: "../../evil",
      title: "Livro Adversário",
      offerTypes: [...Array(200).fill("venda"), "troca", "troca", "invalido"],
      price: 30,
      currency: "INVALID",
      tags: Array.from({ length: 40 }, (_, i) => `tag-${i}`),
      createdAt: "nao-eh-uma-data",
      image: "./capas/evil.svg",
    });

    assert.equal(item.id, "item-001");
    assert.equal(item.currency, "BRL");
    assert.deepEqual(item.offerTypes, ["venda", "troca"]);
    assert.equal(item.tags.length, 24);
    assert.equal(item.image, "./assets/hero.jpg");
    assert.ok(!Number.isNaN(Date.parse(item.createdAt)));
  });

  it("ehAmbienteLocal retorna false em produção HTTPS e true em http://localhost", () => {
    globalThis.window = { location: { protocol: "https:", hostname: "usuario.github.io" } };
    assert.equal(ehAmbienteLocal(), false);

    globalThis.window = { location: { protocol: "http:", hostname: "localhost" } };
    assert.equal(ehAmbienteLocal(), true);

    globalThis.window = { location: { protocol: "http:", hostname: "example.org" } };
    assert.equal(ehAmbienteLocal(), false);
  });

  it("i18n t() não resolve propriedades herdadas de Object.prototype", () => {
    assert.equal(t("toString"), "toString");
    assert.equal(t("constructor"), "constructor");
    assert.equal(t("__proto__"), "__proto__");
  });
});

describe("Regressão de segurança — static-exporter.js (bloqueio de SVG/HTML em capas e import JSON)", () => {
  it("montarArquivosPublicacao rejeita caminhos e blobs SVG/HTML em capasMap", () => {
    const catalogo = {
      store: { name: "Sebo Teste", url: "https://sebo.example.org" },
      items: [
        { id: "item-001", slug: "livro-a", title: "Livro A", image: "./capas/item-001.webp" },
        { id: "item-002", slug: "livro-b", title: "Livro B", image: "./capas/evil.svg" },
      ],
    };

    const blobWebpValido = new Blob([new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50])], {
      type: "image/webp",
    });
    const blobSvgMalicioso = new Blob(["<svg xmlns='http://www.w3.org/2000/svg'/>"], {
      type: "image/svg+xml",
    });
    const blobHtmlDisfarcado = new Blob(["<!DOCTYPE html><script>1</script>"], {
      type: "text/html",
    });

    const capasMap = new Map([
      ["./capas/item-001.webp", { blob: blobWebpValido }],
      ["./capas/evil.svg", { blob: blobSvgMalicioso }],
      ["./capas/evil.html", { blob: blobHtmlDisfarcado }],
      ["./capas/sub/item-001.webp", { blob: blobWebpValido }],
    ]);

    const { entradas, resumo } = montarArquivosPublicacao(catalogo, capasMap);
    const capasExportadas = entradas.filter((e) => e.tipo === "cover").map((e) => e.path);
    assert.deepEqual(capasExportadas, ["capas/item-001.webp"]);
    assert.equal(resumo.capasNovas, 1);

    // Mesmo com extensão .webp, blob com MIME text/html deve ser rejeitado
    const capasMapMimeRuim = new Map([["./capas/item-001.webp", { blob: blobHtmlDisfarcado }]]);
    const resMimeRuim = montarArquivosPublicacao(catalogo, capasMapMimeRuim);
    assert.equal(resMimeRuim.resumo.capasNovas, 0);
  });

  it("importarCatalogoDeArquivo rejeita arrays JSON e arquivos acima de 10 MiB", async () => {
    const arquivoArray = new Blob(["[]"], { type: "application/json" });
    await assert.rejects(() => importarCatalogoDeArquivo(arquivoArray), /Estrutura/i);

    const arquivoGigante = {
      size: 11 * 1024 * 1024,
      async text() {
        return "{}";
      },
    };
    await assert.rejects(() => importarCatalogoDeArquivo(arquivoGigante), /limite/i);
  });
});

describe("Regressão de segurança — image-utils.js (magic bytes, SVG e tamanho)", () => {
  it("detectarMimePorMagicBytes identifica JPEG/PNG/WebP/AVIF e rejeita SVG/HTML", () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
    const avif = new Uint8Array([0, 0, 0, 0x1c, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66]);
    const svg = new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'></svg>");
    const html = new TextEncoder().encode("<!DOCTYPE html><html></html>");

    assert.equal(detectarMimePorMagicBytes(jpeg), "image/jpeg");
    assert.equal(detectarMimePorMagicBytes(png), "image/png");
    assert.equal(detectarMimePorMagicBytes(webp), "image/webp");
    assert.equal(detectarMimePorMagicBytes(avif), "image/avif");
    assert.equal(detectarMimePorMagicBytes(svg), "");
    assert.equal(detectarMimePorMagicBytes(html), "");
  });

  it("validarArquivoImagemCapa rejeita SVG, HTML disfarçado de JPEG e arquivos acima de 15 MiB", async () => {
    const pngValido = new Blob(
      [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])],
      { type: "image/png" }
    );
    assert.equal(await validarArquivoImagemCapa(pngValido), "image/png");

    const svgBlob = new Blob(["<svg xmlns='http://www.w3.org/2000/svg'/>"], { type: "image/svg+xml" });
    await assert.rejects(() => validarArquivoImagemCapa(svgBlob), /imagem válido/i);

    const htmlComoJpg = new Blob(["<!DOCTYPE html><html>not a jpeg</html>"], { type: "image/jpeg" });
    await assert.rejects(() => validarArquivoImagemCapa(htmlComoJpg), /imagem válido/i);

    const grandeDemais = {
      size: LIMITE_TAMANHO_IMAGEM_BYTES + 1,
      type: "image/jpeg",
    };
    await assert.rejects(() => validarArquivoImagemCapa(grandeDemais), /15 MB/i);
  });
});

describe("Regressão de segurança — github-publisher.js e scripts/update-cordel.mjs", () => {
  it("analisarRepositorioGitHub e validarBranchGitHub bloqueiam segmentos de traversal", async () => {
    assert.deepEqual(analisarRepositorioGitHub("lucasgch/cordel"), {
      owner: "lucasgch",
      repo: "cordel",
      fullName: "lucasgch/cordel",
    });

    for (const invalido of ["owner/..", "../repo", "./.", "../..", "-bad/repo", "owner/."]) {
      assert.equal(analisarRepositorioGitHub(invalido), null, `Deve rejeitar repo: ${invalido}`);
    }

    assert.equal(validarBranchGitHub("main"), "main");
    assert.equal(validarBranchGitHub("release/v1.0"), "release/v1.0");
    for (const branchRuim of ["", "..", "a/../b", "-main", "/main", "main/", "main.", "a@{b}", "a b"]) {
      assert.equal(validarBranchGitHub(branchRuim), "", `Deve rejeitar branch: ${branchRuim}`);
    }

    let fetchChamado = false;
    globalThis.fetch = async () => {
      fetchChamado = true;
      throw new Error("Não deveria chamar fetch com branch inválida");
    };
    await assert.rejects(
      () => testarConexaoGitHub({ repo: "lucasgch/cordel", branch: "..", token: "pat_teste" }),
      /branch/i
    );
    assert.equal(fetchChamado, false);
  });

  it("update-cordel.mjs bloqueia .github fora de workflowFiles, repos com ponto e symlinks", () => {
    assert.doesNotThrow(() => validarRepo("lucasgch/cordel"));
    assert.throws(() => validarRepo("owner/.."));
    assert.throws(() => validarRepo("./."));
    assert.throws(() => validarRepo("-bad/cordel"));

    assert.doesNotThrow(() => validarRef("v1.0.0"));
    assert.throws(() => validarRef("--upload-pack=evil"));
    assert.throws(() => validarRef("main..dev"));

    assert.throws(() => validarCaminhoManifesto(".github/workflows/ci.yml"));
    assert.throws(() => validarCaminhoManifesto(".github"));
    assert.throws(() => validarCaminhoManifesto(".github/CODEOWNERS", { permitirGithub: true }));
    assert.equal(
      validarCaminhoManifesto(".github/workflows/pages.yml", { permitirGithub: true }),
      ".github/workflows/pages.yml"
    );

    const dirTmp = mkdtempSync(join(tmpdir(), "cordel-sec-test-"));
    try {
      const arquivoReal = join(dirTmp, "real.txt");
      const linkSimbolico = join(dirTmp, "link.txt");
      writeFileSync(arquivoReal, "ok", "utf8");
      symlinkSync(arquivoReal, linkSimbolico);
      assert.throws(() => garantirSemSymlinks(dirTmp), /Symlink bloqueado/i);
    } finally {
      rmSync(dirTmp, { recursive: true, force: true });
    }
  });

  it("update-cordel.mjs e workflow bloqueiam auto-atualização sem sensibilidade a maiúsculas/espaços", () => {
    assert.equal(extrairRepoDeOriginUrl("https://github.com/LucasGCH/Cordel.git"), "lucasgch/cordel");
    assert.equal(extrairRepoDeOriginUrl("https://x-access-token:abc@github.com/LucasGCH/Cordel/"), "lucasgch/cordel");
    assert.equal(extrairRepoDeOriginUrl("git@github.com:LucasGCH/Cordel.git"), "lucasgch/cordel");
    assert.equal(extrairRepoDeOriginUrl("ssh://git@github.com/LucasGCH/Cordel.git"), "lucasgch/cordel");
    assert.equal(extrairRepoDeOriginUrl("https://gitlab.com/lucasgch/cordel.git"), "");

    assert.equal(ehMesmoRepositorio("lucasgch/cordel", "LucasGCH/CORDEL"), true);
    assert.equal(ehMesmoRepositorio(" lucasgch/cordel ", "  LUCASGCH/cordel  "), true);
    assert.equal(ehMesmoRepositorio("ana/cordel", "lucasgch/cordel"), false);
    assert.equal(ehMesmoRepositorio("", "lucasgch/cordel"), false);

    const workflow = readFileSync(join(ROOT, ".github/workflows/update-cordel.yml"), "utf8");
    assert.ok(workflow.includes("concurrency:"), "update-cordel.yml deve definir concurrency");
    assert.ok(
      workflow.includes('"${repo_atual,,}" == "${repo_origem,,}"'),
      "update-cordel.yml deve comparar repositórios em minúsculas após trim"
    );
    assert.ok(!workflow.includes("--force"), "update-cordel.yml não deve usar --force para contornar proteção");
    assert.ok(
      !/uses:\s*[^@\s]+@v\d+/.test(workflow),
      "update-cordel.yml deve fixar Actions por commit SHA completo"
    );
  });
});

describe("Hardening HTML — CSP, Referrer-Policy e ausência de style inline", () => {
  it("todas as páginas HTML principais possuem CSP estrita, Referrer-Policy e zero atributos style inline", () => {
    for (const pagina of ["index.html", "comunidade.html", "livro.html", "studio.html"]) {
      const html = readFileSync(join(ROOT, pagina), "utf8");
      assert.ok(
        html.includes('http-equiv="Content-Security-Policy"'),
        `${pagina} deve definir meta Content-Security-Policy`
      );
      assert.ok(
        html.includes("script-src 'self'") && html.includes("style-src 'self'"),
        `${pagina} deve restringir script-src e style-src a 'self'`
      );
      assert.ok(
        !html.includes("'unsafe-inline'") && !html.includes("'unsafe-eval'"),
        `${pagina} não deve usar unsafe-inline nem unsafe-eval`
      );
      assert.ok(
        html.includes('<meta name="referrer"'),
        `${pagina} deve definir meta Referrer-Policy`
      );
      assert.ok(
        !html.includes('style="'),
        `${pagina} não deve conter atributos style inline`
      );
    }
  });

  it("nenhum módulo em js/ utiliza permitirHttpLocal: true fixo (deve depender de ehAmbienteLocal)", () => {
    const coletarArquivosJs = (dir) => {
      const encontrados = [];
      for (const entrada of readdirSync(dir, { withFileTypes: true })) {
        const completo = join(dir, entrada.name);
        if (entrada.isDirectory()) {
          encontrados.push(...coletarArquivosJs(completo));
        } else if (entrada.isFile() && /\.(?:m?js)$/.test(entrada.name)) {
          encontrados.push(completo);
        }
      }
      return encontrados;
    };

    const arquivosJs = coletarArquivosJs(join(ROOT, "js"));
    assert.ok(arquivosJs.length > 0);
    for (const arquivo of arquivosJs) {
      const conteudo = readFileSync(arquivo, "utf8");
      assert.equal(
        /permitirHttpLocal\s*:\s*true\b/.test(conteudo),
        false,
        `${arquivo} não deve fixar permitirHttpLocal: true`
      );
      assert.equal(
        /\.style\.|setAttribute\(\s*["']style["']|\.cssText\b/.test(conteudo),
        false,
        `${arquivo} deve usar classes CSS em vez de estilização inline via JS`
      );
    }
  });
});
