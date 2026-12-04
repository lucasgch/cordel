/**
 * Sistema leve e isomórfico de internacionalização (pt-BR e en) para o Cordel.
 * Funciona tanto no navegador quanto no Node.js (scripts/sync-static.mjs).
 */

export const IDIOMAS_SUPORTADOS = Object.freeze(["pt-BR", "en"]);
const CHAVE_IDIOMA = "cordel:idioma";

export const DICIONARIOS = Object.freeze({
  "pt-BR": {
    "meta.lang": "pt-BR",
    "nav.vitrine": "Vitrine",
    "nav.comunidade": "Comunidade",
    "nav.studio": "Estúdio",
    "nav.rss": "RSS",
    "nav.menuAria": "Abrir ou fechar menu",
    "nav.temaEscuro": "Alternar para tema escuro",
    "nav.temaClaro": "Alternar para tema claro",
    "nav.idiomaLabel": "PT",
    "nav.idiomaAria": "Mudar idioma para inglês (English)",
    "nav.idiomaTitle": "Switch to English",

    "cat.ficcao": "Ficção Científica",
    "cat.fantasia": "Fantasia",
    "cat.terror": "Terror",
    "cat.nao-ficcao": "Não Ficção",
    "cat.desenvolvimento": "Desenvolvimento",
    "cat.literatura": "Literatura",
    "cat.quadrinhos": "Quadrinhos",
    "cat.poesia": "Poesia",
    "cat.tecnologia": "Tecnologia",
    "cat.outros": "Outros",

    "oferta.venda": "Venda",
    "oferta.troca": "Troca",
    "oferta.doacao": "Doação",
    "oferta.emprestimo": "Empréstimo",

    "cond.novo": "Novo",
    "cond.seminovo": "Seminovo",
    "cond.usado": "Usado",
    "cond.desgastado": "Com marcas de uso",

    "status.disponivel": "Disponível",
    "status.reservado": "Reservado",
    "status.indisponivel": "Indisponível",

    "resumo.ouTroca": "{preco} · ou troca",
    "resumo.doacao": "Doação comunitária",
    "resumo.emprestimoOuTroca": "Empréstimo ou troca",
    "resumo.emprestimo": "Empréstimo",
    "resumo.troca": "Aberto para troca",
    "resumo.combinar": "A combinar",
    "resumo.vendaOuTrocaDm": "Venda ou troca · chama na DM",
    "resumo.disponivelEstante": "Disponível na estante",
    "resumo.emprestimoDisp": "Disponível para empréstimo",

    "vitrine.kicker": "Rede livre de livros · Fediverso",
    "vitrine.explorar": "Explorar estante",
    "vitrine.assinarRss": "Assinar Feed RSS",
    "vitrine.carregandoAcervo": "📚 Carregando acervo…",
    "vitrine.chipTotal": "📚 {disponiveis} disponíveis de {total}",
    "vitrine.acervoTitulo": "Acervo disponível",
    "vitrine.carregando": "Carregando…",
    "vitrine.buscaPlaceholder": "Buscar por título, autor, tag ou nota da curadoria…",
    "vitrine.filtroCategoria": "Categoria",
    "vitrine.todasCategorias": "Todas as categorias",
    "vitrine.filtroModalidade": "Modalidade",
    "vitrine.todasModalidades": "Todas as modalidades",
    "vitrine.filtroConservacao": "Conservação",
    "vitrine.qualquerEstado": "Qualquer estado",
    "vitrine.filtroOrdenacao": "Ordenar por",
    "vitrine.ordDestaque": "Destaques e disponíveis",
    "vitrine.ordRecentes": "Mais recentes",
    "vitrine.ordPrecoAsc": "Menor preço",
    "vitrine.ordPrecoDesc": "Maior preço",
    "vitrine.ordTitulo": "Ordem alfabética (A–Z)",
    "vitrine.apenasDisponiveis": "Mostrar apenas exemplares disponíveis",
    "vitrine.limparFiltros": "Limpar filtros",
    "vitrine.contadorTotal": "{total} exemplares na estante",
    "vitrine.contadorFiltrado": "Exibindo {visiveis} de {total} exemplares",
    "vitrine.vazio": "Nenhum exemplar encontrado com os filtros selecionados.",
    "vitrine.pilar1Titulo": "100% Autônoma",
    "vitrine.pilar1Texto": "Sem intermediários nem servidor central. Todos os dados vivem em um arquivo aberto data/catalog.json sob controle de quem publica.",
    "vitrine.pilar2Titulo": "Pensada para o Fediverso",
    "vitrine.pilar2Texto": "Cada livro tem sua própria página estática com preview rico (OpenGraph), Microformats2 e contato direto via Mastodon, Pleroma, GoToSocial ou Misskey.",
    "vitrine.pilar3Titulo": "Economia Solidária",
    "vitrine.pilar3Texto": "Suporte nativo a venda acessível, troca, doação e empréstimo comunitário, com schema preparado para evoluir além dos livros.",
    "vitrine.erroCarregar": "Não foi possível carregar data/catalog.json. Execute o projeto por meio de um servidor HTTP local (ex.: python3 -m http.server).",
    "vitrine.bannerAvisoTitulo": "Você tem alterações salvas apenas no rascunho do Estúdio",
    "vitrine.bannerAvisoDesc": "Esta página exibe o data/catalog.json publicado. Publique no Estúdio para refletir suas mudanças aqui.",
    "vitrine.bannerPreviewTitulo": "Modo pré-visualização — exibindo o rascunho local do Estúdio",
    "vitrine.bannerPreviewDesc": "Estas alterações ainda estão apenas no seu navegador e não foram publicadas no repositório.",
    "vitrine.bannerVerPreview": "Ver prévia do rascunho",
    "vitrine.bannerVerPublicado": "Voltar para versão publicada",
    "vitrine.bannerPublicar": "Publicar no Estúdio",

    "card.destaque": "Destaque",
    "card.verExemplar": "Ver exemplar",
    "card.verFicha": "Ver ficha",
    "card.fediverso": "Fediverso",
    "card.tenhoInteresse": "Tenho interesse",

    "modalShare.titulo": "Compartilhar no Fediverso",
    "modalShare.tituloLivro": "Compartilhar \"{titulo}\"",
    "modalShare.instanciaLabel": "Sua instância no Fediverso",
    "modalShare.instanciaPlaceholder": "ex.: mastodon.social, bolha.us, ursal.zone",
    "modalShare.instanciaAjuda": "Salva apenas no seu navegador para agilizar novos compartilhamentos.",
    "modalShare.postLabel": "Post pronto para microblog",
    "modalShare.abrirInstancia": "Abrir na minha instância",
    "modalShare.copiarTexto": "Copiar texto",
    "modalShare.abrirPagina": "Abrir página do livro",
    "modalShare.erroInstancia": "Informe o domínio da sua instância (ex.: mastodon.social).",
    "modalShare.textoCopiado": "Texto copiado! Cole no seu microblog do Fediverso.",

    "livro.interesseBtn": "Tenho interesse (Fediverso)",
    "livro.compartilharBtn": "Compartilhar no Fediverso",
    "livro.copiarLinkBtn": "Copiar link",
    "livro.interesseTroca": "Interesse de troca:",
    "livro.notaCuradoria": "Nota da curadoria",
    "livro.sobreExemplar": "Sobre o exemplar",
    "livro.detalhes": "Detalhes",
    "livro.conservacao": "Conservação",
    "livro.categoria": "Categoria",
    "livro.editora": "Editora",
    "livro.ano": "Ano",
    "livro.isbn": "ISBN",
    "livro.anunciadoPor": "Anunciado por",
    "livro.outrosLivros": "Outros livros nesta estante",
    "livro.naoEncontradoTitulo": "Exemplar não encontrado",
    "livro.naoEncontradoTexto": "Este livro pode ter sido removido ou teve seu endereço alterado.",
    "livro.voltarVitrine": "Voltar para a vitrine",
    "livro.modalInteresseTitulo": "Demonstrar interesse via Fediverso",
    "livro.modalInteresseSub": "Envie uma menção ou mensagem direta a partir da sua conta no Fediverso para combinar a retirada, envio ou troca diretamente com a curadoria.",
    "livro.modalCompartilharTitulo": "Compartilhar no Fediverso",
    "livro.modalCompartilharSub": "Publique este livro no seu microblog (Mastodon, Pleroma, GoToSocial, Misskey) com preview automático da capa.",
    "livro.mensagemPronta": "Mensagem pronta",
    "livro.copiarMensagem": "Copiar mensagem",
    "livro.abrirPerfilCurador": "Abrir perfil do curador",
    "livro.enviarEmail": "Enviar e-mail",
    "livro.linkCopiado": "Link permanente copiado!",
    "livro.msgCopiada": "Mensagem copiada para a área de transferência!",
    "livro.verPerfilFedi": "Ver perfil no Fediverso",

    "fedi.msgInteresse": "{prefixo}Olá! Tenho interesse no livro \"{titulo}\"{autor} [{oferta}] da estante {loja}. Ainda está disponível?\n\n{link}",
    "fedi.shareOferta": "Oferta: {oferta}",
    "fedi.shareTroca": "🔄 Troca por: {troca}",
    "fedi.shareTagsBase": "#Cordel #Livros #Fediverso",

    "footer.autonomia": "Publicado com autonomia via Cordel (HTML/CSS/ES Modules zero-build).",
    "footer.dadosAbertos": "Dados abertos (JSON)",
    "footer.dadosAbertosTitle": "Arquivo aberto data/catalog.json usado para conectar esta estante na rede Bookring",
    "footer.schema": "Schema solidarity-catalog-v1 · Compatível com RSS e Bridgy Fed.",
    "footer.studio": "Estúdio local-first: seus dados ficam salvos apenas no seu navegador até você exportar.",
    "footer.privacidade": "Seus rascunhos não são enviados a nenhum servidor externo.",
    "footer.comunidade": "Protocolo aberto solidarity-catalog-v1 · Federação direta via JSON estático (Bookring).",
    "footer.semServidor": "Sem servidor central ou rastreamento.",

    "comunidade.badge": "Bookring · Federação Client-Side",
    "comunidade.titulo": "Rede de Estantes Comunitárias",
    "comunidade.subtitulo": "Explore e pesquise livros diretamente nos arquivos data/catalog.json de outras pessoas e coletivos que usam o Cordel — sem banco de dados central, sem algoritmos e com contato direto via Fediverso.",
    "comunidade.copiarLink": "Copiar meu link Bookring",
    "comunidade.testarDemo": "Testar com estante demo",
    "comunidade.atualizar": "Atualizar rede",
    "comunidade.inputSeguirPlaceholder": "Cole a URL de outra loja Cordel (ex.: https://amiga.github.io/cordel ou .../data/catalog.json)",
    "comunidade.btnSeguir": "Seguir estante",
    "comunidade.ajudaSeguir": "Estantes adicionadas aqui ficam salvas no seu navegador. Para publicar uma lista permanente de estantes seguidas na sua loja, edite-a na aba Perfil & Fediverso do Estúdio.",
    "comunidade.estantesConectadas": "Estantes conectadas",
    "comunidade.descobertasTitulo": "Descoberta na rede (indicadas pelos seus contatos)",
    "comunidade.acervoTitulo": "Livros circulando na rede",
    "comunidade.buscaPlaceholder": "Buscar título, autor, tag ou nome da estante em toda a rede…",
    "comunidade.filtroEstante": "Estante",
    "comunidade.todasEstantes": "Todas as estantes",
    "comunidade.filtroCidade": "Cidade / Região",
    "comunidade.qualquerRegiao": "Qualquer região",
    "comunidade.apenasDisponiveis": "Apenas disponíveis",
    "comunidade.incluirPropria": "Incluir esta estante na busca",
    "comunidade.origemPropria": "Esta estante",
    "comunidade.origemCuradoria": "Seguida pela loja",
    "comunidade.origemVisitante": "Adicionada por você",
    "comunidade.onlineDisp": "Online · {n} disponíveis",
    "comunidade.indisponivel": "Estante indisponível",
    "comunidade.deixarSeguir": "Deixar de seguir",
    "comunidade.indicadaPor": "Indicada por {nome}",
    "comunidade.seguirBtn": "+ Seguir estante",
    "comunidade.contadorRede": "{itens} {itemPalavra} em {lojas} {lojaPalavra}",
    "comunidade.exemplarSing": "exemplar",
    "comunidade.exemplarPlur": "exemplares",
    "comunidade.estanteSing": "estante conectada",
    "comunidade.estantePlur": "estantes conectadas",
    "comunidade.vazio": "Nenhum exemplar encontrado na rede com esses filtros. Experimente limpar os filtros ou seguir novas estantes.",
    "comunidade.consultando": "Consultando estantes da rede…",
    "comunidade.modalTitulo": "Interesse em \"{titulo}\"",
    "comunidade.modalSub": "Anunciado por {loja}{local}. Envie uma menção ou DM pela sua instância do Fediverso.",
    "comunidade.toastRemovida": "Estante removida da sua rede local.",
    "comunidade.toastAdicionada": "Estante adicionada à sua rede local!",
    "comunidade.toastBuscando": "Estante adicionada! Buscando catálogo…",
    "comunidade.toastDemoJa": "A estante de demonstração já está conectada na sua rede.",
    "comunidade.toastDemoOk": "Estante de demonstração conectada (Sebo do Quintal)!",
    "comunidade.toastAtualizada": "Rede de estantes atualizada!",
    "comunidade.toastLinkCopiado": "Link do seu catalog.json copiado! Compartilhe no Fediverso.",
    "comunidade.toastUrlInvalida": "Informe uma URL válida (ex.: https://amiga.github.io/cordel).",

    "studio.titulo": "Estúdio do Curador",
    "studio.statusDirty": "Alterações locais prontas para exportar",
    "studio.statusClean": "Sincronizado no navegador",
    "studio.contadoresTopo": "{total} livros ({disponiveis} disponíveis)",
    "studio.capasSing": "1 capa nova no rascunho",
    "studio.capasPlur": "{n} capas novas no rascunho",
    "studio.novoLivro": "+ Novo livro",
    "studio.cadastrarLivro": "+ Cadastrar livro",
    "studio.exportarPublicar": "Exportar & Publicar",
    "studio.recarregarPublicado": "Descartar rascunho",
    "studio.recarregarPublicadoTitle": "Descarta as alterações feitas no rascunho e recarrega o arquivo data/catalog.json publicado",
    "studio.tabAcervo": "Acervo",
    "studio.tabPerfil": "Perfil & Fediverso",
    "studio.tabExportar": "Exportar & Publicar",
    "studio.tabArtes": "Posts & Stories",
    "studio.buscaPlaceholder": "Filtrar por título, autor ou slug…",
    "studio.todosStatus": "Todos os status",
    "studio.btnArte": "Arte",
    "studio.btnEditar": "Editar",
    "studio.btnDuplicar": "Duplicar",
    "studio.btnExcluir": "Excluir",
    "studio.capaLocalBadge": "Capa otimizada local",
    "studio.semLivros": "Nenhum livro encontrado. Clique em \"+ Cadastrar livro\" para adicionar à sua estante.",
    "studio.perfilTitulo": "Identidade da Loja e Curadoria",
    "studio.perfilDesc": "Esses dados aparecem na vitrine, no feed Atom (feed.xml) e nos links de contato do Fediverso.",
    "studio.perfilNome": "Nome da estante / loja *",
    "studio.perfilCurador": "Nome da curadoria / responsável *",
    "studio.perfilTagline": "Descrição curta (tagline)",
    "studio.perfilCidade": "Cidade",
    "studio.perfilRegiao": "Estado / Região",
    "studio.perfilPais": "País (ISO)",
    "studio.perfilFediverso": "Handle no Fediverso",
    "studio.perfilUrl": "URL pública da sua loja",
    "studio.perfilEmail": "E-mail de contato (opcional)",
    "studio.perfilMatrix": "Matrix (opcional)",
    "studio.perfilTema": "Tema padrão da loja",
    "studio.perfilIdioma": "Idioma padrão da loja",
    "studio.perfilMoeda": "Moeda padrão",
    "studio.temaClaro": "Claro editorial",
    "studio.temaEscuro": "Escuro",
    "studio.salvarPerfil": "Salvar configurações no rascunho",
    "studio.perfilMostrarStudioNav": "Exibir link \"Estúdio\" no menu principal da vitrine",
    "studio.perfilMostrarStudioNavAjuda": "Se desmarcado, o menu superior fica focado nos visitantes (você continua acessando pela URL direta /studio.html ou pelo rodapé).",
    "studio.followingTitulo": "Estantes seguidas (Bookring)",
    "studio.followingDesc": "Adicione a URL do data/catalog.json de outras lojas Cordel para conectar sua rede na aba Comunidade.",
    "studio.followingAdicionar": "Adicionar loja",
    "studio.followingVazio": "Nenhuma estante seguida ainda. Adicione URLs de catalog.json de amigos ou coletivos acima.",
    "studio.followingRemover": "Remover",
    "studio.expTitulo": "Pacote Estático Pronto para Publicar",
    "studio.expDesc": "Tudo é gerado localmente no seu navegador, sem servidor intermediário. Cada exportação já inclui o catálogo atualizado, o feed Atom (RSS/Bridgy Fed), todas as páginas individuais com OpenGraph e as novas capas em WebP.",
    "studio.expPaginas": "Páginas em livros/*.html",
    "studio.expCapas": "Capas novas em capas/",
    "studio.expArquivos": "Arquivos totais no pacote",
    "studio.expMetodo1Titulo": "1. Salvar direto na pasta do projeto",
    "studio.expMetodo1Desc": "Ideal para quem clonou o repositório no computador: escolha a pasta raiz do cordel e o navegador atualiza data/catalog.json, feed.xml, livros/ e capas/ automaticamente.",
    "studio.expMetodo1Btn": "Escolher pasta local e gravar",
    "studio.expMetodo2Titulo": "2. Baixar pacote .zip completo",
    "studio.expMetodo2Desc": "Funciona em qualquer navegador (inclusive Firefox, Safari e celular). Basta descompactar na raiz do seu repositório ou subir os arquivos no GitHub, Codeberg ou Neocities.",
    "studio.expMetodo2Btn": "Baixar pacote .zip",
    "studio.expMetodo3Titulo": "3. Backup ou restauração JSON",
    "studio.expMetodo3Desc": "Baixe apenas o catalog.json como cópia de segurança ou importe um arquivo existente para continuar editando de outro dispositivo.",
    "studio.expMetodo3Baixar": "Baixar catalog.json",
    "studio.expMetodo3Importar": "Importar catalog.json",
    "studio.passosTitulo": "Como publicar em 3 passos (GitHub Pages / Codeberg / Neocities)",
    "studio.bridgyTitulo": "Opcional: Transformar sua estante em conta ActivityPub (sem servidor)",
    "studio.bridgyDesc": "O Cordel já gera feed.xml (Atom 1.0), rel=\"me\" e marcação Microformats2 (h-entry/h-card). Com o serviço aberto e gratuito Bridgy Fed, qualquer pessoa no Mastodon ou Pleroma pode seguir a sua estante diretamente:",
    "studio.perfilSalvoToast": "Configurações da loja salvas no rascunho!",
    "studio.syncBarTitulo": "Alterações salvas apenas no rascunho do navegador",
    "studio.syncBarDesc": "Sobrescreva o data/catalog.json do repositório (local ou remoto) para refletir na Vitrine.",
    "studio.syncBarPreview": "Ver prévia na Vitrine",
    "studio.syncBarOpcoes": "Mais opções",
    "studio.syncBtnPastaVinculada": "Atualizar pasta \"{nome}\"",
    "studio.syncBtnPastaEscolher": "Gravar na pasta local",
    "studio.syncBtnGithub": "Publicar em {repo}",
    "studio.pastaVinculada": "Pasta vinculada: {nome}",
    "studio.expAtualizarPasta": "Atualizar pasta \"{nome}\" agora",
    "studio.expTrocarPasta": "Trocar pasta",
    "studio.expDesvincularPasta": "Desvincular",
    "studio.avisoFsIndisponivel": "Indisponível neste navegador (suportado em Chrome, Edge e Brave). Use o download do pacote .zip ou a publicação direta no GitHub.",
    "studio.toastPastaGravada": "Gravado na pasta \"{pasta}\": {total} arquivos atualizados{removidas}.",
    "studio.toastPastaDesvinculada": "Pasta local desvinculada. Na próxima gravação você poderá escolher outra.",
    "studio.ghTitulo": "Publicação Direta no GitHub (Repositório Remoto)",
    "studio.ghDesc": "Opcional e 100% no navegador (sem servidor intermediário). Envia data/catalog.json, feed.xml, livros/*.html e capas novas em um único commit direto para o seu repositório — atualizando o GitHub Pages automaticamente.",
    "studio.ghRepoLabel": "Repositório (usuario/repositorio)",
    "studio.ghBranchLabel": "Branch",
    "studio.ghTokenLabel": "Personal Access Token (Fine-grained PAT)",
    "studio.ghTokenAjuda": "Crie um Fine-grained PAT restrito apenas a este repositório com permissão \"Contents: Read and write\".",
    "studio.ghMsgLabel": "Mensagem do commit (opcional)",
    "studio.ghMsgPlaceholder": "Atualiza estante via Cordel Estúdio",
    "studio.ghLembrar": "Lembrar token neste dispositivo (se desmarcado, apaga ao fechar a aba)",
    "studio.ghPublicarBtn": "Publicar commit no GitHub",
    "studio.ghTestarBtn": "Testar conexão",
    "studio.ghLimparBtn": "Limpar token",
    "studio.ghErroConfigIncompleta": "Informe o repositório, a branch e o Personal Access Token do GitHub antes de publicar.",
    "studio.ghStatusTestando": "Testando conexão com a API do GitHub…",
    "studio.ghStatusConectado": "Conectado a {repo} (branch {branch}) com permissão de publicação.",
    "studio.ghStatusPublicando": "Enviando arquivos em commit único para o GitHub…",
    "studio.ghStatusSucesso": "Commit {sha} publicado em {repo} ({branch}) com {total} arquivos!",
    "studio.ghStatusTokenLimpo": "Token do GitHub removido deste navegador.",
    "studio.modalPubTitulo": "Aplicar alterações na Vitrine agora?",
    "studio.modalPubDesc": "Seu perfil foi salvo no rascunho do navegador. Para que o index.html e o feed.xml reflitam a mudança, deseja sobrescrever o data/catalog.json do seu repositório agora e recarregar a vitrine?",
    "studio.modalPubPastaVinculada": "Sobrescrever pasta local \"{nome}\"",
    "studio.modalPubPastaEscolher": "Escolher pasta local e sobrescrever",
    "studio.modalPubGithubConectado": "Publicar no GitHub ({repo})",
    "studio.modalPubGithubConfigurar": "Configurar publicação no GitHub",
    "studio.modalPubDepois": "Manter só no rascunho",
    "studio.confirmarPastaTitulo": "Confirmar pasta selecionada",
    "studio.confirmarPastaSubData": "A pasta \"{pasta}\" parece ser a subpasta data/ (contém catalog.json, mas não index.html). Escolha a pasta raiz do projeto para evitar criar data/data/. Deseja gravar aqui mesmo assim?",
    "studio.confirmarPastaNaoRaiz": "A pasta \"{pasta}\" não parece ser a raiz do projeto Cordel (não contém index.html). Gravar aqui não atualizará sua vitrine local. Deseja gravar mesmo assim?",
    "studio.confirmarPastaBtn": "Gravar mesmo assim",
    "studio.posGravacaoTitulo": "Gravado em \"{pasta}\"!",
    "studio.posGravacaoTexto": "O data/catalog.json, o feed.xml e as páginas dos livros foram atualizados e o rascunho temporário foi sincronizado automaticamente. Deseja abrir a Vitrine agora?",
    "studio.posGravacaoConfirmar": "Abrir Vitrine",
    "studio.posGravacaoContinuar": "Continuar no Estúdio",

    "arte.secao1": "1. Conteúdo da Arte",
    "arte.oqAnunciar": "O que você quer anunciar?",
    "arte.modoUnico": "Livro específico",
    "arte.modoLista": "Lista de livros (slides)",
    "arte.escolhaLivro": "Escolha o livro",
    "arte.livrosLista": "Livros incluídos na lista",
    "arte.presetDisponiveis": "Todos disponíveis",
    "arte.presetDestaques": "Destaques",
    "arte.presetTroca": "Para troca",
    "arte.presetLimpar": "Limpar",
    "arte.secao2": "2. Formato e Estilo",
    "arte.formatoLabel": "Formato da imagem",
    "arte.temaLabel": "Tema visual",
    "arte.temaClaro": "Editorial Claro",
    "arte.temaEscuro": "Noturno",
    "arte.temaCordel": "Papel Cordel",
    "arte.temaContraste": "Alto Contraste",
    "arte.tituloListaLabel": "Título da lista na imagem",
    "arte.tituloListaPadrao": "Livros disponíveis na estante",
    "arte.ctaLabel": "Chamada de rodapé (CTA)",
    "arte.ctaPadrao": "Chama no Fediverso para reservar, comprar ou trocar!",
    "arte.mostrarPreco": "Exibir preços nas ofertas de venda",
    "arte.mostrarNota": "Exibir nota da curadoria",
    "arte.mostrarLocal": "Exibir cidade/região no cabeçalho",
    "arte.previewTitulo": "Pré-visualização em alta definição",
    "arte.anterior": "◀ Anterior",
    "arte.proximo": "Próximo ▶",
    "arte.slideDe": "Slide {atual} de {total}",
    "arte.baixarPng": "Baixar imagem PNG",
    "arte.baixarZip": "Baixar todos os {n} slides (.zip)",
    "arte.acessibilidadeTitulo": "Acessibilidade & Publicação no Fediverso",
    "arte.altLabel": "Alt Text acessível (descrição da imagem)",
    "arte.copiarAlt": "Copiar Alt Text",
    "arte.altAjuda": "Cole no campo de descrição da imagem ao publicar no Mastodon, Pixelfed ou Pleroma.",
    "arte.legendaLabel": "Legenda sugerida com hashtags",
    "arte.copiarLegenda": "Copiar legenda",
    "arte.instanciaLabel": "Abrir compositor direto na sua instância",
    "arte.abrirFedi": "Abrir no Fediverso",
    "arte.apiSummary": "Publicação direta com imagem + Alt Text (API Mastodon / Pleroma / GoToSocial)",
    "arte.apiTokenLabel": "Token pessoal de acesso",
    "arte.apiVisLabel": "Visibilidade do post",
    "arte.visPublico": "Público",
    "arte.visNaoListado": "Não listado (silencioso)",
    "arte.visSeguidores": "Somente seguidores",
    "arte.apiLembrar": "Lembrar token neste dispositivo (se desmarcado, apaga ao fechar a aba)",
    "arte.apiPublicarBtn": "Publicar slide atual no Fediverso",
    "arte.apiTestarBtn": "Testar conexão",
    "arte.apiLimparBtn": "Limpar token",
    "arte.canvasNotaHeader": "NOTA DA CURADORIA",
    "arte.canvasTrocaPor": "Aceito troca por: {texto}",
    "arte.canvasSelecione": "Selecione pelo menos um livro para gerar a arte",
    "arte.selecaoResumo": "{qtd} selecionado(s) · {slides} {slidePalavra}",
    "arte.nenhumSel": "Nenhum livro selecionado.",
    "arte.altUnicoInicio": "Arte no formato {formato} da estante \"{loja}\"{handle}{local}, destacando o livro \"{titulo}\"{autor}.",
    "arte.altUnicoCapa": "Exibe a foto da capa do exemplar ({cond}), com oferta: {oferta}.",
    "arte.altUnicoNota": "Nota da curadoria: \"{nota}\".",
    "arte.altUnicoTroca": "Interesse de troca: {troca}.",
    "arte.altRodape": "Rodapé: \"{cta}\".",
    "arte.altListaInicio": "Arte no formato {formato}{slideInfo} da estante \"{loja}\"{handle}{local}, com o título \"{tituloLista}\", exibindo {qtd} {livroPalavra} com suas capas:",
    "arte.slideInfo": " (slide {atual} de {total})",
    "arte.livroSing": "livro",
    "arte.livroPlur": "livros",
    "arte.legendaListaCab": "📚 {titulo} ({qtd} {palavra}):",
    "arte.legendaMais": "… e mais {n} exemplar(es) na estante!",
    "arte.legendaVitrine": "Vitrine completa: {url}",
  },

  en: {
    "meta.lang": "en",
    "nav.vitrine": "Showcase",
    "nav.comunidade": "Community",
    "nav.studio": "Studio",
    "nav.rss": "RSS",
    "nav.menuAria": "Toggle navigation menu",
    "nav.temaEscuro": "Switch to dark theme",
    "nav.temaClaro": "Switch to light theme",
    "nav.idiomaLabel": "EN",
    "nav.idiomaAria": "Mudar idioma para Português (Brasil)",
    "nav.idiomaTitle": "Mudar para Português (BR)",

    "cat.ficcao": "Science Fiction",
    "cat.fantasia": "Fantasy",
    "cat.terror": "Horror",
    "cat.nao-ficcao": "Non-Fiction",
    "cat.desenvolvimento": "Self-Development",
    "cat.literatura": "Literature",
    "cat.quadrinhos": "Comics",
    "cat.poesia": "Poetry",
    "cat.tecnologia": "Technology",
    "cat.outros": "Other",

    "oferta.venda": "For Sale",
    "oferta.troca": "Swap",
    "oferta.doacao": "Free / Gift",
    "oferta.emprestimo": "Loan",

    "cond.novo": "New",
    "cond.seminovo": "Like New",
    "cond.usado": "Used",
    "cond.desgastado": "Well-worn",

    "status.disponivel": "Available",
    "status.reservado": "Reserved",
    "status.indisponivel": "Unavailable",

    "resumo.ouTroca": "{preco} · or swap",
    "resumo.doacao": "Community gift",
    "resumo.emprestimoOuTroca": "Loan or swap",
    "resumo.emprestimo": "Available to borrow",
    "resumo.troca": "Open to swap",
    "resumo.combinar": "Let's talk",
    "resumo.vendaOuTrocaDm": "Sale or swap · DM me",
    "resumo.disponivelEstante": "Available on shelf",
    "resumo.emprestimoDisp": "Available to borrow",

    "vitrine.kicker": "Independent book network · Fediverse",
    "vitrine.explorar": "Browse shelf",
    "vitrine.assinarRss": "Subscribe via RSS",
    "vitrine.carregandoAcervo": "📚 Loading catalog…",
    "vitrine.chipTotal": "📚 {disponiveis} available of {total}",
    "vitrine.acervoTitulo": "Available catalog",
    "vitrine.carregando": "Loading…",
    "vitrine.buscaPlaceholder": "Search by title, author, tag, or curator note…",
    "vitrine.filtroCategoria": "Category",
    "vitrine.todasCategorias": "All categories",
    "vitrine.filtroModalidade": "Offer type",
    "vitrine.todasModalidades": "All offer types",
    "vitrine.filtroConservacao": "Condition",
    "vitrine.qualquerEstado": "Any condition",
    "vitrine.filtroOrdenacao": "Sort by",
    "vitrine.ordDestaque": "Featured & available",
    "vitrine.ordRecentes": "Most recent",
    "vitrine.ordPrecoAsc": "Lowest price",
    "vitrine.ordPrecoDesc": "Highest price",
    "vitrine.ordTitulo": "Alphabetical (A–Z)",
    "vitrine.apenasDisponiveis": "Show available items only",
    "vitrine.limparFiltros": "Clear filters",
    "vitrine.contadorTotal": "{total} items on the shelf",
    "vitrine.contadorFiltrado": "Showing {visiveis} of {total} items",
    "vitrine.vazio": "No books matched the selected filters.",
    "vitrine.pilar1Titulo": "100% Autonomous",
    "vitrine.pilar1Texto": "No middlemen and no central server. All data lives in an open data/catalog.json file under your control.",
    "vitrine.pilar2Titulo": "Built for the Fediverse",
    "vitrine.pilar2Texto": "Every book gets its own static page with rich OpenGraph link previews, Microformats2, and direct contact via Mastodon, Pleroma, GoToSocial, or Misskey.",
    "vitrine.pilar3Titulo": "Solidarity Economy",
    "vitrine.pilar3Texto": "Native support for fair sales, swaps, free gifts, and community lending, with an extensible schema built to grow beyond books.",
    "vitrine.erroCarregar": "Could not load data/catalog.json. Serve this project over a local HTTP server (e.g., python3 -m http.server).",
    "vitrine.bannerAvisoTitulo": "You have unpublished draft changes in the Studio",
    "vitrine.bannerAvisoDesc": "This page shows the published data/catalog.json. Publish from the Studio to reflect your changes here.",
    "vitrine.bannerPreviewTitulo": "Preview mode — showing your local Studio draft",
    "vitrine.bannerPreviewDesc": "These changes only live in your browser right now and have not been published to the repository yet.",
    "vitrine.bannerVerPreview": "Preview draft",
    "vitrine.bannerVerPublicado": "Back to published version",
    "vitrine.bannerPublicar": "Publish in Studio",

    "card.destaque": "Featured",
    "card.verExemplar": "View book",
    "card.verFicha": "View details",
    "card.fediverso": "Fediverse",
    "card.tenhoInteresse": "I'm interested",

    "modalShare.titulo": "Share on the Fediverse",
    "modalShare.tituloLivro": "Share \"{titulo}\"",
    "modalShare.instanciaLabel": "Your Fediverse instance",
    "modalShare.instanciaPlaceholder": "e.g., mastodon.social, fosstodon.org, hachyderm.io",
    "modalShare.instanciaAjuda": "Saved locally in your browser only to speed up future shares.",
    "modalShare.postLabel": "Ready-to-post microblog copy",
    "modalShare.abrirInstancia": "Open on my instance",
    "modalShare.copiarTexto": "Copy text",
    "modalShare.abrirPagina": "Open book page",
    "modalShare.erroInstancia": "Enter your instance domain (e.g., mastodon.social).",
    "modalShare.textoCopiado": "Text copied! Paste it into your Fediverse microblog.",

    "livro.interesseBtn": "I'm interested (Fediverse)",
    "livro.compartilharBtn": "Share on Fediverse",
    "livro.copiarLinkBtn": "Copy link",
    "livro.interesseTroca": "Looking to swap for:",
    "livro.notaCuradoria": "Curator's note",
    "livro.sobreExemplar": "About this copy",
    "livro.detalhes": "Details",
    "livro.conservacao": "Condition",
    "livro.categoria": "Category",
    "livro.editora": "Publisher",
    "livro.ano": "Year",
    "livro.isbn": "ISBN",
    "livro.anunciadoPor": "Listed by",
    "livro.outrosLivros": "More books on this shelf",
    "livro.naoEncontradoTitulo": "Book not found",
    "livro.naoEncontradoTexto": "This copy may have been removed or moved to a different address.",
    "livro.voltarVitrine": "Back to showcase",
    "livro.modalInteresseTitulo": "Reach out via the Fediverse",
    "livro.modalInteresseSub": "Send a mention or direct message from your Fediverse account to arrange pickup, shipping, or a swap directly with the curator.",
    "livro.modalCompartilharTitulo": "Share on the Fediverse",
    "livro.modalCompartilharSub": "Post this book on Mastodon, Pleroma, GoToSocial, or Misskey with an automatic cover link card.",
    "livro.mensagemPronta": "Ready-to-send message",
    "livro.copiarMensagem": "Copy message",
    "livro.abrirPerfilCurador": "Open curator profile",
    "livro.enviarEmail": "Send email",
    "livro.linkCopiado": "Permalink copied!",
    "livro.msgCopiada": "Message copied to clipboard!",
    "livro.verPerfilFedi": "View Fediverse profile",

    "fedi.msgInteresse": "{prefixo}Hi! I'm interested in \"{titulo}\"{autor} [{oferta}] from {loja}. Is it still available?\n\n{link}",
    "fedi.shareOferta": "Offer: {oferta}",
    "fedi.shareTroca": "🔄 Open to swap for: {troca}",
    "fedi.shareTagsBase": "#Cordel #Books #Fediverse",

    "footer.autonomia": "Self-hosted autonomously with Cordel (zero-build HTML/CSS/ES Modules).",
    "footer.dadosAbertos": "Open data (JSON)",
    "footer.dadosAbertosTitle": "Open data/catalog.json file used to connect this shelf to the Bookring network",
    "footer.schema": "Schema solidarity-catalog-v1 · RSS & Bridgy Fed ready.",
    "footer.studio": "Local-first Studio: your data stays in your browser until you export.",
    "footer.privacidade": "Your drafts are never sent to any external server.",
    "footer.comunidade": "Open solidarity-catalog-v1 protocol · Direct static JSON federation (Bookring).",
    "footer.semServidor": "No central server or tracking.",

    "comunidade.badge": "Bookring · Client-Side Federation",
    "comunidade.titulo": "Community Bookshelf Network",
    "comunidade.subtitulo": "Browse and search books directly across data/catalog.json files from friends and collectives running Cordel — no central database, no algorithms, direct Fediverse contact.",
    "comunidade.copiarLink": "Copy my Bookring link",
    "comunidade.testarDemo": "Try demo shelf",
    "comunidade.atualizar": "Refresh network",
    "comunidade.inputSeguirPlaceholder": "Paste another Cordel store URL (e.g., https://friend.github.io/cordel or .../data/catalog.json)",
    "comunidade.btnSeguir": "Follow shelf",
    "comunidade.ajudaSeguir": "Shelves added here are saved in your browser. To publish a permanent following list for your own store, manage it under Profile & Fediverse in the Studio.",
    "comunidade.estantesConectadas": "Connected shelves",
    "comunidade.descobertasTitulo": "Network discovery (recommended by your contacts)",
    "comunidade.acervoTitulo": "Books circulating on the network",
    "comunidade.buscaPlaceholder": "Search title, author, tag, or shelf name across the network…",
    "comunidade.filtroEstante": "Shelf",
    "comunidade.todasEstantes": "All shelves",
    "comunidade.filtroCidade": "City / Region",
    "comunidade.qualquerRegiao": "Any region",
    "comunidade.apenasDisponiveis": "Available only",
    "comunidade.incluirPropria": "Include this shelf in search",
    "comunidade.origemPropria": "This shelf",
    "comunidade.origemCuradoria": "Followed by store",
    "comunidade.origemVisitante": "Added by you",
    "comunidade.onlineDisp": "Online · {n} available",
    "comunidade.indisponivel": "Shelf unavailable",
    "comunidade.deixarSeguir": "Unfollow",
    "comunidade.indicadaPor": "Recommended by {nome}",
    "comunidade.seguirBtn": "+ Follow shelf",
    "comunidade.contadorRede": "{itens} {itemPalavra} across {lojas} {lojaPalavra}",
    "comunidade.exemplarSing": "item",
    "comunidade.exemplarPlur": "items",
    "comunidade.estanteSing": "connected shelf",
    "comunidade.estantePlur": "connected shelves",
    "comunidade.vazio": "No items found across the network with these filters. Try clearing filters or following more shelves.",
    "comunidade.consultando": "Fetching network shelves…",
    "comunidade.modalTitulo": "Interest in \"{titulo}\"",
    "comunidade.modalSub": "Listed by {loja}{local}. Send a mention or DM from your Fediverse instance.",
    "comunidade.toastRemovida": "Shelf removed from your local network.",
    "comunidade.toastAdicionada": "Shelf added to your local network!",
    "comunidade.toastBuscando": "Shelf added! Fetching catalog…",
    "comunidade.toastDemoJa": "The demo shelf is already connected.",
    "comunidade.toastDemoOk": "Demo shelf connected (Sebo do Quintal)!",
    "comunidade.toastAtualizada": "Shelf network refreshed!",
    "comunidade.toastLinkCopiado": "Your catalog.json link has been copied! Share it on the Fediverse.",
    "comunidade.toastUrlInvalida": "Enter a valid URL (e.g., https://friend.github.io/cordel).",

    "studio.titulo": "Curator Studio",
    "studio.statusDirty": "Local changes ready to export",
    "studio.statusClean": "Synced in browser",
    "studio.contadoresTopo": "{total} books ({disponiveis} available)",
    "studio.capasSing": "1 new cover in draft",
    "studio.capasPlur": "{n} new covers in draft",
    "studio.novoLivro": "+ New book",
    "studio.cadastrarLivro": "+ Add book",
    "studio.exportarPublicar": "Export & Publish",
    "studio.recarregarPublicado": "Discard draft",
    "studio.recarregarPublicadoTitle": "Discards your unpublished draft changes and reloads the published data/catalog.json file",
    "studio.tabAcervo": "Catalog",
    "studio.tabPerfil": "Profile & Fediverse",
    "studio.tabExportar": "Export & Publish",
    "studio.tabArtes": "Posts & Stories",
    "studio.buscaPlaceholder": "Filter by title, author, or slug…",
    "studio.todosStatus": "All statuses",
    "studio.btnArte": "Artwork",
    "studio.btnEditar": "Edit",
    "studio.btnDuplicar": "Duplicate",
    "studio.btnExcluir": "Delete",
    "studio.capaLocalBadge": "Optimized local cover",
    "studio.semLivros": "No books found. Click \"+ Add book\" to list your first copy.",
    "studio.perfilTitulo": "Store Identity & Curation",
    "studio.perfilDesc": "These details appear on the showcase, Atom feed (feed.xml), and Fediverse contact links.",
    "studio.perfilNome": "Shelf / store name *",
    "studio.perfilCurador": "Curator / owner name *",
    "studio.perfilTagline": "Short description (tagline)",
    "studio.perfilCidade": "City",
    "studio.perfilRegiao": "State / Region",
    "studio.perfilPais": "Country (ISO)",
    "studio.perfilFediverso": "Fediverse handle",
    "studio.perfilUrl": "Public store URL",
    "studio.perfilEmail": "Contact email (optional)",
    "studio.perfilMatrix": "Matrix handle (optional)",
    "studio.perfilTema": "Default store theme",
    "studio.perfilIdioma": "Default store language",
    "studio.perfilMoeda": "Default currency",
    "studio.temaClaro": "Editorial Light",
    "studio.temaEscuro": "Dark",
    "studio.salvarPerfil": "Save settings to draft",
    "studio.perfilMostrarStudioNav": "Show \"Studio\" link in the showcase top menu",
    "studio.perfilMostrarStudioNavAjuda": "When unchecked, the top menu stays focused on visitors (you can still access /studio.html directly or via the footer).",
    "studio.followingTitulo": "Followed shelves (Bookring)",
    "studio.followingDesc": "Add data/catalog.json URLs from other Cordel stores to connect your network on the Community page.",
    "studio.followingAdicionar": "Add shelf",
    "studio.followingVazio": "No shelves followed yet. Add catalog.json URLs from friends or collectives above.",
    "studio.followingRemover": "Remove",
    "studio.expTitulo": "Ready-to-Publish Static Bundle",
    "studio.expDesc": "Everything is generated locally in your browser with no intermediary server. Every export includes the updated catalog, Atom feed (RSS/Bridgy Fed), individual OpenGraph book pages, and optimized WebP covers.",
    "studio.expPaginas": "Pages in livros/*.html",
    "studio.expCapas": "New covers in capas/",
    "studio.expArquivos": "Total files in bundle",
    "studio.expMetodo1Titulo": "1. Save directly to project folder",
    "studio.expMetodo1Desc": "Best when you cloned the repo locally: pick the root cordel folder and your browser updates data/catalog.json, feed.xml, livros/, and capas/ automatically.",
    "studio.expMetodo1Btn": "Pick local folder & write",
    "studio.expMetodo2Titulo": "2. Download full .zip bundle",
    "studio.expMetodo2Desc": "Works in every browser (including Firefox, Safari, and mobile). Unzip into your repo root or upload to GitHub, Codeberg, or Neocities.",
    "studio.expMetodo2Btn": "Download .zip bundle",
    "studio.expMetodo3Titulo": "3. JSON backup or restore",
    "studio.expMetodo3Desc": "Download catalog.json alone as a lightweight backup or import an existing file to continue editing on another device.",
    "studio.expMetodo3Baixar": "Download catalog.json",
    "studio.expMetodo3Importar": "Import catalog.json",
    "studio.passosTitulo": "Publish in 3 steps (GitHub Pages / Codeberg / Neocities)",
    "studio.bridgyTitulo": "Optional: Turn your shelf into an ActivityPub account (serverless)",
    "studio.bridgyDesc": "Cordel already generates feed.xml (Atom 1.0), rel=\"me\", and Microformats2 (h-entry/h-card). Using the free open-source Bridgy Fed service, anyone on Mastodon or Pleroma can follow your shelf directly:",
    "studio.perfilSalvoToast": "Store settings saved to draft!",
    "studio.syncBarTitulo": "Changes saved only in browser draft",
    "studio.syncBarDesc": "Overwrite your repository's data/catalog.json (local or remote) to reflect changes on the Showcase.",
    "studio.syncBarPreview": "Preview on Showcase",
    "studio.syncBarOpcoes": "More options",
    "studio.syncBtnPastaVinculada": "Update \"{nome}\" folder",
    "studio.syncBtnPastaEscolher": "Write to local folder",
    "studio.syncBtnGithub": "Publish to {repo}",
    "studio.pastaVinculada": "Linked folder: {nome}",
    "studio.expAtualizarPasta": "Update \"{nome}\" folder now",
    "studio.expTrocarPasta": "Change folder",
    "studio.expDesvincularPasta": "Unlink",
    "studio.avisoFsIndisponivel": "Unavailable in this browser (supported in Chrome, Edge, and Brave). Use the .zip download or direct GitHub publishing.",
    "studio.toastPastaGravada": "Written to \"{pasta}\": {total} files updated{removidas}.",
    "studio.toastPastaDesvinculada": "Local folder unlinked. You can pick another folder next time.",
    "studio.ghTitulo": "Direct GitHub Publishing (Remote Repository)",
    "studio.ghDesc": "Optional and 100% client-side (no intermediary server). Commits data/catalog.json, feed.xml, livros/*.html, and new covers in a single atomic commit — triggering GitHub Pages automatically.",
    "studio.ghRepoLabel": "Repository (owner/repo)",
    "studio.ghBranchLabel": "Branch",
    "studio.ghTokenLabel": "Personal Access Token (Fine-grained PAT)",
    "studio.ghTokenAjuda": "Create a Fine-grained PAT scoped only to this repository with \"Contents: Read and write\" permission.",
    "studio.ghMsgLabel": "Commit message (optional)",
    "studio.ghMsgPlaceholder": "Update bookshelf via Cordel Studio",
    "studio.ghLembrar": "Remember token on this device (if unchecked, cleared when the tab closes)",
    "studio.ghPublicarBtn": "Publish commit to GitHub",
    "studio.ghTestarBtn": "Test connection",
    "studio.ghLimparBtn": "Clear token",
    "studio.ghErroConfigIncompleta": "Enter repository, branch, and GitHub Personal Access Token before publishing.",
    "studio.ghStatusTestando": "Testing GitHub API connection…",
    "studio.ghStatusConectado": "Connected to {repo} (branch {branch}) with push permission.",
    "studio.ghStatusPublicando": "Pushing files as a single atomic commit to GitHub…",
    "studio.ghStatusSucesso": "Commit {sha} published to {repo} ({branch}) with {total} files!",
    "studio.ghStatusTokenLimpo": "GitHub token cleared from this browser.",
    "studio.modalPubTitulo": "Apply changes to the Showcase now?",
    "studio.modalPubDesc": "Your profile was saved to the browser draft. To update index.html and feed.xml, would you like to overwrite your repository's data/catalog.json now and reload the showcase?",
    "studio.modalPubPastaVinculada": "Overwrite local folder \"{nome}\"",
    "studio.modalPubPastaEscolher": "Pick local folder & overwrite",
    "studio.modalPubGithubConectado": "Publish to GitHub ({repo})",
    "studio.modalPubGithubConfigurar": "Set up GitHub publishing",
    "studio.modalPubDepois": "Keep in draft only",
    "studio.confirmarPastaTitulo": "Confirm selected folder",
    "studio.confirmarPastaSubData": "The folder \"{pasta}\" looks like the data/ subfolder (it contains catalog.json, but no index.html). Pick the project root folder to avoid creating data/data/. Write here anyway?",
    "studio.confirmarPastaNaoRaiz": "The folder \"{pasta}\" does not look like the Cordel project root (no index.html found). Writing here will not update your local showcase. Write here anyway?",
    "studio.confirmarPastaBtn": "Write anyway",
    "studio.posGravacaoTitulo": "Saved to \"{pasta}\"!",
    "studio.posGravacaoTexto": "data/catalog.json, feed.xml, and book pages were updated and the temporary draft was automatically synced. Would you like to open the Showcase now?",
    "studio.posGravacaoConfirmar": "Open Showcase",
    "studio.posGravacaoContinuar": "Stay in Studio",

    "arte.secao1": "1. Artwork Content",
    "arte.oqAnunciar": "What do you want to announce?",
    "arte.modoUnico": "Single book",
    "arte.modoLista": "Book list (slides)",
    "arte.escolhaLivro": "Choose book",
    "arte.livrosLista": "Books included in list",
    "arte.presetDisponiveis": "All available",
    "arte.presetDestaques": "Featured",
    "arte.presetTroca": "For swap",
    "arte.presetLimpar": "Clear",
    "arte.secao2": "2. Format & Style",
    "arte.formatoLabel": "Image format",
    "arte.temaLabel": "Visual theme",
    "arte.temaClaro": "Editorial Light",
    "arte.temaEscuro": "Night",
    "arte.temaCordel": "Cordel Paper",
    "arte.temaContraste": "High Contrast",
    "arte.tituloListaLabel": "List headline on image",
    "arte.tituloListaPadrao": "Books available on the shelf",
    "arte.ctaLabel": "Footer call-to-action (CTA)",
    "arte.ctaPadrao": "Message me on the Fediverse to reserve, buy, or swap!",
    "arte.mostrarPreco": "Show prices on sale offers",
    "arte.mostrarNota": "Show curator's note",
    "arte.mostrarLocal": "Show city/region in header",
    "arte.previewTitulo": "High-resolution preview",
    "arte.anterior": "◀ Previous",
    "arte.proximo": "Next ▶",
    "arte.slideDe": "Slide {atual} of {total}",
    "arte.baixarPng": "Download PNG image",
    "arte.baixarZip": "Download all {n} slides (.zip)",
    "arte.acessibilidadeTitulo": "Accessibility & Fediverse Publishing",
    "arte.altLabel": "Accessible Alt Text (image description)",
    "arte.copiarAlt": "Copy Alt Text",
    "arte.altAjuda": "Paste into the image description field when posting on Mastodon, Pixelfed, or Pleroma.",
    "arte.legendaLabel": "Suggested caption with hashtags",
    "arte.copiarLegenda": "Copy caption",
    "arte.instanciaLabel": "Open composer directly on your instance",
    "arte.abrirFedi": "Open on Fediverse",
    "arte.apiSummary": "Direct publish with image + Alt Text (Mastodon / Pleroma / GoToSocial API)",
    "arte.apiTokenLabel": "Personal access token",
    "arte.apiVisLabel": "Post visibility",
    "arte.visPublico": "Public",
    "arte.visNaoListado": "Unlisted (quiet)",
    "arte.visSeguidores": "Followers only",
    "arte.apiLembrar": "Remember token on this device (unchecked clears when closing tab)",
    "arte.apiPublicarBtn": "Publish current slide to Fediverse",
    "arte.apiTestarBtn": "Test connection",
    "arte.apiLimparBtn": "Clear token studio.perfilMostrarStudioNav
studio.perfilMostrarStudioNavAjuda",
    "arte.canvasNotaHeader": "CURATOR'S NOTE",
    "arte.canvasTrocaPor": "Open to swap for: {texto}",
    "arte.canvasSelecione": "Select at least one book to generate artwork",
    "arte.selecaoResumo": "{qtd} selected · {slides} {slidePalavra}",
    "arte.nenhumSel": "No books selected.",
    "arte.altUnicoInicio": "{formato} artwork from \"{loja}\"{handle}{local}, featuring the book \"{titulo}\"{autor}.",
    "arte.altUnicoCapa": "Displays the book cover ({cond}), offered as: {oferta}.",
    "arte.altUnicoNota": "Curator's note: \"{nota}\".",
    "arte.altUnicoTroca": "Swap interest: {troca}.",
    "arte.altRodape": "Footer: \"{cta}\".",
    "arte.altListaInicio": "{formato} artwork{slideInfo} from \"{loja}\"{handle}{local}, titled \"{tituloLista}\", showing {qtd} {livroPalavra} with cover photos:",
    "arte.slideInfo": " (slide {atual} of {total})",
    "arte.livroSing": "book",
    "arte.livroPlur": "books",
    "arte.legendaListaCab": "📚 {titulo} ({qtd} {palavra}):",
    "arte.legendaMais": "… and {n} more item(s) on the shelf!",
    "arte.legendaVitrine": "Full showcase: {url}",
  },
});

