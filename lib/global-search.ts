/**
 * Global search (header magnifier + bottom nav "Pesquisar") → /pesquisa?q=...
 * Searches store products (GET /products?name=) and "Escolhas da ShopeeMz" (GET /catalog/products?search=);
 * both ignore case and accents on the backend.
 */

export const GLOBAL_SEARCH_PATH = "/pesquisa";
export const GLOBAL_SEARCH_INPUT_ID = "pesquisa-global";

export function globalSearchHref(term?: string) {
  const q = term?.trim();
  return q ? `${GLOBAL_SEARCH_PATH}?q=${encodeURIComponent(q)}` : GLOBAL_SEARCH_PATH;
}

/** Puts the cursor in the search input when it is on the page. Returns false otherwise. */
export function focusGlobalSearchInput(): boolean {
  if (typeof document === "undefined") return false;
  const input = document.getElementById(GLOBAL_SEARCH_INPUT_ID);
  if (!(input instanceof HTMLInputElement)) return false;
  input.focus();
  input.select();
  return true;
}
