import { NextRequest, NextResponse } from "next/server";
import { BACKEND_ACCESS_COOKIE, SESSION_COOKIE } from "@/lib/session";
import { XSRF_COOKIE } from "@/lib/csrf";
import { forwardNamedSetCookies } from "@/lib/proxy-cookies";
import { getBackendUrl } from "@/lib/server/backend-url";
import { purchaseGroupErrorAction, purchaseGroupFromList } from "@/lib/order-purchase-group";

const BACKEND_URL = getBackendUrl();

type Context = { params: Promise<{ id: string }> };

type BackendOrder = Record<string, unknown>;

// Estado desta instância do servidor do site. Quando o servidor (backend) ainda não tem o endereço novo,
// deixa-se de o pedir durante 10 minutos (evita um pedido inútil e um erro no registo do servidor a cada vez).
const MISSING_RETRY_MS = 10 * 60_000;
let endpointKnownToWork = false;
let endpointMissingUntil = 0;

/**
 * Uma encomenda do cliente e as outras da mesma compra, completas, no mesmo formato de /api/orders/my-orders
 * (uma lista). As páginas de pagamento, cotação, recibo e extracto só precisam disto: antes pediam as 100
 * encomendas mais recentes e procuravam lá esta.
 *
 * Encomenda que não é do cliente (ou não existe, ou foi apagada) dá lista vazia, como antes ("não está na lista").
 */
export async function GET(request: NextRequest, context: Context) {
  const { id } = await context.params;
  const token = request.cookies.get(SESSION_COOKIE)?.value || request.cookies.get(BACKEND_ACCESS_COOKIE)?.value;
  const headers = token ? { Authorization: `Bearer ${token}` } : undefined;

  if (!/^\d+$/.test(id)) {
    return NextResponse.json([]);
  }

  try {
    if (Date.now() < endpointMissingUntil) {
      return await fromFullList(id, headers);
    }

    const response = await fetch(`${BACKEND_URL}/orders/${id}/purchase-group`, { headers, cache: "no-store" });

    if (response.ok) {
      endpointKnownToWork = true;
      const orders = (await response.json()) as BackendOrder[];
      const nextResponse = NextResponse.json(Array.isArray(orders) ? orders : []);
      forwardNamedSetCookies(nextResponse, response.headers, [XSRF_COOKIE]);
      return nextResponse;
    }

    const text = await response.text();
    const action = purchaseGroupErrorAction(response.status, messageOf(text), endpointKnownToWork);
    if (action === "empty") {
      return NextResponse.json([]);
    }
    if (action === "fallback") {
      // Servidor ainda sem este endereço: fazemos o que se fazia antes (procurar na lista completa).
      endpointMissingUntil = Date.now() + MISSING_RETRY_MS;
      return await fromFullList(id, headers);
    }
    return relayText(response, text);
  } catch {
    return NextResponse.json(
      { message: "Não conseguimos carregar os teus pedidos. Tenta atualizar a página." },
      { status: 502 }
    );
  }
}

function messageOf(text: string) {
  try {
    const payload = JSON.parse(text) as { message?: unknown };
    return typeof payload?.message === "string" ? payload.message : null;
  } catch {
    return null;
  }
}

async function fromFullList(id: string, headers: Record<string, string> | undefined) {
  const backendUrl = new URL(`${BACKEND_URL}/orders/me`);
  backendUrl.searchParams.set("page", "0");
  backendUrl.searchParams.set("size", "100");
  const response = await fetch(backendUrl, { headers, cache: "no-store" });
  if (!response.ok) {
    return relayText(response, await response.text());
  }

  const page = (await response.json()) as { content?: BackendOrder[] };
  const nextResponse = NextResponse.json(purchaseGroupFromList(page.content || [], id));
  forwardNamedSetCookies(nextResponse, response.headers, [XSRF_COOKIE]);
  return nextResponse;
}

function relayText(response: Response, text: string) {
  return new NextResponse(text, {
    status: response.status,
    headers: { "Content-Type": response.headers.get("Content-Type") || "application/json" },
  });
}
