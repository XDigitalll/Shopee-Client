/**
 * The two ways to buy a ready-made product, named the same everywhere (menu, home sections, page titles, card badges).
 * - /store    → products already in Mozambique.
 * - /catalogo → products ordered for the customer; the delivery time is set per product in the admin.
 * No fixed number of days here: the real estimate is the one shown on each product.
 */
export const READY_STOCK = {
  label: "Pronta entrega",
  hint: "Já em Moçambique",
} as const;

export const MADE_TO_ORDER = {
  label: "Por encomenda",
  hint: "Prazo indicado em cada produto",
} as const;

/** Card badge for a /store product: some of them are made to order too. */
export function storeProductBadge(madeToOrder?: boolean | null): string {
  return madeToOrder ? MADE_TO_ORDER.label : READY_STOCK.label;
}

/** Badge colours: green = already here, amber = ordered. Anything else (discount, merchandising) keeps the brand red. */
export const SHOPPING_PATH_BADGE_COLORS: Record<string, string> = {
  [READY_STOCK.label]: "#15803D",
  [MADE_TO_ORDER.label]: "#B45309",
};
