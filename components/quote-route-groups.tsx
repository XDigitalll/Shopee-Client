"use client";

// Cotacao com varias rotas: um cartao por rota com os seus produtos, custos e prazo. So apresentacao.

import { getStoreLabel } from "@/components/store-logo-picker";
import { formatMoney } from "@/lib/format";
import { quoteShippingLabel } from "@/lib/quote-weight";
import {
  arrivalLabel,
  groupCostRows,
  productsOfGroup,
  rateLabel,
  routeTitle,
  toNumber,
  type QuoteRouteGroup,
  type RouteGroupProduct,
} from "@/lib/quote-route-groups";

const RED = "#E8431A";
const TEXT = "#1A1410";
const MUTED = "#6B7280";

export function QuoteRouteGroups({
  groups,
  products,
  weightBilled = false,
}: {
  groups: QuoteRouteGroup[];
  products: RouteGroupProduct[];
  /** Encomenda cobrada por peso: o envio chama-se «Entrega da loja oficial». */
  weightBilled?: boolean;
}) {
  if (!groups.length) return null;
  return (
    <section className="grid min-w-0 grid-cols-1 gap-3" aria-label="Produtos por origem">
      <p className="text-sm leading-6" style={{ color: MUTED }}>
        Os teus produtos vêm de {groups.length} origens diferentes. Cada origem tem {weightBilled ? "a sua entrega da loja oficial" : "o seu transporte"}, taxas e prazo; pagas tudo de uma vez, em meticais.
      </p>
      {groups.map((group, index) => {
        const items = productsOfGroup(products, group.groupNo);
        const rate = rateLabel(group);
        return (
          <article key={group.groupNo} className="min-w-0 overflow-hidden rounded-[22px] border bg-white" style={{ borderColor: "#F2D4CC" }}>
            <header className="flex flex-wrap items-start justify-between gap-2 px-4 pb-2 pt-4" style={{ background: "#FFF8F5" }}>
              <div className="min-w-0">
                <p className="text-[11px] font-black uppercase tracking-[0.16em]" style={{ color: RED }}>Origem {index + 1}</p>
                <h3 className="mt-0.5 break-words text-base font-black" style={{ color: TEXT }}>{routeTitle(group)}</h3>
                {rate ? <p className="mt-0.5 text-xs" style={{ color: MUTED }}>Preços em {group.currency} · {rate}</p> : null}
              </div>
              <span className="whitespace-nowrap rounded-full px-3 py-1 text-xs font-black" style={{ background: "#ECFDF5", color: "#166534" }}>
                {arrivalLabel(group.estimatedDays)}
              </span>
            </header>

            <ol className="grid grid-cols-1 gap-2 px-3 pt-3">
              {items.map((item) => (
                <li key={item.key} className="flex min-w-0 gap-3 rounded-2xl border p-2.5" style={{ borderColor: "#F9EBE6" }}>
                  {item.photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.photo} alt="" className="h-12 w-12 shrink-0 rounded-xl border object-cover" style={{ borderColor: "#F2D4CC" }} />
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 break-words text-sm font-bold" style={{ color: TEXT }}>{item.title}</p>
                    <p className="mt-0.5 text-xs" style={{ color: MUTED }}>
                      {[item.store ? getStoreLabel(item.store) || item.store : null, item.quantity === 1 ? "1 unidade" : `${item.quantity} unidades`, item.unitOrigin]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    {item.link ? (
                      <a href={item.link} target="_blank" rel="noopener noreferrer" className="mt-0.5 inline-block text-xs font-bold" style={{ color: RED }}>Ver na loja</a>
                    ) : null}
                  </div>
                  <strong className="shrink-0 whitespace-nowrap text-sm" style={{ color: TEXT }}>{formatMoney(item.amountMzn ?? undefined)}</strong>
                </li>
              ))}
            </ol>

            <dl className="mx-3 mb-3 mt-2 space-y-1 border-t pt-2 text-sm" style={{ borderColor: "#F9EBE6" }}>
              {groupCostRows(group, quoteShippingLabel({ weightBilled }, "Transporte")).map((row) => (
                <div key={row.label} className="flex items-baseline justify-between gap-3">
                  <dt style={{ color: MUTED }}>{row.label}</dt>
                  <dd className="whitespace-nowrap font-bold" style={{ color: TEXT }}>{formatMoney(row.amount)}</dd>
                </div>
              ))}
              <div className="flex items-baseline justify-between gap-3 pt-1">
                <dt className="font-black" style={{ color: TEXT }}>Total desta origem</dt>
                <dd className="whitespace-nowrap font-black" style={{ color: RED }}>{formatMoney(toNumber(group.totalMzn) ?? undefined)}</dd>
              </div>
            </dl>
          </article>
        );
      })}
    </section>
  );
}
