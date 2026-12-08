# End-to-End Tests - Clima RS

Este diretório contém os testes end-to-end (E2E) do frontend do aplicativo **Clima RS**, utilizando [Playwright](https://playwright.dev/).

## Estrutura

```
tests/e2e/
├── playwright.config.ts    # Configuração do Playwright
├── package.json            # Dependências e scripts
├── tests/
│   ├── homepage.test.ts    # Testes da página inicial
│   ├── search.test.ts      # Testes de busca de cidades
│   ├── cards.test.ts       # Testes de renderização dos cards
│   ├── geolocation.test.ts # Testes de geolocalização do navegador
│   ├── accessibility.test.ts # Testes de acessibilidade
│   └── e2e-journey.test.ts # Testes de fluxo completo (end-to-end)
└── .github/workflows/e2e.yml  # Workflow de CI/CD do GitHub Actions
```

## Executar Localmente

### 1. Instalar dependências

```bash
cd tests/e2e
npm install
```

### 2. Instalar navegadores do Playwright

```bash
npx playwright install
```

### 3. Executar os testes

```bash
# Executar todos os testes
npm test

# Executar com interface gráfica (modo interativo)
npm run test:headed

# Executar em modo de debug
npm run test:debug
```

## O que está sendo testado

| Arquivo | O que testa |
|---------|-------------|
| `homepage.test.ts` | Carregamento da página, elementos do cabeçalho, renderização de todos os cards, acessibilidade básica |
| `search.test.ts` | Busca de cidades, exibição de sugestões, seleção de cidade, limpeza de busca |
| `cards.test.ts` | Cada card renderizado com dados válidos (sem estados de erro) |
| `geolocation.test.ts` | Botão de geolocalização, permissão do navegador, tratamento de erro |
| `accessibility.test.ts` | Hierarquia de headings, atributo lang, meta viewport, foco teclado, ARIA |
| `e2e-journey.test.ts` | Fluxo completo: busca → seleção → visualização → mudança de cidade → recarregamento |

## CI/CD

Os testes são executados automaticamente em cada **push** e **pull request** para o branch `main` via GitHub Actions (`.github/workflows/e2e.yml`).

O workflow:
1. Faz checkout do repositório
2. Instala Node.js 20
3. Instala dependências do Playwright
4. Instala navegadores (Chromium, Firefox, WebKit)
5. Executa os testes
2. Faz upload dos relatórios e traces como artifacts

## Arquitetura dos Testes

- **BeforeEach**: Cada teste navega para `index.html` antes de executar
- **Mock de geolocalização**: O teste de geolocalização mocka `navigator.geolocation.getCurrentPosition` para retornar coordenadas de Porto Alegre sem pedir permissão real
- **Timeouts**: Cada teste tem timeout implícito do Playwright (30s por padrão)
- **Paralelismo**: Testes rodam em paralelo por navegador (Chromium, Firefox, WebKit, mobile)

## Comandos Úteis

```bash
# Ver relatório HTML do último teste
npx playwright show-report

# Executar apenas um arquivo de teste
npx playwright test homepage.test.ts

# Executar em navegador específico
npx playwright test --project=chromium

# Atualizar snapshots (se houver)
npx playwright test --update-snapshots
```
