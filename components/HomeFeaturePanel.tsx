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

type CardLayout = "empty" | "uniform" | "organic";

/**
 * What is on screen: the empty panel (Figma "Website 2026" frame `6863:125166`), or one of the
 * card experiments, the uniform card grid or the organic cells.
 */
const CARD_LAYOUT = "empty" as CardLayout;

/** Temporary tuning controls under the organic cells. Set to true to bring them back. */
const SHOW_CELL_SETTINGS = false;

/**
 * Set to false when no card grid sits under this panel.
 * (Kept so the panel can go back to being the last one.)
 */
export const PANEL_HAS_GRID_BELOW = true;

/** Panel under the home hero, from Figma "Website 2026" frame `6877:45896`. Holds card experiments. */
export function HomeFeaturePanel() {
  const pathname = usePathname();
  const [settings, setSettings] = useState(DEFAULT_CELL_SETTINGS);
  const { ref, isVisible } = useScrollRevealElement<HTMLDivElement>({
    ...scrollRevealTriggerInView,
    layoutResetKey: pathname,
  });

  const revealClass = isVisible ? enterStyles.enterMedia : enterStyles.revealPending;
  // Same timing as the Clients grid and the first Featured projects card. Used by the card grid
  // only; the empty panel and organic cells do not animate in.
  const revealStyle = { "--enter-delay": "0.16s" } as CSSProperties;

  return (
    // The wrapper is observed and stays put; only the panel inside it moves.
    <div ref={ref} className={`${styles.wrap} ${PANEL_HAS_GRID_BELOW ? styles.wrapAbove : ""}`}
      data-ball-ledge
    >
      {CARD_LAYOUT === "uniform" ? (
        // The grid draws its own frame.
        <div className={revealClass} style={revealStyle}>
          <HomepageHero variant="cluster4Only" embedded />
        </div>
      ) : (
        <>
          {/* No entrance animation: the panel stays where it is as the page loads. */}
          <div className={styles.panel}>
            <div className={styles.cell}>
              {CARD_LAYOUT === "organic" ? <OrganicCardCells settings={settings} /> : null}
            </div>
          </div>
          {CARD_LAYOUT === "organic" && SHOW_CELL_SETTINGS ? (
            <CellSettingsPanel settings={settings} onChange={setSettings} />
          ) : null}
        </>
      )}
    </div>
  );
}
