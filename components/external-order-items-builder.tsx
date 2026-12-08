"use client";

import { type RefObject, useCallback, useEffect, useRef, useState } from "react";

import { StoreLogoPicker, getStoreLabel } from "@/components/store-logo-picker";
import { detectExternalSourceStore } from "@/lib/external-order-input-parser";
import {
  ACCEPTED_PHOTO_TYPES,
  type ExternalOrderItem,
  MAX_ITEM_DESCRIPTION_CHARS,
  MAX_ITEM_PHOTOS,
  MAX_ORDER_PHOTOS,
  MAX_ITEM_QUANTITY,
  MAX_ORDER_ITEMS,
  buildExternalOrderText,
  checkItemPhotos,
  type ItemInputReason,
  linkDomain,
  resolveItemInput,
  productsLabel,
  totalPhotoBytes,
  totalPhotos,
  totalUnits,
  unitsLabel,
} from "@/lib/external-order-items";
import { PhotoCompressionError, type PhotoCompressionReason, compressPhoto } from "@/lib/image-compress";

/** Produto no browser: as fotos são File, para seguirem no multipart. */
export type OrderItem = ExternalOrderItem<File>;

const RED = "#E8431A";
const TEXT = "#1A1410";
const MUTED = "#6B7280";
const BORDER = "#F2D4CC";
const SOFT = "#FFF0EC";

export type ItemDraft = {
  /** Campo principal: o link do produto ou, sem link, a descrição do que o cliente procura. */
  link: string;
  quantity: number;
  description: string;
  store: string;
  photos: File[];
};

type DraftField = "link" | "quantity" | "description" | "photos";
type DraftError = { field: DraftField; message: string };
type CommitResult = { ok: true; item: OrderItem; items: OrderItem[] } | { ok: false; error: DraftError };
type Notice = { text: string; undo?: { item: OrderItem; index: number } };

export const EMPTY_DRAFT: ItemDraft = { link: "", quantity: 1, description: "", store: "SHEIN", photos: [] };

const ITEM_INPUT_MESSAGES: Record<ItemInputReason, string> = {
  multiple: "Encontrámos mais de um link. Adiciona um produto de cada vez.",
  "too-long": "Este link é demasiado longo. Abre o produto na loja e copia o link de novo.",
  "invalid-link": "Este link não parece válido. Copia o link completo do produto na loja (começa por https://) ou escreve o que procuras.",
  "description-too-long": `A descrição pode ter no máximo ${MAX_ITEM_DESCRIPTION_CHARS} caracteres.`,
  "link-in-description": "Põe só o link no primeiro campo, sem mais texto, e um link por produto. A cor, o tamanho ou o modelo ficam nos detalhes.",
  missing: "Cola o link do produto, escreve o que procuras ou junta uma foto.",
  "weak-description": "Sem link, descreve melhor o produto (nome, loja, cor, tamanho ou modelo). Se só tens a foto, apaga o texto e deixa a foto.",
};

const PHOTOS_PER_ITEM_MESSAGE = `Cada produto aceita até ${MAX_ITEM_PHOTOS} fotos.`;
const PHOTOS_PER_ORDER_MESSAGE = `Cada pedido aceita até ${MAX_ORDER_PHOTOS} fotos no total. Envia este pedido e faz outro para os restantes produtos.`;
const PHOTOS_SIZE_MESSAGE = "As fotos deste pedido chegaram ao tamanho máximo. Envia este pedido e faz outro para os restantes produtos.";

const PHOTO_FAILURE_MESSAGES: Record<PhotoCompressionReason | "order-size", string> = {
  "order-size": PHOTOS_SIZE_MESSAGE,
  format: "Este ficheiro não é uma imagem JPG, PNG ou WebP. Escolhe outra foto.",
  "too-large": "Esta foto é demasiado grande para ser preparada. Escolhe outra ou tira uma captura de ecrã.",
  decode: "Não conseguimos abrir esta foto: pode estar danificada. Escolhe outra ou tira uma captura de ecrã.",
  encode: "Não conseguimos preparar esta foto. Tenta de novo ou escolhe outra.",
};

// Um URL temporário por foto, reutilizado entre o formulário e a lista. É libertado quando a foto sai
// do pedido; se a foto voltar (anular remoção), é criado outro na próxima vez que for mostrada.
const photoUrlCache = new Map<File, string>();
function photoUrl(file: File) {
  let url = photoUrlCache.get(file);
  if (!url) {
    url = URL.createObjectURL(file);
    photoUrlCache.set(file, url);
  }
  return url;
}
function releasePhotoUrls(files: File[]) {
  for (const file of files) {
    const url = photoUrlCache.get(file);
    if (url) {
      URL.revokeObjectURL(url);
      photoUrlCache.delete(file);
    }
  }
}

let itemSequence = 0;
function nextItemId() {
  itemSequence += 1;
  return `item-${Date.now().toString(36)}-${itemSequence}`;
}

