// Tipos e regras de apresentacao da facturacao da encomenda (E7), lado do cliente.
// Nenhum valor e calculado aqui: precos, totais, prazos e permissoes vem do backend.
// As funcoes "can*" so escondem botoes que o backend recusaria de qualquer forma.

export type Amount = number | string | null | undefined;

export type BillingLinePrice = {
  pricingVersion?: number | null;
  currency?: string | null;
  /** Cotacao com varias rotas: grupo (origem) do produto. */
  routeGroupNo?: number | null;
  unitPriceOrigin?: Amount;
  productAmountMzn?: Amount;
  shippingMzn?: Amount;
  riskMzn?: Amount;
  customsMzn?: Amount;
  commissionMzn?: Amount;
  urgentMzn?: Amount;
  totalMzn?: Amount;
};

export type BillingLine = {
  id: number;
  lineNo: number;
  link?: string | null;
  store?: string | null;
  quantity: number;
  description?: string | null;
  photoUrls?: string[] | null;
  status: string;
  removedAt?: string | null;
  removalReason?: string | null;
  price?: BillingLinePrice | null;
};

export type BillingAdjustment = {
  id: number;
  lineId: number;
  lineNo: number;
  currency?: string | null;
  quantity: number;
  oldUnitPriceOrigin?: Amount;
  newUnitPriceOrigin?: Amount;
  changePercent?: Amount;
  differenceMzn?: Amount;
  outcome: string;
  decisionDeadline?: string | null;
  decidedAt?: string | null;
  createdAt?: string | null;
};

export type BillingProof = {
  id: number;
  status: string;
  paymentMethod?: string | null;
  declaredAmount?: Amount;
  expectedAmount?: Amount;
  submittedAt?: string | null;
  reviewNote?: string | null;
};

export type BillingCharge = {
  id: number;
  chargeNo: number;
  reasonType: string;
  adjustmentId?: number | null;
  lineId?: number | null;
  lineNo?: number | null;
  amount?: Amount;
  currency?: string | null;
  status: string;
  dueAt?: string | null;
  createdAt?: string | null;
  paidAt?: string | null;
  expiredAt?: string | null;
  cancelledAt?: string | null;
  cancelReason?: string | null;
  proofs: BillingProof[];
};

export type BillingRefundDestination = {
  id: number;
  method: string;
  masked?: string | null;
  source: string;
  status: string;
  confirmedAt?: string | null;
};

export type BillingRefund = {
  id: number;
  refundNo: number;
  amount?: Amount;
  status: string;
  approvedAt?: string | null;
  paidAt?: string | null;
  paidReference?: string | null;
  destination?: BillingRefundDestination | null;
  destinationConfirmationRequired: boolean;
};

export type LineRemovalResult = {
  lineId: number;
  pricingVersion?: number | null;
  previousTotal?: Amount;
  newTotal?: Amount;
};

export type BillingTone = "neutral" | "info" | "success" | "warning" | "danger";

const STATUS: Record<string, { label: string; tone: BillingTone }> = {
  ACTIVE: { label: "Na encomenda", tone: "success" },
  REMOVED_BY_CUSTOMER: { label: "Retirado por si", tone: "neutral" },
  REMOVED_BY_ADMIN: { label: "Retirado pela equipa", tone: "neutral" },
  UNAVAILABLE: { label: "Indisponível", tone: "neutral" },
  PRICE_DECREASE: { label: "O preço desceu a seu favor", tone: "success" },
  CUSTOMER_DECISION_PENDING: { label: "Precisa da sua decisão", tone: "warning" },
  CUSTOMER_ACCEPTED: { label: "Aceitou pagar a diferença", tone: "success" },
  CUSTOMER_REMOVED: { label: "Retirou o produto", tone: "neutral" },
  EXPIRED_REMOVED: { label: "Prazo terminou: produto retirado", tone: "neutral" },
  CANCELLED: { label: "Anulado", tone: "neutral" },
  AWAITING_PAYMENT: { label: "A aguardar pagamento", tone: "warning" },
  PROOF_SUBMITTED: { label: "Comprovativo em análise", tone: "info" },
  PAID: { label: "Pago", tone: "success" },
  EXPIRED: { label: "Prazo terminado", tone: "danger" },
  WAIVED: { label: "Não precisa de pagar", tone: "success" },
  SUBMITTED: { label: "Em análise", tone: "info" },
  APPROVED: { label: "Aprovado", tone: "success" },
  REJECTED: { label: "Rejeitado", tone: "danger" },
  REQUESTED: { label: "Em análise", tone: "info" },
  PROCESSING: { label: "A ser enviado", tone: "info" },
  PROPOSED: { label: "Por confirmar", tone: "warning" },
  CONFIRMED: { label: "Confirmado", tone: "success" },
};

