/**
 * Regras do formulário de comprovativo de pagamento (transferência manual).
 *
 * Espelham a validação do backend (PaymentSubmissionService.validateRequest) para os pedidos da loja, onde o
 * backend exige: nome e número para M-Pesa/e-Mola; nome, banco, referência e comprovativo para transferência
 * bancária. Pedimos os mesmos dados a todos os pedidos, para a equipa financeira conseguir conciliar o pagamento.
 * Ficheiros: os mesmos formatos e limite do backend (FileSignatureValidator).
 */
export type ManualMethod = "BANK_TRANSFER" | "MPESA" | "EMOLA";

export const MANUAL_METHOD_OPTIONS: ReadonlyArray<{ key: ManualMethod; label: string; hint: string }> = [
  { key: "MPESA", label: "M-Pesa", hint: "Envio de dinheiro pela carteira M-Pesa" },
  { key: "EMOLA", label: "e-Mola", hint: "Envio de dinheiro pela carteira e-Mola" },
  { key: "BANK_TRANSFER", label: "Transferência bancária", hint: "Transferência ou depósito na conta bancária" },
];

export const PROOF_MAX_BYTES = 10 * 1024 * 1024;
export const PROOF_ACCEPT = "image/png,image/jpeg,image/webp,application/pdf";
const PROOF_TYPES = new Set(["image/png", "image/jpeg", "image/jpg", "image/webp", "application/pdf"]);
const PROOF_EXTENSIONS = /\.(png|jpe?g|webp|pdf)$/i;

export function isManualMethod(value: unknown): value is ManualMethod {
  return value === "BANK_TRANSFER" || value === "MPESA" || value === "EMOLA";
}

export function manualMethodName(method: string): string {
  return MANUAL_METHOD_OPTIONS.find((option) => option.key === method)?.label ?? method;
}

/** Prefixos aceites pelo backend: M-Pesa 84/85, e-Mola 86/87. */
const WALLET_PREFIXES: Record<"MPESA" | "EMOLA", readonly string[]> = {
  MPESA: ["84", "85"],
  EMOLA: ["86", "87"],
};

/** Número moçambicano de 9 dígitos (sem +258), ou null se o formato não for reconhecido. */
export function normalizeMzPhone(value: string): string | null {
  const digits = value.replace(/\D/g, "");
  const local = digits.length === 12 && digits.startsWith("258") ? digits.slice(3) : digits;
  return /^8\d{8}$/.test(local) ? local : null;
}

export type ManualPaymentForm = {
  method: ManualMethod;
  payerName: string;
  payerPhone: string;
  payerBank: string;
  reference: string;
  file: { name: string; size: number; type: string } | null;
};

export function proofFileError(file: { name: string; size: number; type: string } | null): string | null {
  if (!file) return "Anexa o comprovativo do pagamento.";
  if (file.size <= 0) return "O ficheiro do comprovativo está vazio.";
  if (file.size > PROOF_MAX_BYTES) return "O comprovativo tem mais de 10 MB. Envia uma imagem ou PDF mais pequeno.";
  const typeOk = file.type ? PROOF_TYPES.has(file.type.toLowerCase()) : PROOF_EXTENSIONS.test(file.name);
  if (!typeOk) return "Formato inválido. Envia JPG, PNG, WebP ou PDF.";
  return null;
}

/** Primeira mensagem de erro do formulário, ou null se estiver pronto a enviar. */
export function manualPaymentFormError(form: ManualPaymentForm): string | null {
  if (!form.payerName.trim()) return "Indica o nome de quem fez o pagamento.";
  if (form.method === "MPESA" || form.method === "EMOLA") {
    const label = manualMethodName(form.method);
    if (!form.payerPhone.trim()) return `Indica o número ${label} usado no pagamento.`;
    const phone = normalizeMzPhone(form.payerPhone);
    if (!phone || !WALLET_PREFIXES[form.method].includes(phone.slice(0, 2))) {
      return form.method === "MPESA"
        ? "Número M-Pesa inválido. Usa um número começado por 84 ou 85."
        : "Número e-Mola inválido. Usa um número começado por 86 ou 87.";
    }
  }
  if (form.method === "BANK_TRANSFER") {
    if (!form.payerBank.trim()) return "Indica o banco de onde fizeste a transferência.";
    if (!form.reference.trim()) return "Indica a referência da transferência (está no comprovativo).";
  }
  return proofFileError(form.file);
}

/** Campos enviados ao backend (POST /api/payments/{orderId}/submit), além do ficheiro. */
export function manualPaymentFields(form: ManualPaymentForm, amount: number): Record<string, string> {
  const fields: Record<string, string> = {
    paymentMethod: form.method,
    amount: String(amount),
    currency: "MZN",
    payerName: form.payerName.trim(),
  };
  if (form.method === "MPESA" || form.method === "EMOLA") {
    fields.payerPhone = normalizeMzPhone(form.payerPhone) ?? form.payerPhone.trim();
  }
  if (form.method === "BANK_TRANSFER") fields.payerBank = form.payerBank.trim();
  if (form.reference.trim()) fields.transactionReference = form.reference.trim();
  return fields;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
