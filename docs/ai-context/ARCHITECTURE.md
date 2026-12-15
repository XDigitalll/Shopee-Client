# ShopeeMz Client — Mapa de arquitectura

> Mapa de navegação para o Claude Code. Não substitui o código: confirmar sempre nos ficheiros originais.
> Verificado contra o código em 2026-12-02 (branch `feature/shopeemz-mobile-nav`, commit `60d2db5`).
> Contratos com o backend: `../Xdigital/docs/ai-context/API-CONTRACTS.md`.

## 1. Responsabilidade

Loja online do cliente final ShopeeMz: catálogo, carrinho, checkout, encomendas (incluindo encomendas
de produtos externos/estrangeiro), pagamentos, perfil e acompanhamento público de encomendas.
Não tem lógica de negócio própria relevante: o backend (`Xdigital`) é a fonte de verdade.

## 2. Tecnologias (confirmadas em `package.json`)

- Next.js `16.2.3` (App Router), React `19.2.4`, TypeScript, Tailwind CSS 4.
- **Next.js 16 tem breaking changes**: o middleware chama-se `proxy.ts`. Consultar `node_modules/next/dist/docs/` antes de escrever código Next.
- Testes: `node --test` sobre ficheiros `.mjs` em `__tests__/` e `scripts/xdigital-proxy-allowlist.test.mjs`.

## 3. Estrutura

| Pasta / ficheiro | Conteúdo |
|---|---|
| `app/page.tsx` | Página inicial (produtos, categorias, banners, login rápido) |
| `app/(client)/` | Área da loja com layout partilhado `app/(client)/layout.tsx` |
| `app/api/` | Route handlers Next.js que fazem de proxy para o backend |
| `components/` | Componentes partilhados (`client-shell.tsx`, `auth-provider.tsx`, `catalog/`, `orders/`, `products/`, `support/`) |
| `hooks/` | `useAsyncAction`, `useFormValidation`, `useGuardedNavigation`, `useOrdersAttention` |
| `lib/` | Cliente API, sessão, tipos, formatação, catálogo |
| `lib/server/` | Código só de servidor: `backend-url.ts`, `xdigital-proxy-allowlist.js` |
| `utils/` | `input-normalizer.ts`, `text-cleaner.ts`, `validators.ts` |
| `proxy.ts` | Protecção de rotas (redirecciona para `/login` sem cookie de sessão) |
| `docs/customer-notifications.md` | Regras do badge de atenção das encomendas |

Tipos partilhados: `lib/types.ts`.

## 4. Camada de API (como o client fala com o backend)

Três caminhos, todos server-side (o browser nunca chama o backend directamente, excepto o login Google):

1. **`apiFetch(path)`** em `lib/api-client.ts` → `/api/xdigital/<path>` → `app/api/xdigital/[...path]/route.ts` → `${BACKEND_URL}/<path>`.
   - O proxy só deixa passar caminhos aprovados em `lib/server/xdigital-proxy-allowlist.js` (403 caso contrário).
   - Bloqueia prefixos `admin`, `super-admin`, `finance`, `internal`, `management`, `actuator`, `debug`, `payments/admin`.
   - Converte o cookie de sessão em `Authorization: Bearer` e reencaminha o cookie/cabeçalho XSRF.
   - Em 401 tenta `/api/auth/refresh` uma vez; em 403 numa mutação repete se o token CSRF mudou.
2. **Route handlers dedicados** em `app/api/` (auth, carrinho, cupões, pagamentos manuais, settings): ver tabela abaixo.
3. **Server components**: `app/(client)/store/[id]/layout.tsx` chama o backend directamente para metadados (ver divergência 5 na secção 8).

URL do backend: `lib/server/backend-url.ts` (`API_BASE_URL` ou `BACKEND_URL`; `http://localhost:8080` em desenvolvimento).
O login Google usa `NEXT_PUBLIC_API_URL` (`app/login/page.tsx`).

| Route handler | Backend |
|---|---|
| `app/api/auth/{login,register,logout,refresh,forgot-password,reset-password,complete-password}/route.ts` | `POST /auth/<mesmo nome>` |
| `app/api/auth/me/route.ts` | `GET /users/me` |
| `app/api/auth/google/session/route.ts` | Sem chamada ao backend: grava os tokens recebidos do callback Google em cookies |
| `app/api/cart/route.ts` | `GET /cart/me` |
| `app/api/cart/items/[id]/route.ts` | `PUT /cart/update`, `DELETE /cart/remove/{id}` |
| `app/api/coupons/validate/route.ts` | `POST /coupons/validate` |
| `app/api/orders/my-orders/route.ts`, `my-stats/route.ts` | `GET /orders/me` |
| `app/api/payment-settings/public/route.ts` | `GET /api/payment-settings/public` |
| `app/api/payments/[orderId]/submit/route.ts` | `POST /api/payments/{orderId}/submit` |

