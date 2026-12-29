"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/**
 * Leva a atenção do cliente para onde é preciso, em todas as páginas:
 * 1. ao mudar de página, o foco vai para o título (e um link com #secção espera que a secção carregue);
 * 2. quando abre uma janela por cima, o foco entra nela, fica lá e volta ao sítio quando ela fecha;
 * 3. um erro que apareça fora do ecrã depois de um toque do cliente é trazido para a vista
 *    (ou mostrado por cima, se houver uma janela aberta a tapar a página).
 *
 * As janelas só precisam de `role="dialog"` + `aria-modal="true"`. Opcionais: `data-autofocus` no elemento que deve
 * receber o foco e `data-dialog-close` no botão que a tecla Escape carrega.
 */

const MODAL = '[aria-modal="true"]';
const ALERT = '[role="alert"]';
const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';
const FIELD = 'input:not(:disabled):not([type="hidden"]):not([type="file"]), textarea:not(:disabled), select:not(:disabled)';
const WAIT_FOR_CONTENT_MS = 8000;
/** Um erro só mexe no ecrã se vier de algo que o cliente fez há pouco (os pedidos ao servidor podem demorar). */
const RECENT_ACTION_MS = 60_000;
const TOAST_MS = 9000;

function isShown(element: Element) {
  return element.getClientRects().length > 0;
}

function topModal(): HTMLElement | null {
  return [...document.querySelectorAll<HTMLElement>(MODAL)].filter(isShown).at(-1) ?? null;
}

function isTyping(element: Element | null) {
  return Boolean(element?.matches("input, textarea, select"));
}

function focusQuietly(element: HTMLElement) {
  if (!element.matches(FOCUSABLE)) element.tabIndex = -1;
  element.focus({ preventScroll: true });
}

function isFixed(element: Element | null) {
  for (let node = element; node && node !== document.body; node = node.parentElement) {
    if (getComputedStyle(node).position === "fixed") return true;
  }
  return false;
}

/** Visível de verdade: nem por baixo do cabeçalho fixo nem por baixo do menu do telemóvel. */
function isInView(element: Element) {
  const rect = element.getBoundingClientRect();
  const bottom = window.innerHeight - (window.innerWidth < 1024 ? 90 : 0);
  return rect.top >= 60 && (rect.bottom <= bottom || rect.top <= bottom / 2);
}

export function AttentionGuide() {
  const pathname = usePathname();
  const firstPathRef = useRef(true);
  const lastActionRef = useRef(0);
  const [hiddenError, setHiddenError] = useState("");

  // 1. Mudança de página
  useEffect(() => {
    const isFirst = firstPathRef.current;
    firstPathRef.current = false;
    lastActionRef.current = 0;

    let hash = "";
    try {
      hash = decodeURIComponent(window.location.hash.slice(1));
    } catch {
      // endereço com # mal formado: trata-se como página normal
    }
    if (isFirst && !hash) return;

    const startedAt = Date.now();
    const stop = () => window.clearInterval(timer);
    const timer = window.setInterval(() => {
      if (Date.now() - startedAt > WAIT_FOR_CONTENT_MS || isTyping(document.activeElement) || topModal()) return stop();
      const target = hash ? document.getElementById(hash) : document.querySelector<HTMLElement>("main h1, h1");
      if (!target || !isShown(target)) return;
      stop();
      if (hash && !isInView(target)) target.scrollIntoView({ block: "start" });
      focusQuietly(target);
    }, 100);

    // Se o cliente já começou a mexer na página, não lhe tiramos o ecrã.
    const events = ["pointerdown", "keydown", "wheel", "touchmove"] as const;
    events.forEach((name) => window.addEventListener(name, stop, { passive: true }));
    return () => {
      stop();
      events.forEach((name) => window.removeEventListener(name, stop));
    };
  }, [pathname]);

  // 2. Janelas por cima da página
  useEffect(() => {
    let current: HTMLElement | null = null;
    let returnTo: HTMLElement | null = null;
    let lastOutside: HTMLElement | null = null;
    let frame = 0;
    let previousOverflow = "";
    let previousPadding = "";

    const sync = () => {
      frame = 0;
      const modal = topModal();
      if (modal === current) return;

      if (modal && !current) {
        returnTo = lastOutside;
        previousOverflow = document.body.style.overflow;
        previousPadding = document.body.style.paddingRight;
        if (isFixed(modal)) {
          const scrollbar = window.innerWidth - document.documentElement.clientWidth;
          document.body.style.overflow = "hidden";
          if (scrollbar > 0) document.body.style.paddingRight = `${scrollbar}px`;
        } else {
          // Janela presa a um cartão da página (verificação no registo): traz-se para a vista em vez de travar a página.
          modal.scrollIntoView({ block: "center" });
        }
      }
      if (!modal) {
        document.body.style.overflow = previousOverflow;
        document.body.style.paddingRight = previousPadding;
        setHiddenError("");
        const active = document.activeElement;
        if (returnTo?.isConnected && (!active || active === document.body)) returnTo.focus({ preventScroll: true });
        returnTo = null;
      }
      current = modal;

      if (modal && !modal.contains(document.activeElement)) {
        focusQuietly(
          modal.querySelector<HTMLElement>("[data-autofocus]:not(:disabled)")
            ?? modal.querySelector<HTMLElement>(FIELD)
            ?? modal.querySelector<HTMLElement>(FOCUSABLE)
            ?? modal,
        );
      }
    };

    const onFocusIn = (event: FocusEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest(MODAL)) lastOutside = target;
    };

    // O Safari não dá foco a um botão tocado: guarda-se também o que o cliente carregou.
    const onClick = (event: MouseEvent) => {
      const trigger = (event.target as Element | null)?.closest?.<HTMLElement>("button, a, [role='button']");
      if (trigger && !trigger.closest(MODAL)) lastOutside = trigger;
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const modal = topModal();
      if (!modal) return;
      if (event.key === "Escape") {
        modal.querySelector<HTMLElement>("[data-dialog-close]")?.click();
        return;
      }
      if (event.key !== "Tab") return;
      const items = [...modal.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(isShown);
      const active = document.activeElement as HTMLElement | null;
      const edge = event.shiftKey ? items[0] : items.at(-1);
      if (!items.length || active === edge || !active || !items.includes(active)) {
        event.preventDefault();
        (event.shiftKey ? items.at(-1) : items[0])?.focus();
      }
    };

    const observer = new MutationObserver(() => {
      if (!frame) frame = window.requestAnimationFrame(sync);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKeyDown);
    sync();
    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(frame);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("keydown", onKeyDown);
      if (current) {
        document.body.style.overflow = previousOverflow;
        document.body.style.paddingRight = previousPadding;
      }
    };
  }, []);

  // 3. Erros fora da vista
  useEffect(() => {
    const pending = new Set<Element>();
    let timer = 0;

    const reveal = () => {
      timer = 0;
      const alerts = [...pending].filter((alert) => alert.isConnected && isShown(alert) && alert.textContent?.trim() && !isFixed(alert));
      pending.clear();
      if (!alerts.length) return;

      const modal = topModal();
      if (modal) {
        setHiddenError(alerts[0].textContent?.trim() ?? "");
        return;
      }
      // O formulário já levou o cliente ao campo com erro: não puxar o ecrã para outro lado.
      if (document.activeElement?.getAttribute("aria-invalid") === "true") return;
      if (alerts.some(isInView)) return;
      alerts.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
      alerts[0].scrollIntoView({ block: "center" });
    };

    const observer = new MutationObserver((mutations) => {
      if (Date.now() - lastActionRef.current > RECENT_ACTION_MS) return;
      for (const { target, addedNodes } of mutations) {
        const holder = (target instanceof Element ? target : target.parentElement)?.closest(ALERT);
        if (holder) pending.add(holder);
        addedNodes.forEach((node) => {
          if (!(node instanceof Element)) return;
          if (node.matches(ALERT)) pending.add(node);
          node.querySelectorAll(ALERT).forEach((alert) => pending.add(alert));
        });
      }
      // Pequena espera: deixa a própria página focar o campo com erro primeiro.
      if (pending.size && !timer) timer = window.setTimeout(reveal, 250);
    });
    observer.observe(document.body, { childList: true, characterData: true, subtree: true });

    const onAction = (event: Event) => {
      if (event.type === "submit" || (event.target as Element | null)?.closest?.('button, a, [role="button"], input[type="submit"]')) {
        lastActionRef.current = Date.now();
        setHiddenError("");
      }
    };
    // Enquanto escreve, os avisos aparecem no sítio sem mexer no ecrã.
    const onInput = () => { lastActionRef.current = 0; };
    document.addEventListener("click", onAction, true);
    document.addEventListener("submit", onAction, true);
    document.addEventListener("input", onInput, true);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
      document.removeEventListener("click", onAction, true);
      document.removeEventListener("submit", onAction, true);
      document.removeEventListener("input", onInput, true);
    };
  }, []);

  useEffect(() => {
    if (!hiddenError) return;
    const timeout = window.setTimeout(() => setHiddenError(""), TOAST_MS);
    return () => window.clearTimeout(timeout);
  }, [hiddenError]);

  if (!hiddenError) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-4 z-[150] flex justify-center px-4">
      <p role="alert" className="w-full max-w-lg rounded-2xl border px-4 py-3 text-sm font-bold shadow-xl" style={{ background: "#FFF5F5", borderColor: "#FCA5A5", color: "#B42318" }}>
        {hiddenError}
      </p>
    </div>
  );
}
