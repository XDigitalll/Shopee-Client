import { NextRequest, NextResponse } from "next/server";
import { BACKEND_ACCESS_COOKIE, SESSION_COOKIE } from "@/lib/session";
import { XSRF_COOKIE } from "@/lib/csrf";
import { forwardNamedSetCookies } from "@/lib/proxy-cookies";
import { getBackendUrl } from "@/lib/server/backend-url";
import { purchaseGroupFromList } from "@/lib/order-purchase-group";

const BACKEND_URL = getBackendUrl();

type Context = { params: Promise<{ id: string }> };

type BackendOrder = Record<string, unknown>;

const FALLBACK_STATUSES = new Set([400, 404, 405, 500, 501]);

/**
 * Uma encomenda do cliente e as outras da mesma compra, completas, no mesmo formato de /api/orders/my-orders
 * (uma lista). As páginas de pagamento, cotação, recibo e extracto só precisam disto: antes pediam as 100
 * encomendas mais recentes e procuravam lá esta.
 *
 * Encomenda que não é do cliente (ou não existe) dá lista vazia, como antes ("não está na lista").
 */
export async function GET(request: NextRequest, context: Context) {
  const { id } = await context.params;
  const token = request.cookies.get(SESSION_COOKIE)?.value || request.cookies.get(BACKEND_ACCESS_COOKIE)?.value;
  const headers = token ? { Authorization: `Bearer ${token}` } : undefined;

  if (!/^\d+$/.test(id)) {
    return NextResponse.json([]);
  }

  try {
    const response = await fetch(`${BACKEND_URL}/orders/${id}/purchase-group`, { headers, cache: "no-store" });

    if (response.ok) {
      const orders = (await response.json()) as BackendOrder[];
      const nextResponse = NextResponse.json(Array.isArray(orders) ? orders : []);
      forwardNamedSetCookies(nextResponse, response.headers, [XSRF_COOKIE]);
      return nextResponse;
    }

    // 404: encomenda de outro cliente / inexistente. 400/405/500/501: servidor ainda sem este endereço (um
    // servidor antigo responde 500 a endereços que não conhece) ou falha só deste endereço. Em todos estes casos
    // fazemos o que se fazia antes (procurar na lista completa): o resultado é exactamente o de sempre.
    // Sessão (401/403) e base de dados indisponível (503) seguem tal como vieram.
    if (FALLBACK_STATUSES.has(response.status)) {
      return await fromFullList(id, headers);
    }

    return relay(response);
  } catch {
    return NextResponse.json(
      { message: "Não conseguimos carregar os teus pedidos. Tenta atualizar a página." },
      { status: 502 }
    );
  }
}

async function fromFullList(id: string, headers: Record<string, string> | undefined) {
  const backendUrl = new URL(`${BACKEND_URL}/orders/me`);
  backendUrl.searchParams.set("page", "0");
  backendUrl.searchParams.set("size", "100");
  const response = await fetch(backendUrl, { headers, cache: "no-store" });
  if (!response.ok) {
    return relay(response);
  }

  const page = (await response.json()) as { content?: BackendOrder[] };
  const nextResponse = NextResponse.json(purchaseGroupFromList(page.content || [], id));
  forwardNamedSetCookies(nextResponse, response.headers, [XSRF_COOKIE]);
  return nextResponse;
}

async function relay(response: Response) {
  const text = await response.text();
  return new NextResponse(text, {
    status: response.status,
    headers: { "Content-Type": response.headers.get("Content-Type") || "application/json" },
  });
}