## 5. Autenticação e sessão

- Cookies httpOnly `shopee_client_session` e `shopee_client_refresh` (nomes em `proxy.ts`; lógica em `lib/session.ts`, `lib/auth.ts`, `lib/proxy-cookies.ts`).
- CSRF: `lib/csrf.ts` (cabeçalho XSRF enviado em mutações).
- Rotas protegidas por `proxy.ts`: `/profile`, `/orders`, `/checkout`, `/delivery-address`, `/settings` (excepção pública: `/orders/external/new`).
- Google: `app/login/page.tsx` redirecciona para `${NEXT_PUBLIC_API_URL}/oauth2/authorization/google`; regresso em `app/login/google/callback/page.tsx` → `/api/auth/google/session`.
- Conta incompleta / primeiro acesso: `app/complete-account/{password,profile}`, `app/onboarding/security`.
- Estado no cliente: `components/auth-provider.tsx`.

## 6. Módulos funcionais (onde procurar)

| Módulo | Páginas | Chamadas principais (via `apiFetch` salvo indicação) |
|---|---|---|
| Catálogo "por encomenda" | `app/(client)/catalogo/`, `catalogo/[slug]`, `catalogo/promocoes/[slug]`; `lib/catalog.ts`; `components/catalog/` | `catalog/products`, `catalog/categories`, `catalog/brands`, `catalog/perfume-promotions`, `POST catalog/products/{slug}/order` |
| Loja (produtos locais) | `app/(client)/store/`, `store/[id]` | `products/{id}`, `products/{id}/reviews`, `categories`, `POST cart/add` |
| Carrinho | `app/(client)/cart/` | `/api/cart`, `/api/cart/items/{id}` |
| Checkout | `app/(client)/checkout/page.tsx` | `cart/me`, `users/me`, `users/me/addresses`, `coupons/validate`, `POST orders/from-cart` |
| Encomenda externa | `app/(client)/orders/external/new/`, `external-order/`, `comprar-do-estrangeiro/`; `lib/external-order-input-parser.ts` | `POST orders/external` |
| Encomendas | `app/(client)/orders/page.tsx` (lista, cancelamento, morada, edição), `orders/[id]/quote`, `orders/[id]/receipt` | `orders/me`, `orders/{id}/cancel`, `orders/{id}/approve`, `orders/{id}/customer-edit`, `orders/{id}/delivery-address/*`, `customer/orders/{id}/*` |
| Pagamento | `app/(client)/orders/[id]/payment/page.tsx` | `POST orders/{id}/payment/paysuite`, `.../paysuite/retry`, `/api/payments/{id}/submit` (comprovativo manual), `/api/payment-settings/public` |
| Cotação pública | `app/quote/[code]/` | `public/quotes/{code}` (+ accept/reject) |
| Morada por link | `app/(client)/delivery-address/[code]/` | `PUT orders/{code}/delivery/public` |
| Tracking público | `app/track/[reference]/` | `fetch("/api/xdigital/api/public/track/{ref}?phone=")` |
| Perfil / definições | `app/(client)/profile/`, `profile/change-password`, `settings/` | `users/me`, `users/me/addresses`, `users/me/notifications`, `users/me/password`, `me/profile`, `orders/my-stats` |
| Atenção às encomendas | `hooks/useOrdersAttention.ts`, `components/notification-badge.tsx`; `/notifications` redirecciona para `/orders` | `customer/orders/attention-summary` |
| Páginas legais/info | `app/{terms,privacy,refunds,delivery-policy,how-it-works,contact}` | — |

### 6.1 Banners da página inicial (hero)

