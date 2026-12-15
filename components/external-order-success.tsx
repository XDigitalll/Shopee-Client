"use client";

// Pecas do ecra "pedido enviado com sucesso" (encomenda por link).
// So apresentacao: o pedido ja foi criado; nada aqui fala com o backend.

import { useEffect, useState } from "react";

import { LinkIcon, PhotoThumb, shortPath, type OrderItem } from "@/components/external-order-items-builder";
import { getStoreLabel } from "@/components/store-logo-picker";
import { linkDomain, productsLabel, unitsLabel } from "@/lib/external-order-items";

const RED = "#E8431A";
const TEXT = "#1A1410";
const MUTED = "#6B7280";
const BORDER = "#F2D4CC";
const SOFT = "#FFF0EC";
const GREEN = "#15803D";

/** Visto verde animado do topo do ecra. */
export function SuccessCheck() {
  return (
    <span
      className="order-done-pop inline-flex h-14 w-14 items-center justify-center rounded-full"
      style={{ background: "#DCFCE7", color: GREEN, boxShadow: "0 0 0 8px #F0FDF4" }}
      aria-hidden="true"
    >
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    </span>
  );
}

type CopyState = "idle" | "copied" | "failed";

/** Texto que o cliente partilha/guarda: referencia e onde acompanhar. */
export function orderShareText(reference: string, origin: string) {
  return `O meu pedido ShopeeMz: ${reference}\nAcompanhar: ${origin}/track/${encodeURIComponent(reference)}`;
}

/**
 * Referencia do pedido em destaque, com "Copiar" (mostra "Copiado" 2 s) e, quando o telemovel
 * permite, "Partilhar" (WhatsApp, SMS, notas...) para o cliente a guardar onde quiser.
 */
export function OrderReferenceCard({ reference }: { reference: string }) {
  const [copy, setCopy] = useState<CopyState>("idle");
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    // So no browser: evita diferencas entre o HTML do servidor e o do cliente.
    const frame = window.requestAnimationFrame(() => setCanShare(typeof navigator.share === "function"));
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (copy === "idle") return;
    const timer = window.setTimeout(() => setCopy("idle"), 2200);
    return () => window.clearTimeout(timer);
  }, [copy]);

  async function copyReference() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(reference);
      setCopy("copied");
    } catch {
      setCopy("failed");
    }
  }

  async function shareReference() {
    try {
      await navigator.share({ title: "Pedido ShopeeMz", text: orderShareText(reference, window.location.origin) });
    } catch {
      // Cancelado pelo cliente: nada a fazer.
    }
  }

  return (
    <div className="rounded-2xl border px-4 py-3.5" style={{ borderColor: BORDER, background: SOFT }}>
      <p className="text-[11px] font-black uppercase tracking-[0.18em]" style={{ color: RED }}>Referência do pedido</p>
      <p className="mt-1 break-all font-[family-name:var(--font-sora)] text-xl font-black sm:text-2xl" style={{ color: TEXT }}>
        {reference}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void copyReference()}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full border bg-white px-4 text-sm font-black transition active:scale-[0.97]"
          style={{ borderColor: copy === "copied" ? "#86EFAC" : BORDER, color: copy === "copied" ? GREEN : RED }}
        >
          {copy === "copied" ? (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" /></svg>
          )}
          {copy === "copied" ? "Copiado" : "Copiar"}
        </button>
        {canShare ? (
          <button
            type="button"
            onClick={() => void shareReference()}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full border bg-white px-4 text-sm font-black transition active:scale-[0.97]"
            style={{ borderColor: BORDER, color: RED }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7" /><path d="M12 3v12" /><path d="M7 8l5-5 5 5" /></svg>
            Partilhar
          </button>
        ) : null}
      </div>
      <p className="mt-2 min-h-4 text-xs font-semibold" style={{ color: copy === "failed" ? "#B45309" : MUTED }} aria-live="polite">
        {copy === "failed" ? "Não deu para copiar: toca e segura na referência para a copiar." : copy === "copied" ? "Referência copiada." : "Guarda esta referência para acompanhar o pedido."}
      </p>
    </div>
  );
}

type Step = { title: string; text: string };

