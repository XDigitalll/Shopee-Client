import { formatMoney } from "@/lib/format";
import { weightQuoteNotice, type WeightQuoteInfo } from "@/lib/quote-weight";

/** Aviso antes de aceitar a cotação de uma encomenda por peso (nada nas outras encomendas). */
export function WeightQuoteNotice({ quote }: { quote: WeightQuoteInfo | null | undefined }) {
  const notice = weightQuoteNotice(quote);
  if (!notice) return null;
  return (
    <div role="note" className="rounded-2xl border px-4 py-3 text-sm leading-6" style={{ background: "#FFF8E6", borderColor: "#F1D7A8", color: "#7A5712" }}>
      <p className="font-black">{notice.title}</p>
      {notice.tiers.length > 0 ? (
        <div>
          <p>Tarifa actual, conforme o peso de cada pacote:</p>
          <ul>
            {notice.tiers.map((tier) => (
              <li key={tier.label} className="flex max-w-80 justify-between gap-4">
                <span>{tier.label}</span>
                <strong>{formatMoney(tier.rate)} por kg</strong>
              </li>
            ))}
          </ul>
        </div>
      ) : notice.rate !== null ? (
        <p>
          Tarifa actual: <strong>{formatMoney(notice.rate)} por kg</strong>
        </p>
      ) : null}
      <p>{notice.text}</p>
    </div>
  );
}
