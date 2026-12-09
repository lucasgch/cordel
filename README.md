# Cordel

![GitHub License](https://img.shields.io/github/license/lucasgch/cordel)
![GitHub repo size](https://img.shields.io/github/repo-size/lucasgch/cordel)
![GitHub top language](https://img.shields.io/github/languages/top/lucasgch/cordel)
![Zero dependencies](https://img.shields.io/badge/dependencies-zero-2ea44f)
![Fediverse](https://img.shields.io/badge/Fediverse-ready-6364FF)

> **Português (Brasil)** · [English](./README.en.md)

> **Estante autônoma e descentralizada de livros para o Fediverso** — inspirada na literatura de cordel brasileira, feita para fazer livros e histórias circularem de mão em mão, sem depender de servidores centrais ou plataformas proprietárias.

**Cordel** é um projeto open source **zero-build** (HTML5 semântico, CSS3 modular e JavaScript ES Modules puro — zero `node_modules` e zero etapa obrigatória de compilação). Qualquer pessoa pode clonar o repositório, cadastrar seus livros no navegador, gerar artes prontas para posts e stories com **Alt Text acessível**, exportar o pacote estático completo e conectar sua estante a outras pessoas e coletivos no **Fediverso** (Mastodon, Pleroma, Akkoma, GoToSocial, Misskey, Pixelfed).

> [!NOTE]
> **Origem do projeto:** Este projeto nasceu a partir das atividades práticas da disciplina de **Front-End 1** do curso de **Análise e Desenvolvimento de Sistemas (ADS)** do **IFSC (Instituto Federal de Santa Catarina)**, evoluindo a partir do repositório original [`lucasgch/lucas_frontend1_26.2`](https://github.com/lucasgch/lucas_frontend1_26.2) (concebido inicialmente como um *fork*).

---

## Principais Recursos

### 1. Vitrine Pública & Páginas Individuais com OpenGraph (`index.html`, `livros/*.html`)
- Busca em tempo real e filtros combináveis por **categoria**, **modalidade solidária** (`Venda`, `Troca`, `Doação`, `Empréstimo`), **estado de conservação** e **disponibilidade**.
- Tema **claro editorial** e **escuro**, tipografia `Inter` auto-hospedada (zero requisições externas de fontes) e acessibilidade com `<dialog>` nativo e foco visível.
- Cada livro possui sua própria página estática `livros/<slug>.html` com **OpenGraph**, **Twitter Cards**, **JSON-LD (`Book` + `Offer`)**, **Microformats2 (`h-entry` / `h-card`)** e botão **"Tenho interesse (Fediverso)"** — garantindo *cards* de pré-visualização completos com capa e preço ao compartilhar links no Mastodon/Pleroma.
- Feed **Atom 1.0** (`feed.xml`) pronto para leitores RSS e **Bridgy Fed**.

### 2. Estúdio do Curador Local-First (`studio.html`)
- Persistência integral em **IndexedDB** (`js/lib/idb.js`) — seus rascunhos e capas ficam apenas no seu navegador até você decidir publicar, com **pré-visualização de rascunho direto na Vitrine** (`index.html?preview=rascunho`) e banner inteligente avisando quando há alterações pendentes.
- CRUD completo de livros (criar, editar, duplicar, excluir e alterar status *inline*), **busca assistida por ISBN** via Open Library API (`js/lib/isbn.js`) e **otimização automática de capas para WebP** no navegador (`js/lib/image-utils.js`).
- **Exportação & Publicação Estática Completa** (`js/lib/static-exporter.js`, `js/lib/github-publisher.js` e empacotador `.zip` zero-deps `js/lib/zip.js`): gera em 1 clique `data/catalog.json`, `feed.xml`, todas as páginas `livros/<slug>.html` e novas capas em `capas/`:
  - **Gravar direto na pasta local vinculada** (File System Access API — Chrome/Edge/Brave): memoriza a pasta raiz do projeto no IndexedDB, valida se é a raiz do Cordel e limpa o rascunho temporário automaticamente após gravar.
  - **Publicação direta no GitHub (repositório remoto):** envia todas as alterações em um **único commit atômico** via Git Data API direto do navegador usando um *Fine-grained Personal Access Token (PAT)*, disparando o deploy do GitHub Pages sem precisar rodar Git no terminal.
  - **Baixar pacote `.zip` completo** (todos os navegadores e celular).

### 3. Gerador de Posts e Stories em Canvas 2D (`studio.html` → *Posts & Stories*)
- **3 formatos em alta definição:** Post Quadrado **1:1 (`1080×1080`)**, Post Retrato **4:5 (`1080×1350`)** e **Stories 9:16 (`1080×1920`)** com zonas seguras.
- **4 temas visuais:** *Editorial Claro*, *Noturno*, *Papel Cordel* e *Alto Contraste* — acompanhando automaticamente o tema ativo do site (*Editorial Claro* no tema claro e *Noturno* no tema escuro).
- **Modo Livro Específico** ou **Lista de Livros com paginação automática em slides** (exportando PNG individual ou `.zip` com todos os slides + `alt-texts.txt` + `legenda-fediverso.txt`).
- Geração automática de **Alt Text descritivo** e **legenda com hashtags** (`js/canvas/copywriter.js`).
- Publicação no Fediverso via **Share Intent** (compatível com qualquer instância) ou **publicação direta opcional via API Mastodon / Pleroma / GoToSocial** enviando a imagem PNG + Alt Text direto do navegador (sem servidor intermediário).

### 4. Rede Descentralizada de Estantes — *Bookring* (`comunidade.html`)
- Conecta estantes independentes **sem nenhum banco de dados central**: cada loja expõe `data/catalog.json` e uma lista `following` com URLs de outras estantes.
- Busca unificada em toda a rede por título, autor, **estante**, **cidade/região**, **modalidade** e **categoria**, com contato direto para a curadoria de cada estante via Fediverso.
- **Descoberta transitiva (*webring*):** sugere automaticamente novas estantes indicadas nos `following` dos seus contatos.

---

## Crie sua própria estante em 5 minutos

### 1. Obtenha o código
Use este repositório como base (ou clique em **Use this template** quando público) ou clone diretamente:

```bash
git clone https://github.com/lucasgch/cordel.git minha-estante
cd minha-estante
```

### 2. Abra localmente (sem `npm install`)
Como o Cordel usa ES Modules nativos (`<script type="module">`), sirva a pasta com qualquer servidor HTTP local:

```bash
# Opção A: Python 3
python3 -m http.server 8000

# Opção B: Node.js
npx serve .
```

Acesse `http://localhost:8000/studio.html` no navegador.

### 3. Cadastre seus livros e configure seu perfil
1. Na aba **Perfil & Fediverso**, informe o nome da estante, sua cidade/estado, seu handle (`@usuario@instancia.social`) e a URL onde vai hospedar a loja.
2. Na aba **Acervo**, cadastre seus livros (use a busca por **ISBN** para agilizar e suba fotos das capas — elas são comprimidas para WebP automaticamente).
3. Na aba **Posts & Stories**, gere imagens e stories prontos com Alt Text para anunciar no Fediverso.

### 4. Exporte e publique onde quiser
1. Ao salvar o perfil ou pela barra/aba **Exportar & Publicar**, escolha como publicar:
   - **Pasta local vinculada:** selecione a pasta raiz do projeto uma única vez (o navegador valida a pasta e memoriza o vínculo para atualizações em 1 clique).
   - **Publicação direta no GitHub:** informe `usuario/repositorio`, a branch e um *Fine-grained PAT* (permissão `Contents: Read and write`) para enviar um commit único direto do navegador.
   - **Pacote `.zip`:** baixe e extraia na raiz do projeto.
2. Caso tenha gravado localmente ou extraído o `.zip`, envie para o seu repositório:
   ```bash
   git add .
   git commit -m "Publica minha estante Cordel"
   git push
   ```
3. Ative o **GitHub Pages** (o workflow `.github/workflows/pages.yml` já está pronto), **Codeberg Pages**, **Cloudflare Pages**, **Netlify** ou **Neocities**.

> **Edição via texto/Git:** se preferir editar `data/catalog.json` manualmente num editor de código, rode `node scripts/sync-static.mjs` (Node 22+, sem dependências) para regenerar `livros/*.html` e `feed.xml`. Para hospedagens fora do GitHub Pages (Codeberg Pages, Neocities ou servidor próprio), use `node scripts/sync-static.mjs --sync-root-meta` para injetar também `<link rel="me">`, `<link rel="canonical">` e OpenGraph estáticos no `index.html`.

### 5. Como atualizar sua estante quando sair uma versão nova do Cordel (sem perder seus livros)
O Cordel separa o **motor** (`index.html`, `studio.html`, `css/`, `js/`, `scripts/`, além de `SECURITY.md` e documentos de licença/governança bilíngues definidos em `scripts/engine-manifest.json`) do **seu conteúdo** (`data/catalog.json`, `capas/`, `assets/hero.jpg`):
- **Pelo GitHub (1 clique, sem terminal):** no repositório da sua estante, vá em **Actions → Atualizar motor do Cordel (sem perder seu catálogo) → Run workflow** e depois rode **Publicar Cordel no GitHub Pages → Run workflow**.
- **Pelo terminal local:** na raiz da sua estante clonada, execute `node scripts/update-cordel.mjs` (aceita `--ref v1.x` e `--dry-run`), confira com `git status` e faça `git push`.

> **Nota sobre `tests/` e `.github/workflows/ci.yml`:** esses caminhos permanecem intencionalmente fora de `scripts/engine-manifest.json`, pois pertencem ao desenvolvimento do motor upstream e não são necessários nos forks de estantes finais.

---

## Tornando sua estante seguível via ActivityPub (Bridgy Fed)

Sem precisar manter um servidor backend, você pode conectar sua loja estática ao Fediverso como uma conta ActivityPub usando o serviço livre **[Bridgy Fed](https://fed.brid.gy/)**:
1. Preencha a **URL pública** e o **handle do Fediverso** no Estúdio (isso ativa `<link rel="me">`, `feed.xml` e Microformats2 `h-entry` / `h-card`).
2. Publique sua loja e habilite seu domínio em `fed.brid.gy`. No **GitHub Pages**, o workflow `.github/workflows/pages.yml` injeta automaticamente `<link rel="me">`, `<link rel="canonical">` e OpenGraph estáticos no `index.html` durante o deploy (mantendo o `index.html` neutro no Git para evitar conflitos em forks), permitindo a verificação verde no Mastodon/Pleroma/GoToSocial sem precisar executar JavaScript. Fora do GitHub Pages, rode `node scripts/sync-static.mjs --sync-root-meta` antes de publicar.
3. Novos livros anunciados passam a aparecer no feed de quem seguir sua estante no Mastodon, Pleroma ou GoToSocial.

---

## Dados Abertos (JSON), Protocolo Aberto & Economia Solidária

No rodapé de todas as páginas da vitrine existe o link **Dados abertos (JSON)** apontando para `data/catalog.json`. No Cordel, esse arquivo é a **fonte única de verdade** e funciona como a API pública estática da sua estante — sem banco de dados proprietário nem *lock-in*:

- **Soberania e portabilidade:** todo o seu acervo e perfil ficam em um arquivo texto aberto, legível por humanos e máquinas, que você pode versionar no Git, fazer backup ou migrar de hospedagem a qualquer momento.
- **Federação sem servidor (Bookring):** outras pessoas e coletivos colam a URL desse `data/catalog.json` na aba **Comunidade** para conectar e pesquisar os livros da sua estante em rede, sem depender de um servidor central.
- **Schema [`solidarity-catalog-v1` (versão `1.0`)](./docs/SCHEMA.md):** desenhado com inspiração conceitual em **Valueflows** e **FEP-0837** para evoluir gradualmente dos livros para redes mais amplas de **economia solidária**:
  - Cada item separa campos genéricos de oferta solidária (`kind`, `offerTypes`: `venda`/`troca`/`doacao`/`emprestimo`, `condition`, `price`, `exchangeFor`, `status`) dos metadados específicos do tipo (`details`, preservando campos extras seguros para itens além de livros).
  - A lista `following` permite formar redes locais e regionais (*Bookrings*) de forma orgânica e autônoma, sem intermediários financeiros.

---

## Estrutura do Projeto

```text
cordel/
├── index.html                   # Vitrine pública com busca e filtros solidários
├── livro.html                   # Visualizador dinâmico de fallback (?slug=...)
├── comunidade.html              # Rede descentralizada de estantes (Bookring)
├── studio.html                  # Estúdio do Curador + Gerador de Posts e Stories
├── feed.xml                     # Feed Atom 1.0 (RSS e Bridgy Fed)
├── data/
│   ├── catalog.json             # Fonte única de verdade (solidarity-catalog-v1)
│   └── demo-amiga.json          # Estante de demonstração para testar o Bookring
├── livros/*.html                # Páginas individuais estáticas com OpenGraph/JSON-LD/Microformats2
├── capas/                       # Imagens otimizadas das capas
├── assets/                      # Favicon SVG, imagem hero e fontes Inter locais
├── css/                         # Design system modular (reset, tokens, layout, vitrine, livro, studio, comunidade)
├── js/
│   ├── lib/                     # sanitize, schema, i18n, utils, ui, cards, catalog-loader, idb, isbn, image-utils, zip, static-templates, static-exporter, github-publisher, fediverse, fediverse-modal, bookring
│   ├── canvas/                  # Motor Canvas 2D (engine, templates-single, templates-list, copywriter, generator-ui, public-share-art)
│   ├── studio/                  # Controladores modulares do Estúdio (state, confirm-dialog, books-controller, profile-controller, publish-controller)
│   └── pages/                   # Pontos de entrada (vitrine, livro, studio, comunidade)
├── scripts/
│   ├── sync-static.mjs          # CLI zero-deps para regenerar livros/*.html e feed.xml
│   ├── update-cordel.mjs        # Atualizador seguro do motor (preserva data/ e capas/)
│   └── engine-manifest.json     # Manifesto único de arquivos do motor vs. conteúdo da estante
├── tests/                       # Suíte zero-deps com node --test (i18n, schema, fediverse, bookring, static-templates, zip, utils)
├── docs/
│   └── SCHEMA.md                # Contrato formal do schema solidarity-catalog-v1 (v1.0)
├── SECURITY.md                  # Política de segurança e canal privado de reporte
├── CONTRIBUTING.md              # Guia para contribuidores (também em CONTRIBUTING.en.md)
├── CODE_OF_CONDUCT.md           # Código de Conduta (também em CODE_OF_CONDUCT.en.md)
└── .github/
    ├── workflows/               # pages.yml (deploy), update-cordel.yml (atualização) e ci.yml (node --test)
    ├── ISSUE_TEMPLATE/          # Formulários de bug e proposta de melhoria/schema
    └── PULL_REQUEST_TEMPLATE.md # Checklist de revisão de PRs
```

---

## Como Contribuir

Contribuições de código, tradução, acessibilidade, documentação e relatos de bugs são muito bem-vindas!

- Leia o **[Guia para Contribuidores](./CONTRIBUTING.md)** ([English](./CONTRIBUTING.en.md)) para conhecer os princípios técnicos (*zero-build*, i18n, acessibilidade, `node --test`) e o fluxo de Pull Requests sob GNU AGPLv3.
- Consulte o **[Contrato do Schema (`docs/SCHEMA.md`)](./docs/SCHEMA.md)** antes de propor novos campos em `data/catalog.json`.
- Para relatar vulnerabilidades de segurança de forma privada, siga a **[Política de Segurança (`SECURITY.md`)](./SECURITY.md)**.
- Ao participar da comunidade, siga nosso **[Código de Conduta](./CODE_OF_CONDUCT.md)** ([English](./CODE_OF_CONDUCT.en.md)).

---

## Licença

O código-fonte do **Cordel** (HTML, CSS, JavaScript e scripts) é software livre distribuído sob a licença **[GNU Affero General Public License v3.0 (AGPLv3)](./LICENSE)** — Copyright (c) 2026 Lucas de Godoy Chicarelli e contribuidores do Cordel.

- **Ativos de terceiros:** a família tipográfica **Inter** (`assets/fonts/`) é distribuída separadamente sob a licença **SIL Open Font License 1.1 (OFL-1.1)**.
- **Propriedade e responsabilidade sobre o conteúdo publicado:** a licença AGPLv3 aplica-se exclusivamente ao código-fonte do Cordel. Os dados do acervo (`data/catalog.json`), notas de curadoria, imagens de capas e demais conteúdos publicados em cada estante pertencem à pessoa ou coletivo que a mantém, que assume integral responsabilidade pelo conteúdo e pelos direitos de uso das informações e imagens divulgadas em sua instância.
