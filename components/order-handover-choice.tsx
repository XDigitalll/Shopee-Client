"use client";

// Fase 3.14: depois da pesagem, o cliente escolhe entre entrega e levantamento na sede. O backend confirma o dono, o
// peso, a morada e se ainda se pode escolher. Escolher nunca conta como pagamento.

import { useRef, useState, type FormEvent } from "react";

import { ClientConfirmDialog, ClientFeedbackBanner } from "@/components/client-feedback-state";
import { ApiRequestError, apiFetch } from "@/lib/api-client";
import { formatDate } from "@/lib/format";
import {
  handoverChoiceTitle,
  handoverNextStep,
  handoverStage,
  keyForPayload,
  usableOrderAddress,
  weightBase,
  type HandoverChoice,
  type WeightView,
} from "@/lib/order-weight";
import type { Order } from "@/lib/types";

const RED = "#E8431A";
const BORDER = "#F2D4CC";
const MUTED = "#6B7280";
const INK = "#1A1410";

const primaryButton = "min-h-12 w-full rounded-2xl px-4 py-3 text-sm font-black text-white disabled:opacity-60 sm:w-auto";
const ghostButton = "min-h-12 w-full rounded-2xl border px-4 py-3 text-sm font-bold disabled:opacity-60 sm:w-auto";
const inputClass = "mt-1.5 w-full rounded-2xl border px-4 py-3 text-sm outline-none";

const REVIEWING = "O peso ou o valor desta encomenda está a ser revisto. Actualizámos os dados; tente escolher daqui a pouco.";

const ADDRESS_FIELDS = [
  ["label", "Nome da morada (por exemplo, Casa)"],
  ["city", "Cidade"],
  ["neighborhood", "Bairro"],
  ["street", "Rua ou avenida"],
  ["houseNumber", "Casa ou apartamento (opcional)"],
  ["reference", "Ponto de referência"],
] as const;

type Draft = Record<(typeof ADDRESS_FIELDS)[number][0], string>;
type AddressSource = "order" | "new" | number;

