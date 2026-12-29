"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useParams } from "next/navigation";

import { useAuth } from "@/components/auth-provider";
import { ClientConfirmDialog, ClientFeedbackBanner, ClientStateCard } from "@/components/client-feedback-state";
import { OrderWeightSection } from "@/components/order-weight-section";
import { OrderDetailSkeleton } from "@/components/skeletons";
import { apiFetch } from "@/lib/api-client";
import { formatDate, formatMoney } from "@/lib/format";
import {
  CHARGE_PAYMENT_METHODS,
  REFUND_DESTINATION_METHODS,
  activeLines,
  billingStatus,
  canEditRefundDestination,
  canRemoveLine,
  canSubmitProof,
  customerActionCount,
  hasProposedDestination,
  historyRows,
  methodLabel,
  refundStatusText,
  toAmount,
  validateDestinationForm,
  validateProofForm,
  type Amount,
  type BillingAdjustment,
  type BillingCharge,
  type BillingHistory,
  type BillingLine,
  type BillingRefund,
  type BillingTone,
  type LineRemovalResult,
} from "@/lib/order-billing";
import { orderDisplayCode } from "@/lib/order-label";
import type { Order } from "@/lib/types";

const RED = "#E8431A";
const BORDER = "#F2D4CC";
const MUTED = "#6B7280";

const TONES: Record<BillingTone, { background: string; color: string }> = {
  neutral: { background: "#F3F4F6", color: "#4B5563" },
  info: { background: "#EFF6FF", color: "#1D4ED8" },
  success: { background: "#ECFDF3", color: "#166534" },
  warning: { background: "#FFF0E6", color: "#C2410C" },
  danger: { background: "#FEF2F2", color: "#B42318" },
};

type Loaded = {
  order: Order | null;
  lines: BillingLine[];
  adjustments: BillingAdjustment[];
  charges: BillingCharge[];
  refunds: BillingRefund[];
  history: BillingHistory | null;
  errors: string[];
};

type Feedback = { tone: "success" | "error"; message: string } | null;

function money(value: Amount) {
  const amount = toAmount(value);
  return amount === null ? "--" : formatMoney(amount);
}

function originMoney(value: Amount, currency?: string | null) {
  const amount = toAmount(value);
  if (amount === null) return "--";
  return `${amount.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency ?? ""}`.trim();
}

function messageOf(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

function Pill({ label, tone }: { label: string; tone: BillingTone }) {
  return (
    <span className="inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold" style={TONES[tone]}>
      {label}
    </span>
  );
}

function Card({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="rounded-[28px] border bg-white p-5 shadow-sm sm:p-6" style={{ borderColor: BORDER }}>
      <h2 className="text-lg font-black" style={{ color: "#1A1410", fontFamily: "'Sora', sans-serif" }}>{title}</h2>
      {description ? <p className="mt-1 text-sm" style={{ color: MUTED }}>{description}</p> : null}
      <div className="mt-4 space-y-3">{children}</div>
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-2xl border border-dashed px-4 py-5 text-center text-sm" style={{ borderColor: BORDER, color: MUTED }}>
      {children}
    </p>
  );
}

const primaryButton = "rounded-2xl px-4 py-2.5 text-sm font-black text-white disabled:opacity-60";
const ghostButton = "rounded-2xl border px-4 py-2.5 text-sm font-bold disabled:opacity-60";
const inputClass = "w-full rounded-2xl border px-4 py-3 text-sm outline-none";

/** Esta encomenda e as outras da mesma compra (antes: as 100 encomendas mais recentes do cliente). */
async function fetchOrders(orderId: number): Promise<Order[]> {
  const response = await fetch(`/api/orders/my-orders/${orderId}`, { cache: "no-store", credentials: "same-origin" });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.message || "Não foi possível carregar a encomenda.");
  return Array.isArray(payload) ? (payload as Order[]) : [];
}

/** Contas da loja para onde o cliente transfere (as mesmas da página de pagamento principal). */
type PayToAccount = {
  method: string;
  accountNumber?: string | null;
  accountHolder?: string | null;
  bankName?: string | null;
  branch?: string | null;
  priority?: number | null;
  instructions?: string | null;
};