export function billingStatus(status?: string | null): { label: string; tone: BillingTone } {
  if (!status) return { label: "--", tone: "neutral" };
  return STATUS[status] ?? { label: status.replaceAll("_", " ").toLowerCase(), tone: "neutral" };
}

/** Estado do reembolso em palavras do cliente (sem motivos internos). */
export function refundStatusText(refund: Pick<BillingRefund, "status" | "destinationConfirmationRequired">) {
  if (refund.status === "APPROVED") {
    return refund.destinationConfirmationRequired
      ? { label: "Aprovado — confirme o número de destino", tone: "warning" as const }
      : { label: "Aprovado — a aguardar envio", tone: "info" as const };
  }
  if (refund.status === "PAID") return { label: "Enviado", tone: "success" as const };
  if (refund.status === "REJECTED") return { label: "Não aprovado", tone: "danger" as const };
  return billingStatus(refund.status);
}

const DESTINATION_METHODS: Record<string, string> = {
  MPESA: "M-Pesa",
  EMOLA: "e-Mola",
  MKESH: "mKesh",
  BANK_TRANSFER: "Transferência bancária (NIB)",
};

export const REFUND_DESTINATION_METHODS = Object.keys(DESTINATION_METHODS);
export const CHARGE_PAYMENT_METHODS = ["MPESA", "EMOLA", "BANK_TRANSFER", "VISA_MANUAL"] as const;

export function methodLabel(method?: string | null) {
  if (!method) return "--";
  if (method === "VISA_MANUAL") return "Cartão";
  return DESTINATION_METHODS[method] ?? method;
}

/** Estados em que o backend ainda aceita retirar produtos antes do pagamento. */
const REMOVABLE_ORDER_STATUSES = new Set(["QUOTED", "APPROVED", "PENDING_PAYMENT", "PAYMENT_REJECTED"]);

export function activeLines(lines: BillingLine[]) {
  return lines.filter((line) => line.status === "ACTIVE");
}

/** Pode oferecer "retirar produto"? Nunca o ultimo produto: nesse caso cancela-se a encomenda. */
export function canRemoveLine(orderStatus: string | null | undefined, line: BillingLine, lines: BillingLine[]) {
  return Boolean(orderStatus && REMOVABLE_ORDER_STATUSES.has(orderStatus))
    && line.status === "ACTIVE"
    && Boolean(line.price)
    && activeLines(lines).length > 1;
}

export function pendingDecisions(adjustments: BillingAdjustment[]) {
  return adjustments.filter((item) => item.outcome === "CUSTOMER_DECISION_PENDING");
}

/** A cobranca aceita um novo comprovativo? So enquanto aguarda pagamento (inclui depois de uma rejeicao). */
export function canSubmitProof(charge: Pick<BillingCharge, "status">) {
  return charge.status === "AWAITING_PAYMENT";
}

/** O cliente pode confirmar ou mudar o destino enquanto o reembolso ainda nao comecou a ser enviado. */
export function canEditRefundDestination(refund: Pick<BillingRefund, "status">) {
  return refund.status === "REQUESTED" || refund.status === "APPROVED";
}

export function hasProposedDestination(refund: Pick<BillingRefund, "destination">) {
  return refund.destination?.status === "PROPOSED";
}

