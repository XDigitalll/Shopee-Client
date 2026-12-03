/**
 * "Add to cart" chosen while logged out. It is kept in sessionStorage (same tab, survives the trip to /login,
 * Google sign-in and account creation) and PendingCartResolver adds it as soon as a session exists.
 */
import { safeRedirect } from "@/lib/safe-redirect";

const KEY = "shopeemz_pending_cart_add";
const MAX_AGE_MS = 30 * 60 * 1000;

export type PendingCartAdd = {
  productId: number;
  quantity: number;
  variantId?: number | string;
  productName?: string;
  /** Page to come back to after login (the product page). */
  returnTo: string;
  createdAt: number;
};

export const LOGIN_REASON_ADD_TO_CART = "add-to-cart";

export function savePendingCartAdd(item: Omit<PendingCartAdd, "createdAt" | "returnTo"> & { returnTo?: string }) {
  if (typeof window === "undefined") return;
  const value: PendingCartAdd = {
    ...item,
    quantity: Math.max(1, Math.floor(item.quantity || 1)),
    returnTo: safeRedirect(item.returnTo, `/store/${item.productId}`),
    createdAt: Date.now(),
  };
  try { window.sessionStorage.setItem(KEY, JSON.stringify(value)); } catch { /* storage blocked: login still works, no auto-add */ }
}

export function clearPendingCartAdd() {
  if (typeof window === "undefined") return;
  try { window.sessionStorage.removeItem(KEY); } catch { /* ignore */ }
}

export function readPendingCartAdd(): PendingCartAdd | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingCartAdd>;
    const fresh = typeof parsed.createdAt === "number" && Date.now() - parsed.createdAt < MAX_AGE_MS;
    if (!fresh || typeof parsed.productId !== "number" || !Number.isFinite(parsed.productId)) {
      clearPendingCartAdd();
      return null;
    }
    return parsed as PendingCartAdd;
  } catch {
    clearPendingCartAdd();
    return null;
  }
}

/** Reads and removes it in one step, so the product is never added twice (two tabs, re-renders). */
export function takePendingCartAdd(): PendingCartAdd | null {
  const item = readPendingCartAdd();
  if (item) clearPendingCartAdd();
  return item;
}
