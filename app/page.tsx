import { HomeFeaturePanel } from "@/components/HomeFeaturePanel";
import { HomeFeaturedGrids } from "@/components/HomeFeaturedGrids";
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
      <HomeFeaturePanel />
      <LogoGrid
        title="Clients"
        indicatorColor="secondary"
        revealOnScroll
        className={mainStyles.homeLogoGridBeforeProjects}
      />
      <HomeFeaturedGrids projects={homeFeaturedProjects} />
    </main>
  );
}
