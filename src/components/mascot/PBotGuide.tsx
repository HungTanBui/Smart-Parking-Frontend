import React, { useRef, useEffect } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { PBotGradients } from './PBotParts';

interface PBotGuideProps {
  isA05Occupied?: boolean;
  className?: string;
}

export const PBotGuide: React.FC<PBotGuideProps> = ({
  isA05Occupied = false,
  className = '',
}) => {
  const containerRef = useRef<SVGSVGElement>(null);

  useGSAP(() => {
    // 1. Idle breathing / bobbing
    gsap.to('.pbot-guide-body-group', {
      y: -6,
      duration: 1.8,
      yoyo: true,
      repeat: -1,
      ease: 'sine.inOut',
    });

    // 2. Pointing pointer arm subtle pulsing gesture
    gsap.to('.pbot-pointing-arm', {
      rotation: 8,
      transformOrigin: '75px 145px',
      duration: 0.9,
      yoyo: true,
      repeat: -1,
      ease: 'sine.inOut',
    });

    // 3. Pointer wand spark pulses
    gsap.fromTo(
      '.guide-spark',
      { scale: 0.4, opacity: 0.9, transformOrigin: '22px 145px' },
      { scale: 1.8, opacity: 0, duration: 1.1, repeat: -1, ease: 'power1.out', stagger: 0.3 }
    );
  }, { scope: containerRef });

  // Reaction when slot A-05 changes status
  useEffect(() => {
    if (!containerRef.current) return;

    if (!isA05Occupied) {
      // Slot became FREE ✨ -> Happy bounce & celebratory reaction!
      gsap.fromTo(
        '.pbot-guide-body-group',
        { y: 0 },
        { y: -16, duration: 0.35, yoyo: true, repeat: 2, ease: 'back.out(2)' }
      );
      gsap.fromTo(
        '.celebrate-stars',
        { scale: 0, opacity: 0, transformOrigin: 'center center' },
        { scale: 1.3, opacity: 1, duration: 0.4, yoyo: true, repeat: 1, ease: 'back.out(1.8)' }
      );
    } else {
      // Slot became OCCUPIED -> Alert nod
      gsap.fromTo(
        '.pbot-guide-head',
        { rotation: 0 },
        { rotation: -6, duration: 0.25, yoyo: true, repeat: 1, transformOrigin: '120px 105px' }
      );
    }
  }, [isA05Occupied]);

  return (
    <svg
      ref={containerRef}
      viewBox="0 0 240 220"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`select-none overflow-visible ${className}`}
    >
      <PBotGradients />

      {/* Ambient shadow underneath */}
      <ellipse cx="120" cy="205" rx="55" ry="8" fill="#062319" fillOpacity="0.22" />

      {/* Celebratory stars when slot is Free */}
      <g className="celebrate-stars" opacity={isA05Occupied ? 0 : 1}>
        <polygon points="40,40 43,48 51,51 43,54 40,62 37,54 29,51 37,48" fill="#34d399" />
        <polygon points="195,60 197,65 203,67 197,69 195,75 193,69 187,67 193,65" fill="#facc15" />
      </g>

      <g className="pbot-guide-body-group">

        {/* --- Antenna --- */}
        <line x1="120" y1="35" x2="120" y2="52" stroke="#0b3b2c" strokeWidth="3" strokeLinecap="round" />
        <circle cx="120" cy="33" r="5" fill="url(#pbotNeonGrad)" stroke="#0b3b2c" strokeWidth="2" />

        {/* --- Feet --- */}
        <ellipse cx="102" cy="190" rx="13" ry="6" fill="url(#pbotGreenGrad)" stroke="#0b3b2c" strokeWidth="2" />
        <ellipse cx="138" cy="190" rx="13" ry="6" fill="url(#pbotGreenGrad)" stroke="#0b3b2c" strokeWidth="2" />

        {/* --- Body --- */}
        <ellipse cx="120" cy="148" rx="42" ry="46" fill="url(#pbotBodyGrad)" stroke="#0b3b2c" strokeWidth="2.5" />

        {/* Green Apron / Harness */}
        <path
          d="M 85 145 Q 120 162 155 145 L 156 178 Q 120 198 84 178 Z"
          fill="url(#pbotGreenGrad)"
          stroke="#0b3b2c"
          strokeWidth="2"
        />

        {/* P Badge on chest */}
        <circle cx="120" cy="166" r="10" fill="#ffffff" stroke="#0b3b2c" strokeWidth="2" />
        <text x="120" y="171" fill="#10b981" fontSize="11" fontWeight="bold" textAnchor="middle" fontFamily="'Rubik', sans-serif">
          P
        </text>

        {/* --- Pointing Left Arm (Pointing towards B2 simulator) --- */}
        <g className="pbot-pointing-arm">
          <circle className="guide-spark" cx="22" cy="145" r="10" stroke="#34d399" strokeWidth="2" fill="none" />
          <path
            d="M 80 145 L 25 145"
            stroke="url(#pbotBodyGrad)"
            strokeWidth="12"
            strokeLinecap="round"
          />
          <path
            d="M 80 145 L 25 145"
            stroke="#0b3b2c"
            strokeWidth="2.5"
            fill="none"
            strokeLinecap="round"
          />
          {/* Hand pointing finger */}
          <circle cx="25" cy="145" r="8" fill="#ffffff" stroke="#0b3b2c" strokeWidth="2" />
          {/* Laser Pointer beam to slot */}
          <line x1="20" y1="145" x2="2" y2="145" stroke="#10b981" strokeWidth="3" strokeLinecap="round" />
        </g>

        {/* --- Right Arm resting casually on hip --- */}
        <path
          d="M 158 145 Q 170 155 162 168"
          stroke="url(#pbotBodyGrad)"
          strokeWidth="11"
          strokeLinecap="round"
        />
        <path
          d="M 158 145 Q 170 155 162 168"
          stroke="#0b3b2c"
          strokeWidth="2.5"
          fill="none"
          strokeLinecap="round"
        />

        {/* --- Head Group --- */}
        <g className="pbot-guide-head">
          <ellipse cx="120" cy="95" rx="38" ry="34" fill="url(#pbotBodyGrad)" stroke="#0b3b2c" strokeWidth="2.5" />

          {/* Visor Screen */}
          <rect x="90" y="78" width="60" height="30" rx="15" fill="url(#pbotVisorGrad)" stroke="#0b3b2c" strokeWidth="2" />

          {/* Eyes: Happy curved eyes if free, round if occupied */}
          {!isA05Occupied ? (
            // Happy crescent eyes `^ ^`
            <g stroke="#38bdf8" strokeWidth="3" strokeLinecap="round" fill="none">
              <path d="M 102 96 Q 107 90 112 96" />
              <path d="M 128 96 Q 133 90 138 96" />
            </g>
          ) : (
            // Attentive round eyes `O O`
            <g fill="#38bdf8">
              <ellipse cx="107" cy="94" rx="5" ry="6" />
              <ellipse cx="133" cy="94" rx="5" ry="6" />
              <circle cx="105" cy="92" r="1.5" fill="#ffffff" />
              <circle cx="131" cy="92" r="1.5" fill="#ffffff" />
            </g>
          )}

          {/* Green Cap with P */}
          <path
            d="M 86 82 C 86 52 154 52 154 82 Z"
            fill="url(#pbotGreenGrad)"
            stroke="#0b3b2c"
            strokeWidth="2.5"
          />
          <path
            d="M 80 82 Q 120 90 160 82 Q 120 76 80 82 Z"
            fill="#059669"
            stroke="#0b3b2c"
            strokeWidth="2"
          />
          <circle cx="120" cy="67" r="9" fill="#ffffff" stroke="#0b3b2c" strokeWidth="1.5" />
          <text x="120" y="71" fill="#10b981" fontSize="9" fontWeight="bold" textAnchor="middle" fontFamily="'Rubik', sans-serif">
            P
          </text>
        </g>

      </g>
    </svg>
  );
};

export default PBotGuide;
