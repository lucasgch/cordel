import { resolverLinkPublicoItem } from "../lib/fediverse.js";
import {
  obterIdiomaAtual,
  obterRotuloConservacao,
  obterRotuloOferta,
  t,
} from "../lib/i18n.js";
import { formatarLocalizacao } from "../lib/schema.js";
import { formatarResumoOferta } from "../lib/utils.js";

/**
 * Gera Alt Text descritivo e acessível em pt-BR ou en pronto para colar no Mastodon, Pixelfed, Pleroma ou Misskey.
 */
export function gerarAltTextArte({
  modo,
  itensSlide = [],
  store,
  formato,
  slideAtual = 1,
  totalSlides = 1,
  tituloLista = "",
  mostrarPreco = true,
  mostrarNota = true,
  cta = "",
  idioma = obterIdiomaAtual(),
}) {
  const local = formatarLocalizacao(store?.location);
  const nomeLoja = store?.name || "Cordel";
  const handle = store?.fediverse ? ` (${store.fediverse})` : "";
  const sufixoLocal = local ? (idioma === "en" ? ` in ${local}` : `, em ${local}`) : "";

  if (modo === "unico" && itensSlide[0]) {
    const item = itensSlide[0];
    const autor = item.details?.author
      ? idioma === "en"
        ? ` by ${item.details.author}`
        : `, de ${item.details.author}`
      : "";
    const cond = obterRotuloConservacao(item.condition, idioma);
    const oferta = mostrarPreco
      ? formatarResumoOferta(item, idioma)
      : item.offerTypes.map((tipo) => obterRotuloOferta(tipo, idioma)).join(idioma === "en" ? " or " : " ou ");

    const partes = [
      t(
        "arte.altUnicoInicio",
        { formato: formato.rotulo, loja: nomeLoja, handle, local: sufixoLocal, titulo: item.title, autor },
        idioma
      ),
      t("arte.altUnicoCapa", { cond, oferta }, idioma),
    ];
    if (mostrarNota && item.curatorNote) {
      partes.push(t("arte.altUnicoNota", { nota: item.curatorNote }, idioma));
    }
    if (item.offerTypes.includes("troca") && item.exchangeFor) {
      partes.push(t("arte.altUnicoTroca", { troca: item.exchangeFor }, idioma));
    }
    if (cta) {
      partes.push(t("arte.altRodape", { cta }, idioma));
    }
    return partes.join(" ");
  }

  const slideInfo =
    totalSlides > 1 ? t("arte.slideInfo", { atual: slideAtual, total: totalSlides }, idioma) : "";
  const livroPalavra = itensSlide.length === 1 ? t("arte.livroSing", {}, idioma) : t("arte.livroPlur", {}, idioma);
  const cabecalho = t(
    "arte.altListaInicio",
    {
      formato: formato.rotulo,
      slideInfo,
      loja: nomeLoja,
      handle,
      local: sufixoLocal,
      tituloLista: tituloLista || t("arte.tituloListaPadrao", {}, idioma),
      qtd: itensSlide.length,
      livroPalavra,
    },
    idioma
  );

  const descricoes = itensSlide.map((item, idx) => {
    const autor = item.details?.author ? ` — ${item.details.author}` : "";
    const cond = obterRotuloConservacao(item.condition, idioma);
    const oferta = mostrarPreco
      ? formatarResumoOferta(item, idioma)
      : item.offerTypes.map((tipo) => obterRotuloOferta(tipo, idioma)).join("/");
    return `${idx + 1}) "${item.title}"${autor} (${cond}, ${oferta})`;
  });

  const rodape = cta ? ` ${t("arte.altRodape", { cta }, idioma)}` : "";
  return `${cabecalho} ${descricoes.join("; ")}.${rodape}`;
}

/**
 * Gera legenda sugerida em pt-BR ou en com hashtags e link para publicar no Fediverso junto com a arte.
 */
export function gerarLegendaArte({
  modo,
  itens = [],
  store,
  tituloLista = "",
  mostrarPreco = true,
  idioma = obterIdiomaAtual(),
}) {
  const modalidadesUnicas = new Set();
  for (const item of itens) {
    for (const m of item.offerTypes) modalidadesUnicas.add(m);
  }
  const tagsOferta = [...modalidadesUnicas]
    .map((m) => `#${obterRotuloOferta(m, idioma).replace(/[^a-zA-Z0-9À-ÿ]+/g, "")}`)
    .join(" ");

  if (modo === "unico" && itens[0]) {
    const item = itens[0];
    const autor = item.details?.author ? ` — ${item.details.author}` : "";
    const oferta = mostrarPreco
      ? formatarResumoOferta(item, idioma)
      : item.offerTypes.map((tipo) => obterRotuloOferta(tipo, idioma)).join(" · ");
    const link = resolverLinkPublicoItem(item, store);

    const linhas = [
      `📚 ${item.title}${autor}`,
      t("fedi.shareOferta", { oferta }, idioma),
    ];
    if (item.curatorNote) linhas.push(`"${item.curatorNote}"`);
    if (item.offerTypes.includes("troca") && item.exchangeFor) {
      linhas.push(t("fedi.shareTroca", { troca: item.exchangeFor }, idioma));
    }
    linhas.push("", link, "", `${t("fedi.shareTagsBase", {}, idioma)} ${tagsOferta}`.trim());
    return linhas.join("\n");
  }

  const titulo = tituloLista || t("arte.tituloListaPadrao", {}, idioma);
  const palavra = itens.length === 1 ? t("comunidade.exemplarSing", {}, idioma) : t("comunidade.exemplarPlur", {}, idioma);
  const linhas = [t("arte.legendaListaCab", { titulo, qtd: itens.length, palavra }, idioma), ""];

  for (const item of itens.slice(0, 8)) {
    const autor = item.details?.author ? ` — ${item.details.author}` : "";
    const oferta = mostrarPreco
      ? ` (${formatarResumoOferta(item, idioma)})`
      : ` (${item.offerTypes.map((tipo) => obterRotuloOferta(tipo, idioma)).join("/")})`;
    linhas.push(`• ${item.title}${autor}${oferta}`);
  }
  if (itens.length > 8) {
    linhas.push(t("arte.legendaMais", { n: itens.length - 8 }, idioma));
  }

  const linkLoja = store?.url || "";
  if (linkLoja) {
    linhas.push("", t("arte.legendaVitrine", { url: linkLoja }, idioma));
  }
  const baseTags = idioma === "en" ? "#Cordel #Books #Bookshop #Fediverse" : "#Cordel #Livros #Sebo #Fediverso";
  linhas.push("", `${baseTags} ${tagsOferta}`.trim());
  return linhas.join("\n");
}
