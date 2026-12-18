import { H } from "./h";
import { DesktopDesignProvider, useDesktopDesign } from "@/components/ui/DesktopDesign";
import { DesktopScaleToggle } from "@/components/ui/DesktopScaleToggle";

export function PostHogLinkCard({ conversion = false }: { conversion?: boolean }) {
  return <DesktopDesignProvider enabled><Card conversion={conversion} /></DesktopDesignProvider>;
}

function Card({ conversion }: { conversion: boolean }) {
  const { size } = useDesktopDesign();
  return <H style={{ display: "flex", flexDirection: "column", gap: size(20), width: "100%", maxWidth: 1400, margin: "0 auto" }}>
    <DesktopScaleToggle showOnMobile />
    <H as="h1" className="font-display text-3xl font-semibold tracking-tight md:text-4xl">
      {conversion ? "Listing Conversion" : "Analytics"}
    </H>
    <H as="section" style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: size(12), padding: size(24), borderRadius: size(18), background: "var(--admin-clay-100)", boxShadow: "4px 4px 12px var(--admin-neu-dark), -4px -4px 12px var(--admin-neu-light)" }}>
      <H as="h2" className="font-display text-xl font-semibold">PostHog EU</H>
      <H as="p" className="text-sm text-clay-700">Explore product trends and conversion funnels in PostHog.</H>
      <a href="https://eu.posthog.com" target="_blank" rel="noreferrer" style={{ borderRadius: 10, background: "#EA3F4A", color: "white", padding: "10px 16px", fontWeight: 600, textDecoration: "none" }}>Open PostHog EU ↗</a>
    </H>
  </H>;
}
