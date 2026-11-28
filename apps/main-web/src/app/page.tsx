import LandingPageRenderer from "@/components/LandingPageRenderer";
import { getPublicLandingContent } from "@/lib/landingContent";

export default async function Home() {
  const landingContent = await getPublicLandingContent();

  return <LandingPageRenderer initialContent={landingContent} />;
}
