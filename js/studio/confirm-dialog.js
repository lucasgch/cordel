import { t } from "../lib/i18n.js";
import { configurarFecharDialogBackdrop } from "../lib/ui.js";

/**
 * Configura o fechamento ao clicar no backdrop do diálogo de confirmação do Estúdio.
 */
export function configurarDialogConfirmacao() {
  const modalConf = document.getElementById("modal-confirmacao");
  configurarFecharDialogBackdrop(modalConf);
}

/**
 * Diálogo de confirmação acessível via <dialog> nativo (sem window.confirm).
 */
export function pedirConfirmacao({
  titulo,
  texto,
  rotuloConfirmar = t("comum.confirmar"),
  rotuloCancelar = t("comum.cancelar"),
}) {
  return new Promise((resolve) => {
    const dialog = document.getElementById("modal-confirmacao");
    const tituloEl = document.getElementById("modal-conf-titulo");
    const textoEl = document.getElementById("modal-conf-texto");
    const btnOk = document.getElementById("btn-conf-confirmar");
    const btnCancel = document.getElementById("btn-conf-cancelar");
    const btnFechar = document.getElementById("btn-fechar-conf");

    if (!dialog) return resolve(false);

    tituloEl.textContent = titulo;
    textoEl.textContent = texto;
    btnOk.textContent = rotuloConfirmar;
    btnCancel.textContent = rotuloCancelar;

    let resolvido = false;
    const finalizar = (resultado) => {
      if (resolvido) return;
      resolvido = true;
      btnOk.removeEventListener("click", onOk);
      btnCancel.removeEventListener("click", onCancel);
      btnFechar.removeEventListener("click", onCancel);
      dialog.removeEventListener("cancel", onCancel);
      dialog.removeEventListener("close", onCancel);
      if (dialog.open) dialog.close();
      resolve(resultado);
    };

    const onOk = () => finalizar(true);
    const onCancel = () => finalizar(false);

    btnOk.addEventListener("click", onOk);
    btnCancel.addEventListener("click", onCancel);
    btnFechar.addEventListener("click", onCancel);
    dialog.addEventListener("cancel", onCancel);
    dialog.addEventListener("close", onCancel);

    dialog.showModal();
  });
}