async function fetchPayToAccounts(): Promise<PayToAccount[]> {
  try {
    const response = await fetch("/api/payment-settings/public", { cache: "no-store", credentials: "same-origin" });
    const payload = await response.json().catch(() => []);
    if (!response.ok || !Array.isArray(payload)) return [];
    return (payload as PayToAccount[])
      .filter((item) => (CHARGE_PAYMENT_METHODS as readonly string[]).includes(String(item.method)) && item.accountNumber)
      .sort((left, right) => Number(left.priority ?? 99) - Number(right.priority ?? 99));
  } catch {
    return [];
  }
}

function PayToAccountCard({ account }: { account: PayToAccount }) {
  return (
    <div className="rounded-2xl border bg-white px-4 py-3 text-sm" style={{ borderColor: BORDER }}>
      <p className="text-xs font-black uppercase tracking-[0.14em]" style={{ color: MUTED }}>Transfira para</p>
      <p className="mt-1 font-black [overflow-wrap:anywhere]" style={{ color: "#1A1410" }}>
        {methodLabel(account.method)}{account.bankName ? ` · ${account.bankName}` : ""}: {account.accountNumber}
      </p>
      {account.accountHolder ? <p className="mt-0.5" style={{ color: MUTED }}>Titular: {account.accountHolder}</p> : null}
      {account.instructions ? <p className="mt-1 text-xs" style={{ color: MUTED }}>{account.instructions}</p> : null}
    </div>
  );
}

async function fetchAll(orderId: number): Promise<Loaded> {
  const results = await Promise.allSettled([
    fetchOrders(orderId),
    apiFetch<BillingLine[]>(`orders/${orderId}/lines`),
    apiFetch<BillingAdjustment[]>(`orders/${orderId}/price-adjustments`),
    apiFetch<BillingCharge[]>(`orders/${orderId}/supplementary-charges`),
    apiFetch<BillingRefund[]>(`orders/${orderId}/refunds`),
    apiFetch<BillingHistory>(`orders/${orderId}/billing-history`),
  ]);
  const list = <T,>(index: number) => {
    const result = results[index];
    return result.status === "fulfilled" && Array.isArray(result.value) ? (result.value as T[]) : [];
  };
  const errors = results
    .filter((result): result is PromiseRejectedResult => result.status === "rejected")
    .map((result) => messageOf(result.reason, "Não foi possível carregar parte da informação."));
  return {
    order: list<Order>(0).find((item) => item.id === orderId) ?? null,
    lines: list<BillingLine>(1),
    adjustments: list<BillingAdjustment>(2),
    charges: list<BillingCharge>(3),
    refunds: list<BillingRefund>(4),
    history: results[5].status === "fulfilled" && results[5].value ? (results[5].value as BillingHistory) : null,
    errors: Array.from(new Set(errors)),
  };
}

