"use client";

import Image from "next/image";

const RED = "#E8431A";
const DARK = "#1A1410";

// Lojas aceites na encomenda por link. `logo` aponta para o logótipo oficial em /public/stores;
// sem logo, o cartão mostra o nome da loja até o ficheiro oficial ser adicionado.
export type StoreMeta = { id: string; label: string; hint: string; logo?: string };

export const STORES_META: StoreMeta[] = [
  { id: "SHEIN",       label: "SHEIN",      hint: "shein.com",      logo: "/images/stores/shein.svg" },
  { id: "AMAZON",      label: "Amazon",     hint: "amazon.com",     logo: "/stores/amazon.svg" },
  { id: "TEMU",        label: "Temu",       hint: "temu.com",       logo: "/images/stores/temu.svg" },
  { id: "ALI_EXPRESS", label: "AliExpress", hint: "aliexpress.com", logo: "/stores/aliexpress.svg" },
  { id: "ALI_BABA",    label: "Alibaba",    hint: "alibaba.com",    logo: "/stores/alibaba.svg" },
  { id: "ZARA",        label: "Zara",       hint: "zara.com",       logo: "/stores/zara.svg" },
  { id: "MR_PRICE",    label: "Mr Price",   hint: "mrprice.co.za",  logo: "/images/stores/mr-price.svg" },
  { id: "MAKRO",       label: "Makro",      hint: "makro.co.za" },
  { id: "BASH",        label: "Bash",       hint: "bash.com" },
  { id: "PINDUODUO",   label: "Pinduoduo",  hint: "pinduoduo.com",  logo: "/images/stores/pinduoduo.png" },
  { id: "YUPOO",       label: "Yupoo",      hint: "yupoo.com" },
  { id: "OTHER",       label: "Outra loja", hint: "outra loja" },
];

export function getStoreLabel(id: string | null | undefined): string {
  if (!id) return "";
  return STORES_META.find((s) => s.id === id)?.label ?? id.replace(/_/g, " ");
}

/** Grelha de logótipos das lojas (radiogroup). Usada na página inicial e em /orders/external/new. */
export function StoreLogoPicker({
  value,
  onChange,
  disabled = false,
  className = "",
}: {
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label="Loja de origem" className={`grid grid-cols-4 gap-2 sm:grid-cols-6 sm:gap-2.5 ${className}`}>
      {STORES_META.map((s) => {
        const active = value === s.id;
        return (
          <button
            key={s.id}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={s.label}
            title={s.label}
            disabled={disabled}
            onClick={() => onChange(s.id)}
            className={`group relative flex h-[52px] items-center justify-center rounded-xl bg-white px-2 transition-colors disabled:cursor-not-allowed disabled:opacity-60 sm:h-16 ${
              active ? "" : "border border-gray-200 hover:border-gray-300"
            }`}
            style={active ? { border: `2px solid ${RED}` } : undefined}
          >
            {s.logo ? (
              <Image
                src={s.logo}
                alt=""
                width={96}
                height={40}
                unoptimized
                className="h-5 w-auto max-w-[80%] object-contain transition-[filter,opacity] sm:h-7"
                style={active ? undefined : { filter: "grayscale(1) brightness(0)", opacity: 0.78 }}
              />
            ) : s.id === "OTHER" ? (
              <span className="flex items-center gap-1 text-[11px] font-semibold text-gray-500 sm:text-xs">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" /><path d="M3.6 9h16.8M3.6 15h16.8M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18" />
                </svg>
                <span className="hidden sm:inline">Outra loja</span>
                <span className="sm:hidden">Outra</span>
              </span>
            ) : (
              <span
                className="truncate text-xs font-bold tracking-tight sm:text-sm"
                style={{ color: active ? DARK : "#3F3F46" }}
              >
                {s.label}
              </span>
            )}
            {active && (
              <span
                aria-hidden="true"
                className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full text-white"
                style={{ background: RED }}
              >
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5L20 7" /></svg>
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
