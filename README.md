# SigCert — Sistema de Emissão, Gestão e Validação de Certificados

Plataforma full-stack institucional para criação visual de certificados frente e verso, geração em lote de PDFs de alta fidelidade, consulta pública por CPF/e-mail com privacidade LGPD e verificação pública de autenticidade.

---

## Sumário

- [Principais Funcionalidades](#principais-funcionalidades)
- [Arquitetura e Stack Tecnológica](#arquitetura-e-stack-tecnológica)
- [Estrutura do Projeto](#estrutura-do-projeto)
- [Segurança e Conformidade (LGPD)](#segurança-e-conformidade-lgpd)
- [Pré-requisitos e Instalação Local](#pré-requisitos-e-instalação-local)
- [Variáveis de Ambiente](#variáveis-de-ambiente)
- [Perfis de Acesso (RBAC)](#perfis-de-acesso-rbac)
- [Scripts Disponíveis e Testes](#scripts-disponíveis-e-testes)
- [Checklist de Deploy em Produção](#checklist-de-deploy-em-produção)
- [Publicação no GitHub e Contribuição](#publicação-no-github-e-contribuição)
- [Licença](#licença)

---

## Principais Funcionalidades

### Portal Público
- **Consulta de Certificados (`/`)**: busca por **CPF** (com máscara automática e preservação de zeros à esquerda) ou **E-mail**, exibindo titular com CPF mascarado (`***.123.456-**`), cursos concluídos, carga horária, código de validação e botão de download direto do PDF (`/api/certificados/[id]/download`).
- **Verificação de Autenticidade (`/validar?codigo=...`)**: validação via parâmetro de query para suportar códigos com barra (`/`) no padrão `[PREFIXO][ANO]/[6_DIGITOS_ALEATORIOS]` (ex.: `ARAPIRACA2026/123456`). Exibe selo de autenticidade (ou revogação), dados do titular e resumo da grade programática agrupada.

### Painel Administrativo (`/admin`)
- **Dashboard Geral (`/admin/dashboard`)**: visão operacional com totalizadores, módulos recentes, lotes de geração e gráfico comparativo de inscritos vs. emitidos.
- **Módulos (`/admin/modulos` e `/admin/modulos/[id]`)**:
  - Código automático (`MOD-AAAA-NNN`), seleção estruturada de período por **Mês/Ano** (com opção de mês único) e configuração de prefixo/ano do código de validação.
  - Editor de **Conteúdo Programático** com reordenação, validação em tempo real da soma da carga horária e agrupamento automático (`rowspan`) para itens consecutivos do mesmo tipo + linha `TOTAL`.
- **Editor Visual Frente e Verso (`/admin/modulos/[id]/certificado`)**:
  - Upload de imagens base (PNG, JPEG, WebP) para Frente e Verso.
  - Posicionamento e redimensionamento via `react-rnd` em coordenadas percentuais (`0%` a `100%`) com precisão de `0.1%`, zoom (`75%` a `200%`), guias centrais, centralização rápida, seletores em pílula e controle direcional (**D-Pad**) compatível com telas *touch*.
  - Catálogo com **23 fontes embarcadas** (`@fontsource/*`, incluindo fontes caligráficas/cursivas, serifadas e sans-serif), ajuste automático de tamanho (`fontSizeMin` / `fontSizeMax`) e interpolação de variáveis (`{{nome}}`, `{{cpf}}`, `{{curso}}`, `{{periodo}}`, `{{carga_horaria}}`).
  - Formatação granular da tabela do verso: largura proporcional das colunas, altura mínima e padding por seção, bordas, cores e fonte/tamanho independentes para cabeçalho, corpo e rodapé (`TOTAL`), além de QR Code opcional.
  - Prévia instantânea em PDF usando o participante com o maior nome do módulo.
- **Pessoas (`/admin/pessoas`)**: cadastro manual, importação `.xlsx`/`.csv` com pré-validação, preservação de zeros à esquerda no CPF, deduplicação automática por CPF e exportação `.xlsx` preenchida com códigos de validação e links.
- **Geração em Lote (`/admin/modulos/[id]/gerar`)**: checklist de prontidão, fila assíncrona (`inline` ou `bullmq` via Redis) com pool Playwright reutilizável, acompanhamento de progresso em tempo real e proteção contra lotes concorrentes no mesmo módulo.
- **Certificados (`/admin/certificados`)**: busca global por nome/CPF/código, download de PDF, cópia de link de validação, reemissão individual e revogação/reativação.
- **Relatório Detalhado (`/admin/relatorio`)** *(exclusivo Superadmin)*: métricas completas por período (`Semana`, `Este Mês`, `Total Geral`) e por módulo, taxa de retirada, tendência diária, histórico de lotes, auditoria dos últimos eventos e exportação `.xlsx`.
- **Administradores (`/admin/administradores`)** *(exclusivo Superadmin)*: cadastro, edição de perfil/senha e remoção de operadores.
- **Responsividade Mobile Completa**: interface adaptada para telas a partir de `320px`, com navegação lateral em drawer, alvos de toque confortáveis, tabelas convertidas em cards empilhados no mobile e canvas touch-friendly.

---

## Arquitetura e Stack Tecnológica

| Camada | Tecnologia | Uso no Projeto |
| :--- | :--- | :--- |
| **Framework Full-Stack** | Next.js 15 (App Router) + React 19 + TypeScript | Páginas públicas, painel `/admin`, rotas de API e middleware de proteção |
| **Estilização & Gráficos** | Tailwind CSS + Lucide Icons + Recharts | Interface institucional responsiva e gráficos operacionais/analíticos |
| **Editor Visual** | `react-rnd` + `@fontsource/*` (23 fontes) + Zod | Edição interativa frente/verso em `%` e validação de schema do layout |
| **Banco de Dados** | PostgreSQL 16 + Prisma ORM 6 | Persistência relacional, índices otimizados e agregações SQL (`$queryRaw` / `groupBy`) |
| **Motor de PDF** | Playwright (Chromium Headless) + `qrcode` | Renderização fiel frente/verso A4 paisagem com auto-fit binário e fontes embarcadas |
| **Fila & Cache** | BullMQ + Redis 7 (`ioredis`) | Worker dedicado opcional para geração em lote assíncrona |
| **Storage de Arquivos** | Driver Local ou S3-Compatível (`@aws-sdk/client-s3` / MinIO / R2) | Armazenamento de imagens base dos templates e PDFs emitidos |
| **Planilhas** | ExcelJS | Importação `.xlsx`/`.csv` e exportação de relatórios e listas com códigos/links |
| **Autenticação** | `jose` (JWT `HS256` em cookie `HttpOnly`) + `bcryptjs` | Sessão administrativa com checagem no banco e RBAC |
| **Testes** | Vitest + Playwright | Testes unitários, de segurança, planilhas e geração real de PDF |

---

## Estrutura do Projeto

```text
SigCert/
├── .github/workflows/ci.yml        # Pipeline CI (typecheck, Vitest e Playwright)
├── prisma/
│   ├── schema.prisma               # Modelos: AdminUser, Module, SyllabusItem, CertificateTemplate, Participant, Enrollment, Certificate, GenerationBatch, AccessEvent
│   └── seed.ts                     # Seed do Superadmin inicial via variáveis de ambiente
├── src/
│   ├── middleware.ts               # Proteção das rotas /admin/*
│   ├── app/
│   │   ├── page.tsx                # Portal público de consulta (/)
│   │   ├── validar/page.tsx        # Verificação pública (/validar)
│   │   ├── admin/                  # Login e páginas do painel (/admin/*)
│   │   └── api/                    # APIs públicas, download, storage e /api/admin/*
│   ├── components/
│   │   ├── admin/                  # AdminShell, AdminContext, PeriodSelector, FontSelect, CertificateFontsLoader
│   │   └── ui/primitives.tsx       # Button, Input, Select, Card, Badge, Alert, ProgressBar
│   ├── lib/
│   │   ├── auth.ts / session.ts    # Autenticação, cookies HttpOnly e helpers RBAC
│   │   ├── batch-generator.ts      # Orquestração de geração em lote com chunking
│   │   ├── pdf/                    # Fontes embarcadas, renderizador HTML/PDF e pool Playwright
│   │   ├── report-data.ts          # Agregações SQL otimizadas para relatórios
│   │   ├── security.ts             # Magic bytes, escopo de chaves e anti-formula injection
│   │   ├── spreadsheet.ts          # Parser e exportador ExcelJS
│   │   ├── storage.ts              # Drivers local e S3/MinIO
│   │   └── validation-code.ts      # Gerador CSPRNG (crypto.randomInt)
│   └── worker/
│       └── pdf-worker.ts           # Worker BullMQ/Redis para processamento em segundo plano
├── tests/                          # Suíte Vitest (auth/RBAC, CPF, layout, PDF, planilhas, segurança)
├── docker-compose.yml              # Serviços locais: PostgreSQL (5433), Redis (6379) e MinIO (9010/9011)
├── .env.example                    # Modelo documentado de variáveis de ambiente
└── package.json
```

---

## Segurança e Conformidade (LGPD)

- **Privacidade de Dados Pessoais (LGPD)**: buscas públicas e telas de listagem mascaram o CPF exibido (`***.123.456-**`) e exigem busca direta por CPF válido ou e-mail exato no portal público.
- **Códigos Não Enumeráveis**: os 6 dígitos finais do código de validação (`[PREFIXO][ANO]/[6_DIGITOS]`) são gerados via CSPRNG (`crypto.randomInt`) com checagem de unicidade no PostgreSQL.
- **Sessão e RBAC Estrito**: tokens JWT assinados com `AUTH_SECRET` (exigência mínima de 32 caracteres em `production`), cookies `HttpOnly` + `SameSite=Lax`, verificação de existência/perfil no banco em todas as rotas de API administrativa e proteção contra *Open Redirect* no login.
- **Cabeçalhos HTTP de Segurança**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security` (em produção) e remoção de `X-Powered-By`.
- **Rate Limiting**: limitação em janela deslizante com limpeza automática nas rotas de login admin, busca pública, validação de código e download de PDFs (retornando `429` + `Retry-After`).
- **Uploads, Storage e Anti-SSRF**:
  - Validação de imagens por *magic bytes* reais (PNG/JPEG/WebP), ignorando o `Content-Type` informado pelo cliente, e restrição de chaves ao escopo do módulo (`templates/<moduleId>/`).
  - Endpoint de storage local restringe extensões permitidas (`MIME_BY_EXT`), bloqueia *path traversal* e aplica `Content-Security-Policy: default-src 'none'`.
  - Instâncias do Playwright abortam requisições de rede externas (`page.route`), permitindo apenas recursos `data:` e `about:`.
- **Planilhas Seguras**: sanitização contra *Excel Formula Injection* (`=`, `+`, `-`, `@`, `\t`, `\r`) em todas as exportações `.xlsx` e teto de tamanho/linhas (`10 MB` / `10.000` linhas) na importação.

---

## Pré-requisitos e Instalação Local

### Pré-requisitos
- **Node.js 22+** (ou 20 LTS)
- **pnpm 10+** (`corepack enable`)
- **Docker** e **Docker Compose** (ou instâncias próprias de PostgreSQL 16, Redis 7 e storage S3/MinIO)

### Passo a passo

1. **Clone o repositório e acesse a pasta:**
   ```bash
   git clone <URL_DO_REPOSITORIO>
   cd SigCert
   ```

2. **Configure as variáveis de ambiente:**
   ```bash
   cp .env.example .env
   ```
   *(No PowerShell: `Copy-Item .env.example .env`)*

3. **Suba a infraestrutura local (PostgreSQL, Redis e MinIO):**
   ```bash
   docker compose up -d
   ```
   > As portas padrão mapeadas no `docker-compose.yml` são `5433` (PostgreSQL), `6379` (Redis), `9010` (API MinIO) e `9011` (Console MinIO), evitando conflito com instâncias padrão na `5432` ou `9000`.

4. **Instale as dependências e gere o Prisma Client:**
   ```bash
   pnpm install
   pnpm run db:generate
   ```

5. **Instale o navegador Chromium do Playwright** *(necessário para geração de PDFs caso não use Edge/Chrome do sistema)*:
   ```bash
   pnpm exec playwright install chromium
   ```

6. **Aplique o schema no banco e crie o Superadmin inicial:**
   ```bash
   pnpm run db:push
   pnpm run db:seed
   ```
   - Credenciais iniciais configuradas no `.env.example`: `admin@sigcert.local` / `Admin@123456` (**altere imediatamente fora de desenvolvimento**).

7. **Inicie o servidor de desenvolvimento:**
   ```bash
   pnpm run dev
   ```
   - Portal público: `http://localhost:3000`
   - Painel admin: `http://localhost:3000/admin`

8. **(Opcional) Worker dedicado com BullMQ + Redis:**
   Defina `QUEUE_DRIVER="bullmq"` no `.env` e inicie o worker em outro terminal:
   ```bash
   pnpm run worker
   ```

---

## Variáveis de Ambiente

| Variável | Padrão Local (`.env.example`) | Descrição |
| :--- | :--- | :--- |
| `DATABASE_URL` | `postgresql://sigcert:sigcert_dev_password@localhost:5433/sigcert?schema=public` | String de conexão do PostgreSQL |
| `REDIS_URL` | `redis://localhost:6379` | URL do Redis (necessária com `QUEUE_DRIVER="bullmq"`) |
| `APP_URL` | `http://localhost:3000` | URL base pública usada em QR Codes e links exportados |
| `AUTH_SECRET` | *(chave de exemplo dev)* | Segredo HMAC-SHA256 dos cookies de sessão (**obrigatório ≥ 32 caracteres em produção**) |
| `STORAGE_DRIVER` | `"local"` | `"local"` (salva em `./storage`) ou `"s3"` (AWS S3, Cloudflare R2, MinIO) |
| `S3_ENDPOINT` | `"http://localhost:9010"` | Endpoint do serviço S3 compatível |
| `S3_REGION` | `"us-east-1"` | Região do bucket |
| `S3_BUCKET` | `"sigcert"` | Nome do bucket |
| `S3_ACCESS_KEY_ID` | `"minioadmin"` | Chave de acesso S3/MinIO |
| `S3_SECRET_ACCESS_KEY` | `"minioadmin_dev_password"` | Chave secreta S3/MinIO |
| `S3_FORCE_PATH_STYLE` | `"true"` | Necessário `"true"` para MinIO e alguns provedores S3 |
| `QUEUE_DRIVER` | `"inline"` | `"inline"` (assíncrono no processo web) ou `"bullmq"` (worker Redis dedicado) |
| `ADMIN_NAME` | `"Administrador SigCert"` | Nome do Superadmin criado pelo `db:seed` |
| `ADMIN_EMAIL` | `"admin@sigcert.local"` | E-mail do Superadmin criado pelo `db:seed` |
| `ADMIN_PASSWORD` | `"Admin@123456"` | Senha inicial do Superadmin criado pelo `db:seed` |

---

## Perfis de Acesso (RBAC)

| Funcionalidade / Rota | `ADMIN` | `SUPERADMIN` |
| :--- | :---: | :---: |
| Dashboard Geral (`/admin/dashboard`) | ✅ | ✅ |
| Criar/editar módulos e conteúdo programático | ✅ | ✅ |
| Editar layout visual e testar amostra em PDF | ✅ | ✅ |
| Cadastrar/importar participantes e exportar `.xlsx` | ✅ | ✅ |
| Gerar certificados pendentes e reemitir individualmente | ✅ | ✅ |
| Excluir módulos ou participantes | ❌ | ✅ |
| Regerar todos os certificados de um módulo em lote | ❌ | ✅ |
| Revogar ou reativar certificados emitidos | ❌ | ✅ |
| Relatório Detalhado e Exportação de Auditoria (`/admin/relatorio`) | ❌ | ✅ |
| Gestão de Administradores (`/admin/administradores`) | ❌ | ✅ |

---

## Scripts Disponíveis e Testes

```bash
pnpm run dev          # Servidor de desenvolvimento Next.js
pnpm run build        # Build de produção
pnpm run start        # Servidor de produção (após pnpm run build)
pnpm run lint         # Lint com ESLint / Next
pnpm run typecheck    # Verificação estática TypeScript (tsc --noEmit)
pnpm test             # Executa a suíte Vitest em tests/
pnpm run db:generate  # Gera o Prisma Client
pnpm run db:push      # Sincroniza schema Prisma no banco
pnpm run db:migrate   # Cria/aplica migrations Prisma
pnpm run db:seed      # Popula/atualiza o Superadmin inicial
pnpm run worker       # Executa o worker BullMQ para lotes em fila
```

A suíte `tests/` cobre normalização/validação de CPF, geração e validação de códigos, agrupamento programático, cálculo de período, interpolação/limites de layout, importação/exportação `.xlsx`, RBAC, controles de segurança (magic bytes, formula injection, rate limit, UUID e Open Redirect) e renderização real de PDF em 2 páginas via Playwright.

---

## Checklist de Deploy em Produção

1. Defina `NODE_ENV="production"` e configure um `AUTH_SECRET` criptograficamente aleatório (mínimo 32 caracteres — ex.: `openssl rand -base64 48`).
2. Configure `APP_URL` com o domínio HTTPS público da instituição.
3. Use `STORAGE_DRIVER="s3"` (AWS S3, Cloudflare R2 ou MinIO gerenciado) em vez de disco local efêmero quando implantar em containers/serverless.
4. Para lotes grandes com concorrência controlada, configure `QUEUE_DRIVER="bullmq"` com Redis persistente e execute `pnpm run worker` como serviço separado.
5. Altere `ADMIN_EMAIL` e `ADMIN_PASSWORD` antes de rodar `pnpm run db:seed` no banco de produção.
6. Sirva atrás de proxy reverso com TLS (HTTPS) para ativar `Secure` nos cookies de sessão e o cabeçalho HSTS.

---

## Publicação no GitHub e Contribuição

Para publicar este repositório no GitHub após revisar os arquivos locais:

```bash
git add .
git status
git commit -m "chore: initial public release of SigCert"
git branch -M main
git remote add origin https://github.com/<seu-usuario>/SigCert.git
git push -u origin main
```

Contribuições são bem-vindas via *Pull Requests*. Antes de abrir um PR, certifique-se de que `pnpm run typecheck` e `pnpm test` passam sem erros.

---

## Licença

Distribuído sob a licença **MIT**. Consulte o arquivo [LICENSE](LICENSE) para mais detalhes.