let idiomaAtual = "pt-BR";

export function normalizarIdioma(valor = "") {
  const limpo = String(valor || "").trim().toLowerCase();
  if (limpo.startsWith("en")) return "en";
  if (limpo.startsWith("pt")) return "pt-BR";
  return "";
}

export function obterIdiomaAtual() {
  return idiomaAtual;
}

export function detectarIdiomaInicial(idiomaPadraoLoja = "") {
  if (typeof window !== "undefined") {
    try {
      const salvo = normalizarIdioma(localStorage.getItem(CHAVE_IDIOMA));
      if (salvo) return salvo;
    } catch {
      // Ignora storage bloqueado
    }
  }
  const padraoLoja = normalizarIdioma(idiomaPadraoLoja);
  if (padraoLoja) return padraoLoja;

  if (typeof navigator !== "undefined" && navigator.language) {
    const nav = normalizarIdioma(navigator.language);
    if (nav) return nav;
    return "en";
  }
  return "pt-BR";
}

export function t(chave, params = {}, idioma = idiomaAtual) {
  const lang = normalizarIdioma(idioma) || "pt-BR";
  const dict = DICIONARIOS[lang] || DICIONARIOS["pt-BR"];
  let texto = dict[chave] ?? DICIONARIOS["pt-BR"][chave] ?? chave;

  for (const [k, v] of Object.entries(params)) {
    texto = texto.replaceAll(`{${k}}`, v === undefined || v === null ? "" : String(v));
  }
  return texto;
}

