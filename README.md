# SigCert — Sistema de Emissão, Gestão e Validação de Certificados

Plataforma full-stack institucional para criação visual de certificados frente e verso, geração em lote de PDFs de alta fidelidade, consulta pública por CPF/e-mail com privacidade LGPD e verificação pública de autenticidade.

---

## Sumário

- [Principais Funcionalidades](#principais-funcionalidades)
- [Arquitetura e Stack Tecnológica](#arquitetura-e-stack-tecnológica)
- [Performance e Otimizações](#performance-e-otimizações)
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
- **Interface DashStack & Responsividade Mobile Completa**: visual inspirado no padrão DashStack com tipografia **Nunito Sans**, navegação lateral responsiva em drawer para telas a partir de `320px`, alvos de toque confortáveis, tabelas adaptadas em cards no mobile e modais de confirmação (`ConfirmDialog`) para ações destrutivas.
- **Dashboard Geral (`/admin/dashboard`)**: visão operacional com totalizadores, módulos recentes, lotes de geração e gráfico comparativo de inscritos vs. emitidos.
- **Módulos (`/admin/modulos` e `/admin/modulos/[id]`)**:
  - Código automático (`MOD-AAAA-NNN`), seleção estruturada de período por **Mês/Ano** (com opção de mês único) e configuração de prefixo/ano do código de validação.
  - Editor de **Conteúdo Programático** com reordenação, validação em tempo real da soma da carga horária e agrupamento automático (`rowspan`) para itens consecutivos do mesmo tipo + linha `TOTAL`.
  - **Exclusão individual e em massa** de todos os módulos (`SUPERADMIN`), com confirmação e limpeza dos respectivos arquivos de template e certificados no storage.
- **Editor Visual Frente e Verso (`/admin/modulos/[id]/certificado`)**:
  - Upload de imagens base (PNG, JPEG, WebP) para Frente e Verso.
  - Posicionamento e redimensionamento via `react-rnd` em coordenadas percentuais (`0%` a `100%`) com precisão de `0.1%`, zoom (`75%` a `200%`), guias centrais, centralização rápida, seletores em pílula e controle direcional (**D-Pad**) compatível com telas *touch*.
  - Catálogo com **23 fontes embarcadas** (`@fontsource/*`, incluindo fontes caligráficas/cursivas, serifadas e sans-serif), ajuste automático de tamanho (`fontSizeMin` / `fontSizeMax`) e interpolação de variáveis (`{{nome}}`, `{{cpf}}`, `{{curso}}`, `{{periodo}}`, `{{carga_horaria}}`).
  - Formatação granular da tabela do verso: largura proporcional das colunas, altura mínima e padding por seção, bordas, cores e fonte/tamanho independentes para cabeçalho, corpo e rodapé (`TOTAL`), além de QR Code opcional.
  - Prévia instantânea em PDF usando o participante com o maior nome do módulo.
- **Pessoas (`/admin/pessoas`)**: cadastro manual, importação `.xlsx`/`.csv` com pré-validação, preservação de zeros à esquerda no CPF, deduplicação automática por CPF, exportação `.xlsx` preenchida com códigos de validação e links, e **exclusão individual ou em massa** de todas as pessoas (`SUPERADMIN`) com limpeza dos PDFs associados.
- **Geração em Lote (`/admin/modulos/[id]/gerar`)**: checklist de prontidão, fila assíncrona (`inline` ou `bullmq` via Redis) com pool Playwright reutilizável, acompanhamento de progresso em tempo real, proteção contra lotes concorrentes no mesmo módulo e **cancelamento ao vivo durante a geração** (com opção de apenas interromper o lote ou cancelar e excluir os certificados já gerados pelo lote).
- **Certificados (`/admin/certificados`)**: busca global por nome/CPF/código, download de PDF, cópia de link de validação, reemissão individual, revogação/reativação e **exclusão individual, por módulo ou em massa de todos os certificados** (`SUPERADMIN`).
- **Relatório Detalhado (`/admin/relatorio`)** *(exclusivo Superadmin)*: métricas completas por período (`Semana`, `Este Mês`, `Total Geral`) e por módulo, taxa de retirada, tendência diária, histórico de lotes, trilha de auditoria (`AccessEvent`) e exportação `.xlsx`.
- **Administradores (`/admin/administradores`)** *(exclusivo Superadmin)*: cadastro, edição de perfil/senha (com política de senha forte) e remoção de operadores com revogação imediata de sessão.

---

## Arquitetura e Stack Tecnológica

| Camada | Tecnologia | Uso no Projeto |
| :--- | :--- | :--- |
| **Framework Full-Stack** | Next.js 15 (App Router + Turbopack em dev) + React 19 + TypeScript | Páginas públicas, painel `/admin`, rotas de API e middleware de proteção |
| **Estilização & Gráficos** | Tailwind CSS (`Nunito Sans`) + Lucide Icons + Recharts | Interface institucional responsiva no estilo DashStack e gráficos carregados sob demanda |
| **Editor Visual** | `react-rnd` + `@fontsource/*` (23 fontes) + Zod | Edição interativa frente/verso em `%` e validação de schema do layout |
| **Banco de Dados** | PostgreSQL 16 + Prisma ORM 6 | Persistência relacional, índices otimizados e agregações SQL (`$queryRaw` / `groupBy`) |
| **Motor de PDF** | Playwright (Chromium Headless) + `qrcode` | Renderização fiel frente/verso A4 paisagem com auto-fit binário, pool de páginas e assets em memória |
| **Fila & Cache** | BullMQ + Redis 7 (`ioredis`) | Worker dedicado opcional para geração em lote assíncrona |
| **Storage de Arquivos** | Driver Local ou S3-Compatível (`@aws-sdk/client-s3` / MinIO / R2) | Armazenamento e limpeza de imagens base dos templates e PDFs emitidos |
| **Planilhas** | ExcelJS | Importação `.xlsx`/`.csv` e exportação de relatórios e listas com códigos/links |
| **Autenticação** | `jose` (JWT `HS256` em cookie `HttpOnly`) + `bcryptjs` | Sessão administrativa com versionamento (`sessionVersion`), checagem no banco e RBAC |
| **Testes** | Vitest + Playwright | Testes unitários, RBAC, hardening de segurança, exclusões/cancelamento e geração real de PDF |

---

## Performance e Otimizações

- **Desenvolvimento Ágil**: script `pnpm run dev` habilitado com `--turbopack` e `optimizePackageImports` para `lucide-react` e `recharts`.
- **SSR & Code Splitting**: páginas como Dashboard e Módulos hidratam dados iniciais diretamente via Server Components (`dashboard-data.ts`, `modules-data.ts`); gráficos Recharts (`DashboardModuleChart`, `ReportCharts`) e fontes decorativas do editor visual carregam sob demanda com `next/dynamic` e modo `?compact=1`.
- **Buscas Responsivas**: campos de filtro no painel usam debounce (`useDebouncedValue`) e cancelamento de requisições concorrentes via `AbortController`.
- **Banco de Dados Indexado**: índices compostos no PostgreSQL (`prisma/schema.prisma`) otimizam ordenações, filtros por status, lote (`batchId`) e contagens.
- **Pool Playwright e Assets Virtuais**: reutilização de páginas no Chromium com entrega binária direta em memória via URLs virtuais com hash SHA-256 (`https://sigcert.local/asset/(front|back)/<hash>`), eliminando conversão Base64 repetida e evitando cache obsoleto entre módulos.

---

## Estrutura do Projeto

```text
SigCert/
├── .github/workflows/ci.yml        # Pipeline CI (typecheck, Vitest e Playwright)
├── prisma/
│   ├── schema.prisma               # Modelos: AdminUser, Module, SyllabusItem, CertificateTemplate, Participant, Enrollment, Certificate, GenerationBatch, AccessEvent
│   └── seed.ts                     # Seed do Superadmin inicial via variáveis de ambiente
├── src/
│   ├── middleware.ts               # Proteção das rotas /admin/* e cabeçalhos de segurança / CSP
│   ├── app/
│   │   ├── page.tsx                # Portal público de consulta (/)
│   │   ├── validar/page.tsx        # Verificação pública (/validar)
│   │   ├── admin/                  # Login e páginas do painel (/admin/*)
│   │   └── api/                    # APIs públicas, download, storage e /api/admin/* (incluindo generate/cancel)
│   ├── components/
│   │   ├── admin/                  # AdminShell, AdminContext, DashboardClient, DashboardModuleChart, ModulesClient, ReportCharts, PeriodSelector, FontSelect, CertificateFontsLoader
│   │   └── ui/                     # primitives.tsx (Button, Input, Select, Card, Badge, Alert, ProgressBar) e ConfirmDialog.tsx
│   ├── hooks/
│   │   └── useDebouncedValue.ts    # Hook de debounce para filtros de listagem
│   ├── lib/
│   │   ├── auth.ts / session.ts    # Autenticação, cookies HttpOnly, versionamento de sessão e helpers RBAC
│   │   ├── request-security.ts     # Proteção CSRF (Origin/Referer + Sec-Fetch-Site) e extração segura de IP (TRUST_PROXY)
│   │   ├── audit.ts                # Registro estruturado de eventos administrativos (AccessEvent)
│   │   ├── cleanup.ts              # Limpeza segura de registros e arquivos no storage + schemas de exclusão/cancelamento
│   │   ├── errors.ts               # Erros seguros para exposição controlada em respostas HTTP
│   │   ├── dashboard-data.ts       # Agregações SSR do dashboard administrativo
│   │   ├── modules-data.ts         # Consultas SSR otimizadas de listagem de módulos
│   │   ├── batch-generator.ts      # Orquestração de geração em lote com chunking e checagem de cancelamento
│   │   ├── pdf/                    # Fontes embarcadas, renderizador HTML/PDF e pool Playwright com URLs virtuais com hash
│   │   ├── report-data.ts          # Agregações SQL otimizadas para relatórios
│   │   ├── security.ts             # Política de senha forte, magic bytes, escopo de chaves e anti-formula injection
│   │   ├── spreadsheet.ts          # Parser e exportador ExcelJS
│   │   ├── storage.ts              # Drivers local e S3/MinIO
│   │   └── validation-code.ts      # Gerador CSPRNG (crypto.randomInt)
│   ├── types/                      # Declarações auxiliares de tipagem (css.d.ts)
│   └── worker/
│       └── pdf-worker.ts           # Worker BullMQ/Redis para processamento em segundo plano
├── tests/                          # Suíte Vitest (auth/RBAC, exclusões/cancelamento, hardening, CPF, layout, PDF e planilhas)
├── docker-compose.yml              # Serviços locais isolados em 127.0.0.1 com healthchecks e no-new-privileges
├── .env.example                    # Modelo documentado de variáveis de ambiente
└── package.json
```

---

## Segurança e Conformidade (LGPD)

- **Privacidade de Dados Pessoais (LGPD)**: buscas públicas e telas de listagem mascaram o CPF exibido (`***.123.456-**`) e exigem busca direta por CPF válido ou e-mail exato no portal público.
- **Códigos Não Enumeráveis**: os 6 dígitos finais do código de validação (`[PREFIXO][ANO]/[6_DIGITOS]`) são gerados via CSPRNG (`crypto.randomInt`) com checagem de unicidade no PostgreSQL.
- **Sessão, Senha Forte e Revogação**:
  - Tokens JWT (`HS256`) assinados com `AUTH_SECRET` (mínimo de 32 caracteres em `production`), cookies `HttpOnly` + `SameSite=Lax`, checagem ativa de usuário e `sessionVersion` no banco (permitindo revogação imediata ao trocar senha ou alterar privilégios) e proteção contra *Open Redirect* no login.
  - Política de senhas fortes (`>= 10` caracteres com maiúscula, minúscula, dígito e símbolo, além de bloqueio de senhas comuns).
  - Proteção contra força bruta combinando janela deslizante por **IP e conta** no login administrativo.
- **Proteção CSRF e Proxy Confiável**: validação estrita de `Origin` / `Referer` / `Sec-Fetch-Site` nas mutações autenticadas e suporte controlado a `X-Forwarded-For` somente quando `TRUST_PROXY="true"`.
- **Cabeçalhos HTTP de Segurança e CSP**: `Content-Security-Policy` (CSP), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security` (em produção) e remoção de `X-Powered-By`.
- **Rate Limiting**: limitação em janela deslizante com limpeza automática nas rotas de login admin, busca pública, validação de código, uploads, previews, exclusões, cancelamentos e download de PDFs (retornando `429` + `Retry-After`).
- **Uploads, Storage e Anti-SSRF**:
  - Validação de imagens por *magic bytes* reais (PNG/JPEG/WebP), ignorando o `Content-Type` informado pelo cliente, e restrição de chaves ao escopo do módulo (`templates/<moduleId>/`).
  - Endpoint de storage local restringe extensões permitidas (`MIME_BY_EXT`), bloqueia *path traversal* e aplica `Content-Security-Policy: default-src 'none'`.
  - Instâncias do Playwright abortam requisições de rede externas (`page.route`), permitindo apenas recursos `data:`, `about:blank` e URLs virtuais internas validadas por hash (`https://sigcert.local/asset/(front|back)/<hash>`).
- **Planilhas Seguras e Auditoria**: sanitização contra *Excel Formula Injection* (`=`, `+`, `-`, `@`, `\t`, `\r`, `\n`) em todas as exportações `.xlsx`, limite de tamanho/linhas (`10 MB` / `10.000` linhas) na importação e registro de trilha de auditoria (`AccessEvent`) para ações críticas.
- **Infraestrutura Local Endurecida**: `docker-compose.yml` vincula portas apenas em `127.0.0.1`, ativa `security_opt: no-new-privileges:true` e define `healthcheck` para PostgreSQL e Redis.

---

## Pré-requisitos e Instalação Local

### Pré-requisitos
- **Node.js 22+** (ou 20 LTS)
- **pnpm 10+** (`corepack enable`)
- **Docker** e **Docker Compose** (ou instâncias próprias de PostgreSQL 16, Redis 7 e storage S3/MinIO)

### Passo a passo

1. **Clone o repositório e acesse a pasta:**
   ```bash
   git clone https://github.com/joaoaraujok/SigCertPublic.git
   cd SigCertPublic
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
   > As portas padrão mapeadas no `docker-compose.yml` são `127.0.0.1:5433` (PostgreSQL), `127.0.0.1:6379` (Redis), `127.0.0.1:9010` (API MinIO) e `127.0.0.1:9011` (Console MinIO), evitando conflito com instâncias padrão na `5432` ou `9000`.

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
| `APP_URL` | `http://localhost:3000` | URL base pública usada em QR Codes, links exportados e proteção CSRF |
| `TRUST_PROXY` | `"false"` | Defina `"true"` **somente** atrás de proxy reverso confiável que sobrescreva `X-Forwarded-For` |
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
| Cancelar geração em lote em andamento (mantendo emitidos) | ✅ | ✅ |
| Cancelar geração em lote **e excluir** certificados do lote | ❌ | ✅ |
| Excluir módulos (individual ou todos) | ❌ | ✅ |
| Excluir pessoas (individual ou todas) | ❌ | ✅ |
| Excluir certificados (individual, por módulo ou todos) | ❌ | ✅ |
| Regerar todos os certificados de um módulo em lote | ❌ | ✅ |
| Revogar ou reativar certificados emitidos | ❌ | ✅ |
| Relatório Detalhado e Exportação de Auditoria (`/admin/relatorio`) | ❌ | ✅ |
| Gestão de Administradores (`/admin/administradores`) | ❌ | ✅ |

---

## Scripts Disponíveis e Testes

```bash
pnpm run dev          # Servidor de desenvolvimento Next.js (Turbopack)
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

A suíte `tests/` (11 arquivos, 42 testes) cobre normalização/validação de CPF, geração e validação de códigos, agrupamento programático, cálculo de período, interpolação/limites de layout, importação/exportação `.xlsx`, RBAC, exclusões/cancelamento em lote (`deletion-and-cancellation.test.ts`), controles de hardening/segurança (`security.test.ts` e `security-hardening.test.ts`) e renderização real de PDF em 2 páginas com imagens de fundo e fontes embarcadas via Playwright (`pdf-render.test.ts`).

---

## Checklist de Deploy em Produção

1. Defina `NODE_ENV="production"` e configure um `AUTH_SECRET` criptograficamente aleatório (mínimo 32 caracteres — ex.: `openssl rand -base64 48`).
2. Configure `APP_URL` com o domínio HTTPS público da instituição e `TRUST_PROXY="true"` caso utilize proxy reverso confiável (Nginx/Caddy/Cloudflare).
3. Use `STORAGE_DRIVER="s3"` (AWS S3, Cloudflare R2 ou MinIO gerenciado) em vez de disco local efêmero quando implantar em containers/serverless.
4. Para lotes grandes com concorrência controlada, configure `QUEUE_DRIVER="bullmq"` com Redis persistente e execute `pnpm run worker` como serviço separado.
5. Altere `ADMIN_EMAIL` e `ADMIN_PASSWORD` (atendendo à política de senha forte) antes de rodar `pnpm run db:seed` no banco de produção.
6. Sirva atrás de proxy reverso com TLS (HTTPS) para ativar `Secure` nos cookies de sessão e o cabeçalho HSTS.

---

## Publicação no GitHub e Contribuição

Para revisar e enviar as alterações para o GitHub:

```bash
git add .
git status
git commit -m "feat: dashstack ui, bulk deletion/cancellation, security hardening and performance"
git push -u origin main
```

Contribuições são bem-vindas via *Pull Requests*. Antes de abrir um PR, certifique-se de que `pnpm run typecheck` e `pnpm test` passam sem erros.

---

## Licença

Distribuído sob a licença **MIT**. Consulte o arquivo [LICENSE](LICENSE) para mais detalhes.
