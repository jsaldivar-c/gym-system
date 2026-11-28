# web

Frontend del sistema: React 19 + Vite + TypeScript. Las decisiones y el contrato están en la [spec 0009](../docs/specs/0009-web-base-login.md); cómo arrancarlo, en el [README principal](../README.md#7-arrancar-el-frontend).

| Script | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo en `http://localhost:5173` |
| `npm test` | Tests con Vitest + Testing Library (jsdom) |
| `npm run typecheck` | Revisa los tipos |
| `npm run lint` | oxlint |
| `npm run build` | Compila a `dist/` |
