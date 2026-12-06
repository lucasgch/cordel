import {
  analisarRepositorioGitHub,
  carregarConfigGitHub,
  limparTokenGitHub,
  possuiConfigGitHubCompleta,
  publicarNoGitHub,
  salvarConfigGitHub,
  sugerirRepositorioDeUrl,
  testarConexaoGitHub,
} from "../lib/github-publisher.js";
import { t } from "../lib/i18n.js";
import { removerDiretorioLocal, salvarDiretorioLocal } from "../lib/idb.js";
import {
  exportarCatalogoJson,
  exportarPacoteZip,
  importarCatalogoDeArquivo,
  montarArquivosPublicacao,
  salvarNaPastaLocal,
  suportaFileSystemAccess,
} from "../lib/static-exporter.js";
import { configurarFecharDialogBackdrop, mostrarToast } from "../lib/ui.js";
import { pedirConfirmacao } from "./confirm-dialog.js";
import {
  estado,
  limparCapasLocaisOrfas,
  limparEstadoTemporarioPosPublicacao,
  persistirEstado,
} from "./state.js";

/**
 * Inicializa o controlador da aba "Publicar / Exportar", da barra fixa de sincronização
 * e do modal pós-salvamento (pasta local, GitHub API, pacote .zip e importação JSON).
 */
