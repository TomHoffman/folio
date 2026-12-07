import { HomeHeroBallToggle } from "./HomeHeroBallToggle";
import { HomeHeroCursor } from "./HomeHeroCursor";
import { HomeHeroScroll } from "./HomeHeroScroll";
import styles from "./HomeHeroWordmark.module.css";

/** The letter outlines from the Figma SVGs, drawn inline so the fill and stroke can be animated. */
const SHAPES = {
  a: "M185.456 124.888L151.152 224.584H220.296L185.456 124.888ZM0 375.2L139.896 0H231.016L370.912 375.2H272.288L247.632 303.912H123.816L99.16 375.2H0Z",
  h: "M231.016 0H326.96V375.2H231.016V224.048H95.944V375.2H0V0H95.944V142.576H231.016V0Z",
  o: "M195.64 383.776C83.08 383.776 0 302.304 0 191.888C0 81.472 83.08 0 195.64 0C307.128 0 389.672 81.472 389.672 191.888C389.672 302.304 307.128 383.776 195.64 383.776ZM95.408 191.888C95.408 255.136 136.68 302.304 195.104 302.304C252.992 302.304 294.264 255.136 294.264 191.888C294.264 128.64 252.992 81.472 195.104 81.472C136.68 81.472 95.408 128.64 95.408 191.888Z",
  f: "M0 375.2V0H266.928V81.472H95.944V141.504H232.624V222.976H95.944V375.2H0Z",
};

/** Letter boxes are positioned in `HomeHeroWordmark.module.css`; sizes match the Figma vectors. */
const LETTERS = [
  { key: "a", shape: SHAPES.a, width: 370.912, height: 375.2, className: styles.letterA },
  { key: "h", shape: SHAPES.h, width: 326.96, height: 375.2, className: styles.letterH },
  { key: "o", shape: SHAPES.o, width: 389.672, height: 383.776, className: styles.letterO },
  { key: "f1", shape: SHAPES.f, width: 266.928, height: 375.2, className: styles.letterF1 },
  { key: "f2", shape: SHAPES.f, width: 266.928, height: 375.2, className: styles.letterF2 },
];

/**
 * How the intro and button move as the page scrolls:
 * - "hold": they stay where they are (sticky) until the panel is nearly up to them, then scroll
 *   out ahead of it.
 * - "parallax": they scroll with the page, each held back a little.
 */
const INTRO_MOTION = "hold" as "hold" | "parallax";

/** Experimental home hero, based on Figma "Website 2026" frame `6877:31796`. */
export function HomeHeroWordmark() {
  return (
    <section className={styles.hero} aria-label="Introduction" data-intro-motion={INTRO_MOTION}>
      <div className={styles.top}>
        <p className={styles.intro}>
          This is the studio of Tom Hoffman, a product designer who also builds. I work with
          founders, small studios and product teams to turn ideas into working products, with
          the brand, interfaces and design systems to help them grow.
        </p>

        <HomeHeroBallToggle />
      </div>
      <HomeHeroCursor />
      <HomeHeroScroll />

      <h1 className={styles.wordmark}>
        <span className="sr-only">Tom Hoffman</span>
        <span className={styles.letters} aria-hidden="true">
          {LETTERS.map((letter) => (
            <svg
              key={letter.key}
              // The hero ball bounces off this outline.
              data-ball-letter={letter.key.charAt(0)}
              viewBox={`0 0 ${letter.width} ${letter.height}`}
              preserveAspectRatio="none"
              className={`${styles.letter} ${letter.className}`}
            >
              <path className={styles.outline} d={letter.shape} />
              <path className={styles.fill} d={letter.shape} />
            </svg>
          ))}
        </span>
      </h1>
    </section>
  );
}
