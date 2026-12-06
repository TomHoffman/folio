"use client";

import { useSyncExternalStore } from "react";
import { ballPlayback } from "@/lib/ballPlayback";
import styles from "./HomeHeroWordmark.module.css";

const ASSET_DIR = "/images/home/hero-wordmark";

type ButtonStyle = "availability" | "plus";

/**
 * Which button is on screen: the availability pill (Figma `6890:47343`), or the earlier round +
 * button. Balls drop from the pill's yellow dot, or from just below the +.
 */
const BUTTON_STYLE = "availability" as ButtonStyle;

/** Whether the dot pulses while balls are launching. Switched off for now. */
const SHOW_PULSE = false;

/** Pauses and resumes the balls dropping from this button. */
export function HomeHeroBallToggle() {
  const playing = useSyncExternalStore(ballPlayback.subscribe, ballPlayback.isPlaying, () => true);
  const action = playing ? "pause balls" : "play balls";

  if (BUTTON_STYLE === "plus") {
    return (
      <button
        type="button"
        className={styles.more}
        aria-label={playing ? "Pause balls" : "Play balls"}
        onClick={() => ballPlayback.set(!playing)}
        data-ball-origin
      >
        {/* A + whatever the state. pause.svg and play.svg are there to switch to. */}
        {/* eslint-disable-next-line @next/next/no-img-element -- static SVG asset from public */}
        <img
          src={`${ASSET_DIR}/plus.svg`}
          alt=""
          width={24}
          height={24}
          className={styles.icon}
        />
      </button>
    );
  }

  return (
    <button
      type="button"
      className={styles.availability}
      aria-label={`Available for new projects, ${action}`}
      onClick={() => ballPlayback.set(!playing)}
    >
      {/* The balls start from here. It pulses while they are launching if `SHOW_PULSE` is on. */}
      <span
        className={styles.availabilityDot}
        data-playing={playing}
        data-pulse={SHOW_PULSE}
        data-ball-origin="inside"
        aria-hidden="true"
      />
      <span className={styles.availabilityLabel}>Available for new projects</span>
    </button>
  );
}
