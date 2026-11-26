# UDYOG-OS Web App

React 19 + TypeScript + Vite + Tailwind CSS v4 frontend for **UDYOG-OS**.

Built into `../udyogos/static/app/` so FastAPI (`uvicorn udyogos.web:app`) serves the entire application from one service without requiring Node in production.

```bash
pnpm install
pnpm run dev    # Proxies /api to http://127.0.0.1:8000
pnpm run build  # Outputs production bundle to ../udyogos/static/app/
```
