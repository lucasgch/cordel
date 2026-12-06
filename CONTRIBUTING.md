# Guia para Contribuidores — Cordel

> **Português (Brasil)** · [English](./CONTRIBUTING.en.md)

Que bom ver você por aqui! O **Cordel** é um projeto de software livre sob a licença **[GNU AGPLv3](./LICENSE)**, nascido na disciplina de Front-End 1 do curso de ADS do IFSC e pensado para fortalecer redes autônomas de leitura, **Fediverso** e **economia solidária**.

Todas as formas de contribuição são bem-vindas — você não precisa ser programador(a) para ajudar!

> Ao participar deste projeto (em Issues, Pull Requests ou discussões), você concorda em seguir o nosso **[Código de Conduta](./CODE_OF_CONDUCT.md)**.

---

## Nosso ritmo e cultura de colaboração

O Cordel é mantido por **trabalho voluntário** e construído por pessoas reais, estudos e trabalhos fora da tela. Por isso:

- **A velocidade de entrega não é uma prioridade:** não operamos sob lógica de urgência, metas corporativas ou pressão por volume.
- **Valorizamos a comunidade e as relações humanas:** priorizamos a qualidade, o cuidado técnico, o diálogo respeitoso e o **acordo coletivo** acima da quantidade ou da rapidez.
- **Respostas no tempo humano:** se você se dispuser a contribuir, entenda que os seres humanos envolvidos irão ler, responder e interagir **na medida do possível**, sempre de forma atenciosa e cuidadosa.

---

## Formas de contribuir

- **Código:** correções de bugs, melhorias de usabilidade no Estúdio, Vitrine, Bookring e gerador de artes em Canvas 2D.
- **Tradução e revisão (i18n):** revisão de textos em `pt-BR` e `en`, ou adição de novos idiomas em `js/lib/i18n.js`.
- **Acessibilidade e experiência de uso:** testes com teclado, leitores de tela, contraste de cores e feedback sobre clareza para pessoas não técnicas.
- **Documentação:** melhorias nos READMEs, tutoriais de publicação (GitHub Pages, Codeberg Pages, Cloudflare Pages, Neocities) e exemplos de uso.
- **Relato de bugs e ideias:** abrir Issues descrevendo problemas encontrados ou sugerindo evoluções alinhadas ao propósito do projeto.

---

## Princípios técnicos do Cordel

Antes de implementar uma mudança, verifique se ela respeita a arquitetura do projeto:

1. **Zero-build e zero `node_modules`:** HTML5 semântico, CSS3 modular (usando os tokens de `css/tokens.css`) e JavaScript ES Modules nativo. Não adicionamos frameworks pesados, bundlers nem dependências externas obrigatórias.
2. **Local-first e privacidade:** sem rastreadores, sem fontes externas (CDN) e sem dependência de servidor backend central.
3. **Bilíngue por padrão (`pt-BR` e `en`):** toda nova string visível na interface deve ser cadastrada em ambos os dicionários de `js/lib/i18n.js` mantendo paridade exata de chaves.
4. **Acessibilidade (a11y):** use elementos semânticos (`<dialog>` nativo em vez de `window.alert`/`window.confirm`), atributos ARIA (`aria-live`, `aria-label`), foco visível e suporte aos temas **claro** e **escuro**.
5. **Segurança no DOM:** evite `innerHTML` com dados vindos de usuários ou catálogos externos — prefira `textContent` e criação segura de nós DOM (`document.createElement`).

---

## Licenciamento das contribuições (GNU AGPLv3 & DCO)

O Cordel segue práticas abertas de comunidades de software livre — **não exigimos CLA** (*Contributor License Agreement*):

- **Regra *Inbound = Outbound*:** você mantém os direitos autorais sobre suas contribuições e, ao enviá-las por Pull Request, concorda em licenciá-las sob a mesma **[GNU Affero General Public License v3.0 (AGPLv3)](./LICENSE)** do projeto.
- **Certificado de Origem (DCO):** recomendamos assinar seus commits com `git commit -s` (que adiciona a linha `Signed-off-by: Seu Nome <seu@email>`), declarando que você tem o direito de contribuir aquele trabalho sob a licença do projeto.
- **Ativos de terceiros:** fontes, ícones ou imagens incluídos no repositório devem ter licença livre compatível (como OFL, CC0, CC-BY, MIT ou AGPLv3), com autoria e licença documentadas no PR e no README.

---

## Como rodar localmente e enviar um Pull Request

### 1. Prepare seu ambiente
Faça um *fork* do repositório, clone-o e suba um servidor HTTP local (necessário para ES Modules):

```bash
git clone https://github.com/SEU-USUARIO/cordel.git
cd cordel
python3 -m http.server 8000
```

Acesse `http://localhost:8000` (Vitrine) e `http://localhost:8000/studio.html` (Estúdio).

### 2. Crie uma branch descritiva
Use prefixos claros para organizar o histórico:
- `feat/...` — nova funcionalidade
- `fix/...` — correção de bug
- `test/...` — testes automatizados
- `docs/...` — documentação
- `i18n/...` — traduções
- `style/...` ou `refactor/...` — ajustes visuais ou refatoração

```bash
git checkout -b fix/melhoria-exemplo
```

### 3. Execute os testes automatizados (sem dependências)
O Cordel inclui uma suíte de testes unitários em `tests/` usando apenas o runner nativo do Node.js (`node:test` + `node:assert/strict`), sem `package.json` nem `node_modules` (requer **Node.js 22+**):

```bash
node --test
```

Os testes cobrem paridade de traduções (`i18n.js`), sanitização e schema (`schema.js`), Fediverso (`fediverse.js`), Bookring (`bookring.js`), templates estáticos HTML/JSON-LD/Atom (`static-templates.js`), empacotamento `.zip` com integridade CRC-32 (`zip.js`) e utilitários (`utils.js` / `catalog-loader.js`). Essa mesma suíte e a validação de sintaxe (`node --check`) rodam automaticamente no CI a cada Pull Request.

### 4. Checklist antes de abrir o Pull Request
- [ ] A funcionalidade respeita a regra **zero-build / zero dependências**?
- [ ] Executou `node --test` localmente e todos os testes passaram?
- [ ] Todas as novas strings foram adicionadas em **`pt-BR` e `en`** em `js/lib/i18n.js`?
- [ ] Testou nos temas **claro** e **escuro**?
- [ ] Testou em tela estreita (**mobile**) e **desktop**?
- [ ] Verificou o console do navegador sem erros de JavaScript?
- [ ] O PR é focado em um único objetivo (evitando alterações não relacionadas em `data/catalog.json` pessoal)?

### 5. Abra uma Issue antes de mudanças grandes
Para alterações estruturais no schema (`solidarity-catalog-v1`), novas integrações ou redesenhos amplos, abra primeiro uma Issue para conversarmos sobre a proposta e evitar retrabalho.

Ao relatar um bug, inclua sempre que possível:
- Navegador e sistema operacional;
- Passos para reproduzir o problema;
- Comportamento esperado vs. observado (e capturas de tela, se ajudar).

---

Obrigado por ajudar a manter o Cordel livre, acessível e descentralizado!
