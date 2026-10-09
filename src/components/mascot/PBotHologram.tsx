import React, { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { PBotGradients } from './PBotParts';

interface PBotHologramProps {
  className?: string;
}

export const PBotHologram: React.FC<PBotHologramProps> = ({ className = '' }) => {
  const containerRef = useRef<SVGSVGElement>(null);

  useGSAP(() => {
    // 1. Gentle floating bobbing motion for whole P-Bot character
    gsap.to('.pbot-character-float', {
      y: -14,
      duration: 2.2,
      yoyo: true,
      repeat: -1,
      ease: 'sine.inOut',
    });

    // 2. Soft floor shadow pulsing in sync with bobbing
    gsap.to('.pbot-floor-shadow', {
      scaleX: 0.82,
      scaleY: 0.85,
      opacity: 0.25,
      transformOrigin: 'center center',
      duration: 2.2,
      yoyo: true,
      repeat: -1,
      ease: 'sine.inOut',
    });

    // 3. Digital Visor Eyes Blink (organic delay)
    const blinkTl = gsap.timeline({ repeat: -1, repeatDelay: 3.5 });
    blinkTl
      .to('.pbot-eye', { scaleY: 0.1, transformOrigin: 'center center', duration: 0.12, ease: 'power2.in' })
      .to('.pbot-eye', { scaleY: 1, transformOrigin: 'center center', duration: 0.15, ease: 'power2.out' })
      .to('.pbot-eye', { scaleY: 0.1, transformOrigin: 'center center', duration: 0.1, delay: 0.12 })
      .to('.pbot-eye', { scaleY: 1, transformOrigin: 'center center', duration: 0.14 });

    // 4. Waving Left Arm
    gsap.to('.pbot-left-arm', {
      rotation: 16,
      transformOrigin: '110px 185px',
      duration: 0.8,
      yoyo: true,
      repeat: -1,
      ease: 'power1.inOut',
    });

    // 5. Hologram Screen Scan Line moving top-to-bottom
    gsap.fromTo(
      '.holo-scan-line',
      { y: 0, opacity: 0.9 },
      { y: 90, opacity: 0.2, duration: 1.8, repeat: -1, ease: 'none' }
    );

    // 6. Hologram Tablet subtle floating tilt
    gsap.to('.holo-tablet-group', {
      y: -5,
      rotation: 3,
      transformOrigin: '280px 220px',
      duration: 1.6,
      yoyo: true,
      repeat: -1,
      ease: 'sine.inOut',
    });

    // 7. Orbiting IoT Nodes (Camera node, LPR sensor, Cloud sync)
    gsap.to('.orbit-node-1', {
      y: -10,
      x: 6,
      duration: 2.6,
      yoyo: true,
      repeat: -1,
      ease: 'sine.inOut',
    });

    gsap.to('.orbit-node-2', {
      y: 12,
      x: -8,
      duration: 3.1,
      yoyo: true,
      repeat: -1,
      ease: 'sine.inOut',
      delay: 0.4,
    });

    gsap.to('.orbit-node-3', {
      y: -14,
      x: -6,
      duration: 2.8,
      yoyo: true,
      repeat: -1,
      ease: 'sine.inOut',
      delay: 0.8,
    });

    // 8. Antenna signal ping
    gsap.fromTo(
      '.antenna-ping',
      { scale: 0.5, opacity: 0.9, transformOrigin: '200px 52px' },
      { scale: 2.2, opacity: 0, duration: 1.4, repeat: -1, ease: 'power1.out', stagger: 0.4 }
    );
  }, { scope: containerRef });

  return (
    <svg
      ref={containerRef}
      viewBox="0 0 400 440"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`w-full h-auto select-none overflow-visible ${className}`}
    >
      <PBotGradients />

      {/* Dynamic Filter for Holographic glow */}
      <defs>
        <filter id="holoGlow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="6" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>
        <filter id="pbotDropShadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="12" stdDeviation="16" floodColor="#062319" floodOpacity="0.18" />
        </filter>
      </defs>

      {/* 1. Floor Soft Shadow (Transparent background, no bounding box!) */}
      <ellipse
        className="pbot-floor-shadow"
        cx="200"
        cy="405"
        rx="95"
        ry="15"
        fill="#062319"
        fillOpacity="0.3"
      />

      {/* 2. Orbiting IoT Tech Nodes (Floating around P-Bot) */}
      <g className="orbit-nodes">
        {/* Node 1: AI Camera Node (Top-Right) */}
        <g className="orbit-node-1" transform="translate(305, 110)">
          <circle cx="20" cy="20" r="22" fill="#ffffff" stroke="#c6f6d5" strokeWidth="2" filter="url(#pbotDropShadow)" />
          <circle cx="20" cy="20" r="16" fill="#e8f7ee" />
          <circle cx="20" cy="20" r="7" fill="#10b981" />
          <circle cx="23" cy="17" r="2" fill="#ffffff" />
          {/* Signal dot */}
          <circle cx="34" cy="8" r="4" fill="#34d399" />
          <line x1="-15" y1="35" x2="0" y2="25" stroke="#10b981" strokeWidth="1.5" strokeDasharray="3 3" opacity="0.6" />
        </g>

        {/* Node 2: RFID / VETC Gate Beacon (Bottom-Left) */}
        <g className="orbit-node-2" transform="translate(25, 260)">
          <rect x="0" y="0" width="44" height="34" rx="8" fill="#ffffff" stroke="#c6f6d5" strokeWidth="2" filter="url(#pbotDropShadow)" />
          <rect x="5" y="5" width="34" height="24" rx="5" fill="#062319" />
          <text x="22" y="21" fill="#34d399" fontSize="10" fontWeight="bold" textAnchor="middle" fontFamily="sans-serif">
            VETC
          </text>
          <circle cx="38" cy="4" r="3" fill="#10b981" />
          <line x1="44" y1="12" x2="68" y2="10" stroke="#10b981" strokeWidth="1.5" strokeDasharray="3 3" opacity="0.6" />
        </g>

        {/* Node 3: Live 450+ Badge (Top-Left) */}
        <g className="orbit-node-3" transform="translate(30, 85)">
          <rect x="0" y="0" width="70" height="28" rx="14" fill="#ffffff" stroke="#10b981" strokeWidth="1.5" filter="url(#pbotDropShadow)" />
          <circle cx="12" cy="14" r="4" fill="#10b981" />
          <text x="40" y="18" fill="#0b3b2c" fontSize="11" fontWeight="bold" textAnchor="middle" fontFamily="sans-serif">
            LIVE AI
          </text>
        </g>
      </g>

      {/* ============================================================== */}
      {/* 3. PBOT CHARACTER GROUP (Animated Float)                      */}
      {/* ============================================================== */}
      <g className="pbot-character-float" filter="url(#pbotDropShadow)">

        {/* --- Antenna & Signal Pings --- */}
        <g className="pbot-antenna">
          {/* Signal Pulse Rings */}
          <circle className="antenna-ping" cx="200" cy="52" r="8" stroke="#34d399" strokeWidth="2" fill="none" />
          <circle className="antenna-ping" cx="200" cy="52" r="14" stroke="#10b981" strokeWidth="1.5" fill="none" />
          {/* Antenna Stem */}
          <line x1="200" y1="56" x2="200" y2="78" stroke="#0b3b2c" strokeWidth="4" strokeLinecap="round" />
          {/* Antenna Glowing Orb */}
          <circle cx="200" cy="52" r="7" fill="url(#pbotNeonGrad)" stroke="#0b3b2c" strokeWidth="2.5" />
          <circle cx="198" cy="50" r="2" fill="#ffffff" />
        </g>

        {/* --- Legs & Futuristic Shoes --- */}
        <g className="pbot-legs">
          {/* Left Leg */}
          <rect x="156" y="325" width="22" height="36" rx="11" fill="#e2e8f0" stroke="#0b3b2c" strokeWidth="3" />
          <ellipse cx="167" cy="362" rx="18" ry="9" fill="url(#pbotGreenGrad)" stroke="#0b3b2c" strokeWidth="3" />
          <ellipse cx="167" cy="360" rx="12" ry="4" fill="#34d399" />

          {/* Right Leg */}
          <rect x="222" y="325" width="22" height="36" rx="11" fill="#e2e8f0" stroke="#0b3b2c" strokeWidth="3" />
          <ellipse cx="233" cy="362" rx="18" ry="9" fill="url(#pbotGreenGrad)" stroke="#0b3b2c" strokeWidth="3" />
          <ellipse cx="233" cy="360" rx="12" ry="4" fill="#34d399" />
        </g>

        {/* --- P-Bot Egg Body --- */}
        <g className="pbot-body">
          {/* Main White Egg Capsule */}
          <ellipse cx="200" cy="220" rx="72" ry="86" fill="url(#pbotBodyGrad)" stroke="#0b3b2c" strokeWidth="3.5" />

          {/* High-tech Emerald Utility Vest / Harness */}
          <path
            d="M 142 215 Q 200 240 258 215 L 260 270 Q 200 305 140 270 Z"
            fill="url(#pbotGreenGrad)"
            stroke="#0b3b2c"
            strokeWidth="3"
          />

          {/* Center Smart Zipper / Core Line */}
          <line x1="200" y1="230" x2="200" y2="285" stroke="#062319" strokeWidth="3" strokeDasharray="4 3" />

          {/* Round Chest Core Reactor / Parking Logo */}
          <circle cx="200" cy="256" r="17" fill="#ffffff" stroke="#0b3b2c" strokeWidth="3" />
          <circle cx="200" cy="256" r="13" fill="#062319" />
          <text
            x="200"
            y="262"
            fill="#34d399"
            fontSize="15"
            fontWeight="900"
            textAnchor="middle"
            fontFamily="'Rubik', sans-serif"
          >
            P
          </text>
        </g>

        {/* --- P-Bot Head Group --- */}
        <g className="pbot-head-group">
          {/* Head White Oval */}
          <ellipse cx="200" cy="140" rx="64" ry="58" fill="url(#pbotBodyGrad)" stroke="#0b3b2c" strokeWidth="3.5" />

          {/* Dark Glass Visor Screen */}
          <rect
            x="148"
            y="112"
            width="104"
            height="50"
            rx="25"
            fill="url(#pbotVisorGrad)"
            stroke="#0b3b2c"
            strokeWidth="3"
          />

          {/* Visor Glare Reflection */}
          <path
            d="M 160 120 Q 200 115 236 122"
            stroke="#ffffff"
            strokeWidth="2.5"
            strokeLinecap="round"
            opacity="0.3"
          />

          {/* Digital Neon Cyan Eyes (Animated blink) */}
          <g className="pbot-eye" id="pbotLeftEye">
            <ellipse cx="178" cy="136" rx="9" ry="12" fill="#38bdf8" />
            <ellipse cx="178" cy="136" rx="6" ry="8" fill="#a5f3fc" />
            <circle cx="176" cy="132" r="2.5" fill="#ffffff" />
          </g>

          <g className="pbot-eye" id="pbotRightEye">
            <ellipse cx="222" cy="136" rx="9" ry="12" fill="#38bdf8" />
            <ellipse cx="222" cy="136" rx="6" ry="8" fill="#a5f3fc" />
            <circle cx="220" cy="132" r="2.5" fill="#ffffff" />
          </g>

          {/* Cute digital blush marks */}
          <circle cx="158" cy="150" r="3.5" fill="#10b981" opacity="0.6" />
          <circle cx="242" cy="150" r="3.5" fill="#10b981" opacity="0.6" />

          {/* --- Iconic Emerald Green Cap with "P" Badge --- */}
          <g className="pbot-cap">
            {/* Cap Dome */}
            <path
              d="M 142 120 C 142 68 258 68 258 120 Z"
              fill="url(#pbotGreenGrad)"
              stroke="#0b3b2c"
              strokeWidth="3.5"
            />
            {/* Cap Peak / Visor Brim */}
            <path
              d="M 132 120 Q 200 134 268 120 Q 200 110 132 120 Z"
              fill="#059669"
              stroke="#0b3b2c"
              strokeWidth="3"
            />
            {/* White Cap Emblem */}
            <circle cx="200" cy="94" r="14" fill="#ffffff" stroke="#0b3b2c" strokeWidth="2.5" />
            <text
              x="200"
              y="100"
              fill="#10b981"
              fontSize="14"
              fontWeight="900"
              textAnchor="middle"
              fontFamily="'Rubik', sans-serif"
            >
              P
            </text>
          </g>
        </g>

        {/* --- Left Arm (Waving friendly greeting) --- */}
        <g className="pbot-left-arm">
          {/* Shoulder joint */}
          <circle cx="132" cy="205" r="8" fill="#e2e8f0" stroke="#0b3b2c" strokeWidth="2.5" />
          {/* Arm curving up */}
          <path
            d="M 132 205 Q 105 185 96 155"
            stroke="url(#pbotBodyGrad)"
            strokeWidth="16"
            strokeLinecap="round"
          />
          <path
            d="M 132 205 Q 105 185 96 155"
            stroke="#0b3b2c"
            strokeWidth="3"
            fill="none"
            strokeLinecap="round"
          />
          {/* Cute Hand Mitt */}
          <circle cx="94" cy="150" r="12" fill="#ffffff" stroke="#0b3b2c" strokeWidth="2.5" />
          <circle cx="92" cy="144" r="4.5" fill="#ffffff" stroke="#0b3b2c" strokeWidth="2" />
          {/* Friendly wave motion lines */}
          <path d="M 80 135 Q 75 145 78 155" stroke="#10b981" strokeWidth="2" strokeLinecap="round" />
          <path d="M 72 138 Q 66 147 70 157" stroke="#34d399" strokeWidth="1.5" strokeLinecap="round" />
        </g>

        {/* --- Right Arm & Hand holding Hologram Tablet --- */}
        <g className="pbot-right-arm">
          {/* Shoulder joint */}
          <circle cx="268" cy="210" r="8" fill="#e2e8f0" stroke="#0b3b2c" strokeWidth="2.5" />
          {/* Arm reaching forward towards tablet */}
          <path
            d="M 268 210 Q 285 220 295 240"
            stroke="url(#pbotBodyGrad)"
            strokeWidth="16"
            strokeLinecap="round"
          />
          <path
            d="M 268 210 Q 285 220 295 240"
            stroke="#0b3b2c"
            strokeWidth="3"
            fill="none"
            strokeLinecap="round"
          />
          {/* Hand clasping tablet */}
          <circle cx="295" cy="242" r="11" fill="#ffffff" stroke="#0b3b2c" strokeWidth="2.5" />
        </g>

        {/* --- 4. FLOATING 3D HOLOGRAPHIC PARKING TABLET --- */}
        <g className="holo-tablet-group" transform="translate(230, 160)">
          {/* Hologram Emitter Beam Cone */}
          <polygon
            points="65,85 10,20 120,20"
            fill="url(#pbotHoloGrad)"
            opacity="0.35"
          />

          {/* Floating Glass Screen */}
          <rect
            x="0"
            y="-10"
            width="135"
            height="95"
            rx="12"
            fill="#062319"
            fillOpacity="0.88"
            stroke="#10b981"
            strokeWidth="2"
            filter="url(#holoGlow)"
          />

          {/* Screen Header Bar */}
          <rect x="0" y="-10" width="135" height="18" rx="8" fill="#10b981" fillOpacity="0.3" />
          <circle cx="10" cy="-1" r="3" fill="#ef4444" />
          <circle cx="18" cy="-1" r="3" fill="#eab308" />
          <circle cx="26" cy="-1" r="3" fill="#10b981" />
          <text x="75" y="2" fill="#a7f3d0" fontSize="8" fontWeight="bold" textAnchor="middle" fontFamily="sans-serif">
            MAP LIVE B2
          </text>

          {/* Parking Slot Grid Representation */}
          <g transform="translate(10, 16)">
            {/* Slot A-01: Green (Trống) */}
            <rect x="0" y="0" width="24" height="18" rx="3" fill="#10b981" fillOpacity="0.35" stroke="#34d399" strokeWidth="1" />
            <text x="12" y="12" fill="#ffffff" fontSize="8" fontWeight="bold" textAnchor="middle" fontFamily="sans-serif">A1</text>

            {/* Slot A-02: Red (Đã đỗ) */}
            <rect x="30" y="0" width="24" height="18" rx="3" fill="#ef4444" fillOpacity="0.35" stroke="#f87171" strokeWidth="1" />
            <text x="42" y="12" fill="#fca5a5" fontSize="8" fontWeight="bold" textAnchor="middle" fontFamily="sans-serif">A2</text>

            {/* Slot A-03: Green (Trống) */}
            <rect x="60" y="0" width="24" height="18" rx="3" fill="#10b981" fillOpacity="0.35" stroke="#34d399" strokeWidth="1" />
            <text x="72" y="12" fill="#ffffff" fontSize="8" fontWeight="bold" textAnchor="middle" fontFamily="sans-serif">A3</text>

            {/* Slot A-04: Green (Đang giữ chỗ) */}
            <rect x="90" y="0" width="24" height="18" rx="3" fill="#38bdf8" fillOpacity="0.35" stroke="#7dd3fc" strokeWidth="1" />
            <text x="102" y="12" fill="#e0f2fe" fontSize="8" fontWeight="bold" textAnchor="middle" fontFamily="sans-serif">A4</text>

            {/* Row 2 */}
            <rect x="0" y="24" width="24" height="18" rx="3" fill="#ef4444" fillOpacity="0.35" stroke="#f87171" strokeWidth="1" />
            <text x="12" y="36" fill="#fca5a5" fontSize="8" fontWeight="bold" textAnchor="middle" fontFamily="sans-serif">B1</text>

            <rect x="30" y="24" width="24" height="18" rx="3" fill="#10b981" fillOpacity="0.35" stroke="#34d399" strokeWidth="1" />
            <text x="42" y="36" fill="#ffffff" fontSize="8" fontWeight="bold" textAnchor="middle" fontFamily="sans-serif">B2</text>

            <rect x="60" y="24" width="24" height="18" rx="3" fill="#10b981" fillOpacity="0.35" stroke="#34d399" strokeWidth="1" />
            <text x="72" y="36" fill="#ffffff" fontSize="8" fontWeight="bold" textAnchor="middle" fontFamily="sans-serif">B3</text>

            <rect x="90" y="24" width="24" height="18" rx="3" fill="#10b981" fillOpacity="0.35" stroke="#34d399" strokeWidth="1" />
            <text x="102" y="36" fill="#ffffff" fontSize="8" fontWeight="bold" textAnchor="middle" fontFamily="sans-serif">B4</text>
          </g>

          {/* Scanner Line moving across screen */}
          <line
            className="holo-scan-line"
            x1="5"
            y1="10"
            x2="130"
            y2="10"
            stroke="#34d399"
            strokeWidth="2.5"
            strokeLinecap="round"
            opacity="0.9"
          />

          {/* Status Live Tag bottom */}
          <rect x="15" y="68" width="105" height="14" rx="4" fill="#10b981" fillOpacity="0.2" />
          <circle cx="24" cy="75" r="2.5" fill="#34d399" />
          <text x="66" y="78" fill="#34d399" fontSize="8" fontWeight="bold" textAnchor="middle" fontFamily="sans-serif">
            HỆ THỐNG TRỰC TUYẾN
          </text>
        </g>

      </g>
    </svg>
  );
};

export default PBotHologram;
