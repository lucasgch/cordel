import { analisarHandleFediverso } from "../lib/fediverse.js";
import { t } from "../lib/i18n.js";
import { sanitizarEmail, sanitizarUrlExterna } from "../lib/sanitize.js";
import { aplicarIdentidadeLoja, mostrarToast } from "../lib/ui.js";
import { estado, persistirEstado } from "./state.js";

/**
 * Inicializa o controlador da aba "Perfil & Rede" (identidade da estante e lista following / Bookring).
 */
export function inicializarControladorPerfil({ aoSalvarPerfil } = {}) {
  function atualizarPreviewHandle() {
    const input = document.getElementById("perfil-fediverso");
    const preview = document.getElementById("preview-handle-fedi");
    if (!input || !preview) return;

    const valor = input.value.trim();
    if (!valor) {
      preview.textContent = 'Formato: @usuario@instancia.tld (ativa verificação rel="me").';
      return;
    }
    const analisado = analisarHandleFediverso(valor);
    preview.textContent = analisado
      ? `Perfil válido: ${analisado.url}`
      : "Formato inválido — use @usuario@instancia.tld (ex.: @lucas@mastodon.social).";
  }

  function renderizarListaFollowing() {
    const ul = document.getElementById("lista-following");
    if (!ul || !estado.catalogo) return;
    ul.replaceChildren();

    if (estado.catalogo.following.length === 0) {
      const li = document.createElement("li");
      li.style.color = "var(--text-muted)";
      li.textContent = t("studio.followingVazio");
      ul.appendChild(li);
      return;
    }

    for (const url of estado.catalogo.following) {
      const li = document.createElement("li");
      const span = document.createElement("span");
      span.textContent = url;

      const btnRemover = document.createElement("button");
      btnRemover.type = "button";
      btnRemover.className = "btn btn-perigo btn-compacto";
      btnRemover.textContent = t("studio.followingRemover");
      btnRemover.addEventListener("click", async () => {
        estado.catalogo.following = estado.catalogo.following.filter((u) => u !== url);
        await persistirEstado({ dirty: true });
        renderizarListaFollowing();
        mostrarToast(t("comunidade.toastRemovida"), "info");
      });

      li.append(span, btnRemover);
      ul.appendChild(li);
    }
  }

  function preencherFormularioPerfil() {
    if (!estado.catalogo) return;
    const { store } = estado.catalogo;
    document.getElementById("perfil-nome").value = store.name;
    document.getElementById("perfil-curador").value = store.curator;
    document.getElementById("perfil-tagline").value = store.tagline;
    document.getElementById("perfil-cidade").value = store.location?.city || "";
    document.getElementById("perfil-regiao").value = store.location?.region || "";
    document.getElementById("perfil-pais").value = store.location?.country || "BR";
    document.getElementById("perfil-fediverso").value = store.fediverse || "";
    document.getElementById("perfil-url").value = store.url || "";
    document.getElementById("perfil-email").value = store.contacts?.email || "";
    document.getElementById("perfil-matrix").value = store.contacts?.matrix || "";
    document.getElementById("perfil-tema").value = store.theme || "claro";
    const selIdioma = document.getElementById("perfil-idioma");
    if (selIdioma) selIdioma.value = store.language || "pt-BR";
    const selMoeda = document.getElementById("perfil-moeda");
    if (selMoeda) selMoeda.value = store.currency || "BRL";
    const checkStudioNav = document.getElementById("perfil-mostrar-studio-nav");
    if (checkStudioNav) checkStudioNav.checked = store.showStudioNav !== false;
    atualizarPreviewHandle();
    renderizarListaFollowing();
  }

  async function salvarPerfil(evento) {
    evento.preventDefault();
    const handleBruto = document.getElementById("perfil-fediverso").value.trim();
    const analisado = handleBruto ? analisarHandleFediverso(handleBruto) : null;
    if (handleBruto && !analisado) {
      mostrarToast("Verifique o formato do handle do Fediverso (@usuario@instancia.tld).", "aviso");
      document.getElementById("perfil-fediverso")?.focus();
      return;
    }

    const inputUrl = document.getElementById("perfil-url");
    const urlBruta = inputUrl.value.trim();
    const urlSegura = urlBruta
      ? sanitizarUrlExterna(urlBruta, { permitirHttpLocal: true }).replace(/\/+$/, "")
      : "";
    if (urlBruta && !urlSegura) {
      mostrarToast("Informe uma URL pública válida começando com https:// (sem credenciais embutidas).", "aviso");
      inputUrl?.focus();
      return;
    }

    const inputEmail = document.getElementById("perfil-email");
    const emailBruto = inputEmail.value.trim();
    const emailSeguro = emailBruto ? sanitizarEmail(emailBruto) : "";
    if (emailBruto && !emailSeguro) {
      mostrarToast("Informe um endereço de e-mail válido.", "aviso");
      inputEmail?.focus();
      return;
    }

    estado.catalogo.store = {
      name: document.getElementById("perfil-nome").value.trim() || "Cordel — Estante Comunitária",
      curator: document.getElementById("perfil-curador").value.trim() || "Curadoria Independente",
      tagline: document.getElementById("perfil-tagline").value.trim(),
      location: {
        city: document.getElementById("perfil-cidade").value.trim(),
        region: document.getElementById("perfil-regiao").value.trim(),
        country: document.getElementById("perfil-pais").value.trim() || "BR",
      },
      fediverse: analisado ? analisado.handle : "",
      url: urlSegura,
      contacts: {
        fediverse: analisado ? analisado.url : "",
        email: emailSeguro,
        matrix: document.getElementById("perfil-matrix").value.trim(),
      },
      theme: document.getElementById("perfil-tema").value === "escuro" ? "escuro" : "claro",
      language: document.getElementById("perfil-idioma")?.value === "en" ? "en" : "pt-BR",
      currency: document.getElementById("perfil-moeda")?.value || "BRL",
      showStudioNav: document.getElementById("perfil-mostrar-studio-nav")?.checked !== false,
    };

    aplicarIdentidadeLoja(estado.catalogo.store);
    await persistirEstado({ dirty: true });
    mostrarToast(t("studio.perfilSalvoToast"), "sucesso");
    aoSalvarPerfil?.();
  }

  /* === Binding de eventos === */
  document.getElementById("form-perfil")?.addEventListener("submit", salvarPerfil);
  document.getElementById("perfil-fediverso")?.addEventListener("input", atualizarPreviewHandle);

  document.getElementById("btn-adicionar-following")?.addEventListener("click", async () => {
    const input = document.getElementById("input-nova-loja-rede");
    const valorBruto = input?.value.trim() || "";
    const valor = sanitizarUrlExterna(valorBruto, { permitirHttpLocal: true });
    if (!valor) {
      mostrarToast("Informe uma URL completa e segura começando com https:// (ex.: .../data/catalog.json).", "aviso");
      input?.focus();
      return;
    }
    if (estado.catalogo.following.includes(valor)) {
      mostrarToast("Esta estante já está na sua lista.", "info");
      return;
    }
    estado.catalogo.following.push(valor);
    input.value = "";
    await persistirEstado({ dirty: true });
    renderizarListaFollowing();
    mostrarToast("Estante adicionada à sua rede!", "sucesso");
  });

  return {
    preencherFormulario: preencherFormularioPerfil,
    renderizarFollowing: renderizarListaFollowing,
  };
}
