# Cordel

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
- Persistência integral em **IndexedDB** (`js/lib/idb.js`) — seus rascunhos e capas ficam apenas no seu navegador até você decidir exportar.
- CRUD completo de livros (criar, editar, duplicar, excluir e alterar status *inline*), **busca assistida por ISBN** via Open Library API (`js/lib/isbn.js`) e **otimização automática de capas para WebP** no navegador (`js/lib/image-utils.js`).
- **Exportação Estática Completa** (`js/lib/static-exporter.js` + empacotador `.zip` zero-deps `js/lib/zip.js`): gera em 1 clique `data/catalog.json`, `feed.xml`, todas as páginas `livros/<slug>.html` e novas capas em `capas/`.
  - **Gravar direto na pasta local** (File System Access API — Chrome/Edge/Brave) ou **baixar pacote `.zip`** (todos os navegadores e celular).

### 3. Gerador de Posts e Stories em Canvas 2D (`studio.html` → *Posts & Stories*)
- **3 formatos em alta definição:** Post Quadrado **1:1 (`1080×1080`)**, Post Retrato **4:5 (`1080×1350`)** e **Stories 9:16 (`1080×1920`)** com zonas seguras.
- **4 temas visuais:** *Editorial Claro*, *Noturno*, *Papel Cordel* e *Alto Contraste*.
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
1. Na aba **Exportar & Publicar**, escolha **Salvar direto na pasta do projeto** (ou baixe o **`.zip`** e extraia na raiz).
2. Envie para o seu repositório:
   ```bash
   git add .
   git commit -m "Publica minha estante Cordel"
   git push
   ```
3. Ative o **GitHub Pages** (o workflow `.github/workflows/pages.yml` já está pronto), **Codeberg Pages**, **Cloudflare Pages**, **Netlify** ou **Neocities**.

> **Edição via texto/Git:** se preferir editar `data/catalog.json` manualmente num editor de código, rode `node scripts/sync-static.mjs` (sem dependências) para regenerar `livros/*.html` e `feed.xml`.

---

## Tornando sua estante seguível via ActivityPub (Bridgy Fed)

Sem precisar manter um servidor backend, você pode conectar sua loja estática ao Fediverso como uma conta ActivityPub usando o serviço livre **[Bridgy Fed](https://fed.brid.gy/)**:
1. Preencha a **URL pública** e o **handle do Fediverso** no Estúdio (isso ativa `<link rel="me">`, `feed.xml` e Microformats2 `h-entry` / `h-card`).
2. Publique sua loja e habilite seu domínio em `fed.brid.gy`.
3. Novos livros anunciados passam a aparecer no feed de quem seguir sua estante no Mastodon, Pleroma ou GoToSocial.

---

## Protocolo Aberto & Horizonte de Economia Solidária

O arquivo `data/catalog.json` segue o schema aberto `solidarity-catalog-v1` (versão `1.0`), desenhado para evoluir gradualmente dos livros para redes mais amplas de **economia solidária** (com inspiração conceitual em **Valueflows** e **FEP-0837**):

- Cada item separa campos genéricos de oferta solidária (`kind`, `offerTypes`: `venda`/`troca`/`doacao`/`emprestimo`, `condition`, `price`, `exchangeFor`, `status`) dos metadados específicos do tipo (`details: { author, isbn, publisher, year, language }`).
- A lista `following` permite formar redes locais e regionais (*Bookrings*) de forma orgânica e autônoma, sem intermediários financeiros nem servidores centrais.

---

## Estrutura do Projeto

```text
cordel/
├── index.html                  # Vitrine pública com busca e filtros solidários
├── livro.html                  # Visualizador dinâmico de fallback (?slug=...)
├── comunidade.html             # Rede descentralizada de estantes (Bookring)
├── studio.html                 # Estúdio do Curador + Gerador de Posts e Stories
├── feed.xml                    # Feed Atom 1.0 (RSS e Bridgy Fed)
├── data/
│   ├── catalog.json            # Fonte única de verdade (solidarity-catalog-v1)
│   └── demo-amiga.json         # Estante de demonstração para testar o Bookring
├── livros/*.html               # Páginas individuais estáticas com OpenGraph/JSON-LD/Microformats2
├── capas/                      # Imagens otimizadas das capas
├── assets/                     # Favicon SVG, imagem hero e fontes Inter locais
├── css/                        # Design system modular (reset, tokens, layout, vitrine, livro, studio, comunidade)
├── js/
│   ├── lib/                    # schema, utils, ui, idb, isbn, image-utils, zip, static-templates, static-exporter, fediverse, bookring
│   ├── canvas/                 # Motor Canvas 2D (engine, templates-single, templates-list, copywriter, generator-ui)
│   └── pages/                  # Controladores (vitrine, livro, studio, comunidade)
├── scripts/sync-static.mjs     # Utilitário CLI zero-deps para regenerar livros/*.html e feed.xml
└── .github/workflows/pages.yml # Deploy automático no GitHub Pages
```

---

## Licença

Distribuído sob a licença [MIT](./LICENSE).
