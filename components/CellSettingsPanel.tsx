"use client";

import { useState } from "react";
import { CELL_SETTING_GROUPS, DEFAULT_CELL_SETTINGS, type CellSettings } from "./cellSettings";
import styles from "./CellSettingsPanel.module.css";

type Props = {
  settings: CellSettings;
  onChange: (settings: CellSettings) => void;
};

/** Temporary controls for tuning the card cells experiment. */
export function CellSettingsPanel({ settings, onChange }: Props) {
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
    <section className={styles.panel} aria-label="Card settings">
      <div className={styles.groups}>
        {CELL_SETTING_GROUPS.map((group) => (
          <fieldset key={group.title} className={styles.group}>
            <legend className={styles.legend}>{group.title}</legend>
            {group.controls.map(({ key, label, min, max, step }) => (
              <label key={key} className={styles.control}>
                <span className={styles.name}>{label}</span>
                <span className={styles.value}>{settings[key]}</span>
                <input
                  className={styles.range}
                  type="range"
                  min={min}
                  max={max}
                  step={step}
                  value={settings[key]}
                  onChange={(event) =>
                    onChange({ ...settings, [key]: Number(event.target.value) })
                  }
                />
              </label>
            ))}
          </fieldset>
        ))}
      </div>
      <div className={styles.actions}>
        <button type="button" className={styles.button} onClick={copy}>
          {copied ? "Copied" : "Copy values"}
        </button>
        <button
          type="button"
          className={styles.button}
          onClick={() => onChange(DEFAULT_CELL_SETTINGS)}
        >
          Reset
        </button>
      </div>
    </section>
  );
}
