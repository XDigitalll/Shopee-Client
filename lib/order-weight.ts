// Cobranca por peso (fase 3.9), lado do cliente: tipos e regras de apresentacao.
// Nenhum valor e calculado aqui: pesos, valores, estados e permissoes vem do backend, que repete todas as verificacoes.
// As funcoes "can*" so escondem botoes que o backend recusaria de qualquer forma.

export type WeightAmount = number | string | null | undefined;

export type WeightPhoto = { id: number; kind?: string | null; uploadedAt?: string | null };

export type WeightPackage = {
  id: number;
  packageNo: number;
  physicalStatus?: string | null;
  billingStatus?: string | null;
  pickupStatus?: string | null;
  readyForPickup?: boolean | null;
  receivedAt?: string | null;
  correctionPending?: boolean | null;
  weightKg?: WeightAmount;
  ratePerKg?: WeightAmount;
  amountMzn?: WeightAmount;
  photos?: WeightPhoto[] | null;
};

export type WeightChargeItem = {
  type?: string | null;
  packageNo?: number | null;
  weightKg?: WeightAmount;
  ratePerKg?: WeightAmount;
  amountMzn?: WeightAmount;
  active?: boolean;
};

export type WeightCharge = {
  id: number;
  chargeNo: number;
  status?: string | null;
  createdAt?: string | null;
  paidAt?: string | null;
  cancelledAt?: string | null;
  totalAmountMzn?: WeightAmount;
  items?: WeightChargeItem[] | null;
  cancelReason?: string | null;
};

export type WeightPayment = {
  id: number;
  chargeId: number;
  method?: string | null;
  status?: string | null;
  submittedAt?: string | null;
  declaredAmountMzn?: WeightAmount;
  receivedAmountMzn?: WeightAmount;
  transactionReference?: string | null;
  reviewNote?: string | null;
  voidReason?: string | null;
};

export type WeightRequest = {
  id: number;
  kind?: string | null;
  channel?: string | null;
  status?: string | null;
  packageNos?: number[] | null;
  targetChargeId?: number | null;
  reason?: string | null;
  outcomeNote?: string | null;
  createdAt?: string | null;
  decidedAt?: string | null;
};

export type WeightPickup = {
  id: number;
  pickedUpAt?: string | null;
  recipientName?: string | null;
  packageCount?: number | null;
  kind?: string | null;
};

export type WeightMinimum = { minimumAmountMzn?: WeightAmount; referenceWeightKg?: WeightAmount; topUpDueMzn?: WeightAmount };

/** Vista da encomenda por peso que o backend devolve ao dono (campos a null = nao visiveis). */
export type WeightView = {
  orderId: number;
  orderCode?: string | null;
  packageCount?: number | null;
  packagesAwaitingPickup?: number | null;
  allPackagesReceivedAt?: string | null;
  totalWeightKg?: WeightAmount;
  packages?: WeightPackage[] | null;
  minimum?: WeightMinimum | null;
  charges?: WeightCharge[] | null;
  payments?: WeightPayment[] | null;
  pickups?: WeightPickup[] | null;
  pickupCode?: string | null;
  requests?: WeightRequest[] | null;
  /** Encomenda cancelada com devolução do peso pedida ou paga: nenhum pacote é entregue. */
  pickupBlockedByRefund?: boolean | null;
  /** Fase 3.14: escolha entre entrega e levantamento, depois de pesada a encomenda. */
  handover?: WeightHandover | null;
};

export type HandoverChoice = "DELIVERY" | "STORE_PICKUP";

export type WeightHandover = {
  weighingComplete?: boolean | null;
  /** Peso pago ou dispensado. Escolher a modalidade nunca conta como pagamento. */
  paymentSettled?: boolean | null;
  choice?: HandoverChoice | null;
  chosenAt?: string | null;
  /** null = pode escolher agora (o texto e para a equipa; ao cliente mostra-se a explicacao deste ficheiro). */
  choiceProblem?: string | null;
};

