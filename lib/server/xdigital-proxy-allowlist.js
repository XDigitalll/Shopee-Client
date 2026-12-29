const BLOCKED_PREFIXES = [
  "admin",
  "super-admin",
  "finance",
  "internal",
  "management",
  "actuator",
  "debug",
  "payments/admin",
];

const ALLOWED_EXACT = new Map([
  ["GET", [
    "banners",
    "banners/public",
    "cart",
    "cart/me",
    "categories",
    "customer/orders/attention-summary",
    "me/profile",
    "orders/me",
    "orders/my-orders",
    "orders/my-stats",
    "payment-settings/public",
    "users/me",
    "users/me/addresses",
  ]],
  ["POST", [
    "auth/logout",
    "cart/add",
    "coupons/validate",
    "orders/external",
    "orders/from-cart",
    "users/me/addresses",
    "users/me/avatar",
    "users/me/email-verification/request",
    "users/me/email-verification/confirm",
    "users/me/phone-verification/request",
    "users/me/phone-verification/confirm",
  ]],
  ["PUT", [
    "me/profile",
    "users/me",
    "users/me/notifications",
    "users/me/password",
  ]],
]);

function normalizePath(path) {
  const parts = Array.isArray(path) ? path : String(path || "").split("/");
  return parts
    .map((part) => String(part || "").trim())
    .filter(Boolean)
    .join("/")
    .replace(/\/+/g, "/")
    .toLowerCase();
}

function isNumericSegment(value) {
  return /^\d+$/.test(value);
}

function isAllowedByPattern(method, path) {
  const segments = path.split("/");

  if (method === "GET") {
    if (segments[0] === "catalog") return segments.length <= 4;
    if (segments[0] === "products") return segments.length <= 3;
    if (segments[0] === "categories") return segments.length <= 2;
    if (path.startsWith("public/")) return true;
    if (segments[0] === "tracking" && segments[1] === "public") return true;
    if (segments[0] === "api" && segments[1] === "public" && segments[2] === "track") return segments.length === 4;
    if (segments[0] === "orders" && isNumericSegment(segments[1]) && segments[2] === "clarification-request" && segments[3] === "active") return segments.length === 4;
    // E7: produtos, mudancas de preco, cobrancas adicionais e reembolsos da propria encomenda (so leitura).
    if (segments[0] === "orders" && isNumericSegment(segments[1])
      && ["lines", "price-adjustments", "supplementary-charges", "refunds", "billing-history"].includes(segments[2])) return segments.length === 3;
    // Fase 3.9 (cobranca por peso): vista e codigo de levantamento da propria encomenda; fotografia da balanca.
    if (isWeightOrderPath(segments)) {
      if (segments.length === 3) return true;
      if (segments[3] === "pickup-code") return segments.length === 4;
      if (isWeightScalePhotoSegments(segments)) return true;
    }
  }

  if (method === "POST") {
    if (segments[0] === "catalog" && segments[1] === "products" && segments[2] && segments[3] === "order") return segments.length === 4;
    if (segments[0] === "catalog" && segments[1] === "perfume-promotions" && segments[2] && segments[3] === "order") return segments.length === 4;
    if (segments[0] === "auth") return segments.length === 2;
    if (segments[0] === "public" && segments[1] === "quotes" && segments[2] && ["accept", "reject"].includes(segments[3])) return segments.length === 4;
    // Morada de entrega do pedido: criar um novo local ou escolher uma morada guardada (o backend so aceita POST).
    if (segments[0] === "orders" && isNumericSegment(segments[1]) && segments[2] === "delivery-address"
      && ["create", "select"].includes(segments[3])) return segments.length === 4;
    // /sync must be checked BEFORE the bare /paysuite rule, because
    // "return segments.length === 4" would exit with false for 5-segment paths.
    if (segments[0] === "orders" && isNumericSegment(segments[1]) && segments[2] === "payment" && segments[3] === "paysuite" && segments[4] === "sync") return segments.length === 5;
    if (segments[0] === "orders" && isNumericSegment(segments[1]) && segments[2] === "payment" && segments[3] === "paysuite" && segments[4] === "retry") return segments.length === 5;
    if (segments[0] === "orders" && isNumericSegment(segments[1]) && segments[2] === "payment" && segments[3] === "paysuite") return segments.length === 4;
    if (segments[0] === "orders" && segments[1] && segments[2] === "payment-proof" && segments[3] === "public") return segments.length === 4;
    if (segments[0] === "orders" && isNumericSegment(segments[1]) && segments[2] === "clarification-request" && isNumericSegment(segments[3]) && segments[4] === "answer") return segments.length === 5;
    // E7: accoes do cliente sobre a propria encomenda. O backend valida o dono, o estado e os prazos.
    if (segments[0] === "orders" && isNumericSegment(segments[1]) && isNumericSegment(segments[3]) && segments.length === 5) {
      if (segments[2] === "lines" && segments[4] === "remove") return true;
      if (segments[2] === "price-adjustments" && ["accept", "remove"].includes(segments[4])) return true;
      if (segments[2] === "supplementary-charges" && segments[4] === "proof") return true;
      if (segments[2] === "refunds" && segments[4] === "destination") return true;
    }
    // Fase 3.9: pedidos do cliente na cobranca por peso (o backend confirma o dono e a conta verificada).
    if (isWeightOrderPath(segments)) {
      if (segments[3] === "pickup-code" && segments[4] === "regenerate") return segments.length === 5;
      if (isWeightIdempotentSegments(segments)) return true;
    }
  }

  if (method === "PUT") {
    if (segments[0] === "cart" && segments[1] === "items" && isNumericSegment(segments[2])) return segments.length === 3;
    if (segments[0] === "orders" && isNumericSegment(segments[1])) {
      return [
        "approve",
        "cancel",
        "confirm-received",
      ].includes(segments[2]) && segments.length === 3;
    }
    if (segments[0] === "orders" && segments[1] && segments[2] === "delivery" && segments[3] === "public") return segments.length === 4;
  }

  if (method === "PATCH") {
    if (segments[0] === "customer" && segments[1] === "orders" && isNumericSegment(segments[2]) && segments[3] === "mark-updates-seen") return segments.length === 4;
    if (segments[0] === "customer" && segments[1] === "orders" && isNumericSegment(segments[2]) && segments[3] === "confirm-delivery") return segments.length === 4;
    if (segments[0] === "orders" && isNumericSegment(segments[1]) && segments[2] === "customer-edit") return segments.length === 3;
    // D3: cancel with a reason (body { reason }); the plain PUT cancel stays allowed above.
    if (segments[0] === "orders" && isNumericSegment(segments[1]) && segments[2] === "cancel") return segments.length === 3;
  }

  if (method === "DELETE") {
    if (segments[0] === "cart" && segments[1] === "items" && isNumericSegment(segments[2])) return segments.length === 3;
    if (segments[0] === "users" && segments[1] === "me" && segments[2] === "addresses" && isNumericSegment(segments[3])) return segments.length === 4;
  }

  return false;
}

