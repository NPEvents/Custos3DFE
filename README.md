# Custos 3D — Frontend

Interface web (React 19 + Vite 7 + MUI 7) da aplicação de gestão de custos de impressão 3D. Comunica exclusivamente com a API do backend; não acede à base de dados.

## Arrancar a aplicação (Docker)

A aplicação completa (backend + este frontend) arranca a partir do **repositório do backend** ([Custos3DBE](https://github.com/NPEvents/Custos3DBE)), que tem o `docker-compose.yml`. Os dois repositórios ficam lado a lado:

```bash
git clone https://github.com/NPEvents/Custos3DBE.git
git clone https://github.com/NPEvents/Custos3DFE.git
cd Custos3DBE
cp .env.example .env          # preencher DATABASE_URL
docker compose up -d --build  # → http://localhost:8642
```

Ver o README do backend para os detalhes.

## Desenvolvimento

```bash
npm install
npm run dev            # http://localhost:5173 — encaminha /api para http://localhost:3001 (backend com npm run dev)
npm run build          # gera dist/ (ficheiros estáticos)
npm run typecheck
npm run sync-contract  # copia o contrato da API de ../Custos3DBE (ou ../backend)
```

## Configuração

- `VITE_API_URL` (opcional, `.env`): URL da API. Vazio = mesma origem — o caso normal (no Docker o nginx encaminha `/api` para o backend).
- Se servir `dist/` noutro endereço, defina `VITE_API_URL` e adicione esse endereço a `CORS_ORIGINS` no backend.

## Contrato da API

`src/contract/` é uma **cópia gerada** do contrato do backend (schemas Zod usados na validação dos formulários + tipos das respostas). Não editar aqui: alterar no backend e correr `npm run sync-contract` (procura `../Custos3DBE` ou `../backend`; outro caminho → `BACKEND_DIR=... npm run sync-contract`).

## Docker

`Dockerfile` (build Vite → nginx) e `nginx.conf.template` (SPA + `/api` → `BACKEND_URL`, por omissão `http://backend:3001`). É construído pelo `docker-compose.yml` do backend.

## Estrutura

```text
src/
├── app/          Router e layout (sidebar, breadcrumbs)
├── components/   Estado, stock, seletor de data, seletor de cor, imagem do produto, diálogos
├── contract/     Cópia do contrato da API
├── features/     dashboard, products, printers, filaments, settings
├── hooks/        React Query
├── lib/          Formatação PT-PT e formulários
├── services/     Cliente HTTP
└── theme/        Tema MUI centralizado
```
