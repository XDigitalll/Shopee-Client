"use client";

// Fase 3.9: «Pacotes e cobrança por peso» no Extrato da encomenda. So aparece em encomendas cobradas por peso.
// O backend confirma sempre o dono, a conta verificada, os estados e os valores; aqui so se mostram e pedem coisas.

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

import { ClientConfirmDialog, ClientFeedbackBanner } from "@/components/client-feedback-state";
import { OrderHandoverChoice } from "@/components/order-handover-choice";
import { apiFetch } from "@/lib/api-client";
import { formatDate, formatMoney } from "@/lib/format";
import {
  canRequestCancel,
  canRequestCharge,
  canSendTransferProof,
  chargePayments,
  formatKg,
  hasScalePhoto,
  keyForPayload,
  minimumTopUpDue,
  normalizeWeightMoney,
  requestablePackages,
  pickupCodeAfterPayment,
  showPickupCode,
  toWeightAmount,
  validateCancelReason,
  validateTransferProof,
  weightBase,
  weightChargeStatus,
  weightDue,
  weightItemLabel,
  weightPackageStatus,
  weightPaymentMethod,
  weightPaymentStatus,
  weightRequestStatus,
  weightRequestTitle,
  weightScalePhotoUrl,
  type WeightAmount,
  type WeightCharge,
  type WeightPackage,
  type WeightTone,
  type WeightView,
} from "@/lib/order-weight";
import type { Order } from "@/lib/types";

const RED = "#E8431A";
const BORDER = "#F2D4CC";
const MUTED = "#6B7280";
const INK = "#1A1410";

const TONES: Record<WeightTone, { background: string; color: string }> = {
  neutral: { background: "#F3F4F6", color: "#4B5563" },
  info: { background: "#EFF6FF", color: "#1D4ED8" },
  success: { background: "#ECFDF3", color: "#166534" },
  warning: { background: "#FFF0E6", color: "#C2410C" },
  danger: { background: "#FEF2F2", color: "#B42318" },
};

const primaryButton = "rounded-2xl px-4 py-2.5 text-sm font-black text-white disabled:opacity-60";
const ghostButton = "rounded-2xl border px-4 py-2.5 text-sm font-bold disabled:opacity-60";
const inputClass = "w-full rounded-2xl border px-4 py-3 text-sm outline-none";

type Feedback = { tone: "success" | "error"; message: string } | null;
type KeyState = { signature: string; key: string } | null;

function money(value: WeightAmount) {
  const amount = toWeightAmount(value);
  return amount === null ? "--" : formatMoney(amount);
}

function messageOf(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

function Pill({ label, tone }: { label: string; tone: WeightTone }) {
  return <span className="inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold" style={TONES[tone]}>{label}</span>;
}

function ScalePhoto({ orderId, pkg }: { orderId: number; pkg: WeightPackage }) {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <div className="mt-3">
      <button type="button" className={ghostButton} style={{ borderColor: BORDER, color: INK }} onClick={() => { setFailed(false); setOpen((value) => !value); }}>
        {open ? "Esconder fotografia" : "Ver fotografia da balança"}
      </button>
      {open ? (
        failed ? (
          <p className="mt-2 text-sm" style={{ color: "#B42318" }}>Não foi possível mostrar a fotografia. Tente mais tarde.</p>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- bytes privados servidos pelo proxy do cliente, sem cache
          <img
            src={weightScalePhotoUrl(orderId, pkg.id)}
            alt={`Fotografia da balança do pacote ${pkg.packageNo}`}
            className="mt-2 max-h-80 w-full rounded-2xl border object-contain"
            style={{ borderColor: BORDER, background: "#F9FAFB" }}
            onError={() => setFailed(true)}
          />
        )
      ) : null}
    </div>
  );
}