export type WeightTone = "neutral" | "info" | "success" | "warning" | "danger";
type Meta = { label: string; tone: WeightTone };

const CHARGE_STATUS: Record<string, Meta> = {
  AWAITING_PAYMENT: { label: "Por pagar", tone: "warning" },
  PAYMENT_SUBMITTED: { label: "Comprovativo em análise", tone: "info" },
  PAID: { label: "Paga", tone: "success" },
  CANCELLED: { label: "Cancelada", tone: "neutral" },
};

const PAYMENT_STATUS: Record<string, Meta> = {
  SUBMITTED: { label: "Em análise", tone: "info" },
  CONFIRMED: { label: "Confirmado", tone: "success" },
  REJECTED: { label: "Recusado", tone: "danger" },
  VOIDED: { label: "Anulado", tone: "neutral" },
};

const PAYMENT_METHOD: Record<string, string> = {
  BANK_TRANSFER: "Transferência",
  COUNTER: "No balcão",
  COURIER: "Ao estafeta",
};

const REQUEST_STATUS: Record<string, Meta> = {
  EXECUTED: { label: "Feito", tone: "success" },
  REJECTED: { label: "Não foi possível", tone: "danger" },
  PENDING_FINANCE: { label: "Em análise pela equipa", tone: "info" },
};

const ITEM_TYPE: Record<string, string> = {
  MINIMUM_TOP_UP: "Acerto da taxa mínima",
  SETTLEMENT: "Acerto de diferença",
};

function fallback(status?: string | null): Meta {
  return { label: status ? status.replaceAll("_", " ").toLowerCase() : "--", tone: "neutral" };
}

export function weightChargeStatus(status?: string | null): Meta {
  return (status && CHARGE_STATUS[status]) || fallback(status);
}

export function weightPaymentStatus(status?: string | null): Meta {
  return (status && PAYMENT_STATUS[status]) || fallback(status);
}

export function weightPaymentMethod(method?: string | null) {
  return (method && PAYMENT_METHOD[method]) || "--";
}

export function weightRequestStatus(status?: string | null): Meta {
  return (status && REQUEST_STATUS[status]) || fallback(status);
}

export function weightRequestTitle(request: WeightRequest) {
  if (request.kind === "CANCEL_CHARGE") return "Pedido de cancelamento";
  const numbers = request.packageNos ?? [];
  return numbers.length ? `Pedido de cobrança · pacote(s) ${numbers.join(", ")}` : "Pedido de cobrança · acerto da taxa mínima";
}

export function weightItemLabel(item: WeightChargeItem) {
  if (item.type === "PACKAGE") return item.packageNo ? `Pacote ${item.packageNo}` : "Pacote";
  return (item.type && ITEM_TYPE[item.type]) || "Outro";
}

/** Estado do pacote em palavras do cliente (o mais importante primeiro). */
export function weightPackageStatus(pkg: WeightPackage, pickupBlocked = false): Meta {
  if (pkg.physicalStatus === "VOIDED") return { label: "Anulado", tone: "neutral" };
  if (pkg.pickupStatus === "PICKED_UP") return { label: "Entregue", tone: "success" };
  if (pkg.correctionPending) return { label: "Peso em revisão", tone: "info" };
  if (pickupBlocked && (pkg.billingStatus === "PAID" || pkg.billingStatus === "PAYMENT_WAIVED")) {
    const label = pkg.billingStatus === "PAID" ? "Pago" : "Pagamento dispensado";
    return { label: `${label} — entrega suspensa (devolução do peso)`, tone: "warning" };
  }
  if (pkg.billingStatus === "PAID") return { label: "Pago — pronto a levantar", tone: "success" };
  if (pkg.billingStatus === "PAYMENT_WAIVED") return { label: "Pagamento dispensado", tone: "success" };
  if (pkg.billingStatus === "IN_CHARGE") return { label: "Numa cobrança", tone: "warning" };
  return { label: "Por cobrar", tone: "warning" };
}

export function toWeightAmount(value: WeightAmount): number | null {
  if (value === null || value === undefined || value === "") return null;
  const amount = typeof value === "number" ? value : Number(value);
  return Number.isFinite(amount) ? amount : null;
}

