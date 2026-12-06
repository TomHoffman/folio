"use client";

import { usePathname } from "next/navigation";
import { useState, type CSSProperties } from "react";
import { CellSettingsPanel } from "./CellSettingsPanel";
import { DEFAULT_CELL_SETTINGS } from "./cellSettings";
import { OrganicCardCells } from "./OrganicCardCells";
import enterStyles from "./ProjectPageEnter.module.css";
import styles from "./HomeFeaturePanel.module.css";
import { scrollRevealTriggerInView, useScrollRevealElement } from "./useScrollReveal";

/** Temporary tuning controls under the panel. Set to false to hide them. */
const SHOW_CELL_SETTINGS = true;

/** Panel under the home hero, from Figma "Website 2026" frame `6877:45896`. Holds card experiments. */
export function HomeFeaturePanel() {
  const pathname = usePathname();
  const [settings, setSettings] = useState(DEFAULT_CELL_SETTINGS);
  const { ref, isVisible } = useScrollRevealElement<HTMLDivElement>({
    ...scrollRevealTriggerInView,
    layoutResetKey: pathname,
  });

  return (
    // The wrapper is observed and stays put; only the panel inside it moves.
    <div ref={ref} className={styles.wrap}>
      <div
        className={`${styles.panel} ${isVisible ? enterStyles.enterMedia : enterStyles.revealPending}`}
        // Same timing as the Clients grid and the first Featured projects card.
        style={{ "--enter-delay": "0.16s" } as CSSProperties}
      >
        <div className={styles.cell}>
          <OrganicCardCells settings={settings} />
        </div>
      </div>
      {SHOW_CELL_SETTINGS ? (
        <CellSettingsPanel settings={settings} onChange={setSettings} />
      ) : null}
    </div>
  );
}
