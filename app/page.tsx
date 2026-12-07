import { HomeFeaturePanel } from "@/components/HomeFeaturePanel";
import { HomeFeaturedGrids } from "@/components/HomeFeaturedGrids";
import { HomeHeroBall } from "@/components/HomeHeroBall";
import { HomeHeroBallSettings } from "@/components/HomeHeroBallSettings";
import { HomeCardGrid } from "@/components/HomeCardGrid";
import { HomeHeroWordmark } from "@/components/HomeHeroWordmark";
import { LogoGrid } from "@/components/LogoGrid";
import { visibleProjectsForHomeFeatured } from "@/data/projects";
import mainStyles from "./main.module.css";

const HOME_FEATURED_COUNT = 5;
/** The card grid (`HomeCardGrid`) under the empty container. Hidden for now; true brings it back. */
const SHOW_CARD_GRID = false;
/** The ball tuning controls (`HomeHeroBallSettings`). Hidden for now; true brings them back. */
const SHOW_BALL_SETTINGS = false;
const homeFeaturedProjects = visibleProjectsForHomeFeatured.slice(0, HOME_FEATURED_COUNT);

export default function HomePage() {
  return (
    <main
      data-page="home"
      className={`${mainStyles.main} ${mainStyles.mainHome}`}
      key="route-home"
    >
      <HomeHeroWordmark />
      <HomeHeroBall />
      {SHOW_BALL_SETTINGS ? <HomeHeroBallSettings /> : null}
      {/* Scrolls up over the fixed wordmark. */}
      <div className={mainStyles.homeCover}>
        <HomeFeaturePanel gridBelow={SHOW_CARD_GRID} />
        {SHOW_CARD_GRID ? <HomeCardGrid /> : null}
        <LogoGrid
          title="Clients"
          indicatorColor="secondary"
          revealOnScroll
          className={mainStyles.homeLogoGridBeforeProjects}
        />
        <HomeFeaturedGrids projects={homeFeaturedProjects} />
      </div>
    </main>
  );
}