export function obterRotuloCategoria(cat, idioma = idiomaAtual) {
  return t(`cat.${cat}`, {}, idioma) !== `cat.${cat}` ? t(`cat.${cat}`, {}, idioma) : cat;
}

export function obterRotuloOferta(tipo, idioma = idiomaAtual) {
  return t(`oferta.${tipo}`, {}, idioma) !== `oferta.${tipo}` ? t(`oferta.${tipo}`, {}, idioma) : tipo;
}

export function obterRotuloConservacao(cond, idioma = idiomaAtual) {
  return t(`cond.${cond}`, {}, idioma) !== `cond.${cond}` ? t(`cond.${cond}`, {}, idioma) : cond;
}

export function obterRotuloStatus(status, idioma = idiomaAtual) {
  return t(`status.${status}`, {}, idioma) !== `status.${status}` ? t(`status.${status}`, {}, idioma) : status;
}

export function aplicarTraducoesDom(root = document, idioma = idiomaAtual) {
  if (typeof document === "undefined" || !root) return;

  root.querySelectorAll("[data-i18n]").forEach((el) => {
    const chave = el.dataset.i18n;
    if (!chave) return;
    const traduzido = t(chave, {}, idioma);
    if (traduzido !== chave) el.textContent = traduzido;
  });

  root.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    const chave = el.dataset.i18nPlaceholder;
    if (!chave) return;
    const traduzido = t(chave, {}, idioma);
    if (traduzido !== chave) el.placeholder = traduzido;
  });

  root.querySelectorAll("[data-i18n-aria]").forEach((el) => {
    const chave = el.dataset.i18nAria;
    if (!chave) return;
    const traduzido = t(chave, {}, idioma);
    if (traduzido !== chave) el.setAttribute("aria-label", traduzido);
  });

  root.querySelectorAll("[data-i18n-title]").forEach((el) => {
    const chave = el.dataset.i18nTitle;
    if (!chave) return;
    const traduzido = t(chave, {}, idioma);
    if (traduzido !== chave) el.title = traduzido;
  });
}

