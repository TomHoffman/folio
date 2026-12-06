/** Temporary tuning values for the card cells experiment. */

export type CellSettings = {
  speed: number;
  drift: number;
  pulse: number;
  hoverGrowth: number;
  morphSeconds: number;
  cards: number;
  gap: number;
  cellRadius: number;
  openRadius: number;
  openWidth: number;
  openHeight: number;
  contrast: number;
};

export const DEFAULT_CELL_SETTINGS: CellSettings = {
  speed: 0.05,
  drift: 0.07,
  pulse: 0.08,
  hoverGrowth: 1.5,
  morphSeconds: 1,
  cards: 16,
  gap: 8,
  cellRadius: 10,
  openRadius: 20,
  openWidth: 0.42,
  openHeight: 0.56,
  contrast: 0,
};

type CellSettingControl = {
  key: keyof CellSettings;
  label: string;
  min: number;
  max: number;
  step: number;
};

export const CELL_SETTING_GROUPS: { title: string; controls: CellSettingControl[] }[] = [
  {
    title: "Movement",
    controls: [
      { key: "speed", label: "Speed", min: 0, max: 1.5, step: 0.05 },
      { key: "drift", label: "Drift distance", min: 0, max: 0.4, step: 0.01 },
      { key: "pulse", label: "Size pulsing", min: 0, max: 0.5, step: 0.01 },
      { key: "hoverGrowth", label: "Hover growth", min: 1, max: 2.5, step: 0.05 },
    ],
  },
  {
    title: "Organic cells",
    controls: [
      { key: "cards", label: "Cards (7 max on phones)", min: 4, max: 20, step: 1 },
      { key: "cellRadius", label: "Corner roundness", min: 0, max: 90, step: 1 },
      { key: "gap", label: "Gap", min: 2, max: 24, step: 1 },
      { key: "contrast", label: "Fill contrast", min: 0, max: 30, step: 1 },
    ],
  },
  {
    title: "Open card",
    controls: [
      { key: "morphSeconds", label: "Morph time (seconds)", min: 0.2, max: 2, step: 0.1 },
      { key: "openWidth", label: "Width (wider screens)", min: 0.25, max: 0.7, step: 0.01 },
      { key: "openHeight", label: "Height", min: 0.35, max: 0.75, step: 0.01 },
      { key: "openRadius", label: "Corner radius", min: 0, max: 48, step: 1 },
    ],
  },
];
