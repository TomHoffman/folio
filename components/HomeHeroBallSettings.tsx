"use client";

import { useState, useSyncExternalStore } from "react";
import {
  BALL_SETTING_GROUPS,
  DEFAULT_BALL_SETTINGS,
  ballSettings,
  defaultBallSettings,
} from "@/lib/ballSettings";
import styles from "./HomeHeroBallSettings.module.css";

/** Temporary controls for tuning the hero balls: a small tab in the corner that opens them. */
export function HomeHeroBallSettings() {
  const settings = useSyncExternalStore(
    ballSettings.subscribe,
    ballSettings.get,
    () => DEFAULT_BALL_SETTINGS,
  );
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(settings, null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <aside className={styles.root} aria-label="Ball settings">
      {open ? (
        <div className={styles.panel}>
          {BALL_SETTING_GROUPS.map((group) => (
            <fieldset key={group.title} className={styles.group}>
              <legend className={styles.legend}>{group.title}</legend>
              {group.title === "Balls" ? (
                <>
                  <label className={styles.colour}>
                    <span>Organic shape</span>
                    <input
                      type="checkbox"
                      checked={settings.organic}
                      onChange={(event) =>
                        ballSettings.set({ ...settings, organic: event.target.checked })
                      }
                    />
                  </label>
                  <label className={styles.colour}>
                    <span>Mix of colours</span>
                    <input
                      type="checkbox"
                      checked={settings.mixed}
                      onChange={(event) =>
                        ballSettings.set({ ...settings, mixed: event.target.checked })
                      }
                    />
                  </label>
                  <label className={styles.colour}>
                    <span>Single colour</span>
                    <input
                      type="color"
                      disabled={settings.mixed}
                      value={settings.colour}
                      onChange={(event) =>
                        ballSettings.set({ ...settings, colour: event.target.value })
                      }
                    />
                  </label>
                </>
              ) : null}
              {group.controls.map(({ key, label, min, max, step }) => (
                <label key={key} className={styles.control}>
                  <span>{label}</span>
                  <span className={styles.value}>{settings[key]}</span>
                  <input
                    className={styles.range}
                    type="range"
                    min={min}
                    max={max}
                    step={step}
                    value={settings[key]}
                    onChange={(event) =>
                      ballSettings.set({ ...settings, [key]: Number(event.target.value) })
                    }
                  />
                </label>
              ))}
            </fieldset>
          ))}
          <div className={styles.actions}>
            <button type="button" className={styles.button} onClick={() => ballSettings.clear()}>
              Clear balls
            </button>
            <button type="button" className={styles.button} onClick={copy}>
              {copied ? "Copied" : "Copy values"}
            </button>
            <button
              type="button"
              className={styles.button}
              onClick={() => ballSettings.set(defaultBallSettings())}
            >
              Reset
            </button>
          </div>
        </div>
      ) : null}
      <button
        type="button"
        className={styles.tab}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? "Close" : "Ball settings"}
      </button>
    </aside>
  );
}