export function formatKg(value: WeightAmount) {
  const amount = toWeightAmount(value);
  return amount === null ? "--" : `${amount.toLocaleString("pt-PT", { minimumFractionDigits: 0, maximumFractionDigits: 3 })} kg`;
}

/** Pacotes que o cliente pode pedir para cobrar: recebidos, por cobrar e sem correccao pendente. */
export function requestablePackages(view: WeightView | null | undefined) {
  return (view?.packages ?? []).filter((pkg) => pkg.physicalStatus === "RECEIVED" && pkg.billingStatus === "UNBILLED"
    && !pkg.correctionPending);
}

export function minimumTopUpDue(view: WeightView | null | undefined) {
  const amount = toWeightAmount(view?.minimum?.topUpDueMzn);
  return amount !== null && amount > 0 ? amount : 0;
}

export function canRequestCharge(view: WeightView | null | undefined) {
  return requestablePackages(view).length > 0 || minimumTopUpDue(view) > 0;
}

function pendingCancel(view: WeightView | null | undefined, chargeId: number) {
  return (view?.requests ?? []).some((request) => request.kind === "CANCEL_CHARGE" && request.targetChargeId === chargeId
    && request.status === "PENDING_FINANCE");
}

/** Cancelamento: so cobrancas abertas e sem outro pedido de cancelamento em analise. */
export function canRequestCancel(view: WeightView | null | undefined, charge: WeightCharge) {
  return (charge.status === "AWAITING_PAYMENT" || charge.status === "PAYMENT_SUBMITTED") && !pendingCancel(view, charge.id);
}

/** Comprovativo de transferencia: so cobrancas por pagar (com um comprovativo em analise, espera-se a resposta). */
export function canSendTransferProof(charge: WeightCharge) {
  return charge.status === "AWAITING_PAYMENT";
}

export function chargePayments(view: WeightView | null | undefined, chargeId: number) {
  return (view?.payments ?? []).filter((payment) => payment.chargeId === chargeId);
}

export function hasScalePhoto(pkg: WeightPackage) {
  return (pkg.photos ?? []).length > 0;
}

/**
 * O codigo so serve para levantar na sede: aparece quando o cliente escolheu levantar e ha pelo menos um pacote pago (ou
 * dispensado) a espera dele. Na entrega em casa o estafeta nao o pede.
 */
export function showPickupCode(view: WeightView | null | undefined) {
  return Boolean(view?.pickupCode) && view?.handover?.choice === "STORE_PICKUP" && !view.pickupBlockedByRefund
    && (view.packages ?? []).some((pkg) => pkg.readyForPickup === true && pkg.pickupStatus === "AWAITING_PICKUP");
}

/** Escolheu levantar mas ainda nao pagou: diz-lhe que o codigo aparece depois do pagamento. */
export function pickupCodeAfterPayment(view: WeightView | null | undefined) {
  return view?.handover?.choice === "STORE_PICKUP" && !view.handover.paymentSettled && !showPickupCode(view)
    && !view.pickupBlockedByRefund && Number(view.packagesAwaitingPickup ?? 0) > 0;
}

/**
 * Escolha entre entrega e levantamento:
 * - "hidden": ainda nao ha nada a dizer (nao chegou nenhum pacote);
 * - "waiting": chegou, mas o peso ou o valor ainda nao estao fechados;
 * - "open": pode escolher (ou mudar a escolha);
 * - "locked": ja escolheu e a encomenda avancou, ou o valor esta a ser revisto.
 */
export type HandoverStage = "hidden" | "waiting" | "open" | "locked";

export function handoverStage(view: WeightView | null | undefined): HandoverStage {
  const handover = view?.handover;
  if (!handover) return "hidden";
  if (!handover.choiceProblem) return "open";
  if (handover.choice) return "locked";
  const waitingHere = Number(view?.packageCount ?? 0) > 0 && Number(view?.packagesAwaitingPickup ?? 0) > 0;
  return waitingHere ? "waiting" : "hidden";
}

