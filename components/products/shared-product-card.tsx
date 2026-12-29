"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState, type MouseEvent, type ReactNode } from "react";
import { formatMoney } from "@/lib/format";
import { SHOPPING_PATH_BADGE_COLORS } from "@/lib/shopping-paths";

const RED = "#E8431A";
const RED_HOVER = "#C0360F";

export type SharedProductCardProps = {
  href: string; name: string; imageUrl?: string | null;
  /** Several photos → the customer can swipe them on the card. Falls back to imageUrl. */
  imageUrls?: string[];
  price: number; originalPrice?: number | null;
  pricePrefix?: string; badges?: string[]; availability?: string | null; availabilityTone?: "neutral" | "danger";
  priceLabel?: string | null;
  /** Linha curta por baixo do preço (ex.: "+ peso à chegada"). */
  priceNote?: string | null;
  actionLabel: string; actionIcon?: ReactNode; actionDisabled?: boolean; actionPending?: boolean;
  onAction?: (event: MouseEvent<HTMLButtonElement>) => void; feedback?: ReactNode;
};

function PackageIcon() {
  return <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#D1D5DB" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4a2 2 0 0 0 1-1.73Z" /><path d="m3.3 7 8.7 5 8.7-5M12 22V12" /></svg>;
}

function ArrowIcon({ dir }: { dir: "prev" | "next" }) {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points={dir === "prev" ? "15 18 9 12 15 6" : "9 18 15 12 9 6"} /></svg>;
}

const IMAGE_SIZES = "(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw";

/**
 * Card photo. With several photos it is a horizontal strip the customer swipes (phone) or moves with the
 * arrows shown on hover (computer), without opening the product. A tap/click on the photo still opens it.
 * Native scroll-snap does the swiping, so vertical page scrolling over the card keeps working.
 */
function CardGallery({ href, name, images, badges }: { href: string; name: string; images: string[]; badges: string[] }) {
  const stripRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const multi = images.length > 1;

  const onScroll = () => {
    const strip = stripRef.current;
    if (!strip || !strip.clientWidth) return;
    setIndex(Math.min(images.length - 1, Math.max(0, Math.round(strip.scrollLeft / strip.clientWidth))));
  };

  const go = (dir: 1 | -1) => {
    const strip = stripRef.current;
    if (!strip) return;
    const next = (index + dir + images.length) % images.length;
    strip.scrollTo({ left: next * strip.clientWidth, behavior: "smooth" });
  };

  return (
    <div className="relative aspect-square shrink-0 overflow-hidden bg-[#FFF8F5]">
      {images.length === 0 ? (
        <Link href={href} aria-label={name} className="flex h-full w-full items-center justify-center"><PackageIcon /></Link>
      ) : (
        <div
          ref={stripRef}
          onScroll={multi ? onScroll : undefined}
          data-card-gallery={multi ? "" : undefined}
          className="flex h-full w-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {images.map((src, i) => (
            <Link
              key={src}
              href={href}
              tabIndex={i === 0 ? undefined : -1}
              aria-label={i === 0 ? name : `${name}, foto ${i + 1}`}
              draggable={false}
              className="relative block h-full w-full shrink-0 snap-center snap-always"
            >
              <Image
                src={src}
                alt={i === 0 ? name : `${name} — foto ${i + 1}`}
                fill
                unoptimized
                draggable={false}
                loading={i === 0 ? undefined : "lazy"}
                sizes={IMAGE_SIZES}
                className="object-contain p-3 transition-transform duration-300 group-hover:scale-105"
              />
            </Link>
          ))}
        </div>
      )}

      {badges.length ? <div className="pointer-events-none absolute left-2 top-2 flex max-w-[calc(100%-1rem)] flex-wrap gap-1.5">{badges.map((badge) => <span key={badge} className="rounded-full px-2 py-0.5 text-[10px] font-black text-white" style={{ background: SHOPPING_PATH_BADGE_COLORS[badge] ?? RED }}>{badge}</span>)}</div> : null}

      {multi ? (
        <>
          {/* Computer only (mouse): arrows appear on hover. On the phone the finger swipes. */}
          {(["prev", "next"] as const).map((dir) => (
            <button
              key={dir}
              type="button"
              aria-label={dir === "prev" ? "Foto anterior" : "Foto seguinte"}
              onClick={() => go(dir === "prev" ? -1 : 1)}
              className={`absolute top-1/2 hidden h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-[#1A1410] opacity-0 shadow-md transition-opacity hover:bg-white focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:flex ${dir === "prev" ? "left-2" : "right-2"}`}
            >
              <ArrowIcon dir={dir} />
            </button>
          ))}
          <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center gap-1" aria-hidden="true">
            {images.map((src, i) => (
              <span key={src} className="h-1.5 rounded-full transition-all duration-200" style={{ width: i === index ? 14 : 6, background: i === index ? RED : "rgba(26,20,16,0.25)" }} />
            ))}
          </div>
        </>
      ) : images.length === 1 ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100" style={{ background: "rgba(26,20,16,0.45)" }}><span className="rounded-full px-3 py-1.5 text-xs font-bold text-white" style={{ background: RED }}>Ver produto</span></div>
      ) : null}
    </div>
  );
}

