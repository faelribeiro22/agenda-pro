# Admin da plataforma

Painel privado do platform owner, em React + Vite (porta 5174 em dev).

Não compartilhe autenticação ou autorização com o frontend como fonte de
segurança: a API valida todas as ações. Este app apenas reflete o estado
autorizado retornado pela API.

```bash
vp run dev     # ou, na raiz: vp run @agenda-pro/admin#dev
vp run build
vp run test    # Vitest + Testing Library (jsdom)
```
