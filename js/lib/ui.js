import { resolverUrlPerfilFediverso } from "./fediverse.js";
import { t } from "./i18n.js";
import { formatarLocalizacao, sanitizarUrlExterna } from "./schema.js";

const CHAVE_TEMA = "cordel:tema";

export function obterTemaAtual(padrao = "claro") {
  try {
    const salvo = localStorage.getItem(CHAVE_TEMA);
    if (salvo === "escuro" || salvo === "claro") return salvo;
  } catch {
    // Ignora bloqueio de storage
  }
  if (padrao === "escuro") return "escuro";
  return window.matchMedia?.("(prefers-color-scheme: dark)")?.matches ? "escuro" : "claro";
}

export function aplicarTema(tema) {
  const normalizado = tema === "escuro" ? "escuro" : "claro";
  document.documentElement.dataset.tema = normalizado;
  try {
    localStorage.setItem(CHAVE_TEMA, normalizado);
  } catch {
    // Ignora bloqueio de storage
  }
  const botao = document.getElementById("btn-tema");
  if (botao) {
    const escuro = normalizado === "escuro";
    botao.textContent = escuro ? "☀️" : "🌙";
    const label = escuro ? t("nav.temaClaro") : t("nav.temaEscuro");
    botao.setAttribute("aria-label", label);
    botao.title = label;
  }
  window.dispatchEvent(new CustomEvent("cordel:tema-alterado", { detail: { tema: normalizado } }));
}

export function inicializarTema(temaPadraoLoja = "claro") {
  aplicarTema(obterTemaAtual(temaPadraoLoja));
  const botao = document.getElementById("btn-tema");
  if (botao && !botao.dataset.vinculado) {
    botao.dataset.vinculado = "true";
    botao.addEventListener("click", () => {
      const atual = document.documentElement.dataset.tema === "escuro" ? "escuro" : "claro";
      aplicarTema(atual === "escuro" ? "claro" : "escuro");
    });
    window.addEventListener("cordel:idioma-alterado", () => {
      const atual = document.documentElement.dataset.tema === "escuro" ? "escuro" : "claro";
      aplicarTema(atual);
    });
  }
}

function obterHostToasts() {
  const dialogosAbertos = document.querySelectorAll?.("dialog[open]");
  if (dialogosAbertos?.length) {
    return dialogosAbertos[dialogosAbertos.length - 1];
  }
  return document.body;
}

function anexarContainerToastsNoHost(container) {
  const host = obterHostToasts();
  if (!host) return;
  if (container.parentElement !== host) {
    host.appendChild(container);
  }
  if (
    host !== document.body &&
    typeof host.addEventListener === "function" &&
    !host.dataset?.toastsCloseVinculado
  ) {
    if (host.dataset) host.dataset.toastsCloseVinculado = "true";
    host.addEventListener(
      "close",
      () => {
        if (host.dataset) delete host.dataset.toastsCloseVinculado;
        if (container.parentElement === host) {
          anexarContainerToastsNoHost(container);
        }
      },
      { once: true }
    );
  }
}

export function mostrarToast(mensagem, tipo = "info", duracaoMs = 3800) {
  let container = document.querySelector(".container-toasts");
  if (!container) {
    container = document.createElement("div");
    container.className = "container-toasts";
    container.setAttribute("role", "status");
    container.setAttribute("aria-live", "polite");
  }
  anexarContainerToastsNoHost(container);

  const toast = document.createElement("div");
  toast.className = `toast toast-${tipo}`;

  const texto = document.createElement("span");
  texto.textContent = mensagem;

  const btnFechar = document.createElement("button");
  btnFechar.type = "button";
  btnFechar.className = "toast-fechar";
  btnFechar.setAttribute("aria-label", t("comum.fecharNotificacao"));
  btnFechar.textContent = "×";
  btnFechar.addEventListener("click", () => toast.remove());

  toast.append(texto, btnFechar);
  container.appendChild(toast);

  if (duracaoMs > 0) {
    setTimeout(() => toast.remove(), duracaoMs);
  }
}

/**
 * Atualiza identidade da loja no cabeçalho, rodapé e injeta <link rel="me"> para verificação no Fediverso.
 */
