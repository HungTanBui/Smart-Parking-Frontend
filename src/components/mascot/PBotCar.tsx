import React, { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { PBotGradients } from './PBotParts';

interface PBotCarProps {
  className?: string;
  speed?: 'normal' | 'fast';
}

export const PBotCar: React.FC<PBotCarProps> = ({
  className = '',
  speed = 'normal',
}) => {
  const containerRef = useRef<SVGSVGElement>(null);

  useGSAP(() => {
    // 1. Spinning Wheels (Front & Rear)
    const wheelDuration = speed === 'fast' ? 0.45 : 0.7;
    gsap.to('.car-wheel-rim', {
      rotation: 360,
      transformOrigin: 'center center',
      repeat: -1,
      ease: 'none',
      duration: wheelDuration,
    });

    // 2. Car Chassis Suspension Bounce
    gsap.to('.car-suspension', {
      y: speed === 'fast' ? -4 : -2.5,
      duration: 0.3,
      yoyo: true,
      repeat: -1,
      ease: 'sine.inOut',
    });

    // 3. P-Bot Waving Arm
    gsap.to('.pbot-waving-arm', {
      rotation: 14,
      transformOrigin: '250px 145px',
      duration: 0.55,
      yoyo: true,
      repeat: -1,
      ease: 'power1.inOut',
    });

    // 4. P-Bot Head / Cap nod
    gsap.to('.pbot-head-group', {
      rotation: -3,
      transformOrigin: '280px 140px',
      duration: 0.6,
      yoyo: true,
      repeat: -1,
      ease: 'sine.inOut',
    });

    // 5. Wind Streaks Speeding by (Tia gió lướt qua)
    const windTl = gsap.timeline({ repeat: -1 });
    windTl.fromTo(
      '.wind-line-1',
      { x: 320, opacity: 0 },
      { x: -350, opacity: 0.85, duration: 1.1, ease: 'power1.inOut' }
    );

    gsap.fromTo(
      '.wind-line-2',
      { x: 380, opacity: 0 },
      { x: -320, opacity: 0.9, duration: 0.95, ease: 'power1.inOut', repeat: -1, delay: 0.35 }
    );

    gsap.fromTo(
      '.wind-line-3',
      { x: 280, opacity: 0 },
      { x: -360, opacity: 0.75, duration: 1.25, ease: 'power1.inOut', repeat: -1, delay: 0.7 }
    );

    gsap.fromTo(
      '.wind-line-4',
      { x: 340, opacity: 0 },
      { x: -300, opacity: 0.8, duration: 1.05, ease: 'power1.inOut', repeat: -1, delay: 0.2 }
    );

    // 6. Road dashes moving backward
    gsap.to('.road-dash', {
      x: -120,
      repeat: -1,
      ease: 'none',
      duration: 0.65,
    });

    // 7. Radar waves emitting from front sensor
    gsap.fromTo(
      '.radar-wave',
      { scale: 0.5, opacity: 0.9, transformOrigin: '80px 240px' },
      {
        scale: 2.2,
        opacity: 0,
        stagger: 0.5,
        duration: 1.5,
        repeat: -1,
        ease: 'power1.out',
      }
    );
  }, { scope: containerRef });

  return (
    <svg
      ref={containerRef}
      viewBox="0 0 540 360"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`w-full h-auto select-none overflow-visible ${className}`}
    >
      <PBotGradients />

      {/* Background Glow Aura */}
      <circle cx="280" cy="200" r="140" fill="#10b981" fillOpacity="0.12" filter="blur(30px)" />

      {/* ============================================================== */}
      {/* 1. WIND STREAKS (Tia gió lướt qua)                            */}
      {/* ============================================================== */}
      <g className="wind-streaks" stroke="#6ee7b7" strokeLinecap="round">
        {/* Upper Wind Line */}
        <line
          className="wind-line-1"
          x1="380"
          y1="70"
          x2="480"
          y2="70"
          strokeWidth="3.5"
          strokeOpacity="0.8"
        />
        {/* Mid-top Wind Line */}
        <line
          className="wind-line-2"
          x1="420"
          y1="110"
          x2="520"
          y2="110"
          strokeWidth="4"
          strokeOpacity="0.85"
        />
        {/* Mid-lower Wind Line */}
        <line
          className="wind-line-3"
          x1="360"
          y1="165"
          x2="490"
          y2="165"
          strokeWidth="3"
          strokeOpacity="0.7"
        />
        {/* Lower Speed Streak */}
        <line
          className="wind-line-4"
          x1="440"
          y1="225"
          x2="530"
          y2="225"
          strokeWidth="3.5"
          strokeOpacity="0.75"
        />
      </g>

      {/* ============================================================== */}
      {/* 2. ROAD SURFACE & MOVING DASHES                               */}
      {/* ============================================================== */}
      <g className="road-group">
        {/* Ground shadow under car */}
        <ellipse cx="270" cy="305" rx="195" ry="16" fill="#041a12" fillOpacity="0.45" />

        {/* Road line base */}
        <path
          d="M 20 310 L 520 310"
          stroke="#062e20"
          strokeWidth="4"
          strokeLinecap="round"
        />

        {/* Speed Dashes (Animated backward) */}
        <g className="road-dash" stroke="#34d399" strokeWidth="3" strokeLinecap="round">
          <line x1="80" y1="318" x2="130" y2="318" />
          <line x1="200" y1="318" x2="250" y2="318" />
          <line x1="320" y1="318" x2="370" y2="318" />
          <line x1="440" y1="318" x2="490" y2="318" />
          <line x1="560" y1="318" x2="610" y2="318" />
        </g>
      </g>

      {/* ============================================================== */}
      {/* 3. RADAR SENSOR WAVES (Phía trước mũi xe)                     */}
      {/* ============================================================== */}
      <g className="radar-group">
        <path
          className="radar-wave"
          d="M 75 220 A 30 30 0 0 0 75 260"
          stroke="#34d399"
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
        />
        <path
          className="radar-wave"
          d="M 60 210 A 45 45 0 0 0 60 270"
          stroke="#10b981"
          strokeWidth="2.5"
          fill="none"
          strokeLinecap="round"
        />
        <path
          className="radar-wave"
          d="M 45 200 A 60 60 0 0 0 45 280"
          stroke="#059669"
          strokeWidth="2"
          fill="none"
          strokeLinecap="round"
        />
      </g>

      {/* ============================================================== */}
      {/* 4. CAR CHASSIS & SUSPENSION (Nhún nẩy theo chuyển động)       */}
      {/* ============================================================== */}
      <g className="car-suspension">
        
        {/* Car Back Silhouette & Spoiler */}
        <path
          d="M 405 190 Q 440 205 450 240 Q 455 265 425 275 L 125 275 Q 95 260 95 240 Q 95 210 135 195 Z"
          fill="#0f2b20"
        />

        {/* --- P-BOT DRIVER (Nằm trong buồng lái) --- */}
        <g className="pbot-driver">
          
          {/* P-Bot Body (Inside cabin) */}
          <path
            d="M 240 185 Q 240 155 270 150 Q 300 155 300 185 Z"
            fill="url(#pbotBodyGrad)"
            stroke="#0b3b2c"
            strokeWidth="3"
          />

          {/* Green Chest Strap */}
          <path
            d="M 245 175 Q 270 170 295 175"
            stroke="#10b981"
            strokeWidth="8"
            strokeLinecap="round"
          />

          {/* P-Badge on chest */}
          <circle cx="270" cy="172" r="9" fill="#10b981" stroke="#ffffff" strokeWidth="2" />
          <text
            x="270"
            y="176"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="10"
            fontWeight="900"
            fontFamily="Rubik, sans-serif"
          >
            P
          </text>

          {/* P-Bot Head & Cap Group (Nodding animation) */}
          <g className="pbot-head-group">
            {/* Egg head base */}
            <ellipse
              cx="272"
              cy="125"
              rx="38"
              ry="42"
              fill="url(#pbotBodyGrad)"
              stroke="#0b3b2c"
              strokeWidth="3.5"
            />

            {/* Dark Digital Visor Screen */}
            <rect
              x="245"
              y="110"
              width="54"
              height="28"
              rx="12"
              fill="url(#pbotVisorGrad)"
              stroke="#0b3b2c"
              strokeWidth="2.5"
            />

            {/* Smiling Cyan Digital Eyes */}
            <path
              d="M 254 124 Q 260 117 266 124"
              stroke="#38bdf8"
              strokeWidth="3.5"
              strokeLinecap="round"
              fill="none"
            />
            <path
              d="M 278 124 Q 284 117 290 124"
              stroke="#38bdf8"
              strokeWidth="3.5"
              strokeLinecap="round"
              fill="none"
            />

            {/* Cute Digital Smile */}
            <path
              d="M 268 132 Q 272 135 276 132"
              stroke="#38bdf8"
              strokeWidth="2.5"
              strokeLinecap="round"
              fill="none"
            />

            {/* Green Baseball Cap */}
            <path
              d="M 244 100 Q 272 75 300 100 Z"
              fill="url(#pbotGreenGrad)"
              stroke="#0b3b2c"
              strokeWidth="3"
            />
            {/* Cap Visor / Bill */}
            <path
              d="M 242 101 Q 225 106 230 112 Q 260 108 285 102"
              fill="#059669"
              stroke="#0b3b2c"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            {/* White Letter 'P' on Cap */}
            <text
              x="272"
              y="94"
              textAnchor="middle"
              fill="#ffffff"
              fontSize="12"
              fontWeight="900"
              fontFamily="Rubik, sans-serif"
            >
              P
            </text>
          </g>

          {/* Waving Arm (Vẫy tay ngoài cửa sổ) */}
          <g className="pbot-waving-arm">
            <path
              d="M 245 152 Q 220 140 210 120"
              stroke="url(#pbotBodyGrad)"
              strokeWidth="12"
              strokeLinecap="round"
            />
            <path
              d="M 245 152 Q 220 140 210 120"
              stroke="#0b3b2c"
              strokeWidth="3"
              fill="none"
              strokeLinecap="round"
            />
            {/* Green Glove Tip */}
            <circle cx="208" cy="116" r="9" fill="#10b981" stroke="#0b3b2c" strokeWidth="2.5" />
          </g>

          {/* Steering Hand resting on wheel */}
          <path
            d="M 195 180 Q 185 190 190 200"
            stroke="#10b981"
            strokeWidth="7"
            strokeLinecap="round"
          />
        </g>

        {/* --- CAR CABIN GLASS & ROOF --- */}
        {/* Windshield & Cabin Glass */}
        <path
          d="M 160 190 Q 210 135 320 135 Q 395 135 415 190 Z"
          fill="#6ee7b7"
          fillOpacity="0.25"
          stroke="#0b3b2c"
          strokeWidth="3.5"
        />

        {/* Glass reflection streak */}
        <path
          d="M 190 185 L 230 145 L 245 145 L 205 185 Z"
          fill="#ffffff"
          fillOpacity="0.45"
        />

        {/* Emerald Roof Curve */}
        <path
          d="M 215 136 Q 320 132 390 145 Q 405 148 400 155 Q 320 144 210 146 Z"
          fill="url(#pbotGreenGrad)"
          stroke="#0b3b2c"
          strokeWidth="2"
        />

        {/* --- MAIN CAR BODY (White & Emerald) --- */}
        {/* Main Body Shell */}
        <path
          d="M 105 245 
             Q 105 220 145 205 
             Q 195 190 290 190 
             Q 400 190 435 210 
             Q 455 220 455 248 
             Q 455 272 430 274 
             L 130 274 
             Q 105 270 105 245 Z"
          fill="url(#pbotBodyGrad)"
          stroke="#0b3b2c"
          strokeWidth="4"
        />

        {/* Emerald Sport Side Stripe */}
        <path
          d="M 125 242 Q 220 236 440 242 L 435 258 Q 220 252 130 258 Z"
          fill="url(#pbotGreenGrad)"
        />

        {/* Car Door Seam Line */}
        <path
          d="M 220 195 L 220 270"
          stroke="#cbd5e1"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <rect x="230" y="222" width="16" height="5" rx="2.5" fill="#0b3b2c" />

        {/* Modern Headlight (Cyan LED glow) */}
        <path
          d="M 106 230 Q 120 226 135 230 Q 125 244 110 244 Z"
          fill="#38bdf8"
          stroke="#0b3b2c"
          strokeWidth="2.5"
        />
        <circle cx="120" cy="235" r="4" fill="#ffffff" />

        {/* Headlight Beam Cone */}
        <polygon
          points="105,232 20,205 20,270 105,242"
          fill="url(#pbotHoloGrad)"
          opacity="0.65"
        />

        {/* Tail light (Ruby Red) */}
        <path
          d="M 450 232 Q 454 240 450 248 L 442 245 Q 444 238 442 234 Z"
          fill="#ef4444"
          stroke="#0b3b2c"
          strokeWidth="2"
        />

        {/* Front SPACEIN Sensor Dot */}
        <circle cx="108" cy="256" r="4" fill="#10b981" stroke="#0b3b2c" strokeWidth="2" />

        {/* Wheel Well Arches (Hốc bánh xe) */}
        <path
          d="M 140 275 A 36 36 0 0 1 212 275 Z"
          fill="#062319"
          stroke="#0b3b2c"
          strokeWidth="3.5"
        />
        <path
          d="M 345 275 A 36 36 0 0 1 417 275 Z"
          fill="#062319"
          stroke="#0b3b2c"
          strokeWidth="3.5"
        />

      </g>

      {/* ============================================================== */}
      {/* 5. WHEELS WITH ROTATING RIMS (GSAP quay 360 độ liên tục)        */}
      {/* ============================================================== */}
      {/* --- FRONT WHEEL (Tâm: 176, 275) --- */}
      <g className="front-wheel-group">
        {/* Tire rubber outer ring */}
        <circle cx="176" cy="275" r="32" fill="#0f172a" stroke="#0b3b2c" strokeWidth="4" />
        <circle cx="176" cy="275" r="24" fill="#1e293b" />

        {/* Rotating Rim Spokes (Quay quanh tâm 176, 275) */}
        <g className="car-wheel-rim" style={{ transformOrigin: '176px 275px' }}>
          {/* Wheel Disc */}
          <circle cx="176" cy="275" r="18" fill="url(#pbotGreenGrad)" stroke="#34d399" strokeWidth="2" />
          
          {/* 4 Turbine Spokes */}
          <line x1="176" y1="258" x2="176" y2="292" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
          <line x1="159" y1="275" x2="193" y2="275" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
          <line x1="164" y1="263" x2="188" y2="287" stroke="#34d399" strokeWidth="2.5" />
          <line x1="164" y1="287" x2="188" y2="263" stroke="#34d399" strokeWidth="2.5" />

          {/* Center Hub */}
          <circle cx="176" cy="275" r="6" fill="#ffffff" stroke="#0b3b2c" strokeWidth="2" />
        </g>
      </g>

      {/* --- REAR WHEEL (Tâm: 381, 275) --- */}
      <g className="rear-wheel-group">
        {/* Tire rubber outer ring */}
        <circle cx="381" cy="275" r="32" fill="#0f172a" stroke="#0b3b2c" strokeWidth="4" />
        <circle cx="381" cy="275" r="24" fill="#1e293b" />

        {/* Rotating Rim Spokes (Quay quanh tâm 381, 275) */}
        <g className="car-wheel-rim" style={{ transformOrigin: '381px 275px' }}>
          {/* Wheel Disc */}
          <circle cx="381" cy="275" r="18" fill="url(#pbotGreenGrad)" stroke="#34d399" strokeWidth="2" />
          
          {/* 4 Turbine Spokes */}
          <line x1="381" y1="258" x2="381" y2="292" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
          <line x1="364" y1="275" x2="398" y2="275" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
          <line x1="369" y1="263" x2="393" y2="287" stroke="#34d399" strokeWidth="2.5" />
          <line x1="369" y1="287" x2="393" y2="263" stroke="#34d399" strokeWidth="2.5" />

          {/* Center Hub */}
          <circle cx="381" cy="275" r="6" fill="#ffffff" stroke="#0b3b2c" strokeWidth="2" />
        </g>
      </g>
    </svg>
  );
};

export default PBotCar;
