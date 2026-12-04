// Lógica pura da "Encomenda por link" com vários produtos.
//
// O backend (POST /orders/external) recebe UM pedido com campos de texto: não existe lista de itens.
// Para não alterar o contrato, os vários produtos são enviados nos campos que já existem:
//   - originalRawMessage  → bloco completo (todos os links, quantidades e descrições). O backend
//                           extrai daqui os "Links detectados" que o admin vê.
//   - cleanDescription    → resumo legível ("Detalhes" no admin), com "Link N" a apontar para a lista.
//   - quantity            → total de unidades do pedido.
//   - productLink & cia.  → primeiro link (loja e domínio do pedido).
//
// Este ficheiro não importa nada, para poder ser testado directamente com `node --test`.

export type ExternalOrderItem = {
  id: string;
  /** Link normalizado (https://…) ou null quando o cliente descreve o produto sem link. */
  link: string | null;
  quantity: number;
  description: string;
  /** Id da loja (ex.: SHEIN). Detectado pelo link ou escolhido no seletor. */
  store: string;
};

export const MAX_ORDER_ITEMS = 10;
export const MAX_ITEM_QUANTITY = 99;
export const MAX_ITEM_DESCRIPTION_CHARS = 500;

/** Tamanho das colunas em Xdigital `Model/Order.java`: passar disto faz o backend falhar ao gravar. */
export const ORDER_FIELD_LIMITS = {
  externalCartUrl: 1000,
  originalRawMessage: 4000,
  cleanDescription: 2000,
  cleanedTitle: 500,
  detectedLinksJson: 4000,
} as const;

export type OrderFieldLimit = keyof typeof ORDER_FIELD_LIMITS;

// Igual ao URL_PATTERN de lib/external-order-input-parser.ts e do backend ExternalOrderInputParser:
// assim os links que o cliente vê são exactamente os "Links detectados" no admin.
const URL_PATTERN = /https?:\/\/[^\s<>"')\]]+/gi;
const BARE_DOMAIN_PATTERN = /^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:[/?#]\S*)?$/i;

const SPAM_WORDS = new Set(["oi", "olá", "ola", "ok", "sim", "nao", "não", "produto", "quero", "item", "123", "teste", "test", "ajuda", "help", "info", "hi", "hey", "bom", "obrigado"]);
const MIN_DESC_CHARS = 10;
const MIN_DESC_WORDS = 2;

function normalizeLink(rawUrl: string) {
  return rawUrl.trim().replace(/[),.;]+$/g, "").replace(/&amp;/g, "&");
}

function uniqueValues(values: string[]) {
  return Array.from(new Set(values.filter(Boolean)));
}

export function isSpamInput(value: string): boolean {
  const lower = value.trim().toLowerCase();
  if (!lower) return false;
  if (/^\d+$/.test(lower)) return true;
  if (lower.length < 4) return true;
  return SPAM_WORDS.has(lower);
}

/** Mesma regra do backend (validateDescriptionInput): ≥10 caracteres, ≥2 palavras, sem spam. */
export function isValidDescription(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || isSpamInput(trimmed)) return false;
  if (trimmed.length < MIN_DESC_CHARS) return false;
  return trimmed.split(/\s+/).filter(Boolean).length >= MIN_DESC_WORDS;
}

export function containsUrl(value: string): boolean {
  return /https?:\/\/|www\.[a-z0-9-]+\./i.test(value);
}

export type LinkCheck =
  | { ok: true; link: string }
  | { ok: false; reason: "empty" | "invalid" | "multiple" | "too-long" };

/**
 * Aceita o link colado tal como vem da app da loja (pode trazer texto promocional à volta),
 * ou um domínio sem "https://". Devolve um único link normalizado.
 */
export function parseItemLink(raw: string): LinkCheck {
  const text = (raw ?? "").trim();
  if (!text) return { ok: false, reason: "empty" };

  let links = uniqueValues(Array.from(text.matchAll(URL_PATTERN)).map((match) => normalizeLink(match[0])));
  if (!links.length && BARE_DOMAIN_PATTERN.test(text)) {
    links = [normalizeLink(`https://${text}`)];
  }
  if (!links.length) return { ok: false, reason: "invalid" };
  if (links.length > 1) return { ok: false, reason: "multiple" };

  const link = links[0];
  try {
    const url = new URL(link);
    if (!/^https?:$/.test(url.protocol) || !url.hostname.includes(".")) return { ok: false, reason: "invalid" };
  } catch {
    return { ok: false, reason: "invalid" };
  }
  if (link.length > ORDER_FIELD_LIMITS.externalCartUrl) return { ok: false, reason: "too-long" };
  return { ok: true, link };
}

