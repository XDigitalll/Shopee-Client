"use client";

import Link from "next/link";
import { type MouseEvent, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { GLOBAL_SEARCH_PATH, focusGlobalSearchInput } from "@/lib/global-search";
import { useAuth } from "@/components/auth-provider";
import { GlobalAppLoader } from "@/components/global-app-loader";
import { Logo } from "@/components/logo";
import { NotificationBadge } from "@/components/notification-badge";
import { SiteFooter } from "@/components/site-footer";
import { useOrdersAttention } from "@/hooks/useOrdersAttention";
import type { Cart } from "@/lib/types";
import { CLIENT_DATA_CHANGED_EVENT } from "@/lib/api-client";
import { MADE_TO_ORDER, READY_STOCK } from "@/lib/shopping-paths";

const RED = "#E8431A";
const RED_DARK = "#CC3315";

/** `hint`: short second line that tells the two ways of buying apart ("Pronta entrega" vs "Por encomenda"). */
const navItems: { href: string; label: string; hint?: string }[] = [
  { href: "/", label: "Início" },
  { href: "/orders/external/new", label: "Comprar por Link" },
  { href: "/store", label: READY_STOCK.label, hint: READY_STOCK.hint },
  { href: "/catalogo", label: MADE_TO_ORDER.label, hint: "Prazo em cada produto" },
  { href: "/orders", label: "Pedidos" },
];

/** Nav item matching the current route (the most specific href wins). Shared by the desktop nav and the mobile menu. */
function isNavItemActive(href: string, pathname: string | null) {
  const matches = (target: string) =>
    target === "/" ? pathname === "/" : pathname === target || Boolean(pathname?.startsWith(target + "/"));
  if (!matches(href)) return false;
  return !navItems.some((other) => other.href !== href && other.href.length > href.length && matches(other.href));
}

function MenuIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <line x1="3" y1="7" x2="21" y2="7" />
      <line x1="3" y1="12" x2="21" y2="12" />
      <line x1="3" y1="17" x2="21" y2="17" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function LogoutIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  );
}

function CartIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="9" cy="20" r="1" />
      <circle cx="18" cy="20" r="1" />
      <path d="M2 3h3l2.6 10.4a1 1 0 0 0 1 .8h8.9a1 1 0 0 0 1-.8L21 6H6" />
    </svg>
  );
}

const PUBLIC_ORDER_ROUTES = ["/external-order", "/orders/external/new", "/delivery-address"];
const PUBLIC_CATALOG_ROUTES = ["/", "/store", "/catalogo", "/cart"];
function HeaderSearchIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="10.8" cy="10.8" r="6.8" />
      <path d="m16 16 5 5" />
    </svg>
  );
}

function ProfileGlyphIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </svg>
  );
}

/**
 * Profile glyph for the mobile bottom navigation: shows the user photo when available,
 * a discreet placeholder while auth/image is loading, and the original icon otherwise.
 * Remount it with `key={avatarUrl}` so the loading state resets when the photo changes.
 */
function BottomNavProfileGlyph({
  isReady,
  avatarUrl,
  label,
  failed,
  active,
  onError,
}: {
  isReady: boolean;
  avatarUrl: string;
  label: string;
  failed: boolean;
  active: boolean;
  onError: () => void;
}) {
  const [loaded, setLoaded] = useState(false);

  if (!isReady) {
    return <span aria-hidden="true" className="block h-[22px] w-[22px] animate-pulse rounded-full bg-gray-300/70" />;
  }

  if (!avatarUrl || failed) {
    return <ProfileGlyphIcon />;
  }

  return (
    <span className={`relative block h-[22px] w-[22px] overflow-hidden rounded-full ${active ? "ring-2 ring-[#E8431A]" : "ring-1 ring-white/70"}`}>
      {!loaded ? <span aria-hidden="true" className="absolute inset-0 animate-pulse bg-gray-300/70" /> : null}
      {/* eslint-disable-next-line @next/next/no-img-element -- same plain <img> pattern as the header avatar; URL comes from storage/Google */}
      <img
        src={avatarUrl}
        alt={`Foto de perfil de ${label}`}
        className={`h-full w-full object-cover transition-opacity ${loaded ? "opacity-100" : "opacity-0"}`}
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={onError}
      />
    </span>
  );
}