export function inicializarControladorPublicacao({ ativarAba, aoImportarCatalogo } = {}) {
  function atualizarMetricasExportacao() {
    if (!estado.catalogo) return;
    const { resumo } = montarArquivosPublicacao(estado.catalogo, estado.capasLocais);
    const setText = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(val);
    };
    setText("exp-total-livros", resumo.paginasLivros);
    setText("exp-total-capas", resumo.capasNovas);
    setText("exp-total-arquivos", resumo.totalArquivos);
  }

  function atualizarUiPastaLocal() {
    const btnPasta = document.getElementById("btn-exportar-pasta");
    const btnTrocar = document.getElementById("btn-trocar-pasta");
    const btnDesvincular = document.getElementById("btn-desvincular-pasta");
    const statusPasta = document.getElementById("status-pasta-vinculada");
    const avisoFs = document.getElementById("aviso-fs-access");

    if (!suportaFileSystemAccess()) {
      if (btnPasta) btnPasta.disabled = true;
      if (btnTrocar) btnTrocar.hidden = true;
      if (btnDesvincular) btnDesvincular.hidden = true;
      if (statusPasta) statusPasta.hidden = true;
      if (avisoFs) {
        avisoFs.textContent = t("studio.avisoFsIndisponivel");
        avisoFs.hidden = false;
      }
      return;
    }

    if (avisoFs) avisoFs.hidden = true;

    if (estado.pastaLocal?.handle) {
      const nome = estado.pastaLocal.name || estado.pastaLocal.handle.name || "cordel";
      if (statusPasta) {
        statusPasta.textContent = t("studio.pastaVinculada", { nome });
        statusPasta.hidden = false;
      }
      if (btnPasta) btnPasta.textContent = t("studio.expAtualizarPasta", { nome });
      if (btnTrocar) btnTrocar.hidden = false;
      if (btnDesvincular) btnDesvincular.hidden = false;
    } else {
      if (statusPasta) statusPasta.hidden = true;
      if (btnPasta) btnPasta.textContent = t("studio.expMetodo1Btn");
      if (btnTrocar) btnTrocar.hidden = true;
      if (btnDesvincular) btnDesvincular.hidden = true;
    }
  }

  function atualizarBarraSincronizacao() {
    const barra = document.getElementById("barra-sincronizacao");
    if (!barra) return;

    barra.hidden = !estado.dirty;
    if (!estado.dirty) return;

    const btnSyncPasta = document.getElementById("btn-sync-pasta");
    const btnSyncGh = document.getElementById("btn-sync-github");

    if (btnSyncPasta) {
      if (suportaFileSystemAccess()) {
        const nome = estado.pastaLocal?.name || estado.pastaLocal?.handle?.name;
        btnSyncPasta.textContent = nome
          ? t("studio.syncBtnPastaVinculada", { nome })
          : t("studio.syncBtnPastaEscolher");
        btnSyncPasta.hidden = false;
        btnSyncPasta.disabled = estado.publicando;
      } else {
        btnSyncPasta.hidden = true;
      }
    }

    if (btnSyncGh) {
      if (possuiConfigGitHubCompleta(estado.githubConfig)) {
        const analisado = analisarRepositorioGitHub(estado.githubConfig.repo);
        btnSyncGh.textContent = t("studio.syncBtnGithub", {
          repo: analisado ? analisado.fullName : estado.githubConfig.repo,
        });
        btnSyncGh.hidden = false;
        btnSyncGh.disabled = estado.publicando;
      } else {
        btnSyncGh.hidden = true;
      }
    }
  }

  function preencherSugestaoRepoGitHub() {
    const inputRepo = document.getElementById("gh-repo");
    if (!inputRepo || inputRepo.value.trim()) return;
    const sugerido = sugerirRepositorioDeUrl(estado.catalogo?.store?.url);
    if (sugerido) {
      inputRepo.value = sugerido;
      estado.githubConfig = salvarConfigGitHub({
        ...(estado.githubConfig || carregarConfigGitHub()),
        repo: sugerido,
      });
    }
  }

  function preencherFormularioGitHub() {
    estado.githubConfig = carregarConfigGitHub();
    const inputRepo = document.getElementById("gh-repo");
    const inputBranch = document.getElementById("gh-branch");
    const inputToken = document.getElementById("gh-token");
    const checkLembrar = document.getElementById("gh-lembrar-token");

    if (inputRepo) inputRepo.value = estado.githubConfig.repo || "";
    if (inputBranch) inputBranch.value = estado.githubConfig.branch || "main";
    if (inputToken) inputToken.value = estado.githubConfig.token || "";
    if (checkLembrar) checkLembrar.checked = Boolean(estado.githubConfig.rememberToken);

    preencherSugestaoRepoGitHub();
  }

  function lerESalvarFormularioGitHub() {
    const repo = document.getElementById("gh-repo")?.value.trim() || "";
    const branch = document.getElementById("gh-branch")?.value.trim() || "main";
    const token = document.getElementById("gh-token")?.value.trim() || "";
    const rememberToken = Boolean(document.getElementById("gh-lembrar-token")?.checked);
    estado.githubConfig = salvarConfigGitHub({ repo, branch, token, rememberToken });
    atualizarBarraSincronizacao();
    return estado.githubConfig;
  }

  function definirStatusGitHub(mensagem, tipo = "info") {
    const el = document.getElementById("status-api-github");
    if (!el) return;
    el.textContent = mensagem;
    el.dataset.tipo = tipo;
  }

  async function oferecerAbrirVitrinePosGravacao(pasta) {
    const modalPub = document.getElementById("modal-publicar-agora");
    if (modalPub?.open) modalPub.close();

    const abrirVitrine = await pedirConfirmacao({
      titulo: t("studio.posGravacaoTitulo", { pasta }),
      texto: t("studio.posGravacaoTexto"),
      rotuloConfirmar: t("studio.posGravacaoConfirmar"),
      rotuloCancelar: t("studio.posGravacaoContinuar"),
    });
    if (abrirVitrine) {
      window.location.href = "./index.html";
    }
  }

  async function executarGravacaoPastaLocal({ forcarSeletor = false } = {}) {
    if (estado.publicando) return false;
    estado.publicando = true;
    atualizarBarraSincronizacao();
    let pastaGravada = "";
    try {
      const resultado = await salvarNaPastaLocal(estado.catalogo, estado.capasLocais, {
        rootHandle: estado.pastaLocal?.handle || null,
        forcarSeletor,
        aoConfirmarPastaNaoRaiz: ({ pasta, verificacao }) =>
          pedirConfirmacao({
            titulo: t("studio.confirmarPastaTitulo"),
            texto: verificacao.pareceSubpastaData
              ? t("studio.confirmarPastaSubData", { pasta })
              : t("studio.confirmarPastaNaoRaiz", { pasta }),
            rotuloConfirmar: t("studio.confirmarPastaBtn"),
          }),
      });
      if (resultado.handle) {
        estado.pastaLocal = await salvarDiretorioLocal(resultado.handle);
        atualizarUiPastaLocal();
      }
      await limparEstadoTemporarioPosPublicacao();
      pastaGravada = resultado.pasta || "cordel";
      const msgRemovidas = resultado.paginasRemovidas
        ? ` ${t("studio.toastPastaRemovidas", { n: resultado.paginasRemovidas })}`
        : "";
      mostrarToast(
        t("studio.toastPastaGravada", {
          pasta: pastaGravada,
          total: resultado.totalArquivos,
          removidas: msgRemovidas,
        }),
        "sucesso",
        5000
      );
    } catch (erro) {
      if (erro?.name === "AbortError") return false;
      mostrarToast(erro.message || t("studio.toastErroPastaLocal"), "erro", 5500);
      return false;
    } finally {
      estado.publicando = false;
      atualizarBarraSincronizacao();
    }

    await oferecerAbrirVitrinePosGravacao(pastaGravada);
    return true;
  }

  async function executarPublicacaoGitHub({ mensagemPersonalizada = "" } = {}) {
    if (estado.publicando) return false;
    const config = lerESalvarFormularioGitHub();
    if (!possuiConfigGitHubCompleta(config)) {
      ativarAba?.("exportar");
      document.getElementById("card-publicar-github")?.scrollIntoView({ behavior: "smooth", block: "start" });
      document.getElementById("gh-token")?.focus();
      mostrarToast(t("studio.ghErroConfigIncompleta"), "aviso", 5000);
      return false;
    }

    estado.publicando = true;
    atualizarBarraSincronizacao();
    const btnPub = document.getElementById("btn-gh-publicar");
    if (btnPub) btnPub.disabled = true;
    definirStatusGitHub(t("studio.ghStatusPublicando"), "info");

    try {
      const commitMessage =
        mensagemPersonalizada || document.getElementById("gh-mensagem")?.value.trim() || "";
      const resultado = await publicarNoGitHub(estado.catalogo, estado.capasLocais, {
        ...config,
        commitMessage,
      });
      await limparEstadoTemporarioPosPublicacao();
      const msgSucesso = t("studio.ghStatusSucesso", {
        sha: resultado.commitShortSha,
        repo: resultado.repoFullName,
        branch: resultado.branch,
        total: resultado.totalArquivos,
      });
      definirStatusGitHub(msgSucesso, "sucesso");
      mostrarToast(msgSucesso, "sucesso", 6000);
      return true;
    } catch (erro) {
      const msgErro = erro?.message || t("studio.ghErroPublicar");
      definirStatusGitHub(msgErro, "erro");
      mostrarToast(msgErro, "erro", 6000);
      return false;
    } finally {
      estado.publicando = false;
      if (btnPub) btnPub.disabled = false;
      atualizarBarraSincronizacao();
    }
  }

  async function executarExportacaoZip() {
    try {
      const resultado = await exportarPacoteZip(estado.catalogo, estado.capasLocais);
      await persistirEstado({ dirty: false });
      mostrarToast(
        t("studio.toastZipBaixado", {
          arquivo: resultado.nomeArquivo,
          paginas: resultado.paginasLivros,
          capas: resultado.capasNovas,
        }),
        "sucesso",
        5000
      );
      return true;
    } catch (erro) {
      mostrarToast(erro.message || t("studio.toastErroZip"), "erro");
      return false;
    }
  }

  function atualizarBotoesModalPublicarAgora() {
    const btnPasta = document.getElementById("btn-modal-pub-pasta");
    const btnGh = document.getElementById("btn-modal-pub-github");

    if (btnPasta) {
      if (suportaFileSystemAccess()) {
        const nome = estado.pastaLocal?.name || estado.pastaLocal?.handle?.name;
        btnPasta.textContent = nome
          ? t("studio.modalPubPastaVinculada", { nome })
          : t("studio.modalPubPastaEscolher");
        btnPasta.hidden = false;
      } else {
        btnPasta.hidden = true;
      }
    }

    if (btnGh) {
      if (possuiConfigGitHubCompleta(estado.githubConfig)) {
        const analisado = analisarRepositorioGitHub(estado.githubConfig.repo);
        btnGh.textContent = t("studio.modalPubGithubConectado", {
          repo: analisado ? analisado.fullName : estado.githubConfig.repo,
        });
        btnGh.classList.remove("btn-secundario");
        btnGh.classList.add("btn-primario");
      } else {
        btnGh.textContent = t("studio.modalPubGithubConfigurar");
        btnGh.classList.remove("btn-primario");
        btnGh.classList.add("btn-secundario");
      }
    }
  }

  function abrirModalPublicarAgora() {
    const modal = document.getElementById("modal-publicar-agora");
    if (!modal) return;
    atualizarBotoesModalPublicarAgora();
    modal.showModal();
  }

  /* === Binding de eventos === */
  const btnPasta = document.getElementById("btn-exportar-pasta");
  const btnTrocarPasta = document.getElementById("btn-trocar-pasta");
  const btnDesvincularPasta = document.getElementById("btn-desvincular-pasta");

  atualizarUiPastaLocal();

  btnPasta?.addEventListener("click", () => executarGravacaoPastaLocal({ forcarSeletor: false }));
  btnTrocarPasta?.addEventListener("click", () => executarGravacaoPastaLocal({ forcarSeletor: true }));
  btnDesvincularPasta?.addEventListener("click", async () => {
    await removerDiretorioLocal();
    estado.pastaLocal = null;
    atualizarUiPastaLocal();
    atualizarBarraSincronizacao();
    mostrarToast(t("studio.toastPastaDesvinculada"), "info");
  });

  // Barra fixa de sincronização
  document.getElementById("btn-sync-pasta")?.addEventListener("click", () =>
    executarGravacaoPastaLocal({ forcarSeletor: false })
  );
  document.getElementById("btn-sync-github")?.addEventListener("click", () => executarPublicacaoGitHub());
  document.getElementById("btn-sync-opcoes")?.addEventListener("click", () => ativarAba?.("exportar"));

  // Modal pós-salvamento de perfil
  const modalPub = document.getElementById("modal-publicar-agora");
  configurarFecharDialogBackdrop(modalPub);
  document.getElementById("btn-fechar-modal-pub")?.addEventListener("click", () => modalPub?.close());
  document.getElementById("btn-modal-pub-depois")?.addEventListener("click", () => modalPub?.close());
  document.getElementById("btn-modal-pub-pasta")?.addEventListener("click", async () => {
    const ok = await executarGravacaoPastaLocal({ forcarSeletor: false });
    if (ok) modalPub?.close();
  });
  document.getElementById("btn-modal-pub-github")?.addEventListener("click", async () => {
    if (!possuiConfigGitHubCompleta(estado.githubConfig)) {
      modalPub?.close();
      ativarAba?.("exportar");
      document.getElementById("card-publicar-github")?.scrollIntoView({ behavior: "smooth", block: "start" });
      document.getElementById("gh-token")?.focus();
      return;
    }
    const ok = await executarPublicacaoGitHub();
    if (ok) modalPub?.close();
  });
  document.getElementById("btn-modal-pub-zip")?.addEventListener("click", async () => {
    const ok = await executarExportacaoZip();
    if (ok) modalPub?.close();
  });

  // Publicação direta no GitHub
  for (const id of ["gh-repo", "gh-branch", "gh-token", "gh-lembrar-token"]) {
    document.getElementById(id)?.addEventListener("change", lerESalvarFormularioGitHub);
  }

  document.getElementById("btn-gh-testar")?.addEventListener("click", async () => {
    const config = lerESalvarFormularioGitHub();
    definirStatusGitHub(t("studio.ghStatusTestando"), "info");
    try {
      const res = await testarConexaoGitHub(config);
      const msg = t("studio.ghStatusConectado", { repo: res.repoFullName, branch: res.branch });
      definirStatusGitHub(msg, "sucesso");
      mostrarToast(msg, "sucesso");
    } catch (erro) {
      const msg = erro?.message || t("studio.ghErroConexao");
      definirStatusGitHub(msg, "erro");
      mostrarToast(msg, "erro", 5500);
    }
  });

  document.getElementById("btn-gh-publicar")?.addEventListener("click", () => executarPublicacaoGitHub());

  document.getElementById("btn-gh-limpar-token")?.addEventListener("click", () => {
    limparTokenGitHub();
    const inputToken = document.getElementById("gh-token");
    const checkLembrar = document.getElementById("gh-lembrar-token");
    if (inputToken) inputToken.value = "";
    if (checkLembrar) checkLembrar.checked = false;
    estado.githubConfig = carregarConfigGitHub();
    atualizarBarraSincronizacao();
    definirStatusGitHub(t("studio.ghStatusTokenLimpo"), "info");
    mostrarToast(t("studio.ghStatusTokenLimpo"), "info");
  });

  document.getElementById("btn-exportar-zip")?.addEventListener("click", executarExportacaoZip);

  document.getElementById("btn-exportar-json")?.addEventListener("click", () => {
    const res = exportarCatalogoJson(estado.catalogo);
    mostrarToast(
      t("studio.toastJsonBaixado", { arquivo: res.nomeArquivo, total: res.totalItens }),
      "sucesso"
    );
  });

  document.getElementById("input-importar-json")?.addEventListener("change", async (e) => {
    const arquivo = e.target.files?.[0];
    e.target.value = "";
    if (!arquivo) return;

    try {
      const importado = await importarCatalogoDeArquivo(arquivo);
      const confirmou = await pedirConfirmacao({
        titulo: t("studio.importarTitulo"),
        texto: t("studio.importarTexto", { total: importado.items.length, arquivo: arquivo.name }),
        rotuloConfirmar: t("studio.importarConfirmar"),
      });
      if (!confirmou) return;

      estado.catalogo = importado;
      await limparCapasLocaisOrfas(importado);
      await persistirEstado({ dirty: true });
      aoImportarCatalogo?.();
      mostrarToast(t("studio.toastImportado", { total: importado.items.length }), "sucesso");
    } catch (erro) {
      mostrarToast(erro.message || t("studio.toastErroImportar"), "erro");
    }
  });

  return {
    atualizarMetricas: atualizarMetricasExportacao,
    atualizarUiPastaLocal,
    atualizarBarraSincronizacao,
    preencherFormularioGitHub,
    preencherSugestaoRepoGitHub,
    abrirModalPublicarAgora,
    atualizarIdioma() {
      atualizarUiPastaLocal();
      atualizarBarraSincronizacao();
      atualizarBotoesModalPublicarAgora();
    },
  };
}