/** Quantas coisas precisam de uma accao do cliente (para o aviso no topo da pagina). */
export function customerActionCount(adjustments: BillingAdjustment[], charges: BillingCharge[], refunds: BillingRefund[]) {
  return pendingDecisions(adjustments).length
    + charges.filter(canSubmitProof).length
    + refunds.filter((refund) => refund.destinationConfirmationRequired).length;
}

export function toAmount(value: Amount) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Produtos com preco na proposta actual (cotacao por produto), pela ordem do pedido.
 * Produtos retirados ou ainda sem preco nao aparecem; o total vem da soma do que o backend calculou.
 */
export function quotedProductLines(lines: BillingLine[]) {
  return activeLines(lines)
    .filter((line) => toAmount(line.price?.productAmountMzn) !== null)
    .sort((a, b) => a.lineNo - b.lineNo);
}

export function quotedProductsTotal(lines: BillingLine[]) {
  return quotedProductLines(lines).reduce((total, line) => total + (toAmount(line.price?.productAmountMzn) ?? 0), 0);
}

/** Validacao minima do formulario do comprovativo; o backend valida tudo outra vez. */
export function validateProofForm(input: { paymentMethod: string; amount: string; hasFile: boolean }) {
  if (!input.paymentMethod) return "Escolha o método de pagamento.";
  const amount = Number(input.amount.replace(",", "."));
  if (!input.amount.trim() || !Number.isFinite(amount) || amount <= 0) return "Indique o valor que pagou.";
  if (!/^\d+([.,]\d{1,2})?$/.test(input.amount.trim())) return "O valor tem no máximo 2 casas decimais.";
  if (!input.hasFile) return "Anexe o comprovativo do pagamento.";
  return null;
}

/** Validacao minima do novo destino: 9 digitos de telemovel ou 21 de NIB. O backend normaliza e valida. */
export function validateDestinationForm(input: { method: string; destination: string }) {
  if (!input.method) return "Escolha como quer receber o reembolso.";
  const digits = input.destination.replace(/[\s.-]/g, "").replace(/^(\+258|00258)/, "");
  if (input.method === "BANK_TRANSFER") {
    return /^\d{21}$/.test(digits) ? null : "O NIB tem 21 dígitos.";
  }
  return /^8[2-7]\d{7}$/.test(digits) ? null : "Indique um número de telemóvel válido (9 dígitos).";
}

// ───────────────────────────── E7.1: historico da encomenda ─────────────────────────────
// Vem de GET /orders/{id}/billing-history (so da propria encomenda; o backend verifica o dono).

export type HistoryPayment = {
  id: number;
  purpose?: string | null;
  method?: string | null;
  status?: string | null;
  amount?: Amount;
  expectedAmount?: Amount;
  submittedAt?: string | null;
  paidAt?: string | null;
  reviewedAt?: string | null;
};

export type HistorySubmission = {
  id: number;
  method?: string | null;
  declaredAmount?: Amount;
  expectedAmount?: Amount;
  status?: string | null;
  resubmission: boolean;
  submittedAt?: string | null;
  reviewedAt?: string | null;
  reviewNote?: string | null;
};

export type HistoryNotification = {
  id: number;
  type?: string | null;
  title?: string | null;
  message?: string | null;
  severity?: string | null;
  createdAt?: string | null;
  readAt?: string | null;
};

export type BillingHistory = {
  orderId: number;
  orderCode?: string | null;
  payments: HistoryPayment[];
  submissions: HistorySubmission[];
  notifications: HistoryNotification[];
};

const MAIN_PAYMENT_STATUS: Record<string, { label: string; tone: BillingTone }> = {
  PENDING: { label: "A aguardar confirmação", tone: "warning" },
  SUCCESS: { label: "Pago", tone: "success" },
  AMOUNT_MISMATCH: { label: "Valor não coincide — em análise", tone: "warning" },
  FAILED: { label: "Não concluído", tone: "danger" },
  CANCELLED: { label: "Anulado", tone: "neutral" },
};

