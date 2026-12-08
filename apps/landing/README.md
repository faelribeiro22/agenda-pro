# Landing page

Site público do AgendaPro, com TanStack Start (SSR com file-based routing) e
porta 3001 em dev. Manter este app isolado das operações autenticadas e dos
dados dos tenants.

Estrutura:

- `src/routes/__root.tsx` — documento raiz (head/meta + CSS global)
- `src/routes/index.tsx` — página inicial
- `src/router.tsx` — criação do router (`getRouter`)
- `src/routeTree.gen.ts` — gerado pelo plugin do TanStack Start (não editar)
- `src/lib/site.ts` — nome/tagline do produto

```bash
vp run dev     # vp dev (Vite + plugin TanStack Start)
vp run build   # gera dist/client (assets) e dist/server (servidor SSR)
vp run test
```

O build não usa `index.html`: o documento HTML é renderizado pelo root route.
