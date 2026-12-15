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

/** Ficheiro de foto (File no browser; objecto simples nos testes). */
export type ItemPhoto = { name: string; size: number; type: string };

export type ExternalOrderItem<P extends ItemPhoto = ItemPhoto> = {
  id: string;
  /** Link normalizado (https://…) ou null quando o cliente descreve o produto sem link. */
  link: string | null;
  quantity: number;
  description: string;
  /** Id da loja (ex.: SHEIN). Detectado pelo link ou escolhido no seletor. */
  store: string;
  /** Fotos deste produto. Seguem no campo `screenshots` pela ordem dos produtos. */
  photos: P[];
};

export const MAX_ORDER_ITEMS = 10;
export const MAX_ITEM_QUANTITY = 99;
export const MAX_ITEM_DESCRIPTION_CHARS = 500;

// Limites das fotos. Os do backend estão em Xdigital ExternalOrderPhotoRules (3 por produto, 15 por pedido,
// 8 MB no total) e no multipart (10 MB por ficheiro); aqui são iguais ou mais apertados.
export const MAX_ITEM_PHOTOS = 3;
export const MAX_ORDER_PHOTOS = 15;
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
// Todas as fotos seguem num único pedido, que passa pelo proxy do Client antes de chegar ao backend.
// 4 MB deixa folga para os campos de texto dentro do limite de corpo desse percurso (cerca de 4,5 MB).
export const MAX_ORDER_PHOTO_BYTES = 4_000_000;
export const ACCEPTED_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const ACCEPTED_PHOTO_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp"];

export type PhotoCheckReason = "format" | "size" | "count" | "order-count" | "order-size";
export type PhotoCheck = { ok: true } | { ok: false; reason: PhotoCheckReason };

/**
 * Valida fotos novas de um produto.
 * `photosElsewhere` / `bytesElsewhere` = fotos (e respectivo tamanho) já usadas pelos outros produtos.
 *   count       → o produto passaria de 3 fotos
 *   order-count → o pedido passaria de 15 fotos
 *   order-size  → o pedido passaria do tamanho total de fotos
 */
export function checkItemPhotos(current: ItemPhoto[], added: ItemPhoto[], photosElsewhere: number, bytesElsewhere = 0): PhotoCheck {
  for (const file of added) {
    const extension = `.${file.name.split(".").pop()?.toLowerCase() || ""}`;
    if (!ACCEPTED_PHOTO_TYPES.includes(file.type) || !ACCEPTED_PHOTO_EXTENSIONS.includes(extension)) {
      return { ok: false, reason: "format" };
    }
    if (file.size > MAX_PHOTO_BYTES) return { ok: false, reason: "size" };
  }
  if (current.length + added.length > MAX_ITEM_PHOTOS) return { ok: false, reason: "count" };
  if (photosElsewhere + current.length + added.length > MAX_ORDER_PHOTOS) return { ok: false, reason: "order-count" };
  const bytes = (files: ItemPhoto[]) => files.reduce((sum, file) => sum + file.size, 0);
  if (bytesElsewhere + bytes(current) + bytes(added) > MAX_ORDER_PHOTO_BYTES) return { ok: false, reason: "order-size" };
  return { ok: true };
}

export function totalPhotoBytes(items: Pick<ExternalOrderItem, "photos">[]): number {
  return items.reduce((sum, item) => sum + (item.photos ?? []).reduce((bytes, file) => bytes + file.size, 0), 0);
}

/** Campo `photoCounts` do pedido: fotos de cada produto, pela ordem dos produtos (ex.: "3,0,2"). */
export function photoCountsField(items: Pick<ExternalOrderItem, "photos">[]): string {
  return items.map((item) => item.photos?.length ?? 0).join(",");
}

/**
 * Campo "itemsJson" do POST /orders/external: os produtos separados, pela mesma ordem das fotos.
 * O backend (ExternalOrderLineService.createFromCustomerItems) cria um produto por item, cada um com as
 * suas fotos (photoCount), para a equipa cotar o preco de cada produto. Se o backend recusar a lista,
 * o pedido continua a ser criado como antes (um so produto com o texto todo).
 */
