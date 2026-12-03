"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef } from "react";
import { clearPendingCartAdd, LOGIN_REASON_ADD_TO_CART } from "@/lib/pending-cart";
import { loginHref } from "@/lib/safe-redirect";

const RED = "#E8431A";

/**
 * Shown when "Carrinho" is pressed without a session. The product was already saved with savePendingCartAdd();
 * after login/sign-up the customer comes back to `returnTo` and PendingCartResolver adds it.
 * "Agora não" forgets the product.
 */
export function LoginToAddDialog({ open, returnTo, productName, onClose }: { open: boolean; returnTo: string; productName?: string; onClose: () => void }) {
  const firstButtonRef = useRef<HTMLAnchorElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  const dismiss = useCallback(() => {
    clearPendingCartAdd();
    onCloseRef.current();
  }, []);

  useEffect(() => {
    if (!open) return;
    firstButtonRef.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") dismiss(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, dismiss]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center p-3 sm:items-center sm:p-4" style={{ background: "rgba(26,20,16,0.55)" }} onClick={dismiss}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="login-to-add-title"
        className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl sm:p-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full" style={{ background: "#FFF0EB", color: RED }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="9" cy="21" r="1" /><circle cx="20" cy="21" r="1" /><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" /></svg>
        </div>
        <h2 id="login-to-add-title" className="text-center text-lg font-black" style={{ color: "#1A1410", fontFamily: "'Sora', sans-serif" }}>
          Entra ou cria conta para adicionar ao carrinho
        </h2>
        <p className="mt-2 text-center text-sm leading-6" style={{ color: "#6B7280" }}>
          {productName ? <><strong style={{ color: "#374151" }}>{productName}</strong> fica guardado e </> : "O produto fica guardado e "}
          é adicionado ao carrinho logo a seguir.
        </p>
        <div className="mt-5 grid gap-2">
          <Link ref={firstButtonRef} href={loginHref({ redirect: returnTo, reason: LOGIN_REASON_ADD_TO_CART })} className="flex items-center justify-center rounded-2xl py-3 text-sm font-black text-white hover:opacity-90" style={{ background: RED }}>
            Entrar
          </Link>
          <Link href={loginHref({ redirect: returnTo, reason: LOGIN_REASON_ADD_TO_CART, tab: "register" })} className="flex items-center justify-center rounded-2xl border py-3 text-sm font-black" style={{ borderColor: "#F2D4CC", color: RED }}>
            Criar conta
          </Link>
          <button type="button" onClick={dismiss} className="rounded-2xl py-2.5 text-sm font-semibold" style={{ color: "#6B7280" }}>
            Agora não
          </button>
        </div>
      </div>
    </div>
  );
}