function clampQuantity(value: number) {
  if (!Number.isFinite(value)) return 1;
  return Math.min(MAX_ITEM_QUANTITY, Math.max(1, Math.floor(value)));
}

/**
 * Estado da lista de produtos e do formulário de adição.
 * Fica no page para o envio poder ler os itens e o rascunho por adicionar.
 */
export function useExternalOrderItems() {
  const [items, setItems] = useState<OrderItem[]>([]);
  const [draft, setDraftState] = useState<ItemDraft>(EMPTY_DRAFT);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftError, setDraftError] = useState<DraftError | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [flashId, setFlashId] = useState<string | null>(null);
  /** Fotos ainda a ser reduzidas no browser. Enquanto for > 0 não se adiciona o produto nem se envia o pedido. */
  const [processingPhotos, setProcessingPhotos] = useState(0);
  /** Chegou texto de outra página que ainda não chega para um produto: o campo e o botão de foto piscam até o cliente mexer. */
  const [needsDetail, setNeedsDetail] = useState(false);
  const processingRef = useRef(false);
  // Muda sempre que o formulário passa a ser de outro produto: fotos que acabem de ser preparadas
  // depois disso já não pertencem ao produto que está no ecrã e são descartadas.
  const draftSessionRef = useRef(0);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), notice.undo ? 6000 : 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!flashId) return;
    const timer = window.setTimeout(() => setFlashId(null), 1600);
    return () => window.clearTimeout(timer);
  }, [flashId]);

  const setDraft = useCallback((patch: Partial<ItemDraft>) => {
    setDraftState((current) => ({ ...current, ...patch }));
    if ("link" in patch || "description" in patch) setNeedsDetail(false);
    setDraftError((current) => {
      if (!current) return current;
      const touched = Object.keys(patch) as (keyof ItemDraft)[];
      return touched.includes(current.field) ? null : current;
    });
  }, []);

  const draftHasContent = Boolean(draft.link.trim() || draft.description.trim() || draft.photos.length);
  const editingIndex = editingId ? items.findIndex((item) => item.id === editingId) : -1;

  /** Valida o rascunho e devolve o produto pronto, sem alterar a lista. */
  const validateDraft = useCallback((): { ok: true; item: OrderItem } | { ok: false; error: DraftError } => {
    const quantity = Number(draft.quantity);

    // O primeiro campo aceita o link ou a descrição do que o cliente procura (ver resolveItemInput).
    const input = resolveItemInput(draft.link, draft.description, draft.photos.length);
    if (!input.ok) {
      return { ok: false, error: { field: input.field, message: ITEM_INPUT_MESSAGES[input.reason] } };
    }
    const { link, description } = input;

    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_ITEM_QUANTITY) {
      return { ok: false, error: { field: "quantity", message: `Indica uma quantidade entre 1 e ${MAX_ITEM_QUANTITY}.` } };
    }
    const otherItems = items.filter((current) => current.id !== editingId);
    const photoCheck = checkItemPhotos(draft.photos, [], totalPhotos(otherItems), totalPhotoBytes(otherItems));
    if (!photoCheck.ok) {
      const message = photoCheck.reason === "count" ? PHOTOS_PER_ITEM_MESSAGE
        : photoCheck.reason === "order-count" ? PHOTOS_PER_ORDER_MESSAGE
          : PHOTOS_SIZE_MESSAGE;
      return { ok: false, error: { field: "photos", message: `${message} Remove alguma foto.` } };
    }

    const store = (link && detectExternalSourceStore(link)) || draft.store || "OTHER";
    return { ok: true, item: { id: editingId ?? nextItemId(), link, quantity, description, store, photos: draft.photos } };
  }, [draft, editingId, items]);

  /**
   * Junta fotos ao produto em edição/adição. Cada foto é reduzida e regravada como JPEG antes de entrar
   * na lista (ver lib/image-compress.ts). Limite de fotos é do pedido inteiro.
   * Se uma foto falhar, as que já estavam e as que correram bem ficam.
   */
  const addDraftPhotos = useCallback(async (files: File[]) => {
    if (!files.length || processingRef.current) return;
    const otherItems = items.filter((current) => current.id !== editingId);
    const photosElsewhere = totalPhotos(otherItems);
    if (draft.photos.length + files.length > MAX_ITEM_PHOTOS) {
      setDraftError({ field: "photos", message: PHOTOS_PER_ITEM_MESSAGE });
      return;
    }
    if (photosElsewhere + draft.photos.length + files.length > MAX_ORDER_PHOTOS) {
      setDraftError({ field: "photos", message: PHOTOS_PER_ORDER_MESSAGE });
      return;
    }
    const bytesElsewhere = totalPhotoBytes(otherItems);

    const session = draftSessionRef.current;
    processingRef.current = true;
    setProcessingPhotos(files.length);
    setDraftError((current) => (current?.field === "photos" ? null : current));

    const ready: File[] = [];
    let firstFailure: PhotoCompressionReason | "order-size" | null = null;
    let failures = 0;
    try {
      for (const file of files) {
        try {
          const compressed = await compressPhoto(file);
          // Última barreira: os limites que o backend aplica (formato, 10 MB por foto, tamanho total do pedido).
          const check = checkItemPhotos([...draft.photos, ...ready], [compressed], photosElsewhere, bytesElsewhere);
          if (check.ok) {
            ready.push(compressed);
          } else {
            failures += 1;
            firstFailure ??= check.reason === "order-size" ? "order-size" : "encode";
          }
        } catch (error) {
          failures += 1;
          firstFailure ??= error instanceof PhotoCompressionError ? error.reason : "encode";
        }
        setProcessingPhotos((current) => Math.max(0, current - 1));
      }
    } finally {
      processingRef.current = false;
      setProcessingPhotos(0);
    }

    if (draftSessionRef.current !== session) return;
    if (ready.length) {
      setDraftState((current) => ({ ...current, photos: [...current.photos, ...ready] }));
      setNeedsDetail(false);
    }
    if (firstFailure) {
      const reason = PHOTO_FAILURE_MESSAGES[firstFailure];
      setDraftError({
        field: "photos",
        message: files.length > 1 ? `${failures} de ${files.length} fotos não foram adicionadas. ${reason}` : reason,
      });
    }
  }, [draft.photos, editingId, items]);

  const removeDraftPhoto = useCallback((index: number) => {
    const removed = draft.photos[index];
    // Ao editar, a foto continua a pertencer ao produto da lista até se guardar: o URL é recriado se for preciso.
    if (removed) releasePhotoUrls([removed]);
    setDraftError((current) => (current?.field === "photos" ? null : current));
    setDraftState((current) => ({ ...current, photos: current.photos.filter((_, photoIndex) => photoIndex !== index) }));
  }, [draft.photos]);

  /** Adiciona (ou guarda a edição) do rascunho. */
  const commitDraft = useCallback((): CommitResult => {
    const fail = (error: DraftError): CommitResult => {
      setDraftError(error);
      return { ok: false, error };
    };
    if (processingRef.current) {
      return fail({ field: "photos", message: "Aguarda um momento: ainda estamos a preparar as fotos." });
    }
    const result = validateDraft();
    if (!result.ok) return fail(result.error);
    const { item } = result;
    const isEditing = editingIndex >= 0;
    const nextItems = isEditing
      ? items.map((current) => (current.id === item.id ? item : current))
      : [...items, item];

    if (!isEditing && items.length >= MAX_ORDER_ITEMS) {
      return fail({ field: "link", message: `Cada pedido aceita até ${MAX_ORDER_ITEMS} produtos. Envia este pedido e faz outro para os restantes.` });
    }
    if (buildExternalOrderText(nextItems, getStoreLabel).overLimit) {
      return fail({ field: isEditing ? "description" : "link", message: "O pedido chegou ao tamanho máximo. Envia este pedido e faz outro para os restantes produtos." });
    }

    draftSessionRef.current += 1;
    setNeedsDetail(false);
    setItems(nextItems);
    setDraftState((current) => ({ ...EMPTY_DRAFT, store: current.store }));
    setDraftError(null);
    setEditingId(null);
    setFlashId(item.id);
    setNotice({ text: isEditing ? `Produto ${editingIndex + 1} actualizado.` : `Produto ${nextItems.length} adicionado ao pedido.` });
    return { ok: true, item, items: nextItems };
  }, [editingIndex, items, validateDraft]);

  /**
   * Produto escrito noutra página (página inicial, loja): quando é válido entra já na lista como
   * produto 1, para o cliente o ver no pedido em vez de ter de o adicionar outra vez.
   */
  const seedItem = useCallback((input: string, store: string, quantity: number): { ok: true } | { ok: false; message: string } => {
    const check = resolveItemInput(input, "", 0);
    if (!check.ok) {
      // Fica no formulário para o cliente completar (mais texto ou uma foto).
      setDraftState({ ...EMPTY_DRAFT, link: input, store: store || EMPTY_DRAFT.store, quantity: clampQuantity(quantity) });
      setNeedsDetail(true);
      return { ok: false, message: ITEM_INPUT_MESSAGES[check.reason] };
    }
    const item: OrderItem = {
      id: nextItemId(),
      link: check.link,
      quantity: clampQuantity(quantity),
      description: check.description,
      store: (check.link && detectExternalSourceStore(check.link)) || store || "OTHER",
      photos: [],
    };
    if (buildExternalOrderText([item], getStoreLabel).overLimit) {
      return { ok: false, message: ITEM_INPUT_MESSAGES["description-too-long"] };
    }
    // Só quando a lista está vazia: o efeito que chama isto pode correr duas vezes em desenvolvimento.
    setItems((current) => (current.length ? current : [item]));
    setDraftState({ ...EMPTY_DRAFT, store: item.store });
    setFlashId(item.id);
    return { ok: true };
  }, []);

  const startEdit = useCallback((id: string) => {
    const item = items.find((current) => current.id === id);
    if (!item) return;
    draftSessionRef.current += 1;
    setEditingId(id);
    setDraftError(null);
    setDraftState({
      link: item.link ?? "",
      quantity: item.quantity,
      description: item.description,
      store: item.store,
      photos: item.photos,
    });
  }, [items]);

  const cancelEdit = useCallback(() => {
    draftSessionRef.current += 1;
    setEditingId(null);
    setDraftError(null);
    setDraftState((current) => ({ ...EMPTY_DRAFT, store: current.store }));
  }, []);

  const removeItem = useCallback((id: string) => {
    const index = items.findIndex((item) => item.id === id);
    if (index < 0) return;
    const removed = items[index];
    releasePhotoUrls(removed.photos);
    setItems(items.filter((item) => item.id !== id));
    if (editingId === id) cancelEdit();
    setNotice({ text: `Produto ${index + 1} removido.`, undo: { item: removed, index } });
  }, [cancelEdit, editingId, items]);

  const undoRemove = useCallback(() => {
    if (!notice?.undo) return;
    const { item, index } = notice.undo;
    setItems((current) => {
      if (current.some((existing) => existing.id === item.id)) return current;
      const next = [...current];
      next.splice(Math.min(index, next.length), 0, item);
      return next;
    });
    setFlashId(item.id);
    setNotice({ text: `Produto ${index + 1} reposto.` });
  }, [notice]);

  const reset = useCallback(() => {
    draftSessionRef.current += 1;
    releasePhotoUrls([...items.flatMap((item) => item.photos), ...draft.photos]);
    setItems([]);
    setDraftState(EMPTY_DRAFT);
    setEditingId(null);
    setDraftError(null);
    setNotice(null);
  }, [draft.photos, items]);

  return {
    processingPhotos,
    needsDetail,
    items,
    draft,
    setDraft,
    draftError,
    setDraftError,
    draftHasContent,
    editingId,
    editingIndex,
    notice,
    flashId,
    validateDraft,
    commitDraft,
    seedItem,
    addDraftPhotos,
    removeDraftPhoto,
    startEdit,
    cancelEdit,
    removeItem,
    undoRemove,
    reset,
  };
}