export function itemsJsonField(items: ExternalOrderItem[]): string {
  return JSON.stringify(items.map((item) => {
    const description = item.description.trim();
    return {
      link: item.link,
      store: item.store,
      quantity: item.quantity,
      // Sem link nem descricao o backend recusaria o produto: diz a equipa para procurar pela foto.
      description: description || (item.link ? null : PHOTO_ONLY_DESCRIPTION),
      photoCount: item.photos?.length ?? 0,
    };
  }));
}

export function totalPhotos(items: Pick<ExternalOrderItem, "photos">[]): number {
  return items.reduce((sum, item) => sum + (item.photos?.length ?? 0), 0);
}

/** Números das fotos (1, 2, 3…) de cada produto, pela ordem em que seguem no pedido. */
export function photoNumbersByItem(items: Pick<ExternalOrderItem, "photos">[]): number[][] {
  let next = 1;
  return items.map((item) => (item.photos ?? []).map(() => next++));
}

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

export type ItemInputReason =
  | "multiple" | "too-long" | "invalid-link"
  | "description-too-long" | "link-in-description" | "missing" | "weak-description";

export type ItemInputCheck =
  | { ok: true; link: string | null; description: string }
  | { ok: false; field: "link" | "description"; reason: ItemInputReason };

/**
 * O campo principal do produto aceita um link OU uma descrição do que o cliente procura.
 *   - link reconhecido        → produto com link; `details` é a descrição (opcional);
 *   - texto que não é um link → produto sem link; o texto passa a ser a descrição (mais os detalhes);
 *   - vazio                   → produto sem link: precisa de uma descrição nos detalhes ou de uma foto.
 * Sem link, a descrição (quando existe) tem de cumprir a regra do backend (isValidDescription).
 */
