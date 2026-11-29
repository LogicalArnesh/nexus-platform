import { Navbar } from "@/components/landing/navbar";
import { Hero } from "@/components/landing/hero";
import { ModulesSection } from "@/components/landing/modules";
import { FeaturesSection } from "@/components/landing/features";
import { PricingSection } from "@/components/landing/pricing";
import { Footer } from "@/components/landing/footer";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-nexus-bg">
      <Navbar />
      <main>
        <Hero />
        <ModulesSection />
        <FeaturesSection />
        <PricingSection />
      </main>
      <Footer />
    </div>
  );
}
