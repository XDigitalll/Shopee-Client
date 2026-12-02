/**
 * "Pesquisar" (mobile bottom nav) → home page catalogue section, with the cursor in the search input.
 *
 * - Already on "/": the nav calls focusProductSearch() directly (inside the tap, so phones also open the keyboard).
 * - From another page: the nav calls requestProductSearchFocus() and navigates to "/#pesquisar"; the home page
 *   calls consumeProductSearchFocusRequest() once mounted and focuses the input when the products have loaded.
 */

/** id of the search form (anchor target of "/#pesquisar"). */
export const PRODUCT_SEARCH_ANCHOR_ID = "pesquisar";
/** id of the search input. */
export const PRODUCT_SEARCH_INPUT_ID = "pesquisa-produtos";
export const PRODUCT_SEARCH_HREF = `/#${PRODUCT_SEARCH_ANCHOR_ID}`;

const FOCUS_REQUEST_KEY = "shopeemz:focus-product-search";

/** Scrolls the search input into view and puts the cursor in it. Returns false if it is not on the page. */
export function focusProductSearch(): boolean {
  if (typeof document === "undefined") return false;
  const input = document.getElementById(PRODUCT_SEARCH_INPUT_ID);
  if (!(input instanceof HTMLInputElement)) return false;
  input.scrollIntoView({ block: "center", behavior: "smooth" });
  input.focus({ preventScroll: true });
  return true;
}

export function requestProductSearchFocus() {
  try {
    window.sessionStorage.setItem(FOCUS_REQUEST_KEY, "1");
  } catch {
    // Storage unavailable (private mode): the "#pesquisar" hash is still checked.
  }
}

/** True (once) if the search should be focused: requested by the nav, or the URL ends with "#pesquisar". */
export function consumeProductSearchFocusRequest(): boolean {
  let requested = false;
  try {
    requested = window.sessionStorage.getItem(FOCUS_REQUEST_KEY) === "1";
    window.sessionStorage.removeItem(FOCUS_REQUEST_KEY);
  } catch {
    // ignore
  }
  return requested || window.location.hash === `#${PRODUCT_SEARCH_ANCHOR_ID}`;
}
