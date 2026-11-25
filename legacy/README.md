# legacy/ (reference only, excluded from build)

Not compiled and not deployed (see tsconfig `include` and `.vercelignore`).

- `next-app/`  old Next.js routes and API routes (VoxSOAP proxy + clinic API).
- `voxsoap/`   VoxSOAP web code (engine, panels, wav/ML client). Re-integrate later
               behind the `LLMProvider` interface in `src/shared/llm.ts`.
- `mock/`      old mock data, fake auth and UI primitives. Replaced by `src/shared/` and `src/data/`.