function ChargeRequestForm({ orderId, view, onDone, onCancel }: { orderId: number; view: WeightView; onDone: (message: string) => void; onCancel: () => void }) {
  const packages = requestablePackages(view);
  const topUp = minimumTopUpDue(view);
  const [selected, setSelected] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const keyRef = useRef<KeyState>(null);
  // Bloqueio imediato: o estado `busy` so muda no proximo render, e um duplo clique enviaria dois pedidos.
  const lock = useRef(false);

  function toggle(id: number) {
    setSelected((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || lock.current) return;
    if (selected.length === 0 && topUp <= 0) {
      setError("Escolha pelo menos um pacote.");
      return;
    }
    const packageIds = [...selected].sort((a, b) => a - b);
    keyRef.current = keyForPayload(keyRef.current, `charge:${packageIds.join(",")}`);
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await apiFetch<{ status?: string; outcomeNote?: string | null }>(`${weightBase(orderId)}/charge-requests`, {
        method: "POST",
        headers: { "Idempotency-Key": keyRef.current.key },
        body: JSON.stringify({ packageIds }),
      });
      if (result?.status === "REJECTED") {
        setError(result.outcomeNote || "Não foi possível criar a cobrança destes pacotes.");
        keyRef.current = null;
        onDone("");
        return;
      }
      onDone("Pedido registado. O valor a pagar está em «Pagamentos»: pague e envie o comprovativo.");
    } catch (failure) {
      setError(messageOf(failure, "Não foi possível registar o pedido."));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-3 space-y-3 rounded-2xl p-4" style={{ background: "#FFF8F5" }}>
      <p className="text-sm font-bold" style={{ color: INK }}>Que pacotes quer pagar agora?</p>
      <p className="text-xs" style={{ color: MUTED }}>O valor de cada pacote é calculado pela equipa a partir do peso; aqui só escolhe os pacotes.</p>
      {packages.length ? (
        <ul className="space-y-2">
          {packages.map((pkg) => (
            <li key={pkg.id}>
              <label className="flex items-center gap-3 rounded-xl border bg-white px-3 py-2 text-sm" style={{ borderColor: BORDER }}>
                <input type="checkbox" checked={selected.includes(pkg.id)} onChange={() => toggle(pkg.id)} />
                <span className="flex-1">Pacote {pkg.packageNo} · {formatKg(pkg.weightKg)}</span>
                <strong>{money(pkg.amountMzn)}</strong>
              </label>
            </li>
          ))}
        </ul>
      ) : null}
      {topUp > 0 ? (
        <p className="text-xs" style={{ color: "#C2410C" }}>
          Falta {formatMoney(topUp)} para a taxa mínima da encomenda; esse acerto entra na próxima cobrança.
        </p>
      ) : null}
      {error ? <ClientFeedbackBanner tone="error" message={error} /> : null}
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={busy} aria-busy={busy} className={primaryButton} style={{ background: RED }}>{busy ? "A registar…" : "Continuar"}</button>
        <button type="button" disabled={busy} className={ghostButton} style={{ borderColor: BORDER, color: INK }} onClick={onCancel}>Fechar</button>
      </div>
    </form>
  );
}

/**
 * O valor do peso e um so botao para o pagar. Se ainda nao houver cobranca, cria-a com todos os pacotes por cobrar (o
 * mesmo pedido de sempre) e abre logo o envio do comprovativo.
 */
function WeightDueCard({ orderId, view, onPay, onRequested }: { orderId: number; view: WeightView; onPay: (chargeId: number) => void; onRequested: () => Promise<void> }) {
  const due = weightDue(view);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const keyRef = useRef<KeyState>(null);
  // Bloqueio imediato: o estado `busy` so muda no proximo render, e um duplo clique enviaria dois pedidos.
  const lock = useRef(false);
  if (!due.weighed) return null;

  async function pay() {
    if (busy || lock.current) return;
    if (due.openCharge) {
      onPay(due.openCharge.id);
      return;
    }
    const packageIds = due.unbilled.map((pkg) => pkg.id).sort((a, b) => a - b);
    keyRef.current = keyForPayload(keyRef.current, `charge:${packageIds.join(",")}`);
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await apiFetch<{ status?: string; outcomeNote?: string | null }>(`${weightBase(orderId)}/charge-requests`, {
        method: "POST",
        headers: { "Idempotency-Key": keyRef.current.key },
        body: JSON.stringify({ packageIds }),
      });
      if (result?.status === "REJECTED") {
        setError(result.outcomeNote || "Não foi possível preparar o pagamento. Tente daqui a pouco.");
      }
      // Resposta recebida: um pedido futuro (por exemplo, depois de cancelar esta cobranca) leva outra chave.
      keyRef.current = null;
      await onRequested();
    } catch (failure) {
      setError(messageOf(failure, "Não foi possível preparar o pagamento."));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const packages = (view.packages ?? []).filter((pkg) => pkg.physicalStatus !== "VOIDED");
  const settled = Boolean(view.handover?.paymentSettled) && due.dueMzn === 0;
  return (
    <div className="rounded-2xl border p-4" style={{ borderColor: BORDER, background: "#FFF8F5" }} data-weight-due>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <p className="text-sm font-semibold" style={{ color: MUTED }}>{due.dueMzn > 0 ? "A pagar pelo peso" : "Peso da encomenda"}</p>
          <p className="mt-1 text-3xl font-black" style={{ color: due.dueMzn > 0 ? RED : INK, fontFamily: "'Sora', sans-serif" }}>
            {due.dueMzn > 0 ? (due.known ? money(due.dueMzn) : "A rever") : formatKg(view.totalWeightKg)}
          </p>
        </div>
        {settled ? <Pill label="Peso pago" tone="success" /> : due.inReview ? <Pill label="Comprovativo em análise" tone="info" /> : null}
        {due.dueMzn > 0 && due.known ? (
          <button type="button" disabled={busy} aria-busy={busy} className={`${primaryButton} min-h-12 w-full sm:w-auto`} style={{ background: RED }} onClick={() => void pay()}>
            {busy ? "A preparar…" : due.openCharge ? `Pagar ${money(due.openCharge.totalAmountMzn)}` : `Pagar ${money(due.dueMzn)}`}
          </button>
        ) : null}
      </div>
      <ul className="mt-3 space-y-1 text-sm" style={{ color: INK }}>
        {packages.map((pkg) => (
          <li key={pkg.id}>
            {packages.length > 1 ? `Pacote ${pkg.packageNo}: ` : ""}{formatKg(pkg.weightKg)}{pkg.ratePerKg != null ? ` × ${money(pkg.ratePerKg)} por kg` : ""} = <strong>{money(pkg.amountMzn)}</strong>
          </li>
        ))}
        {minimumTopUpDue(view) > 0 ? <li>Acerto da taxa mínima: <strong>{formatMoney(minimumTopUpDue(view))}</strong></li> : null}
      </ul>
      {!due.known ? <p className="mt-2 text-sm" style={{ color: "#C2410C" }}>Estamos a rever o peso. O valor aparece aqui quando estiver certo.</p> : null}
      {due.mayGrow ? <p className="mt-2 text-sm" style={{ color: MUTED }}>Estamos a confirmar se chegaram todos os pacotes. Se chegar mais algum, é cobrado à parte.</p> : null}
      {error ? <div className="mt-3"><ClientFeedbackBanner tone="error" message={error} /></div> : null}
    </div>
  );
}

function CancelRequestForm({ orderId, charge, onDone, onCancel }: { orderId: number; charge: WeightCharge; onDone: (message: string) => void; onCancel: () => void }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const keyRef = useRef<KeyState>(null);
  // Bloqueio imediato: o estado `busy` so muda no proximo render, e um duplo clique enviaria dois pedidos.
  const lock = useRef(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || lock.current) return;
    const invalid = validateCancelReason(reason);
    if (invalid) {
      setError(invalid);
      return;
    }
    const clean = reason.trim();
    keyRef.current = keyForPayload(keyRef.current, `cancel:${charge.id}:${clean}`);
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await apiFetch<{ status?: string; outcomeNote?: string | null }>(`${weightBase(orderId)}/charges/${charge.id}/cancel-requests`, {
        method: "POST",
        headers: { "Idempotency-Key": keyRef.current.key },
        body: JSON.stringify({ reason: clean }),
      });
      if (result?.status === "PENDING_FINANCE") onDone("Pedido de cancelamento enviado. A equipa analisa e avisa a decisão.");
      else if (result?.status === "REJECTED") onDone(result.outcomeNote || "Não foi possível cancelar esta cobrança.");
      else onDone("Cobrança cancelada.");
    } catch (failure) {
      setError(messageOf(failure, "Não foi possível enviar o pedido de cancelamento."));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-3 space-y-3 rounded-2xl p-4" style={{ background: "#FFF8F5" }}>
      <label className="block text-sm">
        <span className="font-semibold">Porque quer cancelar a cobrança n.º {charge.chargeNo}? *</span>
        <textarea className={`${inputClass} mt-1.5`} style={{ borderColor: BORDER }} rows={3} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
      </label>
      {charge.status === "PAYMENT_SUBMITTED" ? (
        <p className="text-xs" style={{ color: MUTED }}>Já enviou um comprovativo: o cancelamento é analisado pela equipa antes de ser feito.</p>
      ) : null}
      {error ? <ClientFeedbackBanner tone="error" message={error} /> : null}
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={busy} aria-busy={busy} className={primaryButton} style={{ background: RED }}>{busy ? "A enviar…" : "Pedir cancelamento"}</button>
        <button type="button" disabled={busy} className={ghostButton} style={{ borderColor: BORDER, color: INK }} onClick={onCancel}>Fechar</button>
      </div>
    </form>
  );
}

function TransferProofForm({ orderId, charge, payTo, onDone, onCancel }: { orderId: number; charge: WeightCharge; payTo?: ReactNode; onDone: (message: string) => void; onCancel: () => void }) {
  const [amount, setAmount] = useState(() => {
    const expected = toWeightAmount(charge.totalAmountMzn);
    return expected === null ? "" : expected.toFixed(2);
  });
  const [reference, setReference] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const keyRef = useRef<KeyState>(null);
  // Bloqueio imediato: o estado `busy` so muda no proximo render, e um duplo clique enviaria dois pedidos.
  const lock = useRef(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || lock.current) return;
    const invalid = validateTransferProof({ amount, file });
    if (invalid || !file) {
      setError(invalid || "Escolha o ficheiro do comprovativo.");
      return;
    }
    const declared = normalizeWeightMoney(amount) as string;
    const cleanReference = reference.trim();
    keyRef.current = keyForPayload(keyRef.current,
      `proof:${charge.id}:${declared}:${cleanReference}:${file.name}:${file.size}:${file.lastModified}`);
    const body = new FormData();
    body.set("declaredAmountMzn", declared);
    if (cleanReference) body.set("reference", cleanReference);
    body.set("file", file);
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await apiFetch(`${weightBase(orderId)}/charges/${charge.id}/transfer-proofs`, {
        method: "POST",
        headers: { "Idempotency-Key": keyRef.current.key },
        body,
      });
      onDone("Comprovativo enviado. Vamos confirmar a transferência e avisamos quando estiver validada.");
    } catch (failure) {
      setError(messageOf(failure, "Não foi possível enviar o comprovativo."));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-3 space-y-3 rounded-2xl p-4" style={{ background: "#FFF8F5" }}>
      <p className="text-sm font-bold" style={{ color: INK }}>Enviar comprovativo da transferência</p>
      {payTo}
      <p className="text-xs" style={{ color: MUTED }}>Transfira exactamente {money(charge.totalAmountMzn)} e indique o código da encomenda na mensagem da transferência.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="font-semibold">Valor transferido (MT) *</span>
          <input className={`${inputClass} mt-1.5`} style={{ borderColor: BORDER }} inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />
        </label>
        <label className="block text-sm">
          <span className="font-semibold">Referência da transacção</span>
          <input className={`${inputClass} mt-1.5`} style={{ borderColor: BORDER }} maxLength={100} value={reference} onChange={(event) => setReference(event.target.value)} />
        </label>
        <label className="block text-sm sm:col-span-2">
          <span className="font-semibold">Comprovativo (imagem ou PDF, até 10 MB) *</span>
          <input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" className="mt-1.5 block w-full text-sm" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
        </label>
      </div>
      {error ? <ClientFeedbackBanner tone="error" message={error} /> : null}
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={busy} aria-busy={busy} className={primaryButton} style={{ background: RED }}>{busy ? "A enviar…" : "Enviar comprovativo"}</button>
        <button type="button" disabled={busy} className={ghostButton} style={{ borderColor: BORDER, color: INK }} onClick={onCancel}>Fechar</button>
      </div>
    </form>
  );
}

