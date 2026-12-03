"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { redirectFromParams } from "@/lib/safe-redirect";

/** Clickable ShopeeMz logo → "/". */
export function HomeLogoLink({ white = false }: { white?: boolean }) {
  return (
    <Link href="/" aria-label="ShopeeMz — página inicial" className="inline-flex rounded-xl transition hover:opacity-80">
      <Logo white={white} />
    </Link>
  );
}

function BackLinkInner({ className = "" }: { className?: string }) {
  const href = redirectFromParams(useSearchParams());
  return (
    <Link href={href} data-auth-back-link className={`inline-flex items-center gap-1.5 rounded-full px-1 py-1 text-sm font-bold text-[#6D625C] transition hover:text-[#E8431A] ${className}`}>
      <span aria-hidden="true">←</span> Voltar à loja
    </Link>
  );
}

/** "← Voltar à loja": goes to ?redirect (where the customer came from) or "/". */
export function BackToStoreLink({ className }: { className?: string }) {
  return (
    <Suspense fallback={<Link href="/" className={`inline-flex items-center gap-1.5 px-1 py-1 text-sm font-bold text-[#6D625C] ${className ?? ""}`}><span aria-hidden="true">←</span> Voltar à loja</Link>}>
      <BackLinkInner className={className} />
    </Suspense>
  );
}

/** Top row of the auth pages: logo (→ "/") on the left, "← Voltar à loja" on the right. */
export function AuthTopBar({ className = "", hideLogoOnDesktop = false }: { className?: string; hideLogoOnDesktop?: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-3 ${className}`}>
      <div className={hideLogoOnDesktop ? "lg:invisible" : undefined}><HomeLogoLink /></div>
      <BackToStoreLink />
    </div>
  );
}
