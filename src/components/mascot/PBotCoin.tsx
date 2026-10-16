import React, { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { PBotGradients } from './PBotParts';

interface PBotCoinProps {
  className?: string;
}

export const PBotCoin: React.FC<PBotCoinProps> = ({ className = '' }) => {
  const containerRef = useRef<SVGSVGElement>(null);

  useGSAP(() => {
    // 1. P-Bot subtle body idle float
    gsap.to('.pbot-coin-body', {
      y: -5,
      duration: 1.8,
      yoyo: true,
      repeat: -1,
      ease: 'sine.inOut',
    });

    // 2. Coin Toss Animation (shoots up, flips 3D, falls down to hand)
    const coinTl = gsap.timeline({ repeat: -1, repeatDelay: 1.2 });
    
    // Toss up
    coinTl
      .to('.tossed-coin', {
        y: -65,
        duration: 0.65,
        ease: 'power2.out',
      })
      // Spin while airborne (simulating 3D flip via scaleX)
      .to('.coin-disc', {
        scaleX: -1,
        transformOrigin: 'center center',
        duration: 0.22,
        yoyo: true,
        repeat: 3,
        ease: 'none',
      }, '<')
      // Fall back down to hand
      .to('.tossed-coin', {
        y: 0,
        duration: 0.55,
        ease: 'power2.in',
      })
      // Impact spark when landing in hand
      .fromTo('.coin-sparkle', {
        scale: 0,
        opacity: 0,
        transformOrigin: '150px 185px',
      }, {
        scale: 1.5,
        opacity: 1,
        duration: 0.35,
        yoyo: true,
        repeat: 1,
        ease: 'back.out(2)',
      });

    // 3. Head & eyes tilt up to watch the coin rising
    const headTl = gsap.timeline({ repeat: -1, repeatDelay: 1.2 });
    headTl
      .to('.pbot-coin-head', {
        rotation: -8,
        y: -4,
        transformOrigin: '100px 105px',
        duration: 0.65,
        ease: 'power2.out',
      })
      .to('.pbot-coin-head', {
        rotation: 0,
        y: 0,
        transformOrigin: '100px 105px',
        duration: 0.55,
        ease: 'power2.in',
      });

    // 4. Toss hand flick motion
    const handTl = gsap.timeline({ repeat: -1, repeatDelay: 1.2 });
    handTl
      .to('.pbot-toss-hand', {
        y: -10,
        rotation: -12,
        transformOrigin: '150px 190px',
        duration: 0.2,
        ease: 'power2.out',
      })
      .to('.pbot-toss-hand', {
        y: 0,
        rotation: 0,
        duration: 0.3,
        ease: 'back.out(1.5)',
      })
      // slight dip when catching
      .to('.pbot-toss-hand', {
        y: 6,
        duration: 0.15,
        delay: 0.7,
        yoyo: true,
        repeat: 1,
        ease: 'sine.inOut',
      });
  }, { scope: containerRef });

  return (
    <svg
      ref={containerRef}
      viewBox="0 0 220 250"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`select-none overflow-visible ${className}`}
    >
      <PBotGradients />

      {/* Gold gradient for Coin */}
      <defs>
        <linearGradient id="pbotGoldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="50%" stopColor="#eab308" />
          <stop offset="100%" stopColor="#ca8a04" />
        </linearGradient>
      </defs>

      {/* Ground Shadow */}
      <ellipse cx="100" cy="235" rx="50" ry="8" fill="#062319" fillOpacity="0.2" />

      {/* Sparkles on catch */}
      <g className="coin-sparkle">
        <polygon points="150,165 152,171 158,173 152,175 150,181 148,175 142,173 148,171" fill="#facc15" />
        <polygon points="170,175 171,179 175,180 171,181 170,185 169,181 165,180 169,179" fill="#34d399" />
      </g>

      <g className="pbot-coin-body">

        {/* --- Antenna --- */}
        <line x1="95" y1="45" x2="95" y2="62" stroke="#0b3b2c" strokeWidth="3" strokeLinecap="round" />
        <circle cx="95" cy="43" r="5" fill="url(#pbotNeonGrad)" stroke="#0b3b2c" strokeWidth="2" />

        {/* --- Feet --- */}
        <ellipse cx="80" cy="220" rx="12" ry="6" fill="url(#pbotGreenGrad)" stroke="#0b3b2c" strokeWidth="2" />
        <ellipse cx="115" cy="220" rx="12" ry="6" fill="url(#pbotGreenGrad)" stroke="#0b3b2c" strokeWidth="2" />

        {/* --- Body --- */}
        <ellipse cx="98" cy="175" rx="42" ry="46" fill="url(#pbotBodyGrad)" stroke="#0b3b2c" strokeWidth="2.5" />

        {/* Utility Vest */}
        <path
          d="M 62 170 Q 98 188 134 170 L 135 205 Q 98 225 61 205 Z"
          fill="url(#pbotGreenGrad)"
          stroke="#0b3b2c"
          strokeWidth="2"
        />

        {/* Chest Badge */}
        <circle cx="98" cy="192" r="9" fill="#ffffff" stroke="#0b3b2c" strokeWidth="2" />
        <text x="98" y="196" fill="#10b981" fontSize="10" fontWeight="bold" textAnchor="middle" fontFamily="'Rubik', sans-serif">
          P
        </text>

        {/* --- Left Arm resting on hip --- */}
        <path
          d="M 60 170 Q 48 185 55 198"
          stroke="url(#pbotBodyGrad)"
          strokeWidth="11"
          strokeLinecap="round"
        />
        <path
          d="M 60 170 Q 48 185 55 198"
          stroke="#0b3b2c"
          strokeWidth="2.5"
          fill="none"
          strokeLinecap="round"
        />

        {/* --- Head Group --- */}
        <g className="pbot-coin-head">
          <ellipse cx="98" cy="115" rx="38" ry="34" fill="url(#pbotBodyGrad)" stroke="#0b3b2c" strokeWidth="2.5" />

          {/* Visor */}
          <rect x="68" y="98" width="60" height="30" rx="15" fill="url(#pbotVisorGrad)" stroke="#0b3b2c" strokeWidth="2" />

          {/* Eyes looking up towards coin */}
          <g fill="#38bdf8">
            <ellipse cx="85" cy="110" rx="5" ry="6" />
            <ellipse cx="111" cy="110" rx="5" ry="6" />
            {/* Pupil glance towards top-right */}
            <circle cx="86" cy="108" r="1.5" fill="#ffffff" />
            <circle cx="112" cy="108" r="1.5" fill="#ffffff" />
          </g>

          {/* Green Cap */}
          <path
            d="M 64 102 C 64 72 132 72 132 102 Z"
            fill="url(#pbotGreenGrad)"
            stroke="#0b3b2c"
            strokeWidth="2.5"
          />
          <path
            d="M 58 102 Q 98 110 138 102 Q 98 96 58 102 Z"
            fill="#059669"
            stroke="#0b3b2c"
            strokeWidth="2"
          />
          <circle cx="98" cy="87" r="9" fill="#ffffff" stroke="#0b3b2c" strokeWidth="1.5" />
          <text x="98" y="91" fill="#10b981" fontSize="9" fontWeight="bold" textAnchor="middle" fontFamily="'Rubik', sans-serif">
            P
          </text>
        </g>

        {/* --- Right Arm & Toss Hand --- */}
        <g className="pbot-toss-hand">
          <path
            d="M 136 172 Q 148 178 152 188"
            stroke="url(#pbotBodyGrad)"
            strokeWidth="11"
            strokeLinecap="round"
          />
          <path
            d="M 136 172 Q 148 178 152 188"
            stroke="#0b3b2c"
            strokeWidth="2.5"
            fill="none"
            strokeLinecap="round"
          />
          {/* Open palm */}
          <circle cx="152" cy="190" r="9" fill="#ffffff" stroke="#0b3b2c" strokeWidth="2" />
        </g>

        {/* --- Tossed Coin (Animated) --- */}
        <g className="tossed-coin" transform="translate(152, 178)">
          <g className="coin-disc">
            <circle cx="0" cy="0" r="15" fill="url(#pbotGoldGrad)" stroke="#ca8a04" strokeWidth="2" />
            <circle cx="0" cy="0" r="11" fill="#fef08a" opacity="0.6" />
            <text
              x="0"
              y="4"
              fill="#854d0e"
              fontSize="10"
              fontWeight="900"
              textAnchor="middle"
              fontFamily="'Rubik', sans-serif"
            >
              0đ
            </text>
          </g>
        </g>

      </g>
    </svg>
  );
};

export default PBotCoin;
