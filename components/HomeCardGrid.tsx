"use client";

import { usePathname } from "next/navigation";
import { useState, type CSSProperties } from "react";
import { CellSettingsPanel } from "./CellSettingsPanel";
import { DEFAULT_CELL_SETTINGS } from "./cellSettings";
import { HomepageHero } from "./HomepageHero";
import { OrganicCardCells } from "./OrganicCardCells";
import enterStyles from "./ProjectPageEnter.module.css";
import styles from "./HomeFeaturePanel.module.css";
import { scrollRevealTriggerInView, useScrollRevealElement } from "./useScrollReveal";

type GridVersion = "uniform" | "organic";

/**
 * Which card grid sits under the empty container: the structured grid of uniform cards, or the
 * organic cells. Both are kept so either can come back.
 */
const GRID_VERSION = "uniform" as GridVersion;

/** Temporary tuning controls for the organic cells. Set to true to bring them back. */
const SHOW_CELL_SETTINGS = false;

/** The card grid, under the empty container. It carries the gap to the Clients title. */
export function HomeCardGrid() {
  const pathname = usePathname();
  const [settings, setSettings] = useState(DEFAULT_CELL_SETTINGS);
  const { ref, isVisible } = useScrollRevealElement<HTMLDivElement>({
    ...scrollRevealTriggerInView,
    layoutResetKey: pathname,
  });

  const revealClass = isVisible ? enterStyles.enterMedia : enterStyles.revealPending;
  // Same timing as the Clients grid and the first Featured projects card.
  const revealStyle = { "--enter-delay": "0.16s" } as CSSProperties;

  return (
    <div ref={ref} className={styles.wrap}>
      {GRID_VERSION === "uniform" ? (
        // The grid draws its own frame.
        <div className={revealClass} style={revealStyle}>
          <HomepageHero variant="cluster4Only" embedded />
        </div>
      ) : (
        <>
          <div className={styles.panel}>
            <div className={styles.cell}>
              <OrganicCardCells settings={settings} />
            </div>
          </div>
          {SHOW_CELL_SETTINGS ? <CellSettingsPanel settings={settings} onChange={setSettings} /> : null}
        </>
      )}
    </div>
  );
}