const REQUIRES_AUTH = ["/checkout", "/orders", "/profile", "/settings"];
const CART_COUNT_CACHE_TTL_MS = 8000;

function normalizeOrderAttentionHref(actionUrl: string | null | undefined, orderId?: number | null) {
  if (!actionUrl) return null;
  if (/^\/orders\/[^/]+\/payment(?:[?#].*)?$/.test(actionUrl)) {
    return orderId ? `/orders?highlight=${encodeURIComponent(String(orderId))}` : "/orders";
  }
  return actionUrl;
}

export function ClientShell({ children, fullWidth = false }: { children: ReactNode; fullWidth?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const { isReady, token, logout, isLoggingOut, endedByLogout, userInitials, userLabel, userAvatarUrl, hasProfileWarning, accountCompletionPercentage, emailVerified, hasRealEmail } = useAuth();
  const { summary: ordersAttentionSummary, attentionCount } = useOrdersAttention();
  const ordersAttentionHref = ordersAttentionSummary.orders
    .map((order) => normalizeOrderAttentionHref(order.actionUrl, order.orderId))
    .find(Boolean) ?? "/orders";
  const needsAuth = useMemo(() => {
    const isPublicOrderRoute = PUBLIC_ORDER_ROUTES.some((p) => pathname === p || pathname?.startsWith(p + "/"));
    const isPublicCatalogRoute = PUBLIC_CATALOG_ROUTES.some((p) => pathname === p || (p !== "/" && pathname?.startsWith(p + "/")));
    return !isPublicOrderRoute && !isPublicCatalogRoute && REQUIRES_AUTH.some((p) => pathname === p || pathname?.startsWith(p + "/"));
  }, [pathname]);

  useEffect(() => {
    if (!isReady || token) return;
    if (!needsAuth) return;
    if (isLoggingOut) {
      router.replace("/");
      return;
    }
    // After a voluntary logout the user simply needs to sign in again (no "session expired" message).
    // Expired sessions keep the same URL AuthProvider uses, so both redirects agree.
    router.replace(endedByLogout ? `/login?redirect=${encodeURIComponent(pathname || "/")}` : "/login?expired=true");
  }, [endedByLogout, isLoggingOut, isReady, needsAuth, pathname, token, router]);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuPanelRef = useRef<HTMLDivElement | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const [cartCount, setCartCount] = useState(0);
  const cartFetchInFlightRef = useRef<Promise<void> | null>(null);
  const lastCartFetchAtRef = useRef(0);
  const lastCartTokenRef = useRef<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const showMobileAccountWarnings = Boolean(token) && (hasProfileWarning || (hasRealEmail && !emailVerified));

  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (menuPanelRef.current?.contains(target)) return;
      if (menuButtonRef.current?.contains(target)) return;
      setMenuOpen(false);
    };

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [menuOpen]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setAvatarFailed(false);
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [userAvatarUrl]);

  const loadCartCount = useCallback((options?: { force?: boolean }) => {
    if (!isReady || !token) {
      setCartCount(0);
      lastCartTokenRef.current = null;
      lastCartFetchAtRef.current = 0;
      return Promise.resolve();
    }

    const force = Boolean(options?.force);
    const now = Date.now();
    const tokenChanged = lastCartTokenRef.current !== token;
    if (!force && !tokenChanged && now - lastCartFetchAtRef.current < CART_COUNT_CACHE_TTL_MS) {
      return Promise.resolve();
    }
    if (cartFetchInFlightRef.current) {
      return cartFetchInFlightRef.current;
    }

    lastCartTokenRef.current = token;
    lastCartFetchAtRef.current = now;
    const request = (async () => {
      try {
        const response = await fetch("/api/cart", { cache: "no-store", credentials: "same-origin" });
        if (!response.ok) return;
        const cart = await response.json() as Cart;
        setCartCount((cart.items || []).reduce((sum, item) => sum + Number(item.quantity || 0), 0));
      } catch {
        setCartCount(0);
      } finally {
        cartFetchInFlightRef.current = null;
      }
    })();

    cartFetchInFlightRef.current = request;
    return request;
  }, [isReady, token]);

  useEffect(() => {
    if (!isReady || !token) {
      const timeoutId = window.setTimeout(() => {
        setCartCount(0);
      }, 0);

      return () => window.clearTimeout(timeoutId);
    }

    const initialLoadTimeoutId = window.setTimeout(() => {
      void loadCartCount({ force: true });
    }, 0);

    const refresh = () => {
      void loadCartCount({ force: true });
    };

    window.addEventListener(CLIENT_DATA_CHANGED_EVENT, refresh);

    return () => {
      window.clearTimeout(initialLoadTimeoutId);
      window.removeEventListener(CLIENT_DATA_CHANGED_EVENT, refresh);
    };
  }, [isReady, loadCartCount, token]);

  const pageTitle = useMemo(() => {
    if (pathname?.startsWith("/orders/external/new")) return "Comprar do estrangeiro";
    if (pathname?.startsWith("/catalogo")) return MADE_TO_ORDER.label;
    if (pathname?.startsWith("/orders")) return "Meus pedidos";
    if (pathname?.startsWith("/cart")) return "Carrinho";
    if (pathname?.startsWith("/checkout")) return "Checkout";
    if (pathname?.startsWith("/external-order")) return "Comprar do estrangeiro";
    if (pathname?.startsWith("/store")) return READY_STOCK.label;
    if (pathname?.startsWith("/profile")) return "Meu perfil";
    if (pathname?.startsWith(GLOBAL_SEARCH_PATH)) return "Pesquisar";
    if (pathname?.startsWith("/settings")) return "Definições";
    return "Página inicial";
  }, [pathname]);

  if (needsAuth && (!isReady || (!token && !isLoggingOut))) {
    return <GlobalAppLoader />;
  }

  // Already on /pesquisa: just put the cursor back in the field (inside the tap, so phones open the keyboard).
  const handleSearchLinkClick = (event: MouseEvent<HTMLAnchorElement>) => {
    setMenuOpen(false);
    if (pathname === GLOBAL_SEARCH_PATH && focusGlobalSearchInput()) event.preventDefault();
  };

  return (
    <div className="min-h-screen overflow-x-hidden flex flex-col" style={{ background: "#FFF8F5" }}>
      <header className="fixed inset-x-0 top-0 z-50 overflow-x-clip border-b shadow-sm" style={{ background: RED, borderColor: "rgba(255,255,255,0.12)" }}>
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-3 sm:h-16 sm:px-6 lg:px-8">
          <Link href="/" className="flex min-w-0 items-center gap-2 shrink">
            <Logo size="sm" white />
          </Link>

          <div className="hidden lg:flex flex-1 items-center justify-center gap-1 xl:gap-2">
            {navItems.map((item) => {
              const isActive = isNavItemActive(item.href, pathname);
              return (
                <Link
                  key={item.href}
                  href={item.href === "/orders" && attentionCount > 0 ? ordersAttentionHref : item.href}
                  className={`press whitespace-nowrap rounded-full px-2.5 text-[13px] font-semibold transition xl:px-4 xl:text-sm ${item.hint ? "py-1" : "py-1.5 xl:py-2"}`}
                  style={{
                    background: isActive ? "white" : "transparent",
                    color: isActive ? RED : "rgba(255,255,255,0.92)",
                  }}
                >
                  <span className="inline-flex items-center gap-1.5">
                    {item.hint ? (
                      <span className="flex flex-col items-center leading-tight">
                        <span>{item.label}</span>
                        <span className="text-[10px] font-medium" style={{ color: isActive ? "#9A3412" : "rgba(255,255,255,0.78)" }}>{item.hint}</span>
                      </span>
                    ) : item.label}
                    {item.href === "/orders" && attentionCount > 0 ? <NotificationBadge count={attentionCount} tone={isActive ? "warm" : "light"} /> : null}
                  </span>
                </Link>
              );
            })}
          </div>

          <div className="hidden xl:block text-center flex-1 lg:flex-none">
            <p className="text-sm font-black text-white" style={{ fontFamily: "'Sora', sans-serif" }}>{pageTitle}</p>
          </div>

          {/* Global search (all pages, all widths): products from both "Pronta entrega" (/store) and "Por encomenda" (/catalogo). */}
          <Link
            href={GLOBAL_SEARCH_PATH}
            onClick={handleSearchLinkClick}
            aria-label="Pesquisar produtos"
            title="Pesquisar produtos"
            className="press ml-auto inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full bg-white/16 px-2.5 text-white transition hover:bg-white/24 md:px-4"
          >
            <HeaderSearchIcon />
            <span className="hidden text-sm font-semibold md:inline lg:hidden xl:inline">Pesquisar</span>
          </Link>

          {/* Cart: always visible (phone and desktop, with or without session). Without session the count is 0 and /cart offers Entrar. */}
          <Link href="/cart" className="press relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/16 text-white transition hover:bg-white/24" aria-label={cartCount > 0 ? `Carrinho, ${cartCount} ${cartCount === 1 ? "item" : "itens"}` : "Carrinho"}>
            <CartIcon />
            {cartCount > 0 ? (
              <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-white px-1.5 text-center text-[10px] font-black" style={{ color: RED, fontFamily: "'Sora', sans-serif" }}>{cartCount}</span>
            ) : null}
          </Link>

          <div className="hidden sm:flex items-center gap-3">
            {!isReady ? (
              <div className="h-10 w-32 rounded-full animate-pulse" style={{ background: "rgba(255,255,255,0.2)" }} />
            ) : token ? (
              <>
                {hasProfileWarning && (
                  <Link
                    href="/profile?focus=pending"
                    className="press flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition hover:opacity-90"
                    style={{ background: "rgba(255,255,255,0.18)", color: "white" }}
                    title="Perfil incompleto"
                  >
                    <span>⚠</span>
                    <span>{accountCompletionPercentage}%</span>
                  </Link>
                )}
                {hasRealEmail && !emailVerified ? (
                  <Link
                    href="/profile?focus=verification"
                    className="press flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition hover:opacity-90"
                    style={{ background: "#FFF7E8", color: "#7C2D12" }}
                    title="Email não verificado"
                  >
                    Email não verificado
                  </Link>
                ) : null}
                <div className="flex items-center gap-2 rounded-full bg-white/14 px-2 py-1 text-white">
                  <Link href="/profile" className="press flex items-center gap-2 rounded-full transition hover:bg-white/10">
                    <span className="relative inline-flex">
                      {userAvatarUrl && !avatarFailed ? (
                        <img
                          src={userAvatarUrl}
                          alt={userLabel}
                          className="h-9 w-9 rounded-full border border-white/30 object-cover bg-white"
                          referrerPolicy="no-referrer"
                          onError={() => setAvatarFailed(true)}
                        />
                      ) : (
                        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-xs font-black" style={{ color: RED, fontFamily: "'Sora', sans-serif" }}>{userInitials}</span>
                      )}
                    </span>
                    <div className="pr-2">
                      <p className="max-w-28 truncate text-xs font-semibold">{userLabel}</p>
                      <p className="text-[11px] text-white/80">Ver perfil</p>
                    </div>
                  </Link>
                  <button type="button" onClick={logout} className="rounded-full px-2 text-[11px] text-white/80 hover:text-white">Sair</button>
                </div>
              </>
            ) : (
              <Link
                href="/login"
                className="press inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-bold shadow-sm transition hover:bg-white/90"
                style={{ color: RED }}
              >
                Entrar
              </Link>
            )}
          </div>

          <button ref={menuButtonRef} type="button" className="relative lg:hidden p-2 rounded-lg text-white/90 hover:bg-white/15" onClick={() => setMenuOpen((value) => !value)} aria-label={menuOpen ? "Fechar menu" : "Abrir menu"}>
            {attentionCount > 0 ? <NotificationBadge count={attentionCount} tone="light" className="absolute -right-1 -top-1" /> : null}
            {menuOpen ? <CloseIcon /> : <MenuIcon />}
          </button>
        </div>

        {showMobileAccountWarnings ? (
          <div className="sm:hidden border-t px-3 py-2" style={{ borderColor: "rgba(255,255,255,0.16)", background: RED_DARK }}>
            <div className="mx-auto flex max-w-7xl flex-row flex-wrap gap-2">
              {hasRealEmail && !emailVerified ? (
                <Link
                  href="/profile?focus=verification"
                  onClick={() => setMenuOpen(false)}
                  className="press inline-flex min-h-9 min-w-[132px] flex-1 items-center justify-center rounded-full px-3 py-2 text-center text-[12px] font-black leading-tight shadow-sm"
                  style={{ background: "#FFF7E8", color: "#7C2D12" }}
                >
                  <span className="mr-1.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-black" style={{ background: "#FED7AA", color: "#7C2D12" }}>!</span>
                  Email não verificado
                </Link>
              ) : null}
              {hasProfileWarning ? (
                <Link
                  href="/profile?focus=pending"
                  onClick={() => setMenuOpen(false)}
                  className="press inline-flex min-h-9 min-w-[132px] flex-1 items-center justify-center rounded-full px-3 py-2 text-center text-[12px] font-black leading-tight text-white shadow-sm"
                  style={{ background: "rgba(255,255,255,0.18)" }}
                >
                  <span className="mr-1.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white text-[10px] font-black" style={{ color: RED }}>!</span>
                  Conta {accountCompletionPercentage}% completa
                </Link>
              ) : null}
            </div>
          </div>
        ) : null}

        {menuOpen && (
          <div ref={menuPanelRef} className="lg:hidden border-t" style={{ borderColor: "rgba(255,255,255,0.2)", background: RED_DARK }}>
            <div className="mx-auto max-w-7xl space-y-2 px-4 py-4 sm:px-6">
              {/* Account shortcuts: phone only. From 640 px the header already shows cart, profile and Sair. */}
              {!isReady ? (
                <div className="h-[68px] rounded-2xl animate-pulse sm:hidden" style={{ background: "rgba(255,255,255,0.1)" }} />
              ) : token ? (
                <div className="space-y-2 sm:hidden">
                  <div className="flex items-center justify-between rounded-2xl bg-white/10 px-3 py-3 text-white">
                    <Link href="/profile" onClick={() => setMenuOpen(false)} className="press -m-1.5 flex flex-1 items-center justify-between gap-3 rounded-xl p-1.5 active:bg-white/20">
                      <div>
                        <p className="text-xs text-white/75">Conta</p>
                        <p className="text-sm font-bold">{userLabel}</p>
                        <p className="text-xs text-white/75">Abrir perfil</p>
                      </div>
                      {userAvatarUrl && !avatarFailed ? (
                        <img src={userAvatarUrl} alt={userLabel} className="h-10 w-10 rounded-full border border-white/30 object-cover bg-white" referrerPolicy="no-referrer" onError={() => setAvatarFailed(true)} />
                      ) : (
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-sm font-black" style={{ color: RED, fontFamily: "'Sora', sans-serif" }}>{userInitials}</div>
                      )}
                    </Link>
                  </div>
                  <Link href="/profile" onClick={() => setMenuOpen(false)} aria-current={pathname?.startsWith("/profile") ? "page" : undefined} className={`press flex items-center justify-between rounded-2xl px-3 py-3 text-sm font-semibold text-white/90 hover:bg-white/10 active:bg-white/25 ${pathname?.startsWith("/profile") ? "bg-white/15 font-black text-white" : ""}`}>
                    Meu perfil
                  </Link>
                  <Link href="/cart" onClick={() => setMenuOpen(false)} aria-current={pathname?.startsWith("/cart") ? "page" : undefined} className={`press flex items-center justify-between rounded-2xl px-3 py-3 text-sm font-semibold text-white/90 hover:bg-white/10 active:bg-white/25 ${pathname?.startsWith("/cart") ? "bg-white/15 font-black text-white" : ""}`}>
                    Carrinho
                    {cartCount > 0 ? <span className="rounded-full bg-white px-2 py-0.5 text-xs font-black" style={{ color: RED }}>{cartCount}</span> : null}
                  </Link>
                </div>
              ) : (
                <Link href="/login" onClick={() => setMenuOpen(false)} className="press flex w-full items-center justify-center rounded-2xl bg-white py-3 text-sm font-bold active:bg-white/80 sm:hidden" style={{ color: RED }}>
                  Entrar / Registar
                </Link>
              )}
              {navItems.map((item) => (
                <Link key={item.href} href={item.href === "/orders" && attentionCount > 0 ? ordersAttentionHref : item.href} onClick={() => setMenuOpen(false)} aria-current={isNavItemActive(item.href, pathname) ? "page" : undefined} className={`press flex items-center justify-between rounded-2xl px-3 py-3 text-sm font-semibold text-white/90 hover:bg-white/10 active:bg-white/25 ${isNavItemActive(item.href, pathname) ? "bg-white/15 font-black text-white" : ""}`}>
                  {item.hint ? (
                    <span className="flex flex-col">
                      <span>{item.label}</span>
                      <span className="text-xs font-medium text-white/70">{item.hint}</span>
                    </span>
                  ) : item.label}
                  {item.href === "/orders" && attentionCount > 0 ? <NotificationBadge count={attentionCount} tone="light" /> : null}
                </Link>
              ))}
              {token && (
                <button type="button" onClick={() => { setMenuOpen(false); logout(); }} className="flex w-full items-center gap-2 rounded-2xl px-3 py-3 text-sm font-semibold text-white/90 hover:bg-white/10 active:scale-[0.97] active:bg-white/25 sm:hidden">
                  <LogoutIcon />Sair
                </button>
              )}
            </div>
          </div>
        )}
      </header>
     
   {/* Navegação inferior mobile */}
<nav
  aria-label="Navegação principal mobile"
  className="fixed inset-x-3 bottom-2 z-50 overflow-visible rounded-[24px] border border-white/40 bg-white/30 shadow-[0_6px_24px_rgba(0,0,0,0.15)] backdrop-blur-[24px] backdrop-saturate-[160%] lg:hidden"
>
  <div className="mx-auto grid h-[62px] max-w-md grid-cols-5 items-center px-2">
    <Link
      href="/"
      aria-current={pathname === "/" ? "page" : undefined}
      className={`press -my-1 flex flex-col rounded-xl py-1 active:bg-black/[0.06] items-center gap-0.5 text-[9px] font-semibold ${
        pathname === "/" ? "text-[#E8431A]" : "text-gray-700"
      }`}
    >
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-6v-7h-4v7H4a1 1 0 0 1-1-1z" />
      </svg>
      Início
    </Link>

    <Link
      href={GLOBAL_SEARCH_PATH}
      onClick={handleSearchLinkClick}
      aria-current={pathname === GLOBAL_SEARCH_PATH ? "page" : undefined}
      className={`press -my-1 flex flex-col rounded-xl py-1 active:bg-black/[0.06] items-center gap-0.5 text-[9px] font-semibold ${
        pathname === GLOBAL_SEARCH_PATH ? "text-[#E8431A]" : "text-gray-700"
      }`}
    >
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <circle cx="10.8" cy="10.8" r="6.8" />
        <path d="m16 16 5 5" />
      </svg>
      Pesquisar
    </Link>

    <Link
      href="/orders/external/new"
      aria-current={isNavItemActive("/orders/external/new", pathname) ? "page" : undefined}
      className="press -my-1 flex flex-col rounded-xl py-1 active:bg-black/[0.06] items-center justify-center gap-0.5"
    >
      {/* Always orange (main action); when it is the current page it also gets a ring so the selection is visible. */}
      <span className={`flex h-9 w-9 items-center justify-center rounded-full bg-[#E8431A] text-white shadow-md shadow-orange-200/60 ${
        isNavItemActive("/orders/external/new", pathname) ? "ring-2 ring-[#E8431A]/35 ring-offset-2 ring-offset-white" : ""
      }`}>
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10 13a5 5 0 0 0 7.1 0l3-3a5 5 0 0 0-7.1-7.1l-1.7 1.7" />
          <path d="M14 11a5 5 0 0 0-7.1 0l-3 3a5 5 0 0 0 7.1 7.1l1.7-1.7" />
        </svg>
      </span>
      <span className={`text-[9px] text-[#E8431A] ${isNavItemActive("/orders/external/new", pathname) ? "font-black" : "font-bold"}`}>Adicionar link</span>
    </Link>

    <Link
      href={ordersAttentionHref}
      aria-current={isNavItemActive("/orders", pathname) ? "page" : undefined}
      className={`press relative -my-1 flex flex-col rounded-xl py-1 active:bg-black/[0.06] items-center gap-0.5 text-[9px] font-semibold ${
        // most specific route wins: /orders/external/new belongs to "Adicionar link", not "Pedidos"
        isNavItemActive("/orders", pathname) ? "text-[#E8431A]" : "text-gray-700"
      }`}
    >
      <span className="relative">
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 4h16v16H4z" />
          <path d="M8 8h8M8 12h8M8 16h5" />
        </svg>
        {attentionCount > 0 ? (
          <NotificationBadge count={attentionCount} tone="light" className="absolute -right-3 -top-2" />
        ) : null}
      </span>
      Pedidos
    </Link>

    <Link
      href="/profile"
      aria-current={pathname.startsWith("/profile") ? "page" : undefined}
      className={`press -my-1 flex flex-col rounded-xl py-1 active:bg-black/[0.06] items-center gap-0.5 text-[9px] font-semibold ${
        pathname.startsWith("/profile") ? "text-[#E8431A]" : "text-gray-700"
      }`}
    >
      <BottomNavProfileGlyph
        key={token ? userAvatarUrl : "anonymous"}
        isReady={isReady}
        avatarUrl={token ? userAvatarUrl : ""}
        label={userLabel}
        failed={avatarFailed}
        active={pathname.startsWith("/profile")}
        onError={() => setAvatarFailed(true)}
      />
      Perfil
    </Link>
  </div>
  <div className="h-[env(safe-area-inset-bottom)]" />
</nav>

{/* Spacer for the fixed header: must match its height (h-14 on phones, sm:h-16 from 640 px), otherwise a white strip shows under it. */}
<div className={showMobileAccountWarnings ? "h-[110px] shrink-0 sm:h-16" : "h-14 shrink-0 sm:h-16"} />


      <main className={fullWidth ? "flex-1 overflow-x-hidden" : `mx-auto w-full max-w-7xl flex-1 overflow-x-hidden px-4 pb-6 ${showMobileAccountWarnings ? "pt-3" : "pt-6"} sm:px-6 sm:py-6 lg:px-8`}>{children}</main>

      <SiteFooter />
    </div>
  );
}