const SUBMISSION_STATUS: Record<string, { label: string; tone: BillingTone }> = {
  SUBMITTED: { label: "Em análise", tone: "info" },
  UNDER_REVIEW: { label: "Em análise", tone: "info" },
  FLAGGED: { label: "Em análise", tone: "info" },
  APPROVED: { label: "Aprovado", tone: "success" },
  REJECTED: { label: "Rejeitado", tone: "danger" },
  REQUEST_NEW_PROOF: { label: "Pedimos um novo comprovativo", tone: "warning" },
};

/** Estado do pagamento principal em palavras do cliente. */
export function mainPaymentStatus(status?: string | null) {
  return (status && MAIN_PAYMENT_STATUS[status]) || billingStatus(status);
}

/** Estado de um comprovativo do pagamento principal. Estados internos de triagem aparecem como "Em análise". */
export function submissionStatus(status?: string | null) {
  return (status && SUBMISSION_STATUS[status]) || billingStatus(status);
}

const PAYMENT_METHODS: Record<string, string> = {
  VISA: "Cartão Visa",
  MASTERCARD: "Cartão Mastercard",
  PAYPAL: "PayPal",
  PAYSUITE: "Pagamento online",
  MANUAL_TRANSFER: "Transferência",
  CASH: "Dinheiro",
  CASH_ON_DELIVERY: "Pagamento na entrega",
};

export function paymentMethodLabel(method?: string | null) {
  if (!method) return "--";
  return PAYMENT_METHODS[method] ?? methodLabel(method);
}

export type HistoryRow = {
  key: string;
  kind: "PAYMENT" | "SUBMISSION" | "CHARGE_PROOF" | "REFUND";
  title: string;
  amount: Amount;
  method?: string | null;
  at?: string | null;
  status: { label: string; tone: BillingTone };
  note?: string | null;
};

/**
 * Junta numa so lista, do mais recente para o mais antigo, o que o backend ja devolveu: pagamento principal,
 * comprovativos enviados, comprovativos de pagamentos adicionais e reembolsos. Nao soma nem calcula valores.
 */
export function historyRows(history: BillingHistory | null, charges: BillingCharge[], refunds: BillingRefund[]): HistoryRow[] {
  const rows: HistoryRow[] = [];
  for (const payment of history?.payments ?? []) {
    rows.push({
      key: `payment-${payment.id}`,
      kind: "PAYMENT",
      title: "Pagamento principal",
      amount: payment.amount ?? payment.expectedAmount,
      method: paymentMethodLabel(payment.method),
      at: payment.paidAt ?? payment.submittedAt,
      status: mainPaymentStatus(payment.status),
    });
  }
  for (const submission of history?.submissions ?? []) {
    rows.push({
      key: `submission-${submission.id}`,
      kind: "SUBMISSION",
      title: submission.resubmission ? "Novo comprovativo do pagamento principal" : "Comprovativo do pagamento principal",
      amount: submission.declaredAmount,
      method: paymentMethodLabel(submission.method),
      at: submission.submittedAt,
      status: submissionStatus(submission.status),
      note: submission.reviewNote,
    });
  }
  for (const charge of charges) {
    for (const proof of charge.proofs) {
      rows.push({
        key: `charge-${charge.id}-${proof.id}`,
        kind: "CHARGE_PROOF",
        title: `Comprovativo do pagamento adicional n.º ${charge.chargeNo}`,
        amount: proof.declaredAmount,
        method: paymentMethodLabel(proof.paymentMethod),
        at: proof.submittedAt,
        status: billingStatus(proof.status),
        note: proof.reviewNote,
      });
    }
  }
  for (const refund of refunds) {
    rows.push({
      key: `refund-${refund.id}`,
      kind: "REFUND",
      title: `Reembolso n.º ${refund.refundNo}`,
      amount: refund.amount,
      method: refund.destination ? methodLabel(refund.destination.method) : null,
      at: refund.paidAt ?? refund.approvedAt,
      status: refundStatusText(refund),
    });
  }
  const time = (value?: string | null) => {
    const parsed = value ? Date.parse(value) : NaN;
    return Number.isFinite(parsed) ? parsed : -Infinity;
  };
  return rows.sort((a, b) => time(b.at) - time(a.at));
}
