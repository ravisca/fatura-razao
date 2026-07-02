# Razão — leitor de faturas Itaú

Envie o PDF da fatura de cartão Itaú (formato multi-titular "Gold") e receba os
lançamentos extraídos, organizados por titular, com preview na tela e download em CSV.

## Estrutura

```
webapp/
  backend/            FastAPI — parser do PDF + API
    app/
      fatura_parser.py  lógica de extração (mesma usada pelo script CLI original)
      main.py           endpoints da API + serve o build do frontend em producao
    requirements.txt
  frontend/            React + Vite + TypeScript
  Dockerfile           build multi-stage (frontend -> assets estaticos + backend)
  docker-compose.yml
  DEPLOY.md            passo a passo para subir no seu VPS
```

## Rodando localmente

Backend:

```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Frontend (em outro terminal — o Vite já faz proxy de `/api` para `localhost:8000`):

```bash
cd frontend
npm install
npm run dev
```

Abra `http://localhost:5173`.

## Build de produção (container único)

```bash
docker compose up -d --build
curl http://localhost:8080/api/health
```

Veja [`DEPLOY.md`](./DEPLOY.md) para o passo a passo completo de deploy no VPS
(reverse proxy + HTTPS).

## Privacidade

Nenhum PDF ou CSV é gravado em disco no servidor — cada upload é processado inteiramente
em memória e descartado assim que a resposta é enviada ao navegador.
