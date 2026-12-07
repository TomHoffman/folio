"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import styles from "./HomeHeroCursor.module.css";

/**
 * Which cursor the hero shows:
 * - "clawBox": the open claw's head from Figma ("Website 2027", node `6942:60964`), a square with
 *   a dot in the middle, centred on the pointer. It pulses like "box" when a click drops a ball.
 *   (The full claw, which grabbed and carried balls, is kept in the "claw cursor experiment"
 *   git stash.)
 * - "box": the crosshair in a square from Figma ("Website 2027", node `6925:59075`,
 *   `/images/home/cursor/crosshair.svg`), drawn on the page so it can pulse, growing a little
 *   and brightening, when a click drops a ball.
 * - "boxSystem": the same image as the system cursor. It never lags, but can't pulse.
 * - "crosshair": two fine hairlines that lighten or grey whatever is behind them.
 * - "bubble": the earlier translucent bubble.
 */
const CURSOR_STYLE = "clawBox" as "clawBox" | "box" | "boxSystem" | "crosshair" | "bubble";

/** Fired on the hero by `HomeHeroBall` when a click there drops a ball. */
export const HERO_BALL_CLICK_EVENT = "heroballclick";

/**
 * How far from the pointer the cursor's centre sits. The bubble is offset as on the hero grid
 * cards (`cluster4DesktopCursorBubble` in `HomepageHero`); the crosshair is centred on it.
 */
const OFFSET = CURSOR_STYLE === "bubble" ? 6 : 0;

/**
 * Replaces the mouse pointer over the hero with a fine crosshair (or the translucent bubble the
 * hero grid cards use; see `CURSOR_STYLE`).
 * Buttons and links keep the normal pointer. Mouse and pen only: touch has no cursor. Put it
 * inside the hero `section`; it finds that section itself.
 */
export function HomeHeroCursor() {
  const markerRef = useRef<HTMLSpanElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const [enabled, setEnabled] = useState(false);
  const [visible, setVisible] = useState(false);
  /**
   * Goes up on each click (for the box, each click that drops a ball), restarting the pulse.
   */
  const [clicks, setClicks] = useState(0);

  useEffect(() => {
    const query = window.matchMedia("(pointer: fine) and (hover: hover)");
    const sync = () => setEnabled(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const hero = markerRef.current?.closest("section");
    if (!enabled || !hero) return;

    // Only a stylesheet cursor (see `HomeHeroWordmark.module.css`): nothing to move.
    if (CURSOR_STYLE === "boxSystem") {
      hero.dataset.customCursor = "box";
      return () => {
        delete hero.dataset.customCursor;
      };
    }
    hero.dataset.customCursor = "true";

    const place = (event: PointerEvent) => {
      const bubble = bubbleRef.current;
      if (bubble) bubble.style.translate = `${event.clientX + OFFSET}px ${event.clientY + OFFSET}px`;
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      place(event);
      const overControl = event.target instanceof Element && event.target.closest("a, button");
      setVisible(!overControl);
    };
    const onLeave = () => setVisible(false);
    const onClick = () => setClicks((count) => count + 1);
    const pulseOn =
      CURSOR_STYLE === "box" || CURSOR_STYLE === "clawBox" ? HERO_BALL_CLICK_EVENT : "click";

    hero.addEventListener("pointerenter", onMove);
    hero.addEventListener("pointermove", onMove);
    hero.addEventListener("pointerleave", onLeave);
    hero.addEventListener(pulseOn, onClick);
    return () => {
      delete hero.dataset.customCursor;
      hero.removeEventListener("pointerenter", onMove);
      hero.removeEventListener("pointermove", onMove);
      hero.removeEventListener("pointerleave", onLeave);
      hero.removeEventListener(pulseOn, onClick);
    };
  }, [enabled]);

  return (
    <>
      <span ref={markerRef} hidden />
      {enabled && CURSOR_STYLE !== "boxSystem"
        ? // Fixed to the viewport, outside any transformed ancestor.
          createPortal(
            <div
              ref={bubbleRef}
              className={styles.wrap}
              data-visible={visible}
              aria-hidden="true"
            >
              {CURSOR_STYLE === "clawBox" ? (
                <div key={clicks} className={styles.clawBox} data-pulse={clicks > 0 || undefined}>
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                    <rect x="0.5" y="0.5" width="15" height="15" />
                    <rect x="5.5" y="5.5" width="5" height="5" rx="2.5" />
                  </svg>
                </div>
              ) : CURSOR_STYLE === "box" ? (
                <div key={clicks} className={styles.box} data-pulse={clicks > 0 || undefined}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- a 16px cursor, as is */}
                  <img src="/images/home/cursor/crosshair.svg" width={16} height={16} alt="" />
                </div>
              ) : (
                <div
                  key={clicks}
                  className={CURSOR_STYLE === "bubble" ? styles.bubble : styles.crosshair}
                  style={{ animation: clicks > 0 ? "project-cursor-cross 0.5s ease-in-out" : "none" }}
                >
                  {CURSOR_STYLE === "crosshair" ? (
                    <>
                      <span className={styles.lineX} />
                      <span className={styles.lineY} />
                    </>
                  ) : null}
                </div>
              )}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