- Dados: `GET banners` (público). Contrato e campos: `Xdigital/docs/ai-context/API-CONTRACTS.md` §2.1.
- Componentes: `HeroSection` em `app/page.tsx`; imagem por dispositivo em `components/banners/hero-banner-media.tsx` (`<picture>` com `<source media>` Mobile/Tablet e `<img>` Desktop); slides a montar e prioridade de carregamento em `lib/hero-banner-loading.ts`; CSS `.hero-banner-picture` / `.hero-banner-backdrop` em `app/globals.css`.
- Regras partilhadas: `lib/banner-presentation.ts` — **cópia idêntica** de `shopee-admin/lib/admin/banner-presentation.ts` (o preview do admin usa as mesmas regras). Alterar sempre os dois ficheiros; o teste `__tests__/hero-responsive-banners.test.mjs` falha se divergirem.
- Breakpoints: Mobile ≤ 767 px, Tablet 768–1023 px, Desktop ≥ 1024 px.
- Fallback de imagem (nunca fica sem imagem, porque Desktop é obrigatória):
  - Desktop: desktop → tablet → mobile
  - Tablet: tablet → desktop → mobile
  - Mobile: mobile → tablet → desktop
- Modos:
  - `CONTENT` — foto de fundo com `cover`, gradientes, título/subtítulo em HTML e botões. Com `ctaText` + `ctaUrl` seguro, o botão personalizado substitui «Produtos»; «Encomendar do estrangeiro» fica sempre como segundo botão. Sem CTA, comportamento antigo.
  - `FULL_ART` — a arte do designer é mostrada **inteira** (`contain`), sem textos, gradientes nem botões por cima; as margens são preenchidas por uma cópia desfocada da própria arte. O título vai para um `<h1 class="sr-only">` (acessibilidade). Se `ctaUrl` for seguro, a imagem inteira é um link (um swipe não dispara o clique).
- `imageFit = AUTO`: CONTENT → cover, FULL_ART → contain. `imagePosition` só actua com cover; `CENTER` em CONTENT equivale a `center 25%` (enquadramento antigo).
- Links aceites: caminho interno `/…` (não `//`, não `/\`) ou `https://`. Qualquer outro é ignorado (o banner mostra-se sem link).
- Altura do hero igual em ambos os modos (a página não salta ao mudar de slide). Carrossel, autoplay, swipe, setas e pontos sem alterações.
- Banners antigos (sem campos novos) são mostrados exactamente como antes (verificado por comparação de capturas com `main`).

## 7. Integrações externas no client

- Google OAuth (iniciado no backend).
- Google Maps: `components/google-maps-location-field.tsx`.
- WhatsApp (link de suporte): `components/support/whatsapp-floating-button.tsx`, `lib/support-contacts.ts`.
- Dados de pagamento manual (M-Pesa, e-Mola, banco) vêm de variáveis `NEXT_PUBLIC_*` (ver `.env.example`) e de `/api/payment-settings/public`.
  Não existe integração directa com APIs M-Pesa/e-Mola no client.

## 8. Divergências observadas (não corrigidas)

Verificadas por leitura do código e execução da função de allowlist; não testadas em execução real.

1. `app/(client)/profile/page.tsx:807` faz `POST /api/xdigital/users/me/avatar`, mas a allowlist não permite `POST users/me/avatar` → o proxy devolve 403. O endpoint existe no backend.
2. `app/(client)/catalogo/promocoes/[slug]/page.tsx:62` faz `POST catalog/perfume-promotions/{slug}/order`, mas a allowlist só permite `POST catalog/products/{slug}/order` → 403. O endpoint existe no backend.
3. `app/(client)/orders/page.tsx:884` cancela com motivo via `PATCH orders/{id}/cancel`, que a allowlist não permite (só `PUT`) → 403. O backend aceita ambos.
4. A allowlist inclui `GET orders/my-orders` e `GET banners/public`, que não existem no backend (o client usa `/api/orders/my-orders` e `banners`).
5. `app/(client)/store/[id]/layout.tsx:12` chama `${backendUrl}/api/products/${id}`, mas o backend expõe `GET /products/{id}` (não há `/api/products`). O erro é apanhado em `catch`, por isso os metadados da página falham silenciosamente.

## 9. Pontos de entrada para investigar

- Qualquer chamada ao backend: `lib/api-client.ts` → `app/api/xdigital/[...path]/route.ts` → `lib/server/xdigital-proxy-allowlist.js`.
- Sessão/expiração: `lib/auth.ts`, `lib/session.ts`, `proxy.ts`.
- Encomendas: `app/(client)/orders/page.tsx` (ficheiro grande, ~2200 linhas — pesquisar por função antes de ler).
- Checkout: `app/(client)/checkout/page.tsx`.
- Valores monetários: `lib/order-money.ts`, `lib/format.ts`.
