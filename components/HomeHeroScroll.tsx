"use client";

import { useEffect, useRef } from "react";

/** Where the fade ends, as shares of the scroll before the panel covers the top of the letters. */
const FILL_GONE = 0.425;
const STROKE_GONE = 0.85;

/**
 * Scroll effects on the hero. It sets `--hero-scroll` (how far the page has scrolled, px), which
 * the stylesheet uses to hold the intro and button back a little as they scroll out (parallax).
 * It also fades the wordmark out as the page scrolls, in two steps: the fill goes almost at once, and
 * once it has, the outline fades too, so none of it can be seen (from behind or under the
 * sections that cover it) further down the page. It sets `--wordmark-fill` and
 * `--wordmark-stroke` (1 to 0) on the hero section; the stylesheet turns them into opacities.
 * Put it inside the hero `section`.
 */
export function HomeHeroScroll() {
  const markerRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const hero = markerRef.current?.closest("section");
    const wordmark = hero?.querySelector("h1");
    if (!hero || !wordmark) return;

    let frame = 0;
    let lastY = window.scrollY;
    let lastUp = false;
    const update = () => {
      frame = 0;
      const panel = document.querySelector("[data-ball-ledge]");
      // How far the page scrolls before the panel's top reaches the top of the letters.
      const distance = panel
        ? panel.getBoundingClientRect().top + window.scrollY - wordmark.getBoundingClientRect().top
        : window.innerHeight / 2;
      const along = (from: number, to: number) =>
        Math.min(1, Math.max(0, (window.scrollY - distance * from) / Math.max(1, distance * (to - from))));
      let fill = 1 - along(0, FILL_GONE);
      let stroke = 1 - along(FILL_GONE, STROKE_GONE);
      // Scrolling back up, as the panel uncovers the letters, they are already fully filled.
      const y = window.scrollY;
      const up = y < lastY ? true : y > lastY ? false : lastUp;
      lastY = y;
      lastUp = up;
      if (up && y < distance) {
        fill = 1;
        stroke = 1;
      }
      hero.style.setProperty("--wordmark-fill", String(fill));
      hero.style.setProperty("--wordmark-stroke", String(stroke));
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