export function linkDomain(link: string): string {
  try {
    return new URL(link).hostname.replace(/^www\./i, "");
  } catch {
    return link;
  }
}

export function totalUnits(items: Pick<ExternalOrderItem, "quantity">[]): number {
  return items.reduce((sum, item) => sum + (Number.isFinite(item.quantity) ? item.quantity : 0), 0);
}

export function unitsLabel(quantity: number): string {
  return `${quantity} ${quantity === 1 ? "unidade" : "unidades"}`;
}

export function productsLabel(count: number): string {
  return `${count} ${count === 1 ? "produto" : "produtos"}`;
}

/** Links distintos pela ordem em que aparecem, como o backend os grava em detectedLinksJson. */
export function orderedUniqueLinks(items: Pick<ExternalOrderItem, "link">[]): string[] {
  return uniqueValues(items.map((item) => item.link ?? ""));
}

export type ExternalOrderText = {
  productLink: string | null;
  detectedLinks: string[];
  originalRawMessage: string;
  cleanDescription: string;
  cleanedTitle: string | null;
  totalQuantity: number;
  requestInputType: "LINK" | "DESCRIPTION";
  /** Primeiro campo que excede o tamanho aceite pelo backend, ou null. */
  overLimit: OrderFieldLimit | null;
};

function firstLine(value: string): string | null {
  return value.split("\n").map((line) => line.trim()).find(Boolean) ?? null;
}

/** Converte a lista de produtos nos campos de texto que o backend já aceita. */
export function buildExternalOrderText(
  items: ExternalOrderItem[],
  storeLabel: (storeId: string) => string = (storeId) => storeId,
): ExternalOrderText {
  const detectedLinks = orderedUniqueLinks(items);
  const productLink = detectedLinks[0] ?? null;
  const totalQuantity = totalUnits(items);
  const requestInputType = productLink ? "LINK" : "DESCRIPTION";

  let originalRawMessage: string;
  let cleanDescription: string;
  let cleanedTitle: string | null;

  if (items.length === 1) {
    // Um só produto: igual ao formato antigo (link + descrição), para o admin ver o mesmo de sempre.
    const [item] = items;
    const description = item.description.trim();
    originalRawMessage = [item.link, description].filter(Boolean).join("\n");
    cleanDescription = description || item.link || "";
    cleanedTitle = description ? firstLine(description) : null;
  } else {
    const header = `${productsLabel(items.length)} · ${unitsLabel(totalQuantity)} no total`;

    const rawBlocks = items.map((item, index) => {
      const description = item.description.trim();
      return [
        `Produto ${index + 1} — ${storeLabel(item.store)} — Quantidade: ${item.quantity}`,
        item.link ?? "Sem link",
        description ? `Descrição: ${description}` : null,
      ].filter(Boolean).join("\n");
    });
    originalRawMessage = [`Pedido com ${header}`, ...rawBlocks].join("\n\n");

    const summaryLines = items.map((item, index) => {
      const description = item.description.trim();
      const linkRef = item.link
        ? `Link ${detectedLinks.indexOf(item.link) + 1} (${linkDomain(item.link)})`
        : "Sem link";
      const head = `${index + 1}) ${storeLabel(item.store)} · ${unitsLabel(item.quantity)} · ${linkRef}`;
      return description ? `${head}\n   ${description.replace(/\s*\n\s*/g, " / ")}` : head;
    });
    cleanDescription = [header, "", ...summaryLines].join("\n");
    cleanedTitle = `Pedido com ${productsLabel(items.length)}`;
  }

  const sizes: Record<OrderFieldLimit, number> = {
    externalCartUrl: productLink?.length ?? 0,
    originalRawMessage: originalRawMessage.length,
    cleanDescription: cleanDescription.length,
    cleanedTitle: cleanedTitle?.length ?? 0,
    detectedLinksJson: JSON.stringify(detectedLinks).length,
  };
  const overLimit = (Object.keys(ORDER_FIELD_LIMITS) as OrderFieldLimit[])
    .find((field) => sizes[field] > ORDER_FIELD_LIMITS[field]) ?? null;

  return {
    productLink,
    detectedLinks,
    originalRawMessage,
    cleanDescription,
    cleanedTitle,
    totalQuantity,
    requestInputType,
    overLimit,
  };
}