type Open = { kind: "charge" } | { kind: "cancel" | "proof"; chargeId: number } | null;

export function OrderWeightSection({ orderId, order, payTo, onOrderChanged }: { orderId: number; order: Order; payTo?: ReactNode; onOrderChanged: () => void }) {
  const [view, setView] = useState<WeightView | null>(null);
  const [loadError, setLoadError] = useState("");
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [open, setOpen] = useState<Open>(null);
  const [confirmCode, setConfirmCode] = useState(false);
  const [codeBusy, setCodeBusy] = useState(false);
  const codeLock = useRef(false);

  const load = useCallback(async () => {
    try {
      const next = await apiFetch<WeightView>(weightBase(orderId));
      setView(next);
      setLoadError("");
      return next;
    } catch (failure) {
      setLoadError(messageOf(failure, "Não foi possível carregar os pacotes desta encomenda."));
      return null;
    }
  }, [orderId]);

  useEffect(() => {
    let active = true;
    apiFetch<WeightView>(weightBase(orderId))
      .then((next) => { if (active) { setView(next); setLoadError(""); } })
      .catch((failure) => { if (active) setLoadError(messageOf(failure, "Não foi possível carregar os pacotes desta encomenda.")); });
    return () => { active = false; };
  }, [orderId]);

  const done = useCallback((message: string) => {
    if (message) {
      setFeedback({ tone: "success", message });
      setOpen(null);
    }
    void load();
  }, [load]);

  async function regenerateCode() {
    if (codeBusy || codeLock.current) return;
    codeLock.current = true;
    setCodeBusy(true);
    try {
      await apiFetch(`${weightBase(orderId)}/pickup-code/regenerate`, { method: "POST" });
      setFeedback({ tone: "success", message: "Código novo criado. O código anterior já não serve para levantar." });
      setConfirmCode(false);
      void load();
    } catch (failure) {
      setFeedback({ tone: "error", message: messageOf(failure, "Não foi possível criar um código novo.") });
      setConfirmCode(false);
    } finally {
      codeLock.current = false;
      setCodeBusy(false);
    }
  }

  /** Abre o envio do comprovativo desta cobranca e leva o ecra ate la. */
  function openProof(chargeId: number) {
    setFeedback(null);
    setOpen({ kind: "proof", chargeId });
    window.setTimeout(() => document.getElementById(`weight-charge-${chargeId}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
  }

  const packages = view?.packages ?? [];
  const charges = view?.charges ?? [];
  const requests = view?.requests ?? [];

  return (
    <section id="peso" className="scroll-mt-24 rounded-[28px] border bg-white p-5 shadow-sm sm:p-6" style={{ borderColor: BORDER }} aria-labelledby="weight-section-title">
      <h2 id="weight-section-title" className="text-lg font-black" style={{ color: INK, fontFamily: "'Sora', sans-serif" }}>Peso da encomenda</h2>
      <p className="mt-1 text-sm" style={{ color: MUTED }}>{packages.length > 0 ? "Pague o peso, envie o comprovativo e escolha como quer receber." : "O peso e o valor aparecem aqui depois da pesagem."}</p>

      <div className="mt-4 space-y-4">
        {feedback ? <ClientFeedbackBanner tone={feedback.tone} message={feedback.message} /> : null}
        {loadError ? (
          <div className="space-y-3">
            <ClientFeedbackBanner tone="error" message={loadError} />
            <button type="button" className={ghostButton} style={{ borderColor: BORDER, color: INK }} onClick={() => void load()}>Tentar novamente</button>
          </div>
        ) : !view ? (
          <p className="text-sm" style={{ color: MUTED }}>A carregar os pacotes…</p>
        ) : (
          <>
            <WeightDueCard
              orderId={orderId}
              view={view}
              onPay={openProof}
              onRequested={async () => {
                const next = await load();
                const charge = weightDue(next).openCharge;
                if (charge) openProof(charge.id);
              }}
            />

            {charges.length ? (
            <div>
              <h3 className="text-base font-black" style={{ color: INK }}>{charges.length === 1 ? "Pagamento" : "Pagamentos"}</h3>
                <ul className="mt-2 space-y-3">
                  {charges.map((charge) => {
                    const payments = chargePayments(view, charge.id);
                    const items = (charge.items ?? []).filter((item) => item.active !== false);
                    return (
                      <li key={charge.id} id={`weight-charge-${charge.id}`} className="scroll-mt-24 rounded-2xl border p-4" style={{ borderColor: BORDER }}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-black" style={{ color: INK }}>Cobrança n.º {charge.chargeNo}</p>
                          <Pill {...weightChargeStatus(charge.status)} />
                        </div>
                        <p className="mt-2 text-xl font-black" style={{ color: RED, fontFamily: "'Sora', sans-serif" }}>{money(charge.totalAmountMzn)}</p>
                        {items.length ? (
                          <ul className="mt-2 space-y-1 text-sm">
                            {items.map((item, index) => (
                              <li key={`${charge.id}-${index}`} className="flex flex-wrap justify-between gap-2">
                                <span>{weightItemLabel(item)}{item.weightKg != null ? ` · ${formatKg(item.weightKg)}` : ""}</span>
                                <strong>{money(item.amountMzn)}</strong>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                        {charge.paidAt ? <p className="mt-1 text-sm" style={{ color: MUTED }}>Paga em {formatDate(charge.paidAt)}.</p> : null}
                        {charge.cancelReason ? <p className="mt-1 text-sm" style={{ color: MUTED }}>{charge.cancelReason}</p> : null}

                        {payments.length ? (
                          <ul className="mt-3 space-y-2">
                            {payments.map((payment) => (
                              <li key={payment.id} className="rounded-xl p-3 text-sm" style={{ background: "#F9FAFB" }}>
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span>
                                    {weightPaymentMethod(payment.method)}
                                    {payment.submittedAt ? ` · ${formatDate(payment.submittedAt)}` : ""}
                                    {payment.declaredAmountMzn != null ? ` · ${money(payment.declaredAmountMzn)}` : ""}
                                  </span>
                                  <Pill {...weightPaymentStatus(payment.status)} />
                                </div>
                                {payment.status === "REJECTED" && payment.reviewNote ? <p className="mt-1" style={{ color: "#B42318" }}>Motivo: {payment.reviewNote}</p> : null}
                                {payment.status === "VOIDED" && payment.voidReason ? <p className="mt-1" style={{ color: MUTED }}>Motivo: {payment.voidReason}</p> : null}
                              </li>
                            ))}
                          </ul>
                        ) : null}

                        {open && open.kind !== "charge" && open.chargeId === charge.id ? (
                          open.kind === "proof" ? (
                            <TransferProofForm orderId={orderId} charge={charge} payTo={payTo} onDone={done} onCancel={() => setOpen(null)} />
                          ) : (
                            <CancelRequestForm orderId={orderId} charge={charge} onDone={done} onCancel={() => setOpen(null)} />
                          )
                        ) : (canSendTransferProof(charge) || canRequestCancel(view, charge)) ? (
                          <div className="mt-3 flex flex-wrap gap-3">
                            {canSendTransferProof(charge) ? (
                              <button type="button" className={primaryButton} style={{ background: RED }} onClick={() => { setFeedback(null); setOpen({ kind: "proof", chargeId: charge.id }); }}>Enviar comprovativo</button>
                            ) : null}
                            {canRequestCancel(view, charge) ? (
                              <button type="button" className={ghostButton} style={{ borderColor: BORDER, color: "#B42318" }} onClick={() => { setFeedback(null); setOpen({ kind: "cancel", chargeId: charge.id }); }}>Pedir cancelamento</button>
                            ) : null}
                          </div>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
            </div>
            ) : null}

            <OrderHandoverChoice order={order} view={view} onChanged={() => { void load(); onOrderChanged(); }} />

            {showPickupCode(view) ? (
              <div className="rounded-2xl border p-4" style={{ borderColor: BORDER, background: "#FFF8F5" }}>
                <p className="text-xs font-black uppercase tracking-[0.14em]" style={{ color: MUTED }}>Código de levantamento</p>
                <p className="mt-1 text-2xl font-black tracking-[0.2em]" style={{ color: INK, fontFamily: "'Sora', sans-serif" }}>{view.pickupCode}</p>
                <p className="mt-1 text-xs" style={{ color: MUTED }}>Mostre este código na sede para levantar a sua encomenda. Se for outra pessoa, dê-lhe o código e peça-lhe que leve o BI.</p>
                <button type="button" disabled={codeBusy} className={`${ghostButton} mt-3`} style={{ borderColor: BORDER, color: INK }} onClick={() => setConfirmCode(true)}>Pedir código novo</button>
              </div>
            ) : pickupCodeAfterPayment(view) ? (
              <p className="rounded-2xl border p-4 text-sm" style={{ borderColor: BORDER, color: MUTED }}>O código para levantar na sede aparece aqui assim que confirmarmos o pagamento do peso.</p>
            ) : null}

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-black" style={{ color: INK }}>Pacotes{view.packageCount != null ? ` (${view.packageCount})` : ""}</h3>
                {view.totalWeightKg != null ? <span className="text-sm" style={{ color: MUTED }}>Peso total: <strong>{formatKg(view.totalWeightKg)}</strong></span> : null}
              </div>
              {packages.length === 0 ? (
                <p className="mt-2 rounded-2xl border border-dashed px-4 py-5 text-center text-sm" style={{ borderColor: BORDER, color: MUTED }}>{order.status === "ARRIVED" ? "A encomenda está na nossa sede e ainda não foi pesada. Por agora não tem de fazer nada." : "Ainda não chegou nenhum pacote desta encomenda."}</p>
              ) : (
                <ul className="mt-2 space-y-3">
                  {packages.map((pkg) => (
                    <li key={pkg.id} className="rounded-2xl border p-4" style={{ borderColor: BORDER, opacity: pkg.physicalStatus === "VOIDED" ? 0.7 : 1 }}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-black" style={{ color: INK }}>Pacote {pkg.packageNo}</p>
                        <Pill {...weightPackageStatus(pkg, Boolean(view.pickupBlockedByRefund))} />
                      </div>
                      <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                        <div><dt style={{ color: MUTED }}>Peso</dt><dd className="font-bold">{formatKg(pkg.weightKg)}</dd></div>
                        <div><dt style={{ color: MUTED }}>Valor</dt><dd className="font-black" style={{ color: RED }}>{money(pkg.amountMzn)}</dd></div>
                        <div><dt style={{ color: MUTED }}>Chegou</dt><dd className="font-bold">{pkg.receivedAt ? formatDate(pkg.receivedAt) : "--"}</dd></div>
                      </dl>
                      {hasScalePhoto(pkg) ? <ScalePhoto orderId={orderId} pkg={pkg} /> : null}
                    </li>
                  ))}
                </ul>
              )}
              {canRequestCharge(view) && requestablePackages(view).length > 1 ? (
                open?.kind === "charge" ? (
                  <ChargeRequestForm orderId={orderId} view={view} onDone={done} onCancel={() => setOpen(null)} />
                ) : (
                  <button type="button" className={`${ghostButton} mt-3`} style={{ borderColor: BORDER, color: INK }} onClick={() => { setFeedback(null); setOpen({ kind: "charge" }); }}>Pagar só alguns pacotes</button>
                )
              ) : null}
            </div>

            {requests.length ? (
              <div>
                <h3 className="text-base font-black" style={{ color: INK }}>Os seus pedidos</h3>
                <ul className="mt-2 space-y-2 text-sm">
                  {requests.map((request) => (
                    <li key={request.id} className="rounded-xl p-3" style={{ background: "#F9FAFB" }}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>{weightRequestTitle(request)}{request.createdAt ? ` · ${formatDate(request.createdAt)}` : ""}</span>
                        <Pill {...weightRequestStatus(request.status)} />
                      </div>
                      {request.status === "REJECTED" && request.outcomeNote ? <p className="mt-1" style={{ color: "#B42318" }}>{request.outcomeNote}</p> : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </>
        )}
      </div>

      <ClientConfirmDialog
        open={confirmCode}
        title="Pedir um código novo?"
        message="O código actual deixa de servir de imediato. Use só o código novo para levantar os pacotes."
        confirmLabel="Criar código novo"
        pending={codeBusy}
        onCancel={() => (codeBusy ? undefined : setConfirmCode(false))}
        onConfirm={() => void regenerateCode()}
      />
    </section>
  );
}
