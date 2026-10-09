import React, { useEffect, useState, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import LandingNavbar from '@/components/landing/LandingNavbar';
import HeroSection from '@/components/landing/HeroSection';
import MetricsBar from '@/components/landing/MetricsBar';
import HowItWorksSection from '@/components/landing/HowItWorksSection';
import FeaturesSection from '@/components/landing/FeaturesSection';
import PricingSection from '@/components/landing/PricingSection';
import CtaBanner from '@/components/landing/CtaBanner';
import LandingFooter from '@/components/landing/LandingFooter';
import NaviChatbot from '@/components/landing/NaviChatbot';

gsap.registerPlugin(ScrollTrigger);

export const LandingPage: React.FC = () => {
  const pageRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);

  // GSAP Top Scroll Progress Bar Scrub
  useGSAP(() => {
    if (progressBarRef.current) {
      gsap.to(progressBarRef.current, {
        scaleX: 1,
        ease: 'none',
        scrollTrigger: {
          trigger: pageRef.current,
          start: 'top top',
          end: 'bottom bottom',
          scrub: 0.2,
        },
      });
    }

    const timer = setTimeout(() => {
      ScrollTrigger.refresh();
    }, 200);
    return () => clearTimeout(timer);
  }, { scope: pageRef });

  return (
    <div
      ref={pageRef}
      className="relative min-h-screen bg-[#e8f7ee] text-[#0b3b2c] selection:bg-[#c6f6d5] selection:text-[#0b3b2c] font-['Be_Vietnam_Pro',sans-serif] antialiased"
    >
      {/* GSAP Driven Scroll Progress Bar */}
      <div
        ref={progressBarRef}
        className="fixed top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#10b981] via-[#059669] to-[#6ee7b7] origin-left z-50 pointer-events-none scale-x-0"
      />

      {/* 1. Header & Navigation (Floating dark bar with Register button) */}
      <LandingNavbar />

      <main>
        {/* 2. Hero Section (Launch Bay panel with HUGE headline, Register CTA & Static Navi car) */}
        <HeroSection />

        {/* 3. Network Metric Strip (4 metrics with GSAP animated roll-up counters) */}
        <MetricsBar />

        {/* 4. Central Mascot Feature Grid (Sliding capability cards flanking Navi central mascot) */}
        <FeaturesSection />

        {/* 5. 3 Journey Steps with Prominent Animated Mascots */}
        <HowItWorksSection />

        {/* 6. Transparent Pricing Section */}
        <PricingSection />

        {/* 7. Dark Promotion Banner (Tải app SPACEIN) */}
        <CtaBanner />
      </main>

      {/* 9. Site-wide Footer */}
      <LandingFooter />

      {/* 10. Interactive Navi AI Chatbot Widget (Replacing old 24/7 support widget) */}
      <NaviChatbot />
    </div>
  );
};

export default LandingPage;
