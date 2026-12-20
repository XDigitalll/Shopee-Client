"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { apiFetch, CLIENT_DATA_CHANGED_EVENT } from "@/lib/api-client";
import { useAuth } from "@/components/auth-provider";

export type OrderAttentionItem = {
  orderId: number;
  orderCode?: string | null;
  unreadCount: number;
  requiresAction: boolean;
  attentionLabel?: string | null;
  actionUrl?: string | null;
  severity?: string | null;
};

export type OrdersAttentionSummary = {
  attentionCount: number;
  orders: OrderAttentionItem[];
};

const EMPTY_SUMMARY: OrdersAttentionSummary = { attentionCount: 0, orders: [] };

export function useOrdersAttention() {
  const { token } = useAuth();
  const pathname = usePathname();
  const isPaymentPage = /^\/orders\/[^/]+\/payment$/.test(pathname ?? "");
  const [summary, setSummary] = useState<OrdersAttentionSummary>(EMPTY_SUMMARY);

  const refresh = useCallback(async () => {
    if (!token) {
      setSummary(EMPTY_SUMMARY);
      return;
    }
    const data = await apiFetch<OrdersAttentionSummary>("customer/orders/attention-summary", { token });
    setSummary(data ?? EMPTY_SUMMARY);
  }, [token]);

  useEffect(() => {
    void refresh().catch(() => setSummary(EMPTY_SUMMARY));
  }, [refresh]);

  useEffect(() => {
    if (!token || isPaymentPage) return;
    // Um pedido de cada vez e só com a página à vista: com o servidor lento, os pedidos acumulavam-se.
    let inFlight = false;
    let changedMeanwhile = false;
    const run = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        await refresh().catch(() => null);
      } finally {
        inFlight = false;
        if (changedMeanwhile) {
          changedMeanwhile = false;
          void run();
        }
      }
    };
    const onDataChanged = () => {
      if (inFlight) changedMeanwhile = true;
      else void run();
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") void run();
    };
    const intervalId = window.setInterval(onVisibility, 10_000);
    window.addEventListener("focus", run);
    window.addEventListener(CLIENT_DATA_CHANGED_EVENT, onDataChanged);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      changedMeanwhile = false;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", run);
      window.removeEventListener(CLIENT_DATA_CHANGED_EVENT, onDataChanged);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [refresh, token, isPaymentPage]);

  return { summary, attentionCount: summary.attentionCount, refresh };
}
