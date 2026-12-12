import { SiteFooter, SiteHeader } from "./chrome";
import { Facts, Hero } from "./hero";
import { Capabilities, CareLoop, Doors, FinalCta, Moments, Safety, Story, Views } from "./sections";

/** The public homepage at "/": two doors (clinic and pet owner) onto one verified record. */
export default function Landing() {
  return (
    <div className="lp-root relative overflow-x-clip bg-lp-ivory font-lp text-base text-lp-cocoa">
      <SiteHeader />
      <main>
        <Hero />
        <Facts />
        <Doors />
        <CareLoop />
        <Story />
        <Safety />
        <Capabilities />
        <Views />
        <FinalCta />
        <Moments />
      </main>
      <SiteFooter />
    </div>
  );
}