export function OrderHandoverChoice({ order, view, onChanged }: { order: Order; view: WeightView; onChanged: () => void }) {
  const [step, setStep] = useState<"closed" | "options" | "address" | "pickup">("closed");
  // Morada já gravada na encomenda nesta visita: se a escolha falhar depois, repetir não cria a morada outra vez.
  const [savedAddress, setSavedAddress] = useState<string | null>(null);
  const [source, setSource] = useState<AddressSource | null>(null);
  const [draft, setDraft] = useState<Draft>({ label: "Casa", city: "Maputo", neighborhood: "", street: "", houseNumber: "", reference: "" });
  const [saveToProfile, setSaveToProfile] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const keyRef = useRef<{ signature: string; key: string } | null>(null);

  const stage = handoverStage(view);
  const handover = view.handover;
  if (stage === "hidden" || !handover) return null;

  const choice = handover.choice ?? null;
  const currentAddress = savedAddress ?? usableOrderAddress(order);
  const addresses = order.savedAddresses ?? [];
  const selected: AddressSource = source ?? (currentAddress ? "order" : addresses[0]?.id ?? "new");

  async function run(work: () => Promise<void>) {
    if (busy || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await work();
      setStep("closed");
      onChanged();
    } catch (failure) {
      if (failure instanceof ApiRequestError && failure.status === 409) {
        setError(REVIEWING);
        onChanged();
      } else if (failure instanceof ApiRequestError && failure.code === "VERIFICATION_REQUIRED") {
        setError("Confirme primeiro o seu email ou telefone no perfil. Depois volte aqui para escolher.");
      } else {
        setError(failure instanceof Error && failure.message ? failure.message : "Não foi possível registar a sua escolha.");
      }
      setStep((current) => (current === "pickup" ? "options" : current));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function send(next: HandoverChoice) {
    // A escolha anterior entra na assinatura: ir e voltar (entrega → sede → entrega) é um pedido novo, não uma repetição.
    keyRef.current = keyForPayload(keyRef.current, `handover:${choice ?? "none"}:${handover?.chosenAt ?? ""}:${next}`);
    await apiFetch(`${weightBase(order.id)}/handover-choice`, {
      method: "POST",
      headers: { "Idempotency-Key": keyRef.current.key },
      body: JSON.stringify({ choice: next }),
    });
  }

  function submitDelivery(event: FormEvent) {
    event.preventDefault();
    if (selected === "new" && ADDRESS_FIELDS.some(([key]) => key !== "houseNumber" && !draft[key].trim())) {
      setError("Preencha o nome, a cidade, o bairro, a rua e o ponto de referência.");
      return;
    }
    void run(async () => {
      if (selected !== "order") {
        const updated = selected === "new"
          ? await apiFetch<Order>(`orders/${order.id}/delivery-address/create`, {
            method: "POST",
            body: JSON.stringify({ saveToProfile, address: { ...draft, googleMapsLink: "", defaultAddress: saveToProfile && addresses.length === 0 } }),
          })
          : await apiFetch<Order>(`orders/${order.id}/delivery-address/select`, { method: "POST", body: JSON.stringify({ addressId: selected }) });
        setSavedAddress(usableOrderAddress(updated) || null);
        setSource("order");
      }
      await send("DELIVERY");
    });
  }

  const choosing = stage === "open" && (choice === null || step !== "closed");

  return (
    <div className="rounded-2xl border p-4" style={{ borderColor: BORDER, background: "#FFF8F5" }} aria-live="polite">
      <h3 className="text-base font-black" style={{ color: INK, fontFamily: "'Sora', sans-serif" }}>Como quer receber a encomenda?</h3>

      {stage === "waiting" ? (
        <p className="mt-2 text-sm" style={{ color: MUTED }}>
          {handover.weighingComplete
            ? "Já pesámos os seus pacotes. Pode escolher assim que o valor a pagar estiver criado."
            : "Estamos a pesar os seus pacotes. Assim que terminarmos, pode escolher entre entrega e levantamento."}
        </p>
      ) : null}

      {choice ? (
        <div className="mt-3 rounded-2xl border bg-white p-4" style={{ borderColor: "#BBF7D0" }}>
          <p className="text-sm font-black" style={{ color: "#166534" }}>✓ {handoverChoiceTitle(choice)}</p>
          {handover.chosenAt ? <p className="mt-1 text-xs" style={{ color: MUTED }}>Escolha registada em {formatDate(handover.chosenAt)}.</p> : null}
          {choice === "DELIVERY" && currentAddress ? <p className="mt-2 text-sm" style={{ color: INK }}>{currentAddress}</p> : null}
          <p className="mt-2 text-sm" style={{ color: MUTED }}>{handoverNextStep(handover)}</p>
          {stage === "open" && step === "closed" ? (
            <button type="button" className={`${ghostButton} mt-3`} style={{ borderColor: BORDER, color: INK }} onClick={() => { setError(""); setStep("options"); }}>
              Mudar escolha ou morada
            </button>
          ) : null}
        </div>
      ) : null}

      {error ? <div className="mt-3"><ClientFeedbackBanner tone="error" message={error} /></div> : null}

      {choosing && step !== "address" ? (
        <>
          <p className="mt-2 text-sm" style={{ color: MUTED }}>
            {handover.paymentSettled ? "O peso já está pago. Falta só escolher." : "Pode escolher já. A escolha não substitui o pagamento do peso."}
          </p>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row">
            <button type="button" disabled={busy} className={primaryButton} style={{ background: RED }} onClick={() => { setError(""); setStep("address"); }}>Solicitar delivery</button>
            <button type="button" disabled={busy} className={ghostButton} style={{ borderColor: RED, color: RED, background: "white" }} onClick={() => { setError(""); setStep("pickup"); }}>Vou levantar na sede</button>
            {choice ? <button type="button" disabled={busy} className={ghostButton} style={{ borderColor: BORDER, color: INK }} onClick={() => setStep("closed")}>Fechar</button> : null}
          </div>
        </>
      ) : null}

      {choosing && step === "address" ? (
        <form onSubmit={submitDelivery} className="mt-3 space-y-3">
          <fieldset className="space-y-2" disabled={busy}>
            <legend className="text-sm font-black" style={{ color: INK }}>Confirme a morada de entrega</legend>
            {currentAddress ? <AddressOption name={`handover-${order.id}`} checked={selected === "order"} onSelect={() => setSource("order")} title="Morada desta encomenda" detail={currentAddress} /> : null}
            {addresses.map((address) => (
              <AddressOption key={address.id} name={`handover-${order.id}`} checked={selected === address.id} onSelect={() => setSource(address.id)} title={address.label} detail={address.fullAddress} />
            ))}
            <AddressOption name={`handover-${order.id}`} checked={selected === "new"} onSelect={() => setSource("new")} title="Outra morada" detail="Escrever uma morada nova" />
          </fieldset>
          {selected === "new" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {ADDRESS_FIELDS.map(([key, label]) => (
                <label key={key} className="block text-sm">
                  <span className="font-semibold">{label}</span>
                  <input className={inputClass} style={{ borderColor: BORDER, background: "white" }} maxLength={150} value={draft[key]} onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.value }))} />
                </label>
              ))}
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <input type="checkbox" checked={saveToProfile} onChange={(event) => setSaveToProfile(event.target.checked)} />
                Guardar no perfil
              </label>
            </div>
          ) : null}
          <p className="text-xs" style={{ color: MUTED }}>
            A entrega avança depois de confirmarmos o pagamento do peso. A taxa de entrega é à parte: a equipa informa o valor e paga-a no momento da entrega.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <button type="submit" disabled={busy} aria-busy={busy} className={primaryButton} style={{ background: RED }}>{busy ? "A registar…" : "Confirmar entrega nesta morada"}</button>
            <button type="button" disabled={busy} className={ghostButton} style={{ borderColor: BORDER, color: INK }} onClick={() => { setError(""); setStep(choice ? "options" : "closed"); }}>Voltar</button>
          </div>
        </form>
      ) : null}

      <ClientConfirmDialog
        open={step === "pickup"}
        title="Levantar na nossa sede?"
        message="Não será feita nenhuma entrega. Só entregamos pacotes com o peso pago. Avisamos quando a encomenda estiver pronta: traga o código de levantamento que aparece nesta página."
        confirmLabel="Vou levantar na sede"
        pending={busy}
        onCancel={() => (busy ? undefined : setStep(choice ? "options" : "closed"))}
        onConfirm={() => void run(() => send("STORE_PICKUP"))}
      />
    </div>
  );
}

function AddressOption({ name, checked, onSelect, title, detail }: { name: string; checked: boolean; onSelect: () => void; title: string; detail: string }) {
  return (
    <label className="flex cursor-pointer gap-3 rounded-2xl border bg-white p-3 text-sm" style={{ borderColor: checked ? RED : BORDER }}>
      <input type="radio" name={name} checked={checked} onChange={onSelect} />
      <span className="min-w-0">
        <strong className="block" style={{ color: INK }}>{title}</strong>
        <span className="break-words" style={{ color: MUTED }}>{detail}</span>
      </span>
    </label>
  );
}
