import { ROTULOS_CONSERVACAO, ROTULOS_OFERTA, formatarLocalizacao } from "../lib/schema.js";
import { resolverLinkPublicoItem } from "../lib/fediverse.js";
import { formatarResumoOferta } from "../lib/utils.js";

/**
 * Gera Alt Text descritivo e acessível pronto para colar no Mastodon, Pixelfed, Pleroma ou Misskey.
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
}) {
  const local = formatarLocalizacao(store?.location);
  const nomeLoja = store?.name || "Cordel";
  const handle = store?.fediverse ? ` (${store.fediverse})` : "";
  const sufixoLocal = local ? `, em ${local}` : "";

  if (modo === "unico" && itensSlide[0]) {
    const item = itensSlide[0];
    const autor = item.details?.author ? `, de ${item.details.author}` : "";
    const cond = ROTULOS_CONSERVACAO[item.condition] || item.condition;
    const oferta = mostrarPreco
      ? formatarResumoOferta(item)
      : item.offerTypes.map((t) => ROTULOS_OFERTA[t] || t).join(" ou ");

    const partes = [
      `Arte no formato ${formato.rotulo} da estante "${nomeLoja}"${handle}${sufixoLocal}, destacando o livro "${item.title}"${autor}.`,
      `Exibe a foto da capa do exemplar (${cond}), com oferta: ${oferta}.`,
    ];
    if (mostrarNota && item.curatorNote) {
      partes.push(`Nota da curadoria: "${item.curatorNote}".`);
    }
    if (item.offerTypes.includes("troca") && item.exchangeFor) {
      partes.push(`Interesse de troca: ${item.exchangeFor}.`);
    }
    if (cta) {
      partes.push(`Rodapé: "${cta}".`);
    }
    return partes.join(" ");
  }

  const infoSlide = totalSlides > 1 ? ` (slide ${slideAtual} de ${totalSlides})` : "";
  const cabecalho = `Arte no formato ${formato.rotulo}${infoSlide} da estante "${nomeLoja}"${handle}${sufixoLocal}, com o título "${
    tituloLista || "Livros disponíveis na estante"
  }", exibindo ${itensSlide.length} ${itensSlide.length === 1 ? "livro" : "livros"} com suas capas:`;

  const descricoes = itensSlide.map((item, idx) => {
    const autor = item.details?.author ? ` — ${item.details.author}` : "";
    const cond = ROTULOS_CONSERVACAO[item.condition] || item.condition;
    const oferta = mostrarPreco
      ? formatarResumoOferta(item)
      : item.offerTypes.map((t) => ROTULOS_OFERTA[t] || t).join("/");
    return `${idx + 1}) "${item.title}"${autor} (${cond}, ${oferta})`;
  });

  const rodape = cta ? ` Rodapé: "${cta}".` : "";
  return `${cabecalho} ${descricoes.join("; ")}.${rodape}`;
}

/**
 * Gera legenda sugerida com hashtags e link para publicar no Fediverso junto com a arte.
 */
export function gerarLegendaArte({ modo, itens = [], store, tituloLista = "", mostrarPreco = true }) {
  const modalidadesUnicas = new Set();
  for (const item of itens) {
    for (const m of item.offerTypes) modalidadesUnicas.add(m);
  }
  const tagsOferta = [...modalidadesUnicas]
    .map((m) => `#${(ROTULOS_OFERTA[m] || m).replace(/\s+/g, "")}`)
    .join(" ");

  if (modo === "unico" && itens[0]) {
    const item = itens[0];
    const autor = item.details?.author ? ` — ${item.details.author}` : "";
    const oferta = mostrarPreco
      ? formatarResumoOferta(item)
      : item.offerTypes.map((t) => ROTULOS_OFERTA[t] || t).join(" · ");
    const link = resolverLinkPublicoItem(item, store);

    const linhas = [`📚 ${item.title}${autor}`, `Oferta: ${oferta}`];
    if (item.curatorNote) linhas.push(`"${item.curatorNote}"`);
    if (item.offerTypes.includes("troca") && item.exchangeFor) {
      linhas.push(`🔄 Troca por: ${item.exchangeFor}`);
    }
    linhas.push("", link, "", `#Cordel #Livros #Fediverso ${tagsOferta}`.trim());
    return linhas.join("\n");
  }

  const titulo = tituloLista || "Livros disponíveis na minha estante";
  const linhas = [`📚 ${titulo} (${itens.length} ${itens.length === 1 ? "exemplar" : "exemplares"}):`, ""];

  for (const item of itens.slice(0, 8)) {
    const autor = item.details?.author ? ` — ${item.details.author}` : "";
    const oferta = mostrarPreco
      ? ` (${formatarResumoOferta(item)})`
      : ` (${item.offerTypes.map((t) => ROTULOS_OFERTA[t] || t).join("/")})`;
    linhas.push(`• ${item.title}${autor}${oferta}`);
  }
  if (itens.length > 8) {
    linhas.push(`… e mais ${itens.length - 8} exemplar(es) na estante!`);
  }

  const linkLoja = store?.url || "";
  if (linkLoja) {
    linhas.push("", `Vitrine completa: ${linkLoja}`);
  }
  linhas.push("", `#Cordel #Livros #Sebo #Fediverso ${tagsOferta}`.trim());
  return linhas.join("\n");
}
