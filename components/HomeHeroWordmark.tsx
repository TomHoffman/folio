import styles from "./HomeHeroWordmark.module.css";

const ASSET_DIR = "/images/home/hero-wordmark";

/** Letter boxes are positioned in `HomeHeroWordmark.module.css`; sizes match the Figma vectors. */
const LETTERS = [
  { key: "a", src: "letter-a.svg", width: 370.912, height: 375.2, className: styles.letterA },
  { key: "h", src: "letter-h.svg", width: 326.96, height: 375.2, className: styles.letterH },
  { key: "o", src: "letter-o.svg", width: 389.672, height: 383.776, className: styles.letterO },
  { key: "f1", src: "letter-f.svg", width: 266.928, height: 375.2, className: styles.letterF1 },
  { key: "f2", src: "letter-f.svg", width: 266.928, height: 375.2, className: styles.letterF2 },
];

/** Experimental home hero, based on Figma "Website 2026" frame `6877:31796`. */
export function HomeHeroWordmark() {
  return (
    <section className={styles.hero} aria-label="Introduction">
      <p className={styles.intro}>
        This is the studio of Tom Hoffman, a product designer who also builds. I work with
        founders, small studios and product teams to turn ideas into working products, with
        the brand, interfaces and design systems to help them grow.
      </p>

      {/* No action yet: the design doesn't say what this opens. */}
      <button type="button" className={styles.more} aria-label="More">
        {/* eslint-disable-next-line @next/next/no-img-element -- static SVG asset from public */}
        <img src={`${ASSET_DIR}/plus.svg`} alt="" width={24} height={24} className={styles.icon} />
      </button>

      <h1 className={styles.wordmark}>
        <span className="sr-only">Tom Hoffman</span>
        <span className={styles.letters} aria-hidden="true">
          {LETTERS.map((letter) => (
            // eslint-disable-next-line @next/next/no-img-element -- static SVG asset from public
            <img
              key={letter.key}
              src={`${ASSET_DIR}/${letter.src}`}
              alt=""
              width={letter.width}
              height={letter.height}
              className={`${styles.letter} ${letter.className}`}
            />
          ))}
        </span>
      </h1>
    </section>
  );
}
