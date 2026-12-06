<!--
  Obrigado por contribuir com o Cordel! / Thank you for contributing to Cordel!
  Consulte o CONTRIBUTING.md (ou CONTRIBUTING.en.md) antes de enviar.
-->

## Resumo / Summary
Descreva brevemente o que este Pull Request altera e o motivo da mudança.

<!-- Se resolver uma Issue, conecte-a aqui (ex.: Closes #12) -->
Closes #

## Tipo de alteração / Type of change
- [ ] Correção de bug (`fix`)
- [ ] Nova funcionalidade (`feat`)
- [ ] Acessibilidade (`a11y`)
- [ ] Tradução / internacionalização (`i18n`)
- [ ] Segurança (`security`)
- [ ] Performance (`perf`)
- [ ] Testes (`test`)
- [ ] Documentação (`docs`)
- [ ] Refatoração (`refactor`)

## Como foi testado / How it was tested
- [ ] Executei `node --test` localmente e todos os testes passaram
- [ ] Testei nos temas **claro** e **escuro**
- [ ] Testei em tela estreita (**mobile**) e **desktop**
- [ ] Verifiquei navegação por teclado / leitores de tela (quando houver alteração de UI)
- [ ] Console do navegador sem erros de JavaScript

## Checklist do Cordel
- [ ] Respeita a arquitetura **zero-build / zero `node_modules`** (sem dependências externas)
- [ ] Todas as novas strings visíveis foram adicionadas em **`pt-BR` e `en`** em `js/lib/i18n.js` (paridade exata)
- [ ] Evitei `innerHTML` com dados externos/de usuário e sanitizei URLs/caminhos quando aplicável
- [ ] Se alterou o schema `solidarity-catalog-v1`, documentei em `docs/SCHEMA.md` e mantive retrocompatibilidade
- [ ] PR focado em um único objetivo (sem alterações pessoais acidentais em `data/catalog.json` ou `capas/`)
- [ ] Concordo com a licença **[GNU AGPLv3](../LICENSE)** (*Inbound = Outbound*) e com o **[Código de Conduta](../CODE_OF_CONDUCT.md)**

## Capturas de tela (opcional / se houver mudança visual)
<!-- Cole prints nos temas claro e escuro ou em mobile, se aplicável -->
