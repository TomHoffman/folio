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
      {/* Temporary tuning controls: remove this line to hide them. */}
      <HomeHeroBallSettings />
      {/* Scrolls up over the fixed wordmark. */}
      <div className={mainStyles.homeCover}>
        <HomeFeaturePanel />
        <HomeCardGrid />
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