/** "O que acontece agora": o pedido esta no passo 2 (analise da equipa). */
export function NextSteps({ authenticated }: { authenticated: boolean }) {
  const steps: Step[] = [
    { title: "Pedido recebido", text: "Já temos tudo o que enviaste." },
    { title: "A equipa confirma", text: "Preço, disponibilidade e prazo de cada produto. Normalmente em até 24 horas." },
    {
      title: "Recebes a cotação",
      text: authenticated
        ? "Aparece em Meus pedidos, com o preço de cada produto. Vês tudo antes de pagar."
        : "Vês o preço de cada produto antes de pagar, entrando na tua conta.",
    },
    { title: "Aceitas e pagas", text: "Só depois do pagamento compramos e trazemos até ti." },
  ];
  return (
    <section className="rounded-2xl border p-4 sm:p-5" style={{ borderColor: BORDER, background: "#FFFDFC" }} aria-labelledby="next-steps-title">
      <h3 id="next-steps-title" className="text-xs font-black uppercase tracking-[0.18em]" style={{ color: RED }}>O que acontece agora</h3>
      <ol className="mt-4">
        {steps.map((step, index) => {
          const done = index === 0;
          const current = index === 1;
          return (
            <li key={step.title} className="relative flex gap-3 pb-4 last:pb-0" aria-current={current ? "step" : undefined}>
              {index < steps.length - 1 ? (
                <span className="absolute left-[13px] top-7 h-[calc(100%-1.5rem)] w-0.5" style={{ background: done ? "#86EFAC" : "#F1E4DF" }} aria-hidden="true" />
              ) : null}
              <span
                className={`relative z-[1] flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-black ${current ? "motion-safe:animate-pulse" : ""}`}
                style={{
                  background: done ? "#DCFCE7" : current ? RED : "#F3F4F6",
                  color: done ? GREEN : current ? "#fff" : MUTED,
                }}
              >
                {done ? (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                ) : (
                  index + 1
                )}
              </span>
              <div className="min-w-0 pt-0.5">
                <p className="text-sm font-black" style={{ color: current ? RED : TEXT }}>
                  {step.title}
                  {current ? <span className="ml-2 rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-wide" style={{ background: SOFT, color: RED }}>Agora</span> : null}
                </p>
                <p className="mt-0.5 text-sm leading-6" style={{ color: MUTED }}>{step.text}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Um produto do resumo: loja, quantidade, link curto, descricao e fotos. */
function SentProduct({ item, index }: { item: OrderItem; index: number }) {
  const description = item.description.trim();
  return (
    <li className="flex min-w-0 gap-3 rounded-xl bg-white p-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-black text-white" style={{ background: RED }}>{index + 1}</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full px-2.5 py-0.5 text-[11px] font-black" style={{ background: SOFT, color: RED }}>{getStoreLabel(item.store) || "Loja"}</span>
          <span className="rounded-full px-2.5 py-0.5 text-[11px] font-black" style={{ background: "#F3F4F6", color: TEXT }}>{unitsLabel(item.quantity)}</span>
        </div>
        {item.link ? (
          <a href={item.link} target="_blank" rel="noopener noreferrer" className="mt-1.5 flex min-w-0 items-center gap-1.5 text-sm font-bold" style={{ color: TEXT }} title={item.link}>
            <span className="shrink-0" style={{ color: RED }}><LinkIcon /></span>
            <span className="shrink-0">{linkDomain(item.link)}</span>
            <span className="truncate font-semibold" style={{ color: MUTED }}>{shortPath(item.link)}</span>
          </a>
        ) : null}
        {description ? (
          <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6" style={{ color: "#3F3F46" }}>{description}</p>
        ) : !item.link ? (
          <p className="mt-1 text-sm" style={{ color: MUTED }}>Procurar pela foto</p>
        ) : null}
        {item.photos.length ? (
          <div className="mt-2 flex flex-wrap gap-2">
            {item.photos.map((file, photoIndex) => (
              <PhotoThumb key={`${file.name}-${photoIndex}`} file={file} size={52} label={`Foto ${photoIndex + 1} do produto ${index + 1}`} />
            ))}
          </div>
        ) : null}
      </div>
    </li>
  );
}

/**
 * "O que enviaste": fechado por defeito (o essencial ja esta em cima); abre com um toque.
 * Com produtos (encomenda por link) mostra cada produto com as suas fotos.
 */
export function SentSummary({
  items,
  phone,
  fallback,
}: {
  items: OrderItem[];
  phone: string;
  fallback?: { store: string; label: string; input: string; characteristics: string; quantity: number; photoNames: string[] } | null;
}) {
  const totalUnits = items.reduce((total, item) => total + Number(item.quantity || 0), 0);
  const headline = items.length
    ? `${productsLabel(items.length)} · ${unitsLabel(totalUnits)}`
    : fallback
      ? `${getStoreLabel(fallback.store) || "Produto"} · ${unitsLabel(fallback.quantity)}`
      : "";
  return (
    <details className="group rounded-2xl border" style={{ borderColor: BORDER, background: "#FFFDFC" }}>
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block text-xs font-black uppercase tracking-[0.18em]" style={{ color: RED }}>O que enviaste</span>
          <span className="mt-0.5 block truncate text-sm font-bold" style={{ color: TEXT }}>{headline}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1 text-xs font-black" style={{ color: RED }}>
          <span className="group-open:hidden">Ver</span>
          <span className="hidden group-open:inline">Fechar</span>
          <svg className="transition-transform group-open:rotate-180" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
        </span>
      </summary>
      <div className="grid grid-cols-1 gap-2 px-3 pb-3 sm:px-4 sm:pb-4" style={{ background: "#FFF8F5" }}>
        {items.length ? (
          <ol className="grid grid-cols-1 gap-2 pt-3">
            {items.map((item, index) => <SentProduct key={item.id} item={item} index={index} />)}
          </ol>
        ) : fallback ? (
          <div className="mt-3 rounded-xl bg-white p-3 text-sm">
            <p className="text-xs font-black uppercase tracking-[0.12em]" style={{ color: MUTED }}>{fallback.label}</p>
            <p className="mt-1 break-words font-bold leading-6" style={{ color: TEXT }}>{fallback.input}</p>
            {fallback.characteristics ? <p className="mt-1 whitespace-pre-wrap leading-6" style={{ color: "#3F3F46" }}>{fallback.characteristics}</p> : null}
            {fallback.photoNames.length ? <p className="mt-1 text-xs font-semibold" style={{ color: MUTED }}>{fallback.photoNames.length === 1 ? "1 foto enviada" : `${fallback.photoNames.length} fotos enviadas`}</p> : null}
          </div>
        ) : null}
        <p className="rounded-xl bg-white px-3 py-2.5 text-sm" style={{ color: MUTED }}>
          Contacto: <span className="font-bold" style={{ color: TEXT }}>{phone}</span>
        </p>
      </div>
    </details>
  );
}
