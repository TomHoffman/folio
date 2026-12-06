"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import styles from "./HomeHeroCursor.module.css";

/** Same bubble as the hero grid cards (`cluster4DesktopCursorBubble` in `HomepageHero`). */
const OFFSET = 6;

/**
 * Replaces the mouse pointer over the hero with the translucent bubble the hero grid cards use.
 * Buttons and links keep the normal pointer. Mouse and pen only: touch has no cursor. Put it
 * inside the hero `section`; it finds that section itself.
 */
export function HomeHeroCursor() {
  const markerRef = useRef<HTMLSpanElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const [enabled, setEnabled] = useState(false);
  const [visible, setVisible] = useState(false);
  /** Goes up on each click, restarting the bubble's pulse. */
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

    hero.addEventListener("pointerenter", onMove);
    hero.addEventListener("pointermove", onMove);
    hero.addEventListener("pointerleave", onLeave);
    hero.addEventListener("click", onClick);
    return () => {
      delete hero.dataset.customCursor;
      hero.removeEventListener("pointerenter", onMove);
      hero.removeEventListener("pointermove", onMove);
      hero.removeEventListener("pointerleave", onLeave);
      hero.removeEventListener("click", onClick);
    };
  }, [enabled]);

  return (
    <>
      <span ref={markerRef} hidden />
      {enabled
        ? // Fixed to the viewport, outside any transformed ancestor.
          createPortal(
            <div
              ref={bubbleRef}
              className={styles.wrap}
              style={{ opacity: visible ? 1 : 0 }}
              aria-hidden="true"
            >
              <div
                key={clicks}
                className={styles.bubble}
                style={{ animation: clicks > 0 ? "project-cursor-cross 0.5s ease-in-out" : "none" }}
              />
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
