"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { apiFetch, emitClientDataChanged } from "@/lib/api-client";
import { readPendingCartAdd, takePendingCartAdd } from "@/lib/pending-cart";

/** While on these pages the customer is still logging in / finishing the account: wait. */
const WAIT_PREFIXES = ["/login", "/register", "/forgot-password", "/reset-password", "/onboarding", "/complete-account"];

type Notice = { type: "success" | "error"; msg: string } | null;

/**
 * Adds the product the customer picked before logging in ("Carrinho" while logged out), once there is a session
 * and they are back on the site, then shows a short confirmation. Mounted once in the root layout.
 */
export function PendingCartResolver() {
  const { token, isReady } = useAuth();
  const pathname = usePathname() || "/";
  const [notice, setNotice] = useState<Notice>(null);
  const runningRef = useRef(false);

  useEffect(() => {
    if (!isReady || !token || runningRef.current) return;
    if (WAIT_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) return;
    if (!readPendingCartAdd()) return;
    const item = takePendingCartAdd();
    if (!item) return;

    runningRef.current = true;
    void apiFetch("cart/add", {
      method: "POST",
      token,
      body: JSON.stringify({ productId: item.productId, quantity: item.quantity, variantId: item.variantId ?? undefined }),
    })
      .then(() => {
        emitClientDataChanged(); // refreshes the cart badge
        setNotice({ type: "success", msg: item.productName ? `“${item.productName}” foi adicionado ao carrinho.` : "Produto adicionado ao carrinho." });
      })
      .catch((err) => {
        setNotice({ type: "error", msg: err instanceof Error && err.message ? `Não foi possível adicionar ao carrinho: ${err.message}` : "Não foi possível adicionar o produto ao carrinho. Tenta novamente." });
      })
      .finally(() => { runningRef.current = false; });
  }, [isReady, token, pathname]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), notice.type === "success" ? 6000 : 9000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  if (!notice) return null;
  const ok = notice.type === "success";
  return (
    <div
      role="status"
      data-pending-cart-notice={notice.type}
      className="fixed inset-x-3 top-[calc(env(safe-area-inset-top,0px)+76px)] z-[130] mx-auto flex max-w-md items-center gap-3 rounded-2xl border bg-white px-4 py-3 text-sm font-semibold shadow-xl"
      style={{ borderColor: ok ? "#BBF7D0" : "#FECACA", color: ok ? "#166534" : "#B42318" }}
    >
      <span className="min-w-0 flex-1">{notice.msg}</span>
      {ok ? <Link href="/cart" onClick={() => setNotice(null)} className="shrink-0 rounded-xl px-3 py-1.5 text-xs font-black text-white" style={{ background: "#E8431A" }}>Ver carrinho</Link> : null}
      <button type="button" aria-label="Fechar" onClick={() => setNotice(null)} className="shrink-0 text-lg leading-none" style={{ color: "#9CA3AF" }}>×</button>
    </div>
  );
}
