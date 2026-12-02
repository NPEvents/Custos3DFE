# Custos 3D — Frontend

Interface web (React 19 + Vite 7 + MUI 7) da aplicação de gestão de custos de impressão 3D. Comunica exclusivamente com a API do backend; não acede à base de dados.

## Comandos

```bash
npm install
npm run dev            # http://localhost:5173 — encaminha /api para http://localhost:3001 (backend em dev)
npm run build          # gera dist/ (ficheiros estáticos)
npm run typecheck
npm run sync-contract  # copia ../backend/src/contract para src/contract
docker build -t custos3d-frontend .   # nginx com os ficheiros estáticos; /api → BACKEND_URL (http://backend:3001)
```

## Configuração

- `VITE_API_URL` (opcional, `.env`): URL da API. Vazio = mesma origem — o caso normal (nginx no Docker encaminha `/api` para o backend).
- Se servir `dist/` noutro endereço, defina `VITE_API_URL` e adicione esse endereço a `CORS_ORIGINS` no backend.

## Contrato da API

`src/contract/` é uma **cópia gerada** do contrato do backend (schemas Zod usados na validação dos formulários + tipos das respostas). Não editar aqui: alterar no backend e correr `npm run sync-contract` (espera o repositório do backend em `../backend`; outro caminho → `BACKEND_DIR=... npm run sync-contract`).

## Estrutura

```text
src/
├── app/          Router e layout (sidebar, breadcrumbs, estado da Drive)
├── components/   Estado, stock, color picker, imagem do produto, diálogos
├── contract/     Cópia do contrato da API
├── features/     dashboard, products, printers, filaments, settings
├── hooks/        React Query
├── lib/          Formatação PT-PT e formulários
├── services/     Cliente HTTP
└── theme/        Tema MUI centralizado
```