export function resolveItemInput(rawInput: string, rawDetails: string, photoCount: number): ItemInputCheck {
  const input = (rawInput ?? "").trim();
  const details = (rawDetails ?? "").trim();

  let link: string | null = null;
  let text = "";
  if (input) {
    const check = parseItemLink(input);
    if (check.ok) {
      link = check.link;
    } else if (check.reason === "multiple" || check.reason === "too-long") {
      return { ok: false, field: "link", reason: check.reason };
    } else if (!/\s/.test(input) && /[./:]/.test(input)) {
      // Uma só "palavra" com pontos ou barras: é um link mal copiado, não uma descrição.
      return { ok: false, field: "link", reason: "invalid-link" };
    } else {
      text = input;
    }
  }

  const description = [text, details].filter(Boolean).join("\n");
  const textField = details ? "description" : "link";
  if (description.length > MAX_ITEM_DESCRIPTION_CHARS) {
    return { ok: false, field: textField, reason: "description-too-long" };
  }
  if (containsUrl(description)) {
    return { ok: false, field: containsUrl(details) ? "description" : "link", reason: "link-in-description" };
  }
  if (!link) {
    if (!description) {
      if (photoCount === 0) return { ok: false, field: "link", reason: "missing" };
    } else if (!isValidDescription(description)) {
      return { ok: false, field: text ? "link" : "description", reason: "weak-description" };
    }
  }
  return { ok: true, link, description };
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

/** Texto do pedido quando o cliente envia só fotos de um produto, sem link nem descrição. */
export const PHOTO_ONLY_DESCRIPTION = "Procurar o produto das fotos em anexo (sem link nem descrição)";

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
    const photoOnly = !item.link && !description && Boolean(item.photos?.length);
    originalRawMessage = photoOnly ? PHOTO_ONLY_DESCRIPTION : [item.link, description].filter(Boolean).join("\n");
    // Só fotos, sem link nem descrição: diz à equipa o que fazer (e cumpre a regra de descrição do backend).
    cleanDescription = description || item.link || (item.photos?.length ? PHOTO_ONLY_DESCRIPTION : "");
    cleanedTitle = description ? firstLine(description) : null;
  } else {
    const header = `${productsLabel(items.length)} · ${unitsLabel(totalQuantity)} no total`;

    const photoNumbers = photoNumbersByItem(items);
    const photosLabel = (index: number) => {
      const numbers = photoNumbers[index];
      if (!numbers.length) return null;
      return `${numbers.length === 1 ? "Foto" : "Fotos"} ${numbers.join(", ")}`;
    };

    const rawBlocks = items.map((item, index) => {
      const description = item.description.trim();
      const photos = photosLabel(index);
      return [
        `Produto ${index + 1} — ${storeLabel(item.store)} — Quantidade: ${item.quantity}`,
        item.link ?? "Sem link",
        description ? `Descrição: ${description}` : null,
        photos ? `${photos} (anexadas ao pedido)` : null,
      ].filter(Boolean).join("\n");
    });

    originalRawMessage = [`Pedido com ${header}`, ...rawBlocks].join("\n\n");

    const summaryLines = items.map((item, index) => {
      const description = item.description.trim();
      const linkRef = item.link
        ? `Link ${detectedLinks.indexOf(item.link) + 1} (${linkDomain(item.link)})`
        : "Sem link";
      const photos = photosLabel(index);
      const head = `${index + 1}) ${storeLabel(item.store)} · ${unitsLabel(item.quantity)} · ${linkRef}${photos ? ` · ${photos}` : ""}`;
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

/** Um produto lido de volta do resumo de um pedido com varios produtos. */
export type ExternalOrderSummaryItem = {
  number: number;
  store: string;
  quantity: number;
  /** Numero do link em detectedLinks (1, 2, ...) ou null quando foi "Sem link". */
  linkNumber: number | null;
  linkDomain: string | null;
  /** Numeros das fotos (1 = primeira foto enviada no pedido). */
  photoNumbers: number[];
  description: string | null;
};

export type ExternalOrderSummary = {
  productCount: number;
  totalQuantity: number;
  items: ExternalOrderSummaryItem[];
};

const SUMMARY_HEADER = /^(\d+) produtos? · (\d+) unidades? no total$/;
const SUMMARY_ITEM =
  /^(\d+)\) (.+?) · (\d+) unidades? · (?:Sem link|Link (\d+) \(([^)]*)\))(?: · Fotos? ([\d, ]+))?$/;

/**
 * Le o resumo que buildExternalOrderText grava em cleanDescription (pedido com varios produtos)
 * e devolve os produtos separados. Devolve null se o texto nao estiver nesse formato
 * (pedido de um so produto ou texto antigo), para quem chama mostrar o texto tal como esta.
 */
export function parseExternalOrderSummary(text: string | null | undefined): ExternalOrderSummary | null {
  if (!text) return null;
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const header = SUMMARY_HEADER.exec(lines[0]?.trim() ?? "");
  if (!header) return null;

  const items: ExternalOrderSummaryItem[] = [];
  for (const rawLine of lines.slice(1)) {
    if (!rawLine.trim()) continue;
    const match = SUMMARY_ITEM.exec(rawLine.trim());
    if (match && !/^\s/.test(rawLine)) {
      items.push({
        number: Number(match[1]),
        store: match[2].trim(),
        quantity: Number(match[3]),
        linkNumber: match[4] ? Number(match[4]) : null,
        linkDomain: match[5]?.trim() || null,
        photoNumbers: match[6] ? match[6].split(",").map((value) => Number(value.trim())).filter((value) => value > 0) : [],
        description: null,
      });
      continue;
    }
    const current = items[items.length - 1];
    if (!current) return null;
    const line = rawLine.trim();
    current.description = current.description ? `${current.description} / ${line}` : line;
  }

  if (!items.length) return null;
  return { productCount: Number(header[1]), totalQuantity: Number(header[2]), items };
}
