@AGENTS.md

# ShopeeMz Client — instruções para o Claude Code

Frontend da loja ShopeeMz (cliente final). Next.js 16 (App Router) + React 19 + TypeScript + Tailwind 4.
Não tem lógica de negócio própria: o backend `../Xdigital` (Java/Spring Boot) é a fonte de verdade.

**Next.js 16 tem breaking changes** (o middleware chama-se `proxy.ts`). Antes de escrever código Next,
ler o guia relevante em `node_modules/next/dist/docs/`.

## Mapa rápido

| O quê | Onde |
|---|---|
| Páginas da loja | `app/(client)/` (catálogo, store, cart, checkout, orders, profile, settings) |
| Páginas públicas | `app/` (login, register, track, quote, páginas legais) |
| Proxy para o backend | `app/api/xdigital/[...path]/route.ts` + allowlist `lib/server/xdigital-proxy-allowlist.js` |
| Route handlers dedicados | `app/api/{auth,cart,coupons,orders,payments,payment-settings}/` |
| Cliente API (browser) | `lib/api-client.ts` (`apiFetch`) |
| Sessão / auth | `lib/auth.ts`, `lib/session.ts`, `components/auth-provider.tsx`, `proxy.ts` |
| Componentes / hooks | `components/`, `hooks/` |
| Tipos | `lib/types.ts` |

Onde procurar por fluxo: encomendas `app/(client)/orders/`; checkout `app/(client)/checkout/`;
catálogo `app/(client)/catalogo/` + `lib/catalog.ts`; loja `app/(client)/store/`; auth `app/login/` + `app/api/auth/`;
perfil `app/(client)/profile/`; pagamento `app/(client)/orders/[id]/payment/`.

## Documentação (ler só quando relevante — não carregar por rotina)

- Arquitectura deste projecto: `docs/ai-context/ARCHITECTURE.md`
- Contratos com o backend (endpoints, controllers, divergências): `../Xdigital/docs/ai-context/API-CONTRACTS.md`
- Regras do backend: `../Xdigital/CLAUDE.md` · Admin: `../shopee-admin/docs/ai-context/ARCHITECTURE.md`

## Regras de trabalho

- Ler os ficheiros originais envolvidos antes de qualquer alteração. Ficheiros grandes (ex.: `app/(client)/orders/page.tsx`): pesquisar primeiro, ler só a secção necessária.
- Uma chamada nova ao backend via `apiFetch` só funciona se o caminho estiver na allowlist do proxy.
- Não alterar contratos de API sem verificar o backend (`API-CONTRACTS.md` e o controller real).
- Mudanças que envolvam backend ou admin: confirmar o fluxo nos três repositórios antes de propor alterações.

## Consulta por camadas (Repomix)

- **Camada 0**: este `CLAUDE.md` e `AGENTS.md`.
- **Camada 1**: `docs/ai-context/ARCHITECTURE.md` e `API-CONTRACTS.md`, só quando relevantes.
- **Camada 2**: contexto Repomix do módulo específico, só quando a tarefa exigir visão ampla de um módulo.
- **Camada 3**: ficheiros originais completos — obrigatórios antes de alterar.

Regras:
1. Não carregar o `repomix-output.xml` completo por rotina (tem ~290k tokens).
2. Não assumir que o XML está actualizado.
3. Usar primeiro pesquisa selectiva e os documentos de arquitectura.
4. Usar Repomix apenas para visão ampla de um módulo.
5. Repomix comprimido serve para orientação, não é fonte de verdade da lógica de negócio.
6. Antes de qualquer alteração funcional, ler os ficheiros originais.
7. Nunca decidir sobre pagamentos, encomendas, estados, segurança ou regras de negócio só com base num resumo comprimido.