export function SharedProductCard({ href, name, imageUrl, imageUrls, price, originalPrice, pricePrefix, priceLabel, priceNote, badges = [], availability, availabilityTone = "neutral", actionLabel, actionIcon, actionDisabled = false, actionPending = false, onAction, feedback }: SharedProductCardProps) {
  const hasDiscount = Number(originalPrice) > Number(price);
  const discount = hasDiscount ? Math.round((1 - Number(price) / Number(originalPrice)) * 100) : 0;
  const visibleBadges = [...(discount > 0 ? [`-${discount}%`] : []), ...badges].slice(0, 2);
  const images = imageUrls?.length ? imageUrls : imageUrl ? [imageUrl] : [];
  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-[18px] border bg-white transition-all duration-200" style={{ borderColor: "#F2D4CC", boxShadow: "0 2px 8px rgba(0,0,0,0.05)" }} onMouseEnter={(e) => { e.currentTarget.style.boxShadow = "0 8px 28px rgba(232,67,26,0.15)"; e.currentTarget.style.borderColor = RED; e.currentTarget.style.transform = "translateY(-2px)"; }} onMouseLeave={(e) => { e.currentTarget.style.boxShadow = "0 2px 8px rgba(0,0,0,0.05)"; e.currentTarget.style.borderColor = "#F2D4CC"; e.currentTarget.style.transform = "translateY(0)"; }}>
      <CardGallery href={href} name={name} images={images} badges={visibleBadges} />
      <div className="flex flex-1 flex-col gap-2 p-3">
        <Link href={href} className="line-clamp-2 min-h-10 text-sm font-bold leading-snug text-[#1A1410]">{name}</Link>
        <div className="mt-auto pt-1">{hasDiscount ? <p className="text-xs line-through text-[#B0B7C3]">{formatMoney(Number(originalPrice))}</p> : null}<p className="font-[family-name:var(--font-sora)] text-base font-black text-[#E8431A] sm:text-lg">{priceLabel || <>{pricePrefix}{formatMoney(price)}</>}</p>{priceNote ? <p className="text-xs font-semibold text-[#7A5712]">{priceNote}</p> : null}</div>
        {availability ? <p className="text-xs" style={{ color: availabilityTone === "danger" ? "#EF4444" : "#6B7280" }}>{availability}</p> : null}
        {onAction ? <button type="button" onClick={onAction} disabled={actionDisabled || actionPending} aria-busy={Boolean(actionPending)} className="mt-1 flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold text-white transition-all" style={{ background: actionDisabled || actionPending ? "#D1D5DB" : RED, cursor: actionPending ? "progress" : actionDisabled ? "not-allowed" : "pointer" }} onMouseEnter={(e) => { if (!actionDisabled && !actionPending) e.currentTarget.style.background = RED_HOVER; }} onMouseLeave={(e) => { if (!actionDisabled && !actionPending) e.currentTarget.style.background = RED; }}>{actionIcon}{actionLabel}</button> : <Link href={href} className="mt-1 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#E8431A] py-2 text-xs font-bold text-white transition-all hover:bg-[#C0360F]">{actionIcon}{actionLabel}</Link>}
        {feedback}
      </div>
    </article>
  );
}