export function aplicarIdentidadeLoja(store) {
  if (!store) return;

  const nomeEl = document.getElementById("logo-nome-loja");
  if (nomeEl) nomeEl.textContent = store.name;

  const subEl = document.getElementById("logo-subtitulo-loja");
  if (subEl) {
    const local = formatarLocalizacao(store.location);
    subEl.textContent = local ? `${store.curator} · ${local}` : store.curator;
  }

  const rodapeNome = document.getElementById("rodape-nome-loja");
  if (rodapeNome) rodapeNome.textContent = store.name;

  const rodapeTagline = document.getElementById("rodape-tagline");
  if (rodapeTagline) rodapeTagline.textContent = store.tagline;

  const urlFedi = sanitizarUrlExterna(
    store.contacts?.fediverse || resolverUrlPerfilFediverso(store.fediverse)
  );
  const linkFediRodape = document.getElementById("rodape-link-fediverso");
  if (linkFediRodape) {
    if (urlFedi) {
      linkFediRodape.href = urlFedi;
      linkFediRodape.textContent = store.fediverse || t("livro.verPerfilFedi");
      linkFediRodape.hidden = false;
    } else {
      linkFediRodape.removeAttribute("href");
      linkFediRodape.hidden = true;
    }
  }

  const linkRelMeExistente = document.querySelector('link[rel="me"]');
  if (urlFedi) {
    if (linkRelMeExistente) {
      linkRelMeExistente.href = urlFedi;
    } else {
      const linkRelMe = document.createElement("link");
      linkRelMe.rel = "me";
      linkRelMe.href = urlFedi;
      document.head.appendChild(linkRelMe);
    }
  } else if (linkRelMeExistente) {
    linkRelMeExistente.remove();
  }

  const mostrarStudioNav = store.showStudioNav !== false;
  document.querySelectorAll('.site-nav a[href$="studio.html"], .footer-links a[href$="studio.html"]').forEach((link) => {
    if (link.getAttribute("aria-current") === "page") return;
    const item = link.closest("li") || link;
    item.hidden = !mostrarStudioNav;
  });
}

export function configurarFecharDialogBackdrop(dialog) {
  if (!dialog || dialog.dataset.backdropVinculado) return;
  dialog.dataset.backdropVinculado = "true";
  dialog.addEventListener("click", (evento) => {
    if (evento.target === dialog) {
      dialog.close();
    }
  });
}

/**
 * Controla o menu de navegação mobile com botão acessível (aria-expanded, aria-controls,
 * fechamento por Escape, clique fora, clique em link e redimensionamento para desktop).
 */
export function inicializarMenuMobile() {
  const btn = document.getElementById("btn-menu-mobile");
  if (!btn || btn.dataset.vinculado) return;

  const navId = btn.getAttribute("aria-controls") || "nav-principal";
  const nav = document.getElementById(navId) || document.querySelector(".site-nav");
  if (!nav) return;

  btn.dataset.vinculado = "true";
  const icone = btn.querySelector("[aria-hidden='true']");
  const header = btn.closest(".site-header");

  const atualizarRotulo = (aberto) => {
    btn.setAttribute("aria-expanded", String(aberto));
    btn.setAttribute("aria-label", aberto ? t("nav.menuFecharAria") : t("nav.menuAbrirAria"));
    if (icone) icone.textContent = aberto ? "✕" : "☰";
  };

  const definirAberto = (abrir, { retornarFoco = false } = {}) => {
    const aberto = Boolean(abrir);
    nav.classList.toggle("menu-aberto", aberto);
    atualizarRotulo(aberto);
    if (!aberto && retornarFoco) {
      btn.focus();
    }
  };

  atualizarRotulo(false);

  btn.addEventListener("click", () => {
    const abertoAtual = btn.getAttribute("aria-expanded") === "true";
    definirAberto(!abertoAtual);
  });

  document.addEventListener("keydown", (evento) => {
    if (evento.key !== "Escape") return;
    if (btn.getAttribute("aria-expanded") !== "true") return;
    evento.preventDefault();
    definirAberto(false, { retornarFoco: true });
  });

  document.addEventListener("click", (evento) => {
    if (btn.getAttribute("aria-expanded") !== "true") return;
    const alvo = evento.target;
    if (header?.contains(alvo) || btn.contains(alvo) || nav.contains(alvo)) return;
    definirAberto(false);
  });

  nav.addEventListener("click", (evento) => {
    if (btn.getAttribute("aria-expanded") !== "true") return;
    if (evento.target.closest("a")) {
      definirAberto(false);
    }
  });

  const mediaDesktop = window.matchMedia?.("(min-width: 721px)");
  mediaDesktop?.addEventListener?.("change", (evento) => {
    if (evento.matches && btn.getAttribute("aria-expanded") === "true") {
      definirAberto(false);
    }
  });

  window.addEventListener("cordel:idioma-alterado", () => {
    const abertoAtual = btn.getAttribute("aria-expanded") === "true";
    atualizarRotulo(abertoAtual);
  });
}