/**
 * O que o cliente deve pelo peso neste momento, somando valores do backend: pacotes ainda sem cobranca, acerto da taxa
 * minima e cobrancas por pagar. known = false enquanto algum valor nao for certo (nunca se mostra um total incompleto).
 */
export function weightDue(view: WeightView | null | undefined) {
  const packages = (view?.packages ?? []).filter((pkg) => pkg.physicalStatus !== "VOIDED");
  const cents = (value: WeightAmount) => Math.round((toWeightAmount(value) ?? 0) * 100);
  const unbilled = requestablePackages(view);
  const open = (view?.charges ?? []).filter((charge) => charge.status === "AWAITING_PAYMENT");
  const sum = unbilled.reduce((total, pkg) => total + cents(pkg.amountMzn), 0) + Math.round(minimumTopUpDue(view) * 100)
    + open.reduce((total, charge) => total + cents(charge.totalAmountMzn), 0);
  const known = !packages.some((pkg) => pkg.correctionPending)
    && unbilled.every((pkg) => toWeightAmount(pkg.amountMzn) !== null)
    && open.every((charge) => toWeightAmount(charge.totalAmountMzn) !== null);
  return {
    weighed: packages.length > 0,
    known,
    dueMzn: sum / 100,
    inReview: (view?.charges ?? []).some((charge) => charge.status === "PAYMENT_SUBMITTED"),
    openCharge: open[0] ?? null,
    unbilled,
    /** Ainda pode chegar mais algum pacote desta encomenda. */
    mayGrow: packages.length > 0 && !view?.allPackagesReceivedAt,
  };
}

/** weightKg e amountMzn: para mostrar em grande; null = ainda nao se mostram. */
export type ArrivalCard = { title: string; text: string; action: string | null; weightKg?: WeightAmount; amountMzn?: number | null };

/**
 * Cartao da encomenda por peso que esta na sede, na lista de pedidos: diz so o que ja e verdade. Antes da pesagem nao
 * promete peso nem pede escolhas. null = nada a dizer (ex.: todos os pacotes ja levantados).
 */
export function arrivalCard(view: WeightView | null | undefined): ArrivalCard | null {
  const arrived = "A tua encomenda chegou à nossa sede";
  if (!view) return { title: arrived, text: "Vê no extrato em que ponto está a pesagem.", action: "Ver extrato" };
  if (Number(view.packageCount ?? 0) === 0) {
    return { title: arrived, text: "Ainda vamos pesá-la. Não tens de fazer nada por agora: o peso e o valor aparecem aqui quando estiverem prontos.", action: null };
  }
  const stage = handoverStage(view);
  if (stage === "hidden") return null;
  const due = weightDue(view);
  const values = { weightKg: view.totalWeightKg ?? null, amountMzn: due.known && due.dueMzn > 0 ? due.dueMzn : null };
  if (stage === "waiting") {
    if (due.inReview) return { title: "Comprovativo em análise", text: "Estamos a confirmar o pagamento do peso.", action: "Ver peso e valor", ...values };
    return {
      title: "Já pesámos a tua encomenda",
      text: due.mayGrow
        ? "Estamos a confirmar se chegaram todos os pacotes. Se chegar mais algum, o valor dele soma-se a este."
        : "Paga o peso e depois escolhes entre entrega e levantamento na sede.",
      action: "Ver peso e valor",
      ...values,
    };
  }
  const handover = view.handover!;
  if (!handover.choice) {
    return handover.paymentSettled
      ? { title: "O peso está pago", text: "Falta só escolheres entre entrega e levantamento na sede.", action: "Escolher como receber", weightKg: values.weightKg }
      : { title: "Já pesámos a tua encomenda", text: "Paga o peso e escolhe entre entrega e levantamento na sede.", action: "Pagar e escolher", ...values };
  }
  const chosen = `${handoverChoiceTitle(handover.choice)}.`;
  if (handover.paymentSettled) return { title: "O peso está pago", text: `${chosen} A equipa está a preparar a tua encomenda.`, action: "Ver extrato" };
  if (due.inReview) {
    return { title: "Comprovativo em análise", text: `${chosen} Estamos a confirmar o pagamento do peso.`, action: "Ver extrato" };
  }
  return { title: "Falta pagar o peso", text: `${chosen} A encomenda só sai depois de confirmarmos o pagamento.`, action: "Pagar o peso", ...values };
}

