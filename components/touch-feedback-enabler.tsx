"use client";

import { useEffect } from "react";

/**
 * iOS Safari only applies the CSS :active state (pressed feedback) when a touchstart listener
 * exists on the element or an ancestor. A single passive, no-op listener on the document
 * enables the pressed styles for every button and link on phones and tablets.
 */
export function TouchFeedbackEnabler() {
  useEffect(() => {
    const noop = () => {};
    document.addEventListener("touchstart", noop, { passive: true });
    return () => document.removeEventListener("touchstart", noop);
  }, []);

  return null;
}
