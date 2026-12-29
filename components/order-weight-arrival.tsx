"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { apiFetch } from "@/lib/api-client";
import { formatMoney } from "@/lib/format";
import { arrivalCard, formatKg, weightBase, type ArrivalCard, type WeightView } from "@/lib/order-weight";

/** Cartão aberto de uma encomenda por peso que está na sede: o texto segue o ponto real da pesagem e do pagamento. */
export function OrderWeightArrival({ orderId }: { orderId: number }) {
  const [view, setView] = useState<WeightView | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    apiFetch<WeightView>(weightBase(orderId))
      .then((result) => { if (active) setView(result); })
      .catch(() => { /* sem a vista do peso fica o texto neutro, com ligação ao extrato */ })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [orderId]);

  const card: ArrivalCard | null = loading ? { title: "A tua encomenda chegou à nossa sede", text: "A ver em que ponto está…", action: null } : arrivalCard(view);
  if (!card) return null;

  return (
    <div className="mt-5 rounded-[24px] border px-4 py-4" style={{ background: "#F5F3FF", borderColor: "#DDD6FE" }} aria-busy={loading}>
      <h3 className="text-base font-black" style={{ color: "#5B21B6", fontFamily: "'Sora', sans-serif" }}>{card.title}</h3>
      {card.weightKg != null || card.amountMzn != null ? (
        <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2" data-weight-values>
          {card.weightKg != null ? <div><dt className="text-xs font-semibold" style={{ color: "#6B7280" }}>Peso</dt><dd className="text-xl font-black" style={{ color: "#1A1410" }}>{formatKg(card.weightKg)}</dd></div> : null}
          {card.amountMzn != null ? <div><dt className="text-xs font-semibold" style={{ color: "#6B7280" }}>A pagar pelo peso</dt><dd className="text-xl font-black" style={{ color: "#E8431A" }}>{formatMoney(card.amountMzn)}</dd></div> : null}
        </dl>
      ) : null}
      <p className="mt-2 text-sm" style={{ color: "#5B21B6" }}>{card.text}</p>
      {card.action ? (
        <Link href={`/orders/${orderId}/billing#peso`} className="mt-4 inline-flex w-full justify-center rounded-2xl px-4 py-2.5 text-sm font-black text-white sm:w-auto" style={{ background: "#E8431A" }}>
          {card.action}
        </Link>
      ) : null}
    </div>
  );
}
