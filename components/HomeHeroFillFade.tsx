"use client";

import { useEffect, useRef } from "react";

/** The fill is fully gone this share of the way to the panel covering the top of the letters. */
const FADE_SHARE = 0.7;

/**
 * Fades the wordmark's fill out as the page scrolls, leaving its outline. It sets
 * `--wordmark-fill` (1 to 0) on the hero section; the stylesheet turns that into the fill's
 * opacity. The fill is gone by the time the panel scrolling up has covered most of the letters.
 * Put it inside the hero `section`.
 */
export function HomeHeroFillFade() {
  const markerRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const hero = markerRef.current?.closest("section");
    const wordmark = hero?.querySelector("h1");
    if (!hero || !wordmark) return;

    let frame = 0;
    const update = () => {
      frame = 0;
      const panel = document.querySelector("[data-ball-ledge]");
      // How far the page scrolls before the panel's top reaches the top of the letters.
      const distance = panel
        ? panel.getBoundingClientRect().top + window.scrollY - wordmark.getBoundingClientRect().top
        : window.innerHeight / 2;
      const progress = Math.min(1, Math.max(0, window.scrollY / Math.max(1, distance * FADE_SHARE)));
      hero.style.setProperty("--wordmark-fill", String(1 - progress));
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      hero.style.removeProperty("--wordmark-fill");
    };
  }, []);

  return <span ref={markerRef} hidden />;
}
