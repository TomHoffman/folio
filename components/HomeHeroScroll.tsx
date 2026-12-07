"use client";

import { useEffect, useRef } from "react";

/** Scrolled this far past the panel reaching the top of the letters, they are well covered. */
const COVERED_MARGIN = 8;

/**
 * Scroll effects on the hero. It sets `--hero-scroll` (how far the page has scrolled, px), which
 * the stylesheet uses for the parallax on the intro and button (when `INTRO_MOTION` in
 * `HomeHeroWordmark` is "parallax").
 *
 * It also sets `--wordmark-fill` and `--wordmark-stroke`, which the stylesheet turns into the
 * wordmark's opacities. The letters keep their full fill as the panel scrolls up over them. Once
 * it has covered them they are switched off (both 0), unseen, so that none of the fixed wordmark
 * shows through where the covering sections end, further down the page. Scrolling back up,
 * they are back, full, as the panel uncovers them.
 * Put it inside the hero `section`.
 */
export function HomeHeroScroll() {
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
      const covered = window.scrollY > distance + COVERED_MARGIN;
      hero.style.setProperty("--wordmark-fill", covered ? "0" : "1");
      hero.style.setProperty("--wordmark-stroke", covered ? "0" : "1");
    };
    // The parallax is set straight away, not on the next frame, so anything that reads where the
    // button is as the page scrolls (the ball launcher) sees it in its new place.
    const syncScroll = () => hero.style.setProperty("--hero-scroll", String(Math.max(0, window.scrollY)));
    const onScroll = () => {
      syncScroll();
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    syncScroll();
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      hero.style.removeProperty("--hero-scroll");
      hero.style.removeProperty("--wordmark-fill");
      hero.style.removeProperty("--wordmark-stroke");
    };
  }, []);

  return <span ref={markerRef} hidden />;
}
