import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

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

  // 1. Lenis Butter-Smooth Scroll & GSAP Sync
  useEffect(() => {
    const lenis = new Lenis({
      duration: 1.1,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      touchMultiplier: 1.5,
    });

    lenis.on('scroll', ScrollTrigger.update);

    const updateTicker = (time: number) => {
      lenis.raf(time * 1000);
    };

    gsap.ticker.add(updateTicker);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(updateTicker);
      lenis.destroy();
    };
  }, []);

  // 2. GSAP Top Scroll Progress Bar Scrub
  useGSAP(() => {
    if (progressBarRef.current) {
      gsap.to(progressBarRef.current, {
        scaleX: 1,
        ease: 'none',
        scrollTrigger: {
          trigger: pageRef.current,
          start: 'top top',
          end: 'bottom bottom',
          scrub: 0.15,
        },
      });
    }

    const timer = setTimeout(() => {
      ScrollTrigger.refresh();
    }, 250);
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
        className="fixed top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#10b981] via-[#059669] to-[#6ee7b7] origin-left z-50 pointer-events-none scale-x-0 shadow-sm"
      />

      {/* 1. Header & Navigation */}
      <LandingNavbar />

      <main>
        {/* 2. Hero Section */}
        <HeroSection />

        {/* 3. Network Metric Strip */}
        <MetricsBar />

        {/* 4. Central Mascot Feature Grid */}
        <FeaturesSection />

        {/* 5. 3 Journey Steps with Animated Mascots */}
        <HowItWorksSection />

        {/* 6. Transparent Pricing Section */}
        <PricingSection />

        {/* 7. Dark Promotion Banner */}
        <CtaBanner />
      </main>

      {/* 8. Site-wide Footer */}
      <LandingFooter />

      {/* 9. Interactive Navi AI Chatbot Widget */}
      <NaviChatbot />
    </div>
  );
};

export default LandingPage;