function ProofForm({ orderId, charge, accounts, onDone }: { orderId: number; charge: BillingCharge; accounts: PayToAccount[]; onDone: (message: string) => void }) {
  const [paymentMethod, setPaymentMethod] = useState("");
  // Mostra a conta do método escolhido; antes de escolher, todas as contas disponíveis.
  const visibleAccounts = paymentMethod ? accounts.filter((account) => account.method === paymentMethod) : accounts;
  const [amount, setAmount] = useState(() => {
    const expected = toAmount(charge.amount);
    return expected === null ? "" : expected.toFixed(2);
  });
  const [reference, setReference] = useState("");
  const [payerName, setPayerName] = useState("");
  const [payerPhone, setPayerPhone] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const invalid = validateProofForm({ paymentMethod, amount, hasFile: Boolean(file) });
    if (invalid) {
      setError(invalid);
      return;
    }
    const body = new FormData();
    body.set("paymentMethod", paymentMethod);
    body.set("amount", amount.trim().replace(",", "."));
    if (reference.trim()) body.set("transactionReference", reference.trim());
    if (payerName.trim()) body.set("payerName", payerName.trim());
    if (payerPhone.trim()) body.set("payerPhone", payerPhone.trim());
    if (file) body.set("file", file);
    setBusy(true);
    setError("");
    try {
      await apiFetch(`orders/${orderId}/supplementary-charges/${charge.id}/proof`, { method: "POST", body });
      onDone("Comprovativo enviado. Vamos validar o pagamento e avisamos assim que estiver confirmado.");
    } catch (failure) {
      setError(messageOf(failure, "Não foi possível enviar o comprovativo."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-3 space-y-3 rounded-2xl p-4" style={{ background: "#FFF8F5" }}>
      <p className="text-sm font-bold" style={{ color: "#1A1410" }}>Enviar comprovativo deste pagamento</p>
      {visibleAccounts.length ? (
        <div className="grid gap-2 sm:grid-cols-2">
          {visibleAccounts.map((account) => <PayToAccountCard key={`${account.method}-${account.accountNumber}`} account={account} />)}
        </div>
      ) : null}
      <p className="text-xs" style={{ color: MUTED }}>Indique o código da encomenda na mensagem da transferência. Depois envie aqui o comprovativo.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="font-semibold">Como pagou *</span>
          <select className={`${inputClass} mt-1.5`} style={{ borderColor: BORDER }} value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}>
            <option value="">Escolher…</option>
            {CHARGE_PAYMENT_METHODS.map((method) => <option key={method} value={method}>{methodLabel(method)}</option>)}
          </select>
        </label>
        <label className="block text-sm">
          <span className="font-semibold">Valor pago (MT) *</span>
          <input className={`${inputClass} mt-1.5`} style={{ borderColor: BORDER }} inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />
        </label>
        <label className="block text-sm">
          <span className="font-semibold">Referência da transacção</span>
          <input className={`${inputClass} mt-1.5`} style={{ borderColor: BORDER }} value={reference} onChange={(event) => setReference(event.target.value)} />
        </label>
        <label className="block text-sm">
          <span className="font-semibold">Nome de quem pagou</span>
          <input className={`${inputClass} mt-1.5`} style={{ borderColor: BORDER }} value={payerName} onChange={(event) => setPayerName(event.target.value)} />
        </label>
        <label className="block text-sm">
          <span className="font-semibold">Telefone de quem pagou</span>
          <input className={`${inputClass} mt-1.5`} style={{ borderColor: BORDER }} inputMode="tel" value={payerPhone} onChange={(event) => setPayerPhone(event.target.value)} />
        </label>
        <label className="block text-sm">
          <span className="font-semibold">Comprovativo (imagem ou PDF) *</span>
          <input type="file" accept="image/*,application/pdf" className="mt-1.5 block w-full text-sm" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
        </label>
      </div>
      {error ? <ClientFeedbackBanner tone="error" message={error} /> : null}
      <button type="submit" aria-busy={busy} disabled={busy} className={primaryButton} style={{ background: RED }}>
        {busy ? "A enviar…" : "Enviar comprovativo"}
      </button>
    </form>
  );
}

function DestinationForm({ orderId, refund, onDone }: { orderId: number; refund: BillingRefund; onDone: (message: string) => void }) {
  const proposed = hasProposedDestination(refund);
  const [editing, setEditing] = useState(!refund.destination);
  const [method, setMethod] = useState("");
  const [destination, setDestination] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function send(body: Record<string, string> | null, success: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await apiFetch(`orders/${orderId}/refunds/${refund.id}/destination`, {
        method: "POST",
        body: body ? JSON.stringify(body) : undefined,
      });
      onDone(success);
    } catch (failure) {
      setError(messageOf(failure, "Não foi possível guardar o destino do reembolso."));
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const invalid = validateDestinationForm({ method, destination });
    if (invalid) {
      setError(invalid);
      return;
    }
    void send({ method, destination: destination.trim() }, "Destino do reembolso guardado.");
  }

  return (
    <div className="mt-3 space-y-3 rounded-2xl p-4" style={{ background: "#FFF8F5" }}>
      {refund.destination ? (
        <p className="text-sm" style={{ color: "#1A1410" }}>
          {proposed ? "Sugerimos enviar para" : "Vai receber em"} <strong>{methodLabel(refund.destination.method)} {refund.destination.masked}</strong>.
        </p>
      ) : (
        <p className="text-sm" style={{ color: "#1A1410" }}>Diga-nos para onde quer receber o reembolso.</p>
      )}

      {!editing ? (
        <div className="flex flex-wrap gap-3">
          {proposed ? (
            <button type="button" aria-busy={busy} disabled={busy} className={primaryButton} style={{ background: RED }} onClick={() => void send(null, "Destino do reembolso confirmado.")}>
              {busy ? "A confirmar…" : "Confirmar este número"}
            </button>
          ) : null}
          <button type="button" disabled={busy} className={ghostButton} style={{ borderColor: BORDER, color: "#1A1410" }} onClick={() => setEditing(true)}>
            Usar outro número
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="font-semibold">Como quer receber *</span>
              <select className={`${inputClass} mt-1.5`} style={{ borderColor: BORDER }} value={method} onChange={(event) => setMethod(event.target.value)}>
                <option value="">Escolher…</option>
                {REFUND_DESTINATION_METHODS.map((item) => <option key={item} value={item}>{methodLabel(item)}</option>)}
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-semibold">{method === "BANK_TRANSFER" ? "NIB (21 dígitos) *" : "Número de telemóvel *"}</span>
              <input className={`${inputClass} mt-1.5`} style={{ borderColor: BORDER }} inputMode="numeric" autoComplete="off" value={destination} onChange={(event) => setDestination(event.target.value)} />
            </label>
          </div>
          <p className="text-xs" style={{ color: MUTED }}>Confirme bem o número: é para lá que enviamos o dinheiro. Por segurança, avisamos sempre que o destino muda.</p>
          <div className="flex flex-wrap gap-3">
            <button type="submit" aria-busy={busy} disabled={busy} className={primaryButton} style={{ background: RED }}>{busy ? "A guardar…" : "Guardar destino"}</button>
            {refund.destination ? (
              <button type="button" disabled={busy} className={ghostButton} style={{ borderColor: BORDER, color: "#1A1410" }} onClick={() => setEditing(false)}>Cancelar</button>
            ) : null}
          </div>
        </form>
      )}
      {error ? <ClientFeedbackBanner tone="error" message={error} /> : null}
    </div>
  );
}

export default function OrderBillingPage() {
  const params = useParams<{ id: string }>();
  const { isAuthenticated } = useAuth();
  const orderId = Number(params.id);
  const validId = Number.isInteger(orderId) && orderId > 0;
  const [data, setData] = useState<Loaded | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [removal, setRemoval] = useState<BillingLine | null>(null);
  const [payToAccounts, setPayToAccounts] = useState<PayToAccount[]>([]);

  useEffect(() => {
    let active = true;
    void fetchPayToAccounts().then((accounts) => {
      if (active) setPayToAccounts(accounts);
    });
    return () => {
      active = false;
    };
  }, []);

  const reload = useCallback(async () => {
    setData(await fetchAll(orderId));
  }, [orderId]);

  useEffect(() => {
    if (!validId || !isAuthenticated) return;
    let active = true;
    fetchAll(orderId).then((next) => {
      if (active) setData(next);
    });
    return () => {
      active = false;
    };
  }, [isAuthenticated, orderId, validId]);

  const done = useCallback((message: string) => {
    setFeedback({ tone: "success", message });
    void reload();
  }, [reload]);

  async function act(id: string, path: string, success: (result: unknown) => string, body?: Record<string, string>) {
    if (busy) return;
    setBusy(id);
    setFeedback(null);
    try {
      const result = await apiFetch<unknown>(path, { method: "POST", body: body ? JSON.stringify(body) : undefined });
      done(success(result));
    } catch (failure) {
      setFeedback({ tone: "error", message: messageOf(failure, "Não foi possível concluir a operação.") });
      void reload();
    } finally {
      setBusy(null);
    }
  }

  if (!validId) {
    return <main className="mx-auto max-w-4xl px-4 py-8"><ClientStateCard title="Encomenda não encontrada" message="Volte aos seus pedidos e escolha a encomenda." /></main>;
  }
  if (!isAuthenticated) {
    return <main className="mx-auto max-w-4xl px-4 py-8"><ClientStateCard title="Inicie sessão" message="Entre na sua conta para ver os produtos, pagamentos e reembolsos desta encomenda." /></main>;
  }
  if (!data) {
    return <main className="mx-auto max-w-4xl px-4 py-8"><OrderDetailSkeleton /></main>;
  }

  const { order, lines, adjustments, charges, refunds, history } = data;
  if (!order && data.errors.length > 0 && lines.length === 0) {
    return (
      <main className="mx-auto max-w-4xl space-y-4 px-4 py-8">
        <ClientStateCard title="Não foi possível carregar" message={data.errors[0]} />
        <div className="text-center"><button type="button" className={ghostButton} style={{ borderColor: BORDER }} onClick={() => void reload()}>Tentar novamente</button></div>
      </main>
    );
  }

  const status = order?.status ?? null;
  const actions = customerActionCount(adjustments, charges, refunds);
  const active = activeLines(lines);
  const rows = historyRows(history, charges, refunds);
  const notifications = history?.notifications ?? [];

  return (
    <main className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.18em]" style={{ color: RED }}>Encomenda {orderDisplayCode(order ?? { id: orderId })}</p>
          <h1 className="mt-1 text-2xl font-black" style={{ color: "#1A1410", fontFamily: "'Sora', sans-serif" }}>Extrato da encomenda</h1>
          <p className="mt-1 text-sm" style={{ color: MUTED }}>Produtos e preços, mudanças de preço, pagamentos adicionais e reembolsos.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href={`/orders?highlight=${orderId}`} className={ghostButton} style={{ borderColor: BORDER, color: "#1A1410" }}>Histórico e mensagens do pedido</Link>
        </div>
      </div>

      {feedback ? <ClientFeedbackBanner tone={feedback.tone} message={feedback.message} /> : null}
      {data.errors.map((message) => <ClientFeedbackBanner key={message} tone="error" message={message} />)}
      {actions > 0 ? (
        <ClientFeedbackBanner tone="info" message={actions === 1 ? "Há 1 assunto nesta encomenda à espera de uma acção sua." : `Há ${actions} assuntos nesta encomenda à espera de uma acção sua.`} />
      ) : null}

      {order?.weightBilled ? (
        <OrderWeightSection
          orderId={orderId}
          order={order}
          onOrderChanged={() => void reload()}
          payTo={payToAccounts.length ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {payToAccounts.map((account) => <PayToAccountCard key={`${account.method}-${account.accountNumber}`} account={account} />)}
            </div>
          ) : null}
        />
      ) : null}

      <Card title="Produtos da encomenda" description="Preço e quantidade de cada produto na cotação actual.">
        {lines.length === 0 ? <Empty>Esta encomenda não tem produtos individuais para mostrar.</Empty> : (
          <ul className="space-y-3">
            {lines.map((line) => {
              const meta = billingStatus(line.status);
              const removable = canRemoveLine(status, line, lines);
              return (
                <li key={line.id} className="rounded-2xl border p-4" style={{ borderColor: BORDER, opacity: line.status === "ACTIVE" ? 1 : 0.7 }}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-black" style={{ color: "#1A1410" }}>Produto {line.lineNo}{line.store ? ` · ${line.store}` : ""}</p>
                    <Pill {...meta} />
                  </div>
                  {line.description ? <p className="mt-1 text-sm" style={{ color: MUTED }}>{line.description}</p> : null}
                  {line.link ? <a href={line.link} target="_blank" rel="noopener noreferrer" className="mt-1 block break-all text-sm underline" style={{ color: RED }}>Ver produto na loja</a> : null}
                  <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                    <div><dt style={{ color: MUTED }}>Quantidade</dt><dd className="font-bold">{line.quantity}</dd></div>
                    <div><dt style={{ color: MUTED }}>Preço por unidade</dt><dd className="font-bold">{line.price ? originMoney(line.price.unitPriceOrigin, line.price.currency) : "Por cotar"}</dd></div>
                    <div><dt style={{ color: MUTED }}>Produto</dt><dd className="font-bold">{money(line.price?.productAmountMzn)}</dd></div>
                    <div><dt style={{ color: MUTED }}>Total deste produto</dt><dd className="font-black" style={{ color: RED }}>{money(line.price?.totalMzn)}</dd></div>
                  </dl>
                  {line.price ? (
                    <p className="mt-2 text-xs" style={{ color: MUTED }}>
                      Inclui {order?.weightBilled ? "entrega da loja oficial" : "envio"} {money(line.price.shippingMzn)}, alfândega {money(line.price.customsMzn)}{order?.weightBilled ? "" : `, comissão ${money(line.price.commissionMzn)}`}
                      {toAmount(line.price.riskMzn) ? `, seguro ${money(line.price.riskMzn)}` : ""}{toAmount(line.price.urgentMzn) ? `, urgência ${money(line.price.urgentMzn)}` : ""}.
                    </p>
                  ) : null}
                  {removable ? (
                    <div className="mt-3">
                      <button type="button" disabled={Boolean(busy)} className={ghostButton} style={{ borderColor: BORDER, color: "#B42318" }} onClick={() => setRemoval(line)}>
                        Retirar este produto
                      </button>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
        {lines.length > 0 ? (
          <p className="text-xs" style={{ color: MUTED }}>
            {active.length} produto(s) na encomenda. Pode retirar produtos enquanto ainda não pagou; o total é recalculado na hora. Depois do pagamento, fale com o suporte.
          </p>
        ) : null}
        {order ? <Link href={`/orders/${orderId}/quote`} className="inline-block text-sm font-bold underline" style={{ color: RED }}>Ver a cotação actualizada</Link> : null}
      </Card>

      {adjustments.length > 0 ? (
        <Card title="Mudanças de preço" description="Quando o preço na loja muda antes da compra. Subidas até 3% ficam por nossa conta; acima disso a decisão é sua.">
          <ul className="space-y-3">
            {adjustments.map((adjustment) => {
              const meta = billingStatus(adjustment.outcome);
              const pending = adjustment.outcome === "CUSTOMER_DECISION_PENDING";
              return (
                <li key={adjustment.id} className="rounded-2xl border p-4" style={{ borderColor: BORDER }}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-black" style={{ color: "#1A1410" }}>Produto {adjustment.lineNo}</p>
                    <Pill {...meta} />
                  </div>
                  <p className="mt-2 text-sm" style={{ color: "#1A1410" }}>
                    O preço passou de {originMoney(adjustment.oldUnitPriceOrigin, adjustment.currency)} para <strong>{originMoney(adjustment.newUnitPriceOrigin, adjustment.currency)}</strong> por unidade
                    {toAmount(adjustment.differenceMzn) !== null ? <> — diferença de <strong>{money(adjustment.differenceMzn)}</strong></> : null}.
                  </p>
                  {pending ? (
                    <>
                      <p className="mt-1 text-sm font-semibold" style={{ color: "#C2410C" }}>
                        Decida até {formatDate(adjustment.decisionDeadline)}. Sem resposta, o produto é retirado da encomenda.
                      </p>
                      <div className="mt-3 flex flex-wrap gap-3">
                        <button
                          type="button"
                          aria-busy={busy === `accept-${adjustment.id}`}
                          disabled={Boolean(busy)}
                          className={primaryButton}
                          style={{ background: RED }}
                          onClick={() => void act(`accept-${adjustment.id}`, `orders/${orderId}/price-adjustments/${adjustment.id}/accept`, () => "Aceitou pagar a diferença. Criámos um pagamento adicional mais abaixo.")}
                        >
                          {busy === `accept-${adjustment.id}` ? "A registar…" : `Pagar a diferença (${money(adjustment.differenceMzn)})`}
                        </button>
                        <button
                          type="button"
                          aria-busy={busy === `remove-${adjustment.id}`}
                          disabled={Boolean(busy)}
                          className={ghostButton}
                          style={{ borderColor: BORDER, color: "#1A1410" }}
                          onClick={() => void act(`remove-${adjustment.id}`, `orders/${orderId}/price-adjustments/${adjustment.id}/remove`, () => "Produto retirado. Se já pagou este produto, o valor é reembolsado.")}
                        >
                          {busy === `remove-${adjustment.id}` ? "A registar…" : "Retirar o produto"}
                        </button>
                      </div>
                    </>
                  ) : adjustment.decidedAt ? (
                    <p className="mt-1 text-xs" style={{ color: MUTED }}>Decidido em {formatDate(adjustment.decidedAt)}.</p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </Card>
      ) : null}

      {charges.length > 0 ? (
        <Card title="Pagamentos adicionais" description="Diferenças que aceitou pagar. Pague pelo método habitual e envie aqui o comprovativo.">
          <ul className="space-y-3">
            {charges.map((charge) => {
              const meta = billingStatus(charge.status);
              return (
                <li key={charge.id} className="rounded-2xl border p-4" style={{ borderColor: BORDER }}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-black" style={{ color: "#1A1410" }}>
                      Pagamento adicional n.º {charge.chargeNo}{charge.lineNo ? ` · produto ${charge.lineNo}` : ""}
                    </p>
                    <Pill {...meta} />
                  </div>
                  <p className="mt-2 text-xl font-black" style={{ color: RED, fontFamily: "'Sora', sans-serif" }}>{money(charge.amount)}</p>
                  {charge.status === "AWAITING_PAYMENT" && charge.dueAt ? <p className="mt-1 text-sm font-semibold" style={{ color: "#C2410C" }}>Pague até {formatDate(charge.dueAt)}.</p> : null}
                  {charge.paidAt ? <p className="mt-1 text-sm" style={{ color: MUTED }}>Pago em {formatDate(charge.paidAt)}.</p> : null}
                  {charge.cancelReason ? <p className="mt-1 text-sm" style={{ color: MUTED }}>{charge.cancelReason}</p> : null}

                  {charge.proofs.length > 0 ? (
                    <ul className="mt-3 space-y-2">
                      {charge.proofs.map((proof) => {
                        const proofMeta = billingStatus(proof.status);
                        return (
                          <li key={proof.id} className="rounded-xl p-3 text-sm" style={{ background: "#F9FAFB" }}>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span>Comprovativo de {formatDate(proof.submittedAt)} · {money(proof.declaredAmount)} · {methodLabel(proof.paymentMethod)}</span>
                              <Pill {...proofMeta} />
                            </div>
                            {proof.reviewNote ? <p className="mt-1" style={{ color: "#B42318" }}>Motivo: {proof.reviewNote}</p> : null}
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}

                  {canSubmitProof(charge) ? <ProofForm orderId={orderId} charge={charge} accounts={payToAccounts} onDone={done} /> : null}
                </li>
              );
            })}
          </ul>
        </Card>
      ) : null}

      <Card title="Histórico de pagamentos e reembolsos" description="O pagamento principal, os comprovativos que enviou, os pagamentos adicionais e os reembolsos, do mais recente para o mais antigo.">
        {rows.length === 0 ? <Empty>Ainda não há pagamentos nem reembolsos registados nesta encomenda.</Empty> : (
          <ul className="space-y-2 text-sm">
            {rows.map((row) => (
              <li key={row.key} className="rounded-xl p-3" style={{ background: "#F9FAFB" }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {row.title} · <strong>{money(row.amount)}</strong>
                    {row.method && row.method !== "--" ? ` · ${row.method}` : ""}
                    {row.at ? ` · ${formatDate(row.at)}` : ""}
                  </span>
                  <Pill {...row.status} />
                </div>
                {row.note ? <p className="mt-1" style={{ color: "#B42318" }}>Motivo: {row.note}</p> : null}
              </li>
            ))}
          </ul>
        )}
        {order ? <Link href={`/orders/${orderId}/payment`} className="inline-block text-sm font-bold underline" style={{ color: RED }}>Ver o pagamento principal</Link> : null}
      </Card>

      <Card title="Reembolsos" description="Os reembolsos são feitos em dinheiro, para o número que confirmar.">
        {refunds.length === 0 ? <Empty>Esta encomenda não tem reembolsos.</Empty> : (
          <ul className="space-y-3">
            {refunds.map((refund) => {
              const meta = refundStatusText(refund);
              return (
                <li key={refund.id} className="rounded-2xl border p-4" style={{ borderColor: BORDER }}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-black" style={{ color: "#1A1410" }}>Reembolso n.º {refund.refundNo}</p>
                    <Pill {...meta} />
                  </div>
                  <p className="mt-2 text-xl font-black" style={{ color: RED, fontFamily: "'Sora', sans-serif" }}>{money(refund.amount)}</p>
                  <dl className="mt-2 grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
                    <div><dt style={{ color: MUTED }}>Aprovado</dt><dd className="font-bold">{refund.approvedAt ? formatDate(refund.approvedAt) : "--"}</dd></div>
                    <div><dt style={{ color: MUTED }}>Enviado</dt><dd className="font-bold">{refund.paidAt ? formatDate(refund.paidAt) : "--"}</dd></div>
                    <div><dt style={{ color: MUTED }}>Referência</dt><dd className="font-bold">{refund.paidReference || "--"}</dd></div>
                  </dl>
                  {canEditRefundDestination(refund) ? (
                    <DestinationForm key={`${refund.id}-${refund.destination?.id ?? 0}-${refund.destination?.status ?? ""}`} orderId={orderId} refund={refund} onDone={done} />
                  ) : refund.destination ? (
                    <p className="mt-2 text-sm" style={{ color: MUTED }}>Destino: {methodLabel(refund.destination.method)} {refund.destination.masked}</p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
        <p className="text-xs" style={{ color: MUTED }}>Tem dúvidas sobre um reembolso? <Link href="/contact" className="underline" style={{ color: RED }}>Fale connosco</Link>.</p>
      </Card>

      <Card title="Notificações desta encomenda" description="Os avisos que lhe enviámos sobre esta encomenda.">
        {notifications.length === 0 ? <Empty>Ainda não há notificações sobre esta encomenda.</Empty> : (
          <ul className="space-y-2 text-sm">
            {notifications.map((notification) => (
              <li key={notification.id} className="rounded-xl p-3" style={{ background: notification.readAt ? "#F9FAFB" : "#FFF8F5" }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold" style={{ color: "#1A1410" }}>{notification.title || "Notificação"}</p>
                  <span className="text-xs" style={{ color: MUTED }}>{formatDate(notification.createdAt)}{notification.readAt ? "" : " · nova"}</span>
                </div>
                {notification.message ? <p className="mt-1 break-words" style={{ color: MUTED }}>{notification.message}</p> : null}
              </li>
            ))}
          </ul>
        )}
        <Link href={`/orders?highlight=${orderId}`} className="inline-block text-sm font-bold underline" style={{ color: RED }}>Ver o histórico completo do pedido</Link>
      </Card>

      <ClientConfirmDialog
        open={Boolean(removal)}
        title={removal ? `Retirar o produto ${removal.lineNo}?` : ""}
        message={removal ? `O produto sai da encomenda e o total passa a ser recalculado sem ele (menos ${money(removal.price?.totalMzn)}). Esta acção não pode ser desfeita por aqui.` : ""}
        confirmLabel="Retirar produto"
        danger
        pending={Boolean(busy)}
        onCancel={() => (busy ? undefined : setRemoval(null))}
        onConfirm={() => {
          if (!removal) return;
          const line = removal;
          void act(`line-${line.id}`, `orders/${orderId}/lines/${line.id}/remove`, (result) => {
            const total = toAmount((result as LineRemovalResult | null)?.newTotal);
            return total === null ? "Produto retirado. O total foi recalculado." : `Produto retirado. Novo total da encomenda: ${formatMoney(total)}.`;
          }).finally(() => setRemoval(null));
        }}
      />
    </main>
  );
}
