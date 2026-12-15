import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
import { BACKEND_ACCESS_COOKIE, SESSION_COOKIE } from "@/lib/session";
import { XSRF_COOKIE, XSRF_HEADER } from "@/lib/csrf";
import { forwardNamedSetCookies } from "@/lib/proxy-cookies";
import { getBackendUrl } from "@/lib/server/backend-url";
import { isAllowedXdigitalProxyPath } from "@/lib/server/xdigital-proxy-allowlist";
import { mediaType, requestSizeBytes, summarizeMultipartParts } from "@/lib/server/proxy-log";

const BACKEND_URL = getBackendUrl();
const FORBIDDEN_MESSAGE = "Endpoint não permitido neste canal.";

function clientIp(request: NextRequest) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || request.headers.get("x-real-ip")
    || "unknown";
}

async function forward(request: NextRequest, path: string[]) {
  const startedAt = Date.now();
  // Path only (no host, no query string): query strings may carry phone numbers or tokens.
  const endpoint = `/${path.join("/")}`;
  if (!isAllowedXdigitalProxyPath(path, request.method)) {
    console.warn("[security:client-proxy-blocked]", {
      method: request.method,
      path: endpoint,
      ip: clientIp(request),
    });
    return NextResponse.json(
      { message: FORBIDDEN_MESSAGE },
      { status: 403 }
    );
  }

  const url = new URL(request.url);
  const backendUrl = new URL(`${BACKEND_URL}/${path.join("/")}`);

  backendUrl.search = url.search;

  const headers = new Headers();
  const contentType = request.headers.get("content-type") ?? "";
  // Catalog orders (single product or perfume promotion bundle) require an Idempotency-Key, which the
  // backend uses to avoid duplicate orders. It is the only client header forwarded besides session/CSRF.
  const isCatalogOrder = request.method === "POST"
    && path.length === 4
    && path[0] === "catalog"
    && (path[1] === "products" || path[1] === "perfume-promotions")
    && path[3] === "order";
  const idempotencyKey = request.headers.get("Idempotency-Key")?.trim() || "";

  if (isCatalogOrder && !idempotencyKey) {
    return NextResponse.json({
      code: "IDEMPOTENCY_KEY_REQUIRED",
      message: "Não foi possível iniciar a encomenda. Atualize a página e tente novamente.",
    }, { status: 400 });
  }

  if (isCatalogOrder) {
    console.info("[catalog-order]", {
      kind: path[1] === "perfume-promotions" ? "perfume-promotion" : "product",
      slug: path[2],
      hasIdempotencyKey: true,
      keyPrefix: idempotencyKey.slice(0, 8),
    });
    headers.set("Idempotency-Key", idempotencyKey);
  }

  const cookieToken = request.cookies.get(SESSION_COOKIE)?.value || request.cookies.get(BACKEND_ACCESS_COOKIE)?.value;
  if (cookieToken) {
    headers.set("Authorization", `Bearer ${cookieToken}`);
  }

  if (contentType && !contentType.toLowerCase().includes("multipart/form-data")) {
    headers.set("Content-Type", contentType);
  }

  // Forward X-XSRF-TOKEN header from browser to Spring Boot
  const xsrfToken = request.headers.get(XSRF_HEADER.toLowerCase()) ??
    request.headers.get(XSRF_HEADER);
  if (xsrfToken) {
    headers.set(XSRF_HEADER, xsrfToken);
  }

  // Forward XSRF-TOKEN cookie from browser to Spring Boot
  const xsrfCookieValue = request.cookies.get(XSRF_COOKIE)?.value;
  if (xsrfCookieValue) {
    const existingCookie = headers.get("Cookie") ?? "";
    const xsrfCookiePair = `${XSRF_COOKIE}=${xsrfCookieValue}`;
    headers.set("Cookie", existingCookie ? `${existingCookie}; ${xsrfCookiePair}` : xsrfCookiePair);
  }

  const init: RequestInit = {
    method: request.method,
    headers,
    cache: "no-store",
  };

  // Structural summary only — never field values, file names or file bytes (see lib/server/proxy-log.js).
  let multipartParts: ReturnType<typeof summarizeMultipartParts> | null = null;

  if (request.method !== "GET" && request.method !== "HEAD") {
    if (contentType.toLowerCase().includes("multipart/form-data")) {
      const incomingFormData = await request.formData();
      const outgoingFormData = new FormData();

      for (const [key, value] of incomingFormData.entries()) {
        outgoingFormData.append(key, value);
      }

      multipartParts = summarizeMultipartParts(incomingFormData);

      const multipartHeaders = new Headers();
      multipartHeaders.set("Accept", "application/json");
      const authHeader = headers.get("Authorization");
      if (authHeader) {
        multipartHeaders.set("Authorization", authHeader);
      }
      const forwardedXsrfToken = headers.get(XSRF_HEADER);
      if (forwardedXsrfToken) {
        multipartHeaders.set(XSRF_HEADER, forwardedXsrfToken);
      }
      const forwardedCookie = headers.get("Cookie");
      if (forwardedCookie) {
        multipartHeaders.set("Cookie", forwardedCookie);
      }

      init.headers = multipartHeaders;
      init.body = outgoingFormData;
    } else {
      // Corpo vazio = sem corpo. Enviar "" fazia o fetch marcar o pedido como text/plain, e o Spring responde 415
      // nos endpoints com @RequestBody(required = false) (ex.: confirmar destino do reembolso, retirar produto).
      const text = await request.text();
      if (text) {
        init.body = text;
      }
    }
  }

  let backendResponse: Response;
  try {
    backendResponse = await fetch(backendUrl, init);
  } catch (err) {
    console.error("[proxy] Backend unreachable:", {
      method: request.method,
      endpoint,
      durationMs: Date.now() - startedAt,
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { message: "Não conseguimos contactar o servidor. Tenta atualizar a página." },
      { status: 502 }
    );
  }

  let text: string;
  try {
    text = await backendResponse.text();
  } catch (err) {
    console.error("[proxy] Failed to read backend response body:", err);
    return NextResponse.json(
      { message: "Erro ao ler resposta do servidor backend." },
      { status: 502 }
    );
  }

  if (!backendResponse.ok) {
    // Parse body so we can surface the backend reason clearly in the log.
    let parsedBody: Record<string, unknown> | null = null;
    try {
      parsedBody = JSON.parse(text) as Record<string, unknown>;
    } catch {
      // body is not JSON — log raw preview
    }
    const bodyMessage = parsedBody
      ? (parsedBody.message ?? parsedBody.error ?? parsedBody.messages ?? null)
      : (text.length > 200 ? `${text.slice(0, 200)}…` : text || "(empty)");

    const logLevel = backendResponse.status >= 500 ? "error" : "warn";
    (logLevel === "error" ? console.error : console.warn)("[proxy:xdigital:error]", {
      status: backendResponse.status,
      method: request.method,
      endpoint,
      durationMs: Date.now() - startedAt,
      reason: bodyMessage,
      hasAuthCookie: Boolean(cookieToken),
      hasXsrfHeader: Boolean(xsrfToken),
    });
  }

  if (multipartParts) {
    console.info("[proxy:xdigital:multipart]", {
      method: request.method,
      endpoint,
      status: backendResponse.status,
      durationMs: Date.now() - startedAt,
      requestBytes: requestSizeBytes(request.headers),
      contentType: mediaType(contentType),
      parts: multipartParts,
    });
  }

  const nextResponse = new NextResponse(text, {
    status: backendResponse.status,
    headers: {
      "Content-Type": backendResponse.headers.get("Content-Type") || "application/json",
    },
  });

  // Forward XSRF-TOKEN Set-Cookie from Spring Boot to the browser so JS can
  // read it and include it as X-XSRF-TOKEN on subsequent mutation requests.
  forwardNamedSetCookies(nextResponse, backendResponse.headers, [XSRF_COOKIE]);

  return nextResponse;
}

type RouteContext = {
  params: Promise<{
    path: string[];
  }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  const { path } = await context.params;
  return forward(request, path);
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { path } = await context.params;
  return forward(request, path);
}

export async function PUT(request: NextRequest, context: RouteContext) {
  const { path } = await context.params;
  return forward(request, path);
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { path } = await context.params;
  return forward(request, path);
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const { path } = await context.params;
  return forward(request, path);
}
