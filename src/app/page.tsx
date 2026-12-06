import { Hero } from "@/components/sections/hero";
import { Pillars } from "@/components/sections/pillars";
import { Tracks } from "@/components/sections/tracks";
import { Events } from "@/components/sections/events";
import { Team } from "@/components/sections/team";
import { ScrollStack, ScrollStackItem } from "@/components/ui/scroll-stack";
import { CardsGlassBackground } from "@/components/ui/cards-glass-background";
import { getMergedPublicEvents } from "@/lib/admin-store";

export const dynamic = "force-dynamic";

export default async function Home() {
  const initialEvents = await getMergedPublicEvents();

  return (
    <main className="w-full flex flex-col">
      <Hero />
      {/* Cards Section with Refractive GDG GlassTiles Background */}
      <section className="relative w-full bg-surface-page dark:bg-[#12151b]">
        {/* Sticky Background for the Cards Area */}
        <div className="sticky top-0 left-0 w-full h-screen overflow-hidden pointer-events-none z-0">
          <CardsGlassBackground />
        </div>

        {/* Content Layer (Cards) */}
        <div className="relative z-10 w-full -mt-[100vh]">
          <ScrollStack
            useWindowScroll={true}
            stackPosition="76px"
            itemDistance={140}
            itemStackDistance={20}
            itemScale={0.035}
            baseScale={0.88}
            dimAmount={0.2}
            blurAmount={0}
            tiltAmount={0}
            rotationAmount={0}
            holdDistance={220}
            smoothScroll={false}
            className="w-full pt-16 sm:pt-20"
          >
            <ScrollStackItem key="about" id="about">
              <Pillars isCard />
            </ScrollStackItem>

            <ScrollStackItem key="tracks" id="tracks">
              <Tracks isCard />
            </ScrollStackItem>

            <ScrollStackItem key="events" id="events">
              <Events isCard initialEvents={initialEvents} initialNow={Date.now()} />
            </ScrollStackItem>
          </ScrollStack>
        </div>
      </section>

      {/* Dedicated Organizers & Leads Section (after Events Hub, before Footer) */}
      <Team />
    </main>
  );
}
