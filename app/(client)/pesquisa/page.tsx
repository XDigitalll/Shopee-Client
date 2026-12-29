"use client";

import Link from "next/link";
import { FormEvent, Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { SharedProductCard } from "@/components/products/shared-product-card";
import { catalogWeightNote } from "@/lib/catalog-weight";
import { catalogEstimatedDeliveryTime, catalogImage, type CatalogPage, type CatalogProduct } from "@/lib/catalog";
import { GLOBAL_SEARCH_INPUT_ID, globalSearchHref } from "@/lib/global-search";
import type { Product } from "@/lib/types";
import { catalogCardImages, storeCardImages } from "@/lib/card-images";
import { MADE_TO_ORDER, READY_STOCK, storeProductBadge } from "@/lib/shopping-paths";

const RED = "#E8431A";
const DARK = "#1A1410";
const PAGE_SIZE = 24;
const TYPING_DELAY_MS = 350;

type SourceResult<T> = { items: T[]; total: number; failed: boolean };
type SearchResults = { term: string; store: SourceResult<Product>; catalog: SourceResult<CatalogProduct> };

function storeProductImage(product: Product) {
  return (
    product.primaryThumbnailUrl ||
    product.primaryImageUrl ||
    product.gallery?.find((img) => img.primaryImage)?.thumbnailUrl ||
    product.gallery?.[0]?.thumbnailUrl ||
    product.gallery?.[0]?.originalUrl ||
    product.images?.[0] ||
    ""
  );
}

async function fetchSource<T>(path: string): Promise<SourceResult<T>> {
  try {
    const res = await fetch(`/api/xdigital/${path}`, { cache: "no-store" });
    if (!res.ok) throw new Error(String(res.status));
    const page = (await res.json()) as Partial<CatalogPage<T>>;
    const items = Array.isArray(page?.content) ? page.content : [];
    return { items, total: typeof page?.totalElements === "number" ? page.totalElements : items.length, failed: false };
  } catch {
    return { items: [], total: 0, failed: true };
  }
}

/** Both sources in parallel; each one fails on its own (the other still shows). */
async function searchEverything(term: string): Promise<SearchResults> {
  const storeParams = new URLSearchParams({ page: "0", size: String(PAGE_SIZE), name: term });
  const catalogParams = new URLSearchParams({ page: "0", size: String(PAGE_SIZE), search: term });
  const [store, catalog] = await Promise.all([
    fetchSource<Product>(`products?${storeParams}`),
    fetchSource<CatalogProduct>(`catalog/products?${catalogParams}`),
  ]);
  return { term, store, catalog };
}

function SearchIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="10.8" cy="10.8" r="6.8" />
      <path d="m16 16 5 5" />
    </svg>
  );
}

function ResultsGrid({ title, subtitle, total, shown, children }: { title: string; subtitle: string; total: number; shown: number; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <div className="mb-4 flex items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-black" style={{ color: DARK, fontFamily: "'Sora', sans-serif" }}>{title}</h2>
          <p className="text-xs" style={{ color: "#9CA3AF" }}>{subtitle}</p>
        </div>
        <span className="shrink-0 text-xs font-bold" style={{ color: "#9CA3AF" }}>
          {total > shown ? `${shown} de ${total}` : `${total} ${total === 1 ? "produto" : "produtos"}`}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">{children}</div>
    </section>
  );
}