export function handoverChoiceTitle(choice: HandoverChoice) {
  return choice === "DELIVERY" ? "Entrega na sua morada" : "Levantamento na nossa sede";
}

/** O que acontece a seguir, conforme a escolha e o pagamento. */
export function handoverNextStep(handover: WeightHandover) {
  if (handover.choice === "DELIVERY") {
    return handover.paymentSettled
      ? "O peso está pago. A equipa vai preparar a entrega e combinar consigo."
      : "Falta pagar o peso. A entrega só avança depois de confirmarmos o pagamento.";
  }
  return handover.paymentSettled
    ? "O peso está pago. Avisamos quando a encomenda estiver pronta. Traga o código de levantamento."
    : "Falta pagar o peso. Só entregamos no balcão os pacotes pagos. Traga o código de levantamento.";
}

type OrderAddress = {
  deliveryCity?: string | null;
  deliveryNeighborhood?: string | null;
  deliveryStreet?: string | null;
  houseNumber?: string | null;
  deliveryReference?: string | null;
};

/** Morada completa e real da encomenda, em texto; "" se faltar algum campo ou ainda estiver «A confirmar». */
export function usableOrderAddress(order: OrderAddress | null | undefined) {
  const required = [order?.deliveryCity, order?.deliveryNeighborhood, order?.deliveryStreet, order?.deliveryReference]
    .map((value) => String(value ?? "").trim());
  const placeholder = (value: string) => !value || value.toLowerCase().startsWith("a confirmar") || value.toLowerCase() === "n/a";
  if (required.some(placeholder)) return "";
  const [city, neighborhood, street, reference] = required;
  return `${[street, String(order?.houseNumber ?? "").trim(), neighborhood, city].filter(Boolean).join(", ")} (${reference})`;
}

export const CANCEL_REASON_MIN = 5;
export const PROOF_MAX_BYTES = 10 * 1024 * 1024;

export function validateCancelReason(reason: string) {
  return reason.trim().length >= CANCEL_REASON_MIN ? "" : `Explique o motivo (pelo menos ${CANCEL_REASON_MIN} caracteres).`;
}

/** Valor em MZN com no maximo 2 casas decimais; aceita virgula. Devolve o texto normalizado ou null. */
export function normalizeWeightMoney(value: string) {
  const text = value.trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  return Number(text) > 0 ? text : null;
}

export function validateTransferProof(values: { amount: string; file: { size: number } | null }) {
  if (!normalizeWeightMoney(values.amount)) return "Indique o valor transferido (por exemplo 850 ou 850,50).";
  if (!values.file) return "Escolha o ficheiro do comprovativo.";
  if (values.file.size > PROOF_MAX_BYTES) return "O ficheiro é grande demais (máximo 10 MB).";
  return "";
}

export function newWeightIdempotencyKey() {
  return `w39-${crypto.randomUUID().replaceAll("-", "")}`;
}

/**
 * Chave anti-duplicacao estavel para o mesmo pedido: repetir os mesmos dados (duplo clique, falha de rede) reutiliza a
 * chave e o backend devolve a mesma resposta; dados diferentes geram uma chave nova.
 */
export function keyForPayload(previous: { signature: string; key: string } | null, signature: string) {
  if (previous && previous.signature === signature) return previous;
  return { signature, key: newWeightIdempotencyKey() };
}

export function weightBase(orderId: number) {
  return `orders/${orderId}/weight`;
}

export function weightScalePhotoUrl(orderId: number, packageId: number) {
  return `/api/xdigital/orders/${orderId}/weight/packages/${packageId}/scale-photo`;
}