export function definirIdioma(novoIdioma, { persistir = true, notificar = true } = {}) {
  const normalizado = normalizarIdioma(novoIdioma) || "pt-BR";
  idiomaAtual = normalizado;

  if (typeof document !== "undefined") {
    document.documentElement.lang = normalizado;
    aplicarTraducoesDom(document, normalizado);

    const btn = document.getElementById("btn-idioma");
    if (btn) {
      btn.textContent = t("nav.idiomaLabel", {}, normalizado);
      btn.setAttribute("aria-label", t("nav.idiomaAria", {}, normalizado));
      btn.title = t("nav.idiomaTitle", {}, normalizado);
    }
  }

  if (persistir && typeof window !== "undefined") {
    try {
      localStorage.setItem(CHAVE_IDIOMA, normalizado);
    } catch {
      // Ignora storage bloqueado
    }
  }

  if (notificar && typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("cordel:idioma-alterado", { detail: { idioma: normalizado } }));
  }

  return normalizado;
}

export function inicializarIdioma(idiomaPadraoLoja = "") {
  const inicial = detectarIdiomaInicial(idiomaPadraoLoja);
  definirIdioma(inicial, { persistir: false, notificar: false });

  const btn = document.getElementById("btn-idioma");
  if (btn && !btn.dataset.vinculado) {
    btn.dataset.vinculado = "true";
    btn.addEventListener("click", () => {
      const proximo = idiomaAtual === "pt-BR" ? "en" : "pt-BR";
      definirIdioma(proximo, { persistir: true, notificar: true });
    });
  }
  return inicial;
}