function GlobalSearch() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlTerm = (searchParams.get("q") ?? "").trim();

  const [input, setInput] = useState(urlTerm);
  const [results, setResults] = useState<SearchResults | null>(null);
  const [loading, setLoading] = useState(false);
  const requestRef = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // URL → input (back/forward, header search from another page).
  useEffect(() => { setInput(urlTerm); }, [urlTerm]);

  // URL → results. Only the latest request may update the screen.
  useEffect(() => {
    if (!urlTerm) { requestRef.current++; setResults(null); setLoading(false); return; }
    const requestId = ++requestRef.current;
    setLoading(true);
    void searchEverything(urlTerm).then((found) => {
      if (requestId !== requestRef.current) return;
      setResults(found);
      setLoading(false);
    });
  }, [urlTerm]);

  // Typing → URL (after a short pause), so the list follows what is typed.
  useEffect(() => {
    if (input.trim() === urlTerm) return;
    const timer = window.setTimeout(() => router.replace(globalSearchHref(input), { scroll: false }), TYPING_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [input, urlTerm, router]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (input.trim() !== urlTerm) router.replace(globalSearchHref(input), { scroll: false });
    inputRef.current?.blur(); // closes the phone keyboard so the results are visible
  };

  const clear = () => {
    setInput("");
    router.replace(globalSearchHref(), { scroll: false });
    inputRef.current?.focus();
  };

  const showing = results && results.term === urlTerm ? results : null;
  const storeItems = showing?.store.items ?? [];
  const catalogItems = showing?.catalog.items ?? [];
  const bothFailed = Boolean(showing?.store.failed && showing?.catalog.failed);
  const noResults = Boolean(showing && !bothFailed && storeItems.length === 0 && catalogItems.length === 0);
  const total = (showing?.store.total ?? 0) + (showing?.catalog.total ?? 0);

  return (
    <div className="mx-auto w-full max-w-7xl pb-10">
      <h1 className="text-xl font-black sm:text-2xl" style={{ color: DARK, fontFamily: "'Sora', sans-serif" }}>Pesquisar</h1>
      <p className="mt-1 text-sm" style={{ color: "#6B7280" }}>Procura em todos os produtos: pronta entrega e por encomenda.</p>

      <form role="search" onSubmit={submit} className="mt-4 flex w-full overflow-hidden rounded-2xl border bg-white shadow-sm focus-within:ring-2 focus-within:ring-[#E8431A]/30" style={{ borderColor: "#E9ECEF" }}>
        <span className="flex items-center pl-4" style={{ color: "#9CA3AF" }}><SearchIcon /></span>
        <input
          ref={inputRef}
          id={GLOBAL_SEARCH_INPUT_ID}
          type="search"
          enterKeyHint="search"
          autoFocus
          autoComplete="off"
          aria-label="Pesquisar produtos"
          placeholder="Nome, marca ou categoria (ex.: perfume)"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          className="min-w-0 flex-1 px-3 py-3.5 text-base outline-none [&::-webkit-search-cancel-button]:appearance-none"
          style={{ color: DARK }}
        />
        {input ? (
          <button type="button" onClick={clear} aria-label="Limpar pesquisa" className="px-3 text-xl leading-none" style={{ color: "#9CA3AF" }}>×</button>
        ) : null}
        <button type="submit" className="px-5 text-sm font-bold text-white" style={{ background: RED }}>Pesquisar</button>
      </form>

      <div aria-live="polite">
        {!urlTerm ? (
          <p className="mt-8 text-center text-sm" style={{ color: "#9CA3AF" }}>
            Escreve o que procuras. A pesquisa ignora maiúsculas e acentos.
          </p>
        ) : loading && !showing ? (
          <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
            {Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-72 animate-pulse rounded-2xl" style={{ background: "#E9ECEF" }} />)}
          </div>
        ) : bothFailed ? (
          <div className="mt-8 rounded-3xl border-2 border-dashed px-4 py-10 text-center" style={{ borderColor: "#E9ECEF" }}>
            <p className="text-sm font-semibold" style={{ color: "#6B7280" }}>Não foi possível pesquisar agora.</p>
            <p className="mt-1 text-xs" style={{ color: "#9CA3AF" }}>Estamos com dificuldade em ligar ao serviço. Tenta novamente dentro de instantes.</p>
          </div>
        ) : noResults ? (
          <div className="mt-8 flex flex-col items-center rounded-3xl border-2 border-dashed px-4 py-10 text-center" style={{ borderColor: "#E9ECEF" }}>
            <p className="text-sm font-semibold" style={{ color: "#6B7280" }}>Nenhum produto encontrado para &apos;{urlTerm}&apos;</p>
            <p className="mt-1 text-xs" style={{ color: "#9CA3AF" }}>Experimenta outra palavra, uma marca ou uma categoria.</p>
            <button type="button" onClick={clear} className="mt-5 rounded-2xl px-5 py-2.5 text-sm font-bold text-white hover:opacity-90" style={{ background: RED }}>
              Limpar pesquisa
            </button>
            <Link href="/orders/external/new" className="mt-3 text-xs font-bold underline-offset-2 hover:underline" style={{ color: RED }}>
              Não encontras? Pede por link de outra loja
            </Link>
          </div>
        ) : showing ? (
          <div className={loading ? "opacity-60 transition-opacity" : "transition-opacity"}>
            <p className="mt-6 text-sm" style={{ color: "#6B7280" }}>
              {`Resultados para "${urlTerm}"`} · {total} {total === 1 ? "produto" : "produtos"}
            </p>
            {(showing.store.failed || showing.catalog.failed) && (
              <p className="mt-2 rounded-xl px-3 py-2 text-xs" style={{ background: "#FFF7E8", color: "#7C2D12" }}>
                Parte dos produtos não pôde ser pesquisada agora ({showing.store.failed ? "pronta entrega" : "por encomenda"}).
              </p>
            )}
            {storeItems.length > 0 && (
              <ResultsGrid title={READY_STOCK.label} subtitle="Produtos já em Moçambique." total={showing.store.total} shown={storeItems.length}>
                {storeItems.map((p) => (
                  <SharedProductCard
                    key={`store-${p.id}`}
                    href={`/store/${p.id}`}
                    name={p.name}
                    imageUrl={storeProductImage(p)}
                    imageUrls={storeCardImages(p)}
                    price={Number(p.finalPrice ?? 0)}
                    originalPrice={p.originalPrice}
                    pricePrefix={p.hasVariants ? "A partir de " : undefined}
                    priceLabel={p.pricingMode === "QUOTE_REQUIRED" ? "Preço sob consulta" : undefined}
                    badges={[storeProductBadge(p.madeToOrder)]}
                    availability={p.category?.name ?? null}
                    actionLabel="Ver produto"
                  />
                ))}
              </ResultsGrid>
            )}
            {catalogItems.length > 0 && (
              <ResultsGrid title={MADE_TO_ORDER.label} subtitle="Encomendamos para ti, com preço final em Meticais. Prazo indicado em cada produto." total={showing.catalog.total} shown={catalogItems.length}>
                {catalogItems.map((p) => (
                  <SharedProductCard
                    key={`catalog-${p.id ?? p.slug}`}
                    href={`/catalogo/${p.slug}`}
                    name={p.name}
                    imageUrl={catalogImage(p)}
                    imageUrls={catalogCardImages(p)}
                    price={Number(p.finalPrice ?? 0)}
                    priceLabel={p.pricingMode === "QUOTE_REQUIRED" ? "Preço sob consulta" : null}
                    priceNote={catalogWeightNote(p)}
                    badges={[MADE_TO_ORDER.label]}
                    availability={`Prazo estimado: ${catalogEstimatedDeliveryTime(p)}`}
                    actionLabel="Ver produto"
                  />
                ))}
              </ResultsGrid>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default function PesquisaPage() {
  return (
    <Suspense fallback={<p className="py-10 text-center text-sm" style={{ color: "#9CA3AF" }}>A preparar pesquisa...</p>}>
      <GlobalSearch />
    </Suspense>
  );
}
