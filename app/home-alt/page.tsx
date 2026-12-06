import type { Metadata } from "next";
import { HomeAltHeader } from "@/components/HomeAltHeader";
import { HomeFeaturedGrids } from "@/components/HomeFeaturedGrids";
import { HomepageHero } from "@/components/HomepageHero";
import { LogoGrid } from "@/components/LogoGrid";
import { visibleProjectsForHomeFeatured } from "@/data/projects";
import styles from "./homeAlt.module.css";

export const metadata: Metadata = {
  title: "Home (alt)",
};

const HOME_FEATURED_COUNT = 5;
const homeFeaturedProjects = visibleProjectsForHomeFeatured.slice(0, HOME_FEATURED_COUNT);

export default function HomeAltPage() {
  return (
    <main
      data-page="home-alt"
      className={styles.root}
      key="route-home-alt"
    >
      <HomeAltHeader />
      <div className={styles.sections}>
        <HomepageHero variant="cluster4Only" />
        <LogoGrid title="Clients" indicatorColor="secondary" />
        <HomeFeaturedGrids projects={homeFeaturedProjects} />
      </div>
    </main>
  );
}