/** orders/{numero}/weight[/...] */
function isWeightOrderPath(segments) {
  return segments[0] === "orders" && isNumericSegment(segments[1]) && segments[2] === "weight";
}

/** orders/{n}/weight/packages/{n}/scale-photo */
function isWeightScalePhotoSegments(segments) {
  return isWeightOrderPath(segments) && segments.length === 6 && segments[3] === "packages"
    && isNumericSegment(segments[4]) && segments[5] === "scale-photo";
}

/** Os quatro POST da cobranca por peso que levam Idempotency-Key. */
function isWeightIdempotentSegments(segments) {
  if (!isWeightOrderPath(segments)) return false;
  if (segments.length === 4) return ["charge-requests", "handover-choice"].includes(segments[3]);
  return segments.length === 6 && segments[3] === "charges" && isNumericSegment(segments[4])
    && ["cancel-requests", "transfer-proofs"].includes(segments[5]);
}

/** Pedido (ja permitido) cuja Idempotency-Key o proxy reencaminha: pedidos do cliente na cobranca por peso. */
function isWeightIdempotentWrite(path, method = "POST") {
  return String(method || "").toUpperCase() === "POST" && isWeightIdempotentSegments(normalizePath(path).split("/"));
}

/** Unico caminho devolvido em bytes (imagem): a fotografia da balanca de um pacote da propria encomenda. */
function isWeightScalePhoto(path, method = "GET") {
  return String(method || "").toUpperCase() === "GET" && isWeightScalePhotoSegments(normalizePath(path).split("/"));
}

function isAllowedXdigitalProxyPath(path, method = "GET") {
  const normalizedPath = normalizePath(path);
  const normalizedMethod = String(method || "GET").toUpperCase();

  if (!normalizedPath) {
    return false;
  }

  if (BLOCKED_PREFIXES.some((prefix) => normalizedPath === prefix || normalizedPath.startsWith(`${prefix}/`))) {
    return false;
  }

  const exact = ALLOWED_EXACT.get(normalizedMethod);
  if (exact?.includes(normalizedPath)) {
    return true;
  }

  return isAllowedByPattern(normalizedMethod, normalizedPath);
}

module.exports = {
  BLOCKED_PREFIXES,
  isAllowedXdigitalProxyPath,
  isWeightIdempotentWrite,
  isWeightScalePhoto,
};
