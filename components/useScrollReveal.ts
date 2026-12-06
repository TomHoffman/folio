"use client";

import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";

export type UseScrollRevealOptions = {
  enabled?: boolean;
  once?: boolean;
  threshold?: number;
  rootMargin?: string;
  /**
   * When this value changes, the observer is torn down and re-run (e.g. `usePathname()` on
   * client navigations back to `/` so already-in-view sections still mark visible).
   */
  layoutResetKey?: string;
  /** Re-run the in-viewport fallback when the element or window resizes (e.g. hero height settling). */
  recheckOnResize?: boolean;
  /**
   * Stop the fallback from revealing elements that are still just below the viewport, so the
   * entrance only plays once the user has scrolled to them.
   */
  strictViewportFallback?: boolean;
};

/**
 * Fires a little earlier than the default hook settings, but not as early as
 * before. This keeps home section reveals from triggering too soon.
 * (Defaults use threshold 0.18 and a negative bottom margin, which waits longer.)
 */
export const scrollRevealTriggerEarlier: Pick<
  UseScrollRevealOptions,
  "threshold" | "rootMargin"
> = {
  threshold: 0.08,
  rootMargin: "0px 0px 5% 0px",
};

/** Sections just below a full-viewport hero (e.g. home-alt Clients). */
export const scrollRevealTriggerNearFold: Pick<
  UseScrollRevealOptions,
  "threshold" | "rootMargin"
> = {
  threshold: 0,
  rootMargin: "0px 0px 25% 0px",
};

/** Waits until the section is really on screen (home feature panel and Clients). */
export const scrollRevealTriggerInView: Pick<
  UseScrollRevealOptions,
  "threshold" | "rootMargin" | "strictViewportFallback"
> = {
  threshold: 0.08,
  rootMargin: "0px 0px -1px 0px",
  strictViewportFallback: true,
};

/**
 * Fallback when `IntersectionObserver` does not emit an initial callback (common after
 * soft navigations / scroll restoration) even though the node already occupies the viewport.
 */
function rectLikelyIntersectsViewport(el: HTMLElement, strict: boolean): boolean {
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return false;
  const vv = window.visualViewport;
  const vh = vv?.height ?? window.innerHeight;
  const vw = vv?.width ?? window.innerWidth;
  const margin = strict ? 0 : Math.min(160, vh * 0.15);
  return r.bottom > -margin && r.top < vh + margin && r.right > 0 && r.left < vw;
}

export function useScrollReveal({
  enabled = true,
  once = true,
  threshold = 0.18,
  rootMargin = "0px 0px -10% 0px",
  layoutResetKey,
  recheckOnResize = false,
  strictViewportFallback = false,
}: UseScrollRevealOptions = {}) {
  const ref = useRef<HTMLElement | null>(null);
  const [isVisible, setIsVisible] = useState(!enabled);

  useEffect(() => {
    if (!enabled) {
      setIsVisible(true);
      return;
    }

    if (typeof window === "undefined") return;

    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      setIsVisible(true);
      return;
    }

    const node = ref.current;
    if (!node) return;

    if (typeof IntersectionObserver === "undefined") {
      setIsVisible(true);
      return;
    }

    let finished = false;

    const markVisible = () => {
      if (finished) return;
      finished = true;
      setIsVisible(true);
      if (once) observer.disconnect();
    };

    const markHidden = () => {
      if (!once) {
        setIsVisible(false);
      }
    };

    const pumpTakeRecords = () => {
      if (finished) return;
      const pending = observer.takeRecords();
      for (const entry of pending) {
        if (!entry.isIntersecting) continue;
        markVisible();
        return;
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          markVisible();
          return;
        }
        markHidden();
      },
      { threshold, rootMargin },
    );

    observer.observe(node);

    /** IO often skips the first callback when the node is already visible (e.g. back navigation). */
    const pumpAll = () => {
      if (finished) return;
      pumpTakeRecords();
      if (finished) return;
      if (rectLikelyIntersectsViewport(node, strictViewportFallback)) {
        markVisible();
      }
    };

    pumpAll();
    let cancelled = false;
    const rafId = requestAnimationFrame(() => {
      if (cancelled) return;
      pumpAll();
      requestAnimationFrame(() => {
        if (cancelled) return;
        pumpAll();
      });
    });

    const latePumpId = window.setTimeout(() => {
      if (cancelled) return;
      pumpAll();
    }, 900);

    let resizeObserver: ResizeObserver | undefined;
    const onResize = () => pumpAll();
    if (recheckOnResize) {
      resizeObserver = new ResizeObserver(onResize);
      resizeObserver.observe(node);
      window.addEventListener("resize", onResize);
    }

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(latePumpId);
      resizeObserver?.disconnect();
      if (recheckOnResize) {
        window.removeEventListener("resize", onResize);
      }
      observer.disconnect();
    };
  }, [
    enabled,
    once,
    threshold,
    rootMargin,
    layoutResetKey,
    recheckOnResize,
    strictViewportFallback,
  ]);

  return { ref, isVisible };
}

export function useScrollRevealElement<T extends HTMLElement>(
  options: UseScrollRevealOptions = {},
) {
  const { ref, isVisible } = useScrollReveal(options);
  return { ref: ref as RefObject<T>, isVisible };
}