export type ExternalOrderItemsState = ReturnType<typeof useExternalOrderItems>;

function shortPath(link: string) {
  try {
    const url = new URL(link);
    const path = `${url.pathname}${url.search}`.replace(/^\/$/, "");
    return path.length > 48 ? `${path.slice(0, 48)}…` : path;
  } catch {
    return "";
  }
}

function PlusIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
  );
}

function LinkIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </svg>
  );
}

/** Miniatura de uma foto local. */
function PhotoThumb({ file, size = 56, onRemove, label }: { file: File; size?: number; onRemove?: () => void; label: string }) {
  const url = typeof window === "undefined" ? null : photoUrl(file);
  return (
    <span className="relative inline-flex shrink-0" style={{ width: size, height: size }}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={label} className="h-full w-full rounded-xl border object-cover" style={{ borderColor: BORDER }} />
      ) : (
        <span className="h-full w-full rounded-xl" style={{ background: SOFT }} />
      )}
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remover ${label}`}
          className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full text-xs font-black text-white shadow"
          style={{ background: TEXT }}
        >
          ×
        </button>
      ) : null}
    </span>
  );
}

function CameraIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path fillRule="evenodd" d="M4 5a2 2 0 00-2 2v8a2 2 0 002 2h12a2 2 0 002-2V7a2 2 0 00-2-2h-1.586a1 1 0 01-.707-.293l-1.121-1.121A2 2 0 0011.172 3H8.828a2 2 0 00-1.414.586L6.293 4.707A1 1 0 015.586 5H4zm6 9a3 3 0 100-6 3 3 0 000 6z" clipRule="evenodd" />
    </svg>
  );
}

function FieldError({ id, message }: { id: string; message: string }) {
  return (
    <p id={id} className="mt-2 rounded-xl border px-3 py-2 text-sm font-bold leading-5" style={{ borderColor: "#FCA5A5", background: "#FFF5F5", color: "#B42318" }}>
      {message}
    </p>
  );
}

/** Formulário "Adicionar produto" + lista "O teu pedido". */
export function ExternalOrderItemsBuilder({
  state,
  disabled = false,
  linkInputRef,
  onContinue,
}: {
  state: ExternalOrderItemsState;
  disabled?: boolean;
  linkInputRef: RefObject<HTMLInputElement | null>;
  /** Leva o cliente ao passo seguinte (contacto e envio), mais abaixo na página. */
  onContinue?: () => void;
}) {
  const { items, draft, setDraft, draftError, editingId, editingIndex, notice, flashId } = state;
  const descriptionRef = useRef<HTMLTextAreaElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const photosInOtherItems = totalPhotos(items.filter((item) => item.id !== editingId));
  const photosLeft = Math.max(0, Math.min(
    MAX_ITEM_PHOTOS - draft.photos.length,
    MAX_ORDER_PHOTOS - photosInOtherItems - draft.photos.length,
  ));
  const orderPhotosFull = photosInOtherItems + draft.photos.length >= MAX_ORDER_PHOTOS;
  const formCardRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLElement | null>(null);
  const isEditing = editingIndex >= 0;
  // Depois do primeiro produto o formulário fecha-se: o cliente vê a lista e escolhe entre
  // juntar outro produto ou continuar. Só volta a abrir quando ele o pede (ou ao editar).
  const [addingMore, setAddingMore] = useState(false);
  const showForm = items.length === 0 || isEditing || addingMore || state.draftHasContent || Boolean(draftError);
  const units = totalUnits(items);
  const atLimit = !isEditing && items.length >= MAX_ORDER_ITEMS;
  const preparingPhotos = state.processingPhotos > 0;

  const focusDraftError = useCallback((field: DraftField) => {
    requestAnimationFrame(() => {
      if (field === "description") descriptionRef.current?.focus();
      else if (field === "link") linkInputRef.current?.focus();
    });
  }, [linkInputRef]);

  const handleCommit = () => {
    const result = state.commitDraft();
    if (result.ok) {
      setAddingMore(false);
      // Sem voltar a abrir o teclado: mostra a lista com o produto novo e as duas opções seguintes.
      (document.activeElement as HTMLElement | null)?.blur?.();
      requestAnimationFrame(() => listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } else {
      focusDraftError(result.error.field);
    }
  };

  const handleEdit = (id: string) => {
    state.startEdit(id);
    requestAnimationFrame(() => {
      formCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      linkInputRef.current?.focus({ preventScroll: true });
    });
  };

  const handleAddAnother = () => {
    setAddingMore(true);
    requestAnimationFrame(() => {
      formCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      linkInputRef.current?.focus({ preventScroll: true });
    });
  };

  const handleCloseForm = () => {
    state.cancelEdit();
    setAddingMore(false);
  };

  // ── Adicionar / editar produto ───────────────────────────────
  const formCard = showForm ? (
      <div
        ref={formCardRef}
        className="rounded-[24px] border bg-white p-4 shadow-sm sm:p-6"
        style={{ borderColor: isEditing ? RED : BORDER, scrollMarginTop: "96px" }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.18em]" style={{ color: RED }}>
              {isEditing ? `A editar produto ${editingIndex + 1}` : `Passo 1 de 3 · Produto ${items.length + 1}`}
            </p>
            <h2 className="mt-1 font-[family-name:var(--font-sora)] text-lg font-black sm:text-xl" style={{ color: TEXT }}>
              {isEditing ? "Corrige os dados e guarda" : items.length ? "Adicionar outro produto" : "Adiciona o primeiro produto"}
            </h2>
          </div>
          {items.length ? (
            <span className="shrink-0 rounded-full px-3 py-1 text-xs font-black" style={{ background: SOFT, color: RED }}>
              {items.length}/{MAX_ORDER_ITEMS}
            </span>
          ) : null}
        </div>

        <div className="mt-4">
          <span className="text-sm font-black" style={{ color: TEXT }}>Loja</span>
          <p className="mt-0.5 text-xs font-semibold" style={{ color: MUTED }}>
            Ao colares o link, detectamos a loja automaticamente.
          </p>
          <StoreLogoPicker value={draft.store} onChange={(store) => setDraft({ store })} disabled={disabled} className="mt-3" />
        </div>

        {/* Link */}
        <div className="mt-5">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="itemLink" className="text-sm font-black" style={{ color: TEXT }}>
              Link ou descrição do produto
            </label>
          </div>
          <p className="mt-0.5 text-xs font-semibold leading-5" style={{ color: MUTED }}>
            Cola o link. Se não tens link, escreve o que procuras ou junta só uma foto: nós procuramos o produto.
          </p>
          <input
            id="itemLink"
            ref={linkInputRef}
            type="text"
            autoComplete="off"
            autoCapitalize="none"
            value={draft.link}
            onChange={(event) => {
              const link = event.target.value;
              const store = detectExternalSourceStore(link);
              setDraft(store ? { link, store } : { link });
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                handleCommit();
              }
            }}
            disabled={disabled}
            aria-invalid={draftError?.field === "link"}
            aria-describedby={draftError?.field === "link" ? "itemLink-error" : undefined}
            placeholder="Link ou o que procuras"
            className={`mt-2 w-full rounded-2xl border px-4 py-3.5 text-base outline-none transition-colors ${state.needsDetail && !draftError ? "field-attention" : ""}`}
            style={{
              borderColor: draftError?.field === "link" ? "#dc2626" : BORDER,
              background: draftError?.field === "link" ? "#FFF5F5" : "#FFFDFC",
            }}
          />
          {draftError?.field === "link" ? <FieldError id="itemLink-error" message={draftError.message} /> : null}
        </div>

        {/* Quantidade + descrição */}
        <div className="mt-5 grid gap-5 sm:grid-cols-[150px_minmax(0,1fr)]">
          <div>
            <label htmlFor="itemQuantity" className="text-sm font-black" style={{ color: TEXT }}>
              Quantidade <span style={{ color: RED }}>*</span>
            </label>
            <div
              className="mt-2 flex h-[52px] items-center overflow-hidden rounded-2xl border"
              style={{ borderColor: draftError?.field === "quantity" ? "#dc2626" : BORDER, background: "#FFFDFC" }}
            >
              <button
                type="button"
                aria-label="Diminuir quantidade"
                onClick={() => setDraft({ quantity: clampQuantity(draft.quantity - 1) })}
                disabled={disabled || draft.quantity <= 1}
                className="h-full w-12 shrink-0 text-xl font-black transition active:bg-black/5 disabled:opacity-30"
                style={{ color: RED }}
              >
                −
              </button>
              <input
                id="itemQuantity"
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_ITEM_QUANTITY}
                value={draft.quantity}
                onChange={(event) => setDraft({ quantity: clampQuantity(Number(event.target.value)) })}
                disabled={disabled}
                aria-invalid={draftError?.field === "quantity"}
                className="h-full w-full min-w-0 bg-transparent text-center text-base font-black outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                style={{ color: TEXT }}
              />
              <button
                type="button"
                aria-label="Aumentar quantidade"
                onClick={() => setDraft({ quantity: clampQuantity(draft.quantity + 1) })}
                disabled={disabled || draft.quantity >= MAX_ITEM_QUANTITY}
                className="h-full w-12 shrink-0 text-xl font-black transition active:bg-black/5 disabled:opacity-30"
                style={{ color: RED }}
              >
                +
              </button>
            </div>
            {draftError?.field === "quantity" ? <FieldError id="itemQuantity-error" message={draftError.message} /> : null}
          </div>

          <div>
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor="itemDescription" className="text-sm font-black" style={{ color: TEXT }}>
                Detalhes <span className="font-semibold" style={{ color: MUTED }}>(opcional)</span>
              </label>
              <span className="text-[11px] font-semibold" style={{ color: draft.description.length > MAX_ITEM_DESCRIPTION_CHARS ? "#B42318" : MUTED }}>
                {draft.description.length}/{MAX_ITEM_DESCRIPTION_CHARS}
              </span>
            </div>
            <textarea
              id="itemDescription"
              ref={descriptionRef}
              value={draft.description}
              onChange={(event) => setDraft({ description: event.target.value })}
              disabled={disabled}
              rows={2}
              maxLength={MAX_ITEM_DESCRIPTION_CHARS + 50}
              aria-invalid={draftError?.field === "description"}
              aria-describedby={draftError?.field === "description" ? "itemDescription-error" : undefined}
              placeholder="Ex.: cor preta, tamanho M, modelo Pro Max"
              className="mt-2 w-full resize-y rounded-2xl border px-4 py-3 text-base outline-none transition-colors"
              style={{
                borderColor: draftError?.field === "description" ? "#dc2626" : BORDER,
                background: draftError?.field === "description" ? "#FFF5F5" : "#FFFDFC",
              }}
            />
            {draftError?.field === "description" ? <FieldError id="itemDescription-error" message={draftError.message} /> : null}
          </div>
        </div>

        {/* Fotos deste produto */}
        <div className="mt-5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-black" style={{ color: TEXT }}>
              Fotos do produto <span className="font-semibold" style={{ color: MUTED }}>(opcional)</span>
            </span>
            <span className="text-[11px] font-semibold" style={{ color: MUTED }}>
              {draft.photos.length}/{MAX_ITEM_PHOTOS} neste produto
            </span>
          </div>
          <input
            ref={photoInputRef}
            type="file"
            multiple
            accept={ACCEPTED_PHOTO_TYPES.join(",")}
            onChange={(event) => {
              void state.addDraftPhotos(Array.from(event.target.files ?? []));
              event.target.value = "";
            }}
            disabled={disabled}
            className="sr-only"
            aria-hidden="true"
            tabIndex={-1}
          />
          <div className="mt-2 flex flex-wrap items-center gap-3">
            {draft.photos.map((file, index) => (
              <PhotoThumb key={`${file.name}-${file.size}-${index}`} file={file} label={`foto ${index + 1}`} onRemove={disabled ? undefined : () => state.removeDraftPhoto(index)} />
            ))}
            {preparingPhotos ? (
              <span role="status" className="flex h-14 items-center gap-2 rounded-xl border px-3 text-xs font-bold" style={{ borderColor: BORDER, color: MUTED, background: SOFT }}>
                <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-t-transparent" style={{ borderColor: RED, borderTopColor: "transparent" }} aria-hidden="true" />
                {state.processingPhotos > 1 ? `A preparar ${state.processingPhotos} fotos…` : "A preparar a foto…"}
              </span>
            ) : null}
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              disabled={disabled || photosLeft === 0 || preparingPhotos}
              className={`flex h-14 items-center justify-center gap-2 rounded-xl border-2 px-5 text-sm font-black shadow-sm transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 ${state.needsDetail && !draftError ? "field-attention" : ""}`}
              style={{ borderColor: RED, color: RED, background: SOFT }}
            >
              <CameraIcon />
              {draft.photos.length ? "Carregar mais fotos" : "Carregar foto"}
            </button>
          </div>
          {draftError?.field === "photos" ? (
            <FieldError id="itemPhotos-error" message={draftError.message} />
          ) : (
            <p className="mt-2 text-xs font-semibold leading-5" style={{ color: MUTED }}>
              {photosLeft === 0
                ? (orderPhotosFull && draft.photos.length < MAX_ITEM_PHOTOS
                  ? `Este pedido já tem as ${MAX_ORDER_PHOTOS} fotos que aceita.`
                  : `Este produto já tem as ${MAX_ITEM_PHOTOS} fotos que aceita.`)
                : `Captura de ecrã ou foto deste produto (PNG, JPG ou WebP). Reduzimos a foto automaticamente antes de enviar. Até ${MAX_ITEM_PHOTOS} fotos por produto.`}
            </p>
          )}
        </div>

        <div className={`mt-5 grid gap-2.5 ${isEditing || items.length ? "sm:grid-cols-2" : ""}`}>
          <button
            type="button"
            onClick={handleCommit}
            disabled={disabled || atLimit || preparingPhotos}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 px-5 py-3.5 text-sm font-black transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
            style={{ borderColor: RED, color: "white", background: RED }}
          >
            {isEditing ? "Guardar alterações" : <><PlusIcon /> {items.length ? "Juntar este produto ao pedido" : "Adicionar produto"}</>}
          </button>
          {isEditing || items.length ? (
            <button
              type="button"
              onClick={handleCloseForm}
              disabled={disabled}
              className="w-full rounded-2xl border px-5 py-3.5 text-sm font-black transition disabled:opacity-50"
              style={{ borderColor: BORDER, color: TEXT, background: "white" }}
            >
              Cancelar
            </button>
          ) : null}
        </div>
        {atLimit ? (
          <p className="mt-2 text-center text-xs font-semibold" style={{ color: MUTED }}>
            Chegaste ao máximo de {MAX_ORDER_ITEMS} produtos neste pedido.
          </p>
        ) : null}
      </div>
  ) : null;

  return (
    <div className="grid gap-4">
      {items.length === 0 ? formCard : null}

      {/* Feedback de adicionar / editar / remover */}
      <div aria-live="polite" className="min-h-0">
        {notice ? (
          <div className="flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-sm font-bold shadow-sm" style={{ background: "#ECFDF5", color: "#166534" }}>
            <span className="flex items-center gap-2">
              <svg className="shrink-0" width="16" height="16" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" d="M16.704 4.153a.75.75 0 01.143 1.052l-8 10.5a.75.75 0 01-1.127.075l-4.5-4.5a.75.75 0 011.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 011.05-.143z" clipRule="evenodd" /></svg>
              {notice.text}
            </span>
            {notice.undo ? (
              <button type="button" onClick={state.undoRemove} className="shrink-0 rounded-full px-3 py-1 text-xs font-black underline-offset-2 hover:underline" style={{ color: "#166534" }}>
                Anular
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* ── Lista de produtos do pedido ────────────────────────────── */}
      <section ref={listRef} aria-labelledby="order-items-title" className="rounded-[24px] border p-4 sm:p-6" style={{ borderColor: BORDER, background: "#FFF8F5", scrollMarginTop: "96px" }}>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.18em]" style={{ color: RED }}>Um único pedido</p>
            <h2 id="order-items-title" className="mt-1 font-[family-name:var(--font-sora)] text-lg font-black sm:text-xl" style={{ color: TEXT }}>
              O teu pedido
            </h2>
          </div>
          {items.length ? (
            <p className="text-sm font-black" style={{ color: TEXT }}>
              {productsLabel(items.length)} · <span style={{ color: RED }}>{unitsLabel(units)}</span>
            </p>
          ) : null}
        </div>

        {items.length === 0 ? (
          <div className="mt-4 rounded-2xl border-2 border-dashed px-4 py-8 text-center" style={{ borderColor: BORDER, background: "white" }}>
            <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-full" style={{ background: SOFT, color: RED }}>
              <LinkIcon />
            </span>
            <p className="mt-3 text-sm font-black" style={{ color: TEXT }}>Ainda não adicionaste produtos</p>
            <p className="mx-auto mt-1 max-w-xs text-xs font-semibold leading-5" style={{ color: MUTED }}>
              Cola o link ou descreve o primeiro produto acima e toca em &quot;Adicionar produto&quot;. Podes juntar vários produtos no mesmo pedido.
            </p>
          </div>
        ) : (
          <ol className="mt-4 grid gap-2.5">
            {items.map((item, index) => {
              const editingThis = editingId === item.id;
              const flashing = flashId === item.id;
              return (
                <li
                  key={item.id}
                  className="rounded-2xl border bg-white p-3.5 transition-[box-shadow,border-color] duration-500 sm:p-4"
                  style={{
                    borderColor: editingThis || flashing ? RED : "#F5E1DB",
                    boxShadow: flashing ? `0 0 0 4px ${RED}22` : "none",
                  }}
                >
                  <div className="flex items-start gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-black text-white" style={{ background: RED }}>
                      {index + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full px-2.5 py-0.5 text-[11px] font-black" style={{ background: SOFT, color: RED }}>
                          {getStoreLabel(item.store)}
                        </span>
                        <span className="rounded-full px-2.5 py-0.5 text-[11px] font-black" style={{ background: "#F3F4F6", color: TEXT }}>
                          {unitsLabel(item.quantity)}
                        </span>
                        {editingThis ? (
                          <span className="rounded-full px-2.5 py-0.5 text-[11px] font-black" style={{ background: "#FEF3C7", color: "#92400E" }}>
                            A editar
                          </span>
                        ) : null}
                      </div>
                      {item.link ? (
                        <a href={item.link} target="_blank" rel="noopener noreferrer" className="mt-2 flex min-w-0 items-center gap-1.5 text-sm font-bold hover:underline" style={{ color: TEXT }} title={item.link}>
                          <span className="shrink-0" style={{ color: RED }}><LinkIcon /></span>
                          <span className="shrink-0">{linkDomain(item.link)}</span>
                          <span className="truncate font-semibold" style={{ color: MUTED }}>{shortPath(item.link)}</span>
                        </a>
                      ) : (
                        <p className="mt-2 text-xs font-black uppercase tracking-[0.12em]" style={{ color: MUTED }}>
                          {item.description ? "Sem link · descrição" : "Sem link · procurar pela foto"}
                        </p>
                      )}
                      {item.description ? (
                        <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-6" style={{ color: "#3F3F46" }}>{item.description}</p>
                      ) : item.link ? (
                        <p className="mt-1 text-xs font-semibold" style={{ color: "#9CA3AF" }}>Sem descrição</p>
                      ) : null}
                      {item.photos.length ? (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {item.photos.map((file, photoIndex) => (
                            <PhotoThumb key={`${file.name}-${file.size}-${photoIndex}`} file={file} size={44} label={`foto ${photoIndex + 1} do produto ${index + 1}`} />
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>
                  <div className="mt-3 flex justify-end gap-2 border-t pt-3" style={{ borderColor: "#F5E1DB" }}>
                    <button
                      type="button"
                      onClick={() => handleEdit(item.id)}
                      disabled={disabled || editingThis || preparingPhotos}
                      aria-label={`Editar produto ${index + 1}`}
                      className="rounded-full border px-4 py-1.5 text-xs font-black transition disabled:opacity-40"
                      style={{ borderColor: BORDER, color: TEXT }}
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => state.removeItem(item.id)}
                      disabled={disabled}
                      aria-label={`Remover produto ${index + 1}`}
                      className="rounded-full border px-4 py-1.5 text-xs font-black transition disabled:opacity-40"
                      style={{ borderColor: "#FCA5A5", color: "#B42318" }}
                    >
                      Remover
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {items.length > 0 ? formCard : null}

      {/* ── E agora? Outro produto ou continuar ────────────────────── */}
      {items.length > 0 && !showForm ? (
        <div className="rounded-[24px] border bg-white p-4 shadow-sm sm:p-6" style={{ borderColor: RED }}>
          <p className="text-xs font-black uppercase tracking-[0.18em]" style={{ color: RED }}>E agora?</p>
          <h2 className="mt-1 font-[family-name:var(--font-sora)] text-lg font-black sm:text-xl" style={{ color: TEXT }}>
            Queres mais algum produto?
          </h2>
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleAddAnother}
              disabled={disabled || atLimit}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 px-5 py-3.5 text-sm font-black transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
              style={{ borderColor: RED, color: RED, background: "white" }}
            >
              <PlusIcon /> Sim, adicionar outro
            </button>
            {onContinue ? (
              <button
                type="button"
                onClick={onContinue}
                disabled={disabled}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 px-5 py-3.5 text-sm font-black text-white transition active:scale-[0.99] disabled:opacity-50"
                style={{ borderColor: RED, background: RED }}
              >
                Não, continuar <span aria-hidden="true">↓</span>
              </button>
            ) : null}
          </div>
          <p className="mt-3 text-xs font-semibold leading-5" style={{ color: MUTED }}>
            {atLimit
              ? `Chegaste ao máximo de ${MAX_ORDER_ITEMS} produtos neste pedido. Falta só o teu contacto e enviar.`
              : "Para terminar falta só o teu contacto e enviar o pedido, logo abaixo."}
          </p>
        </div>
      ) : null}
    </div>
  );
}
