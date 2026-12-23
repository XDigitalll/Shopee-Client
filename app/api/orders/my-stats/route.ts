import { NextRequest, NextResponse } from "next/server";
import { computeOrderStats } from "@/lib/order-money";
import { BACKEND_ACCESS_COOKIE, SESSION_COOKIE } from "@/lib/session";
import { getBackendUrl } from "@/lib/server/backend-url";

const BACKEND_URL = getBackendUrl();

export async function GET(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value || request.cookies.get(BACKEND_ACCESS_COOKIE)?.value;
  const backendUrl = new URL(`${BACKEND_URL}/orders/me`);
  backendUrl.searchParams.set("page", "0");
  backendUrl.searchParams.set("size", "100");
  // Só contamos estados e totais: a linha do tempo detalhada não faz falta aqui.
  backendUrl.searchParams.set("view", "summary");

  try {
    const response = await fetch(backendUrl, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      cache: "no-store",
    });

    if (!response.ok) {
      const text = await response.text();
      return new NextResponse(text, {
        status: response.status,
        headers: {
          "Content-Type": response.headers.get("Content-Type") || "application/json",
        },
      });
    }

    const page = await response.json() as { content?: Record<string, unknown>[] };
    return NextResponse.json(computeOrderStats(page.content || []));
  } catch (error) {
    if (process.env.NODE_ENV !== "production") {
      console.error("[orders/my-stats] service unavailable", error);
    }
    return NextResponse.json(
      {
        message: "Estamos com dificuldade em carregar os teus dados. Tenta novamente dentro de instantes.",
      },
      { status: 502 }
    );
  }
}
