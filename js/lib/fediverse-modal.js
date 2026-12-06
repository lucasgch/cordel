import {
  construirUrlShareIntent,
  obterInstanciaSalva,
  salvarInstanciaUsuario,
} from "./fediverse.js";
import { t } from "./i18n.js";
import {
  ehAmbienteLocal,
  sanitizarCaminhoRelativoSeguro,
  sanitizarEmail,
  sanitizarUrlExterna,
} from "./sanitize.js";
import { configurarFecharDialogBackdrop, mostrarToast } from "./ui.js";
import { copiarTexto } from "./utils.js";

/**
 * Cria um controlador reutilizável para os modais de compartilhamento e contato
 * no Fediverso (Vitrine, Página do Livro e Comunidade / Bookring).
 */
export function criarControladorModalFediverso({
  modalId,
  tituloId = null,
  subtituloId = null,
  inputInstanciaId,
  textareaId,
  btnFecharId,
  btnAbrirInstanciaId,
  btnCopiarId,
  linkPerfilId = null,
  linkEmailId = null,
  linkPaginaId = null,
  toastCopiadoChave = "livro.msgCopiada",
}) {
  const modal = document.getElementById(modalId);
  if (!modal) {
    return {
      modal: null,
      abrir() {},
      fechar() {},
    };
  }

  configurarFecharDialogBackdrop(modal);

  const elTitulo = tituloId ? document.getElementById(tituloId) : null;
  const elSubtitulo = subtituloId ? document.getElementById(subtituloId) : null;
  const elInputInstancia = document.getElementById(inputInstanciaId);
  const elTextarea = document.getElementById(textareaId);
  const elLinkPerfil = linkPerfilId ? document.getElementById(linkPerfilId) : null;
  const elLinkEmail = linkEmailId ? document.getElementById(linkEmailId) : null;
  const elLinkPagina = linkPaginaId ? document.getElementById(linkPaginaId) : null;

  document.getElementById(btnFecharId)?.addEventListener("click", () => modal.close());

  document.getElementById(btnAbrirInstanciaId)?.addEventListener("click", () => {
    const dominio = salvarInstanciaUsuario(elInputInstancia?.value || "");
    if (!dominio) {
      mostrarToast(t("modalShare.erroInstancia"), "aviso");
      elInputInstancia?.focus();
      return;
    }
    const url = construirUrlShareIntent(dominio, elTextarea?.value || "");
    window.open(url, "_blank", "noopener,noreferrer");
  });

  document.getElementById(btnCopiarId)?.addEventListener("click", async () => {
    if (!elTextarea?.value) return;
    await copiarTexto(elTextarea.value);
    mostrarToast(t(toastCopiadoChave), "sucesso");
  });

  function abrir({
    titulo = undefined,
    subtitulo = undefined,
    mensagem = "",
    urlPerfil = "",
    email = "",
    emailAssunto = "",
    urlPagina = undefined,
  } = {}) {
    if (elTitulo && titulo !== undefined) {
      elTitulo.textContent = titulo;
    }
    if (elSubtitulo && subtitulo !== undefined) {
      elSubtitulo.textContent = subtitulo;
    }
    if (elInputInstancia && !elInputInstancia.value) {
      elInputInstancia.value = obterInstanciaSalva();
    }
    if (elTextarea) {
      elTextarea.value = mensagem;
    }
    if (elLinkPerfil) {
      const urlPerfilSegura = sanitizarUrlExterna(urlPerfil);
      elLinkPerfil.href = urlPerfilSegura || "#";
      elLinkPerfil.hidden = !urlPerfilSegura;
    }
    if (elLinkEmail) {
      const emailSeguro = sanitizarEmail(email);
      if (emailSeguro) {
        elLinkEmail.href = `mailto:${emailSeguro}?subject=${encodeURIComponent(
          emailAssunto
        )}&body=${encodeURIComponent(mensagem)}`;
        elLinkEmail.hidden = false;
      } else {
        elLinkEmail.hidden = true;
      }
    }
    if (elLinkPagina && urlPagina !== undefined) {
      const urlPaginaSegura =
        sanitizarCaminhoRelativoSeguro(urlPagina, ["livros/"]) ||
        sanitizarUrlExterna(urlPagina, { permitirHttpLocal: ehAmbienteLocal() });
      elLinkPagina.href = urlPaginaSegura || "#";
      elLinkPagina.hidden = !urlPaginaSegura;
    }

    modal.showModal();
  }

  function fechar() {
    if (modal.open) modal.close();
  }

  return { modal, abrir, fechar };
}
