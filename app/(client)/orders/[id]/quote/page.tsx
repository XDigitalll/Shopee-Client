"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ApiRequestError, apiFetch } from "@/lib/api-client";
import { formatDate, formatMoney } from "@/lib/format";
import { orderDisplayCode } from "@/lib/order-label";
import { orderVisibleTotal } from "@/lib/order-money";
import { quotedProductLines, quotedProductsTotal, toAmount, type BillingLine } from "@/lib/order-billing";
import { linkDomain } from "@/lib/external-order-items";
import { getStoreLabel } from "@/components/store-logo-picker";
import { WeightQuoteNotice } from "@/components/weight-quote-notice";
import { quoteShippingLabel } from "@/lib/quote-weight";
import { QuoteRouteGroups } from "@/components/quote-route-groups";
import { sortedRouteGroups, type RouteGroupProduct } from "@/lib/quote-route-groups";
import { quoteStage } from "@/lib/order-quote-stage";
import type { Order } from "@/lib/types";
import { useAuth } from "@/components/auth-provider";
import { RelatedPurchasePanel } from "@/components/orders/related-purchase-panel";
import { AuthExpiredError } from "@/lib/auth";

const RED = "#E8431A";
const GREEN = "#2E8B57";

async function fetchWithToken<T>(url: string, _token: string) {
  const response = await fetch(url, {
    cache: "no-store",
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.message || payload?.error || "Não foi possível carregar a proposta.");
  return payload as T;
}

function QuoteRow({
  label,
  value,
  muted,
  highlight,
}: {
  label: string;
  value: number | undefined;
  muted?: boolean;
  highlight?: boolean;
}) {
  return (
    <div
      className="flex items-center justify-between py-3 text-sm"
      style={
        highlight
          ? { borderTop: "1px solid #F2D4CC", marginTop: 6, paddingTop: 14 }
          : { borderBottom: muted ? "1px dashed #F2D4CC" : "1px solid #F9EBE6" }
      }
    >
      <span style={{ color: highlight ? RED : "#6B7280" }}>{label}</span>
      <strong style={{ color: highlight ? RED : "#1A1410", fontFamily: highlight ? "'Sora', sans-serif" : undefined }}>
        {formatMoney(value)}
      </strong>
    </div>
  );
}

function originMoney(value: unknown, currency?: string | null) {
  const amount = toAmount(value as number | string | null | undefined);
  if (amount === null || !currency) return null;
  return `${amount.toLocaleString("pt-MZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
}

/** Cada produto do pedido com o seu preco (so quando a equipa cotou por produto). */
function QuoteProducts({ lines, weightBilled }: { lines: BillingLine[]; weightBilled: boolean }) {
  const products = quotedProductLines(lines);
  if (!products.length) return null;
  return (
    <section className="rounded-[24px] border p-4 sm:p-5" style={{ borderColor: "#F2D4CC", background: "#FFFDFC" }} aria-labelledby="quote-products-title">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="quote-products-title" className="text-xs font-semibold uppercase tracking-wide" style={{ color: RED }}>
          {products.length === 1 ? "O teu produto" : `Os teus produtos (${products.length})`}
        </h2>
        <span className="text-xs" style={{ color: "#9CA3AF" }}>Preço de cada um</span>
      </div>
      <ol className="mt-3 grid grid-cols-1 gap-2">
        {products.map((line, index) => {
          const unit = originMoney(line.price?.unitPriceOrigin, line.price?.currency);
          const photo = line.photoUrls?.find(Boolean);
          return (
            <li key={line.id} className="min-w-0 rounded-2xl border bg-white p-3" style={{ borderColor: "#F9EBE6" }}>
              <div className="flex min-w-0 gap-3">
                {photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photo} alt={`Foto do produto ${index + 1}`} className="h-14 w-14 shrink-0 rounded-xl border object-cover" style={{ borderColor: "#F2D4CC" }} />
                ) : (
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl text-sm font-black text-white" style={{ background: RED }}>{index + 1}</span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {line.store ? (
                      <span className="rounded-full px-2.5 py-0.5 text-[11px] font-black" style={{ background: "#FFF0EC", color: RED }}>{getStoreLabel(line.store) || line.store}</span>
                    ) : null}
                    <span className="whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-black" style={{ background: "#F3F4F6", color: "#1A1410" }}>
                      {line.quantity === 1 ? "1 unidade" : `${line.quantity} unidades`}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 break-words text-sm font-bold" style={{ color: "#1A1410" }}>
                    {line.description?.trim() || (line.link ? linkDomain(line.link) : `Produto ${line.lineNo}`)}
                  </p>
                  {line.link ? (
                    <a href={line.link} target="_blank" rel="noopener noreferrer" className="mt-0.5 inline-block text-xs font-bold underline-offset-2 hover:underline" style={{ color: RED }}>
                      Ver na loja{line.description?.trim() ? ` · ${linkDomain(line.link)}` : ""}
                    </a>
                  ) : null}
                </div>
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-3 border-t pt-2" style={{ borderColor: "#F9EBE6" }}>
                <span className="text-xs" style={{ color: "#9CA3AF" }}>
                  {unit ? (line.quantity > 1 ? `${unit} por unidade` : `Na loja: ${unit}`) : "Preço do produto"}
                </span>
                <strong className="whitespace-nowrap" style={{ color: "#1A1410", fontFamily: "'Sora', sans-serif" }}>{formatMoney(toAmount(line.price?.productAmountMzn) ?? undefined)}</strong>
              </div>
            </li>
          );
        })}
      </ol>
      {products.length > 1 ? (
        <div className="mt-3 flex items-center justify-between rounded-2xl px-4 py-3 text-sm" style={{ background: "#FFF8F5" }}>
          <span style={{ color: "#6B7280" }}>Total dos produtos</span>
          <strong style={{ color: "#1A1410" }}>{formatMoney(quotedProductsTotal(lines))}</strong>
        </div>
      ) : null}
      <p className="mt-2 text-xs" style={{ color: "#9CA3AF" }}>
        {weightBilled ? "Entrega da loja oficial e alfândega são calculadas uma vez para o pedido todo, no detalhe abaixo." : "Transporte, alfândega e serviço são calculados uma vez para o pedido todo, no detalhe abaixo."}
      </p>
    </section>
  );
}

/** Produtos com preco, prontos para mostrar dentro da sua origem (cotacao com varias rotas). */
function routeGroupProducts(lines: BillingLine[]): RouteGroupProduct[] {
  return quotedProductLines(lines).map((line) => ({
    key: line.id,
    groupNo: line.price?.routeGroupNo,
    title: line.description?.trim() || (line.link ? linkDomain(line.link) : `Produto ${line.lineNo}`),
    store: line.store,
    quantity: line.quantity,
    amountMzn: toAmount(line.price?.productAmountMzn),
    unitOrigin: originMoney(line.price?.unitPriceOrigin, line.price?.currency) ? `${originMoney(line.price?.unitPriceOrigin, line.price?.currency)}${line.quantity > 1 ? " / un." : ""}` : null,
    link: line.link,
    photo: line.photoUrls?.find(Boolean) ?? null,
  }));
}

function customsLabel(quote: Order["quote"] | null | undefined) {
  if (quote?.customsType === "FIXED") {
    return "Alfandega fixa";
  }
  const value = quote?.customsValue ?? quote?.customsPercent;
  return value != null ? `Alfandega (${value}%)` : "Alfandega";
}

export default function OrderQuotePage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const auth = useAuth();
  const { token, isAuthenticated, user } = auth;
  const orderId = Number(params.id);
  const [order, setOrder] = useState<Order | null>(null);
  const [allOrders, setAllOrders] = useState<Order[]>([]);
  const [productLines, setProductLines] = useState<BillingLine[]>([]);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; msg: string } | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  // UI only: which button started the running action, so the progress label shows on that button.
  const [busyAction, setBusyAction] = useState<"approve" | "cancel" | null>(null);

  useEffect(() => {
    const loadOrder = async () => {
      if (!token || !orderId) return;
      try {
        const orders = await fetchWithToken<Order[]>("/api/orders/my-orders", token);
        setAllOrders(orders);
        const currentOrder = orders.find((item) => item.id === orderId) || null;
        setOrder(currentOrder);
      } catch (error) {
        setFeedback({ type: "error", msg: error instanceof Error ? error.message : "Não foi possível carregar a proposta." });
      }
    };

    void loadOrder();
  }, [orderId, token]);

  useEffect(() => {
    if (!token || !orderId) return;
    let cancelled = false;
    // Produtos e preco de cada um. Se falhar, a proposta continua a aparecer com o total (como antes).
    apiFetch<BillingLine[]>(`orders/${orderId}/lines`, { token })
      .then((lines) => {
        if (!cancelled) setProductLines(Array.isArray(lines) ? lines : []);
      })
      .catch(() => {
        if (!cancelled) setProductLines([]);
      });
    return () => {
      cancelled = true;
    };
  }, [orderId, token]);

  const relatedOrders = useMemo(
    () => (order?.purchaseGroupKey ? allOrders.filter((item) => item.purchaseGroupKey === order.purchaseGroupKey) : []),
    [allOrders, order],
  );

  const inputClass = "w-full rounded-2xl border px-4 py-3 text-sm outline-none";
  const orderStatus = order?.status ?? "";
  const isPayOnDelivery = Boolean(order?.payOnDelivery) && order?.deliveryMethod === "DELIVERY";
  const paymentBlocked = ["CANCELLED", "DELIVERED", "REFUNDED", "PAYMENT_CANCELLED", "ORDER_CANCELLED_BY_CUSTOMER"].includes(orderStatus);
  const showPaymentSection = !paymentBlocked && ["PENDING_PAYMENT", "PAYMENT_REJECTED"].includes(orderStatus)
    || (orderStatus === "PAID" && !isPayOnDelivery);
  const q = order?.quote;
  // Aceitar/Recusar só fazem sentido enquanto a proposta aguarda decisão (o backend só aprova em QUOTED).
  const stage = quoteStage(orderStatus, Boolean(q));
  const canDecide = stage === "decision";
  const nextStepText =
    stage === "closed"
      ? "Este pedido foi cancelado, por isso a proposta já não está disponível. Se precisares de ajuda, fala connosco."
      : stage === "accepted"
        ? showPaymentSection && orderStatus !== "PAID"
          ? "Já aceitaste esta proposta. Falta concluir o pagamento para seguirmos com a compra internacional."
          : "Já aceitaste esta proposta e o pedido está a avançar. Acompanha cada passo em Os meus pedidos."
        : stage === "waiting"
          ? "A equipa ainda está a preparar a proposta. Avisamos-te quando estiver pronta."
          : isPayOnDelivery
            ? "Aceita a proposta para reservarmos a compra. O pagamento será feito na entrega ao domicílio."
            : "Aceita a proposta, paga por M-Pesa, e-Mola ou transferência bancária e envia o comprovativo. Depois da confirmação seguimos com a compra internacional em teu nome.";
  const finalAmount = orderVisibleTotal(order);
  // Produtos de paises diferentes: um grupo por origem, cada um com o seu transporte, taxas e prazo.
  const routeGroups = sortedRouteGroups(q?.routeGroups);
  const multiRoute = routeGroups.length > 0;
  const routeName = q?.routeName || "Africa do Sul -> Maputo";
  const productOriginLabel = q?.productAmountOrigin != null && q?.currency
    ? `${Number(q.productAmountOrigin).toLocaleString("pt-MZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${q.currency}`
    : null;
  const shippingOriginLabel = q?.shippingAmountOrigin != null && q?.currency
    ? `${Number(q.shippingAmountOrigin).toLocaleString("pt-MZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${q.currency}`
    : null;
  const needsAccountVerification =
    feedback?.type === "error" &&
    /verifi|telefone|whatsapp|email|conta estiver pendente|codigo/i.test(feedback.msg);
  const sessionExpired =
    feedback?.type === "error" &&
    /sessao expirou|entra novamente|inicia sessao/i.test(feedback.msg);

  function requireActiveSession() {
    if (isAuthenticated && user && token) {
      return true;
    }

    setFeedback({
      type: "error",
      msg: "A tua sessão expirou. Entra novamente para aceitar a proposta.",
    });
    return false;
  }

  const handleAction = async (action: "approve" | "cancel") => {
    if (!order) return;
    if (!requireActiveSession()) return;

    setIsBusy(true);
    setBusyAction(action);
    setFeedback(null);
    try {
      const updatedOrder = await apiFetch<Order>(`orders/${order.id}/${action}`, { method: "PUT", token });

      if (action === "approve") {
        setOrder(updatedOrder);
        setFeedback({
          type: "success",
          msg:
            Boolean(updatedOrder.payOnDelivery) && updatedOrder.deliveryMethod === "DELIVERY"
              ? "Proposta aceite. Vamos seguir com entrega e cobranca no momento da receção."
              : "Proposta aceite. Clica em Pagar agora para veres os dados de pagamento e enviares o comprovativo.",
        });
        if (Boolean(updatedOrder.payOnDelivery) && updatedOrder.deliveryMethod === "DELIVERY") {
          router.push("/orders");
        }
      } else {
        router.push("/orders");
      }
    } catch (error) {
      const message =
        error instanceof AuthExpiredError
          ? "A tua sessão expirou. Entra novamente para aceitar a proposta."
          : error instanceof ApiRequestError && error.code === "VERIFICATION_REQUIRED"
            ? error.message || "Antes de aceitar a proposta, verifica o teu telefone pelo WhatsApp."
          : error instanceof Error
            ? error.message
            : "Não foi possível atualizar o pedido.";
      setFeedback({ type: "error", msg: message });
    } finally {
      setIsBusy(false);
      setBusyAction(null);
    }
  };


  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <Link href="/orders" className="inline-flex rounded-full border px-4 py-2 text-sm font-bold" style={{ borderColor: "#F2D4CC", color: RED }}>
        Voltar aos pedidos
      </Link>

      <RelatedPurchasePanel currentOrder={order} relatedOrders={relatedOrders} />

      <section className="rounded-[28px] border bg-white p-6 shadow-sm" style={{ borderColor: "#F2D4CC" }}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-sm font-semibold" style={{ color: RED }}>Proposta da compra internacional</p>
            <h1 className="mt-1 text-3xl font-black" style={{ color: "#1A1410", fontFamily: "'Sora', sans-serif" }}>
              Pedido {orderDisplayCode(order ?? { id: orderId })}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-7" style={{ color: "#6B7280" }}>
              Aqui esta o preco final da tua compra, ja organizado para ficares com uma visao clara do que esta incluido e do proximo passo.
            </p>
          </div>

          <div className="rounded-[24px] border px-5 py-4" style={{ borderColor: "#F2D4CC", background: "#FFF8F5" }}>
            <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: "#9CA3AF" }}>Valor final</p>
            <p className="mt-2 text-3xl font-black" style={{ color: RED, fontFamily: "'Sora', sans-serif" }}>
              {formatMoney(finalAmount)}
            </p>
            <p className="mt-2 text-xs" style={{ color: "#6B7280" }}>
              {q?.quotedAt ? `Proposta preparada em ${formatDate(q.quotedAt)}` : "Aguardando atualização da proposta"}
            </p>
          </div>
        </div>

        {q ? (
          <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-[1.15fr_0.85fr]">
            <div className="grid min-w-0 grid-cols-1 gap-5">
            {multiRoute ? (
              <QuoteRouteGroups groups={routeGroups} products={routeGroupProducts(productLines)} weightBilled={Boolean(q.weightBilled)} />
            ) : (
              <QuoteProducts lines={productLines} weightBilled={Boolean(q.weightBilled)} />
            )}
            <div className="min-w-0 rounded-[24px] p-5" style={{ background: "#FFF8F5" }}>
              <div className="mb-4 flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: "#9CA3AF" }}>
                  Detalhe da proposta
                </span>
                <span className="rounded-full px-3 py-1 text-xs font-bold" style={{ background: q.active ? "#DCFCE7" : "#F3F4F6", color: q.active ? GREEN : "#6B7280" }}>
                  {q.active ? "Versão ativa" : "Versão anterior"}
                </span>
              </div>

              {!multiRoute && (q.currency || q.exchangeRate) ? (
                <div className="mb-3 flex flex-wrap gap-3 rounded-2xl px-4 py-3 text-xs font-semibold" style={{ background: "#FFF4EF", color: "#6B7280" }}>
                  {q.currency ? <span>Moeda: <strong style={{ color: "#1A1410" }}>{q.currency}</strong></span> : null}
                  {q.exchangeRate ? <span>Câmbio: <strong style={{ color: "#1A1410" }}>1 {q.currency || "ZAR"} = {Number(q.exchangeRate).toFixed(2)} MZN</strong></span> : null}
                </div>
              ) : null}

              <div className="space-y-1">
                <QuoteRow
                  label={
                    multiRoute
                      ? "Produtos (todas as origens)"
                      : quotedProductLines(productLines).length > 1
                      ? "Produtos (total)"
                      : productOriginLabel ? `Produto (${productOriginLabel})` : "Produto"
                  }
                  value={q.productAmountMzn}
                />
                <QuoteRow label={multiRoute ? `${quoteShippingLabel(q, "Transporte")} (todas as origens)` : `${quoteShippingLabel(q, `Transporte ${routeName}`)}${shippingOriginLabel ? ` (${shippingOriginLabel})` : ""}`} value={q.shippingAmountMzn} />
                <QuoteRow label="Subtotal base" value={q.subtotalMzn} muted />
                {(q.riskReserveAmountMzn ?? 0) > 0 ? <QuoteRow label="Reserva de risco" value={q.riskReserveAmountMzn} /> : null}
                {(q.customsAmountMzn ?? q.operationalCostAmountMzn ?? 0) > 0 ? <QuoteRow label={multiRoute ? "Alfandega (todas as origens)" : customsLabel(q)} value={q.customsAmountMzn ?? q.operationalCostAmountMzn} /> : null}
                {q.weightBilled ? null : <QuoteRow label={multiRoute ? "Serviço ShopeeMz (todas as origens)" : `Serviço ShopeeMz${q.sitePercent != null ? ` (${q.sitePercent}%)` : ""}`} value={q.siteFeeAmountMzn} />}
                {(q.localDeliveryAmountMzn ?? 0) > 0 ? <QuoteRow label="Entrega local" value={q.localDeliveryAmountMzn} /> : null}
                <QuoteRow label="Total final" value={q.finalAmountWithDeliveryMzn || q.finalAmountMzn} highlight />
              </div>
              <p className="mt-4 text-xs font-semibold" style={{ color: "#9CA3AF" }}>
                {multiRoute
                  ? "Cada origem usa o câmbio guardado no momento em que a cotação foi criada. O prazo de cada uma está no seu cartão."
                  : <>Esta cotacao usa a taxa activa guardada no momento em que foi criada{q.estimatedDays ? `. Prazo estimado: ${q.estimatedDays}.` : "."}</>}
              </p>
            </div>
            </div>

            <div className="space-y-4">
              <div className="rounded-[24px] border p-5" style={{ borderColor: "#F2D4CC", background: "#FFFDFC" }}>
                <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: RED }}>O que está incluído</p>
                <ul className="mt-4 space-y-3 text-sm" style={{ color: "#6B7280" }}>
                  <li>Preço do produto na loja de origem</li>
                  <li>Custos de compra e logística internacional</li>
                  <li>Custos operacionais e de suporte local</li>
                  <li>{(q.localDeliveryAmountMzn ?? 0) > 0 ? "Entrega local até o teu endereço" : "Preparação para recolha ou entrega local"}</li>
                </ul>
              </div>

              <div className="rounded-[24px] border p-5" style={{ borderColor: "#F2D4CC", background: "#FFFDFC" }}>
                <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: RED }}>Próximo passo</p>
                <p className="mt-3 text-sm leading-7" style={{ color: "#6B7280" }}>
                  {nextStepText}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <p className="mt-4 text-sm" style={{ color: "#6B7280" }}>
            Ainda nao existe uma proposta pronta para este pedido.
          </p>
        )}

        {feedback ? (
          <div className="mt-4 rounded-2xl border px-4 py-3 text-sm" style={feedback.type === "success" ? { background: "#F0FFF4", borderColor: "#BBF7D0", color: "#166534" } : { background: "#FFF5F5", borderColor: "#FECACA", color: "#B42318" }}>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <span>{feedback.msg}</span>
              {needsAccountVerification ? (
                <Link
                  href="/profile"
                  className="inline-flex shrink-0 justify-center rounded-xl px-4 py-2 text-sm font-black text-white"
                  style={{ background: RED }}
                >
                  Verificar agora
                </Link>
              ) : sessionExpired ? (
                <Link
                  href={`/login?expired=true&redirect=${encodeURIComponent(`/orders/${orderId}/quote`)}`}
                  className="inline-flex shrink-0 justify-center rounded-xl px-4 py-2 text-sm font-black text-white"
                  style={{ background: RED }}
                >
                  Entrar novamente
                </Link>
              ) : null}
            </div>
          </div>
        ) : null}

        {order && !canDecide && !showPaymentSection && (stage === "accepted" || stage === "closed") ? (
          <div
            role="status"
            className="mt-6 flex flex-col gap-3 rounded-2xl border px-4 py-4 text-sm sm:flex-row sm:items-center sm:justify-between"
            style={
              stage === "accepted"
                ? { background: "#F0FDF4", borderColor: "#86EFAC", color: "#166534" }
                : { background: "#F9FAFB", borderColor: "#E5E7EB", color: "#4B5563" }
            }
          >
            <span>
              {stage === "accepted"
                ? orderStatus === "PAYMENT_SUBMITTED" || orderStatus === "PAYMENT_UNDER_REVIEW"
                  ? "Proposta aceite e comprovativo recebido. A equipa financeira está a confirmar o pagamento."
                  : "Esta proposta já foi aceite. O pedido está a avançar e já não precisas de fazer nada aqui."
                : "Este pedido foi cancelado. A proposta já não pode ser aceite nem recusada."}
            </span>
            <Link
              href="/orders"
              className="inline-flex shrink-0 justify-center rounded-xl border px-4 py-2 text-sm font-bold"
              style={{ borderColor: "currentColor" }}
            >
              Ver estado do pedido
            </Link>
          </div>
        ) : null}

        {canDecide && !showPaymentSection && q?.weightBilled ? (
          <div className="mt-6">
            <WeightQuoteNotice quote={q} />
          </div>
        ) : null}
        {canDecide && !showPaymentSection ? (
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void handleAction("approve")}
              disabled={isBusy || !q}
              aria-busy={busyAction === "approve"}
              className="inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-black text-white"
              style={{ background: isBusy || !q ? "#FDB8A7" : RED }}
            >
              {busyAction === "approve" ? <span aria-hidden="true" className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" /> : null}
              {busyAction === "approve" ? "A processar..." : isPayOnDelivery ? "Aceitar proposta" : "Aceitar e seguir para pagamento"}
            </button>
            <button
              type="button"
              onClick={() => void handleAction("cancel")}
              disabled={isBusy}
              aria-busy={busyAction === "cancel"}
              className="inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-bold"
              style={{ background: "#FCEBEB", color: "#B42318" }}
            >
              {busyAction === "cancel" ? <span aria-hidden="true" className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#B42318] border-t-transparent" /> : null}
              {busyAction === "cancel" ? "A recusar..." : "Recusar proposta"}
            </button>
          </div>
        ) : null}
        {showPaymentSection ? (
          <section className="mt-6 rounded-[24px] border p-5" style={{ borderColor: "#F2D4CC", background: "#FFFDFC" }}>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-sm font-semibold" style={{ color: RED }}>Pagamento</p>
                <h2 className="mt-1 text-2xl font-black" style={{ color: "#1A1410", fontFamily: "'Sora', sans-serif" }}>
                  {orderStatus === "PAID" ? "Pagamento confirmado" : "Efetuar pagamento"}
                </h2>
                {orderStatus !== "PAID" ? (
                  <p className="mt-2 text-sm" style={{ color: "#6B7280" }}>
                    Paga por M-Pesa, e-Mola ou transferência bancária e envia o comprovativo. A equipa financeira confirma o pagamento.
                  </p>
                ) : null}
              </div>
              <div className="rounded-2xl px-4 py-3 text-sm" style={{ background: "#FFF8F5" }}>
                <span style={{ color: "#6B7280" }}>{orderStatus === "PAID" ? "Total pago " : "Total a pagar "}</span>
                <strong style={{ color: RED, fontFamily: "'Sora', sans-serif" }}>
                  {formatMoney(finalAmount)}
                </strong>
              </div>
            </div>

            {orderStatus === "PAID" ? (
              <div className="mt-4 rounded-2xl border px-4 py-3 text-sm" style={{ background: "#F0FDF4", borderColor: "#86EFAC", color: "#166534" }}>
                O teu pagamento foi confirmado e o pedido está a avançar.
              </div>
            ) : (
              <div className="mt-5 rounded-2xl border px-4 py-4 text-sm" style={{ borderColor: "#F2D4CC", background: "#FFF8F5", color: "#6B7280" }}>
                <p>Na página de pagamento encontras os dados para M-Pesa, e-Mola e transferência bancária, e envias o comprovativo.</p>
                <Link href={`/orders/${orderId}/payment`} className="mt-4 inline-flex rounded-2xl px-5 py-3 text-sm font-black text-white" style={{ background: RED }}>
                  {orderStatus === "PAYMENT_REJECTED" ? "Enviar novo comprovativo" : "Pagar e enviar comprovativo"}
                </Link>
              </div>
            )}
          </section>
        ) : isPayOnDelivery ? (
          <section className="mt-6 rounded-[24px] border p-5" style={{ borderColor: "#F2D4CC", background: "#FFFDFC" }}>
            <p className="text-sm font-semibold" style={{ color: RED }}>Entrega e cobranca</p>
            <h2 className="mt-1 text-2xl font-black" style={{ color: "#1A1410", fontFamily: "'Sora', sans-serif" }}>
              Pagamento no momento da entrega
            </h2>
            <div className="mt-4 rounded-2xl border px-4 py-4 text-sm" style={{ borderColor: "#F2D4CC", background: "#FFF8F5", color: "#6B7280" }}>
              Este pedido esta configurado com entrega ao domicilio e cobranca na rececao. O valor previsto para fechar a compra e
              <strong style={{ color: RED, fontFamily: "'Sora', sans-serif" }}> {formatMoney(finalAmount)}</strong>.
            </div>
          </section>
        ) : null}
      </section>
    </div>
  );
}
