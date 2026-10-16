import React from 'react';

/**
 * Common SVG defs & reusable sub-components for P-Bot mascot
 * Exactly matching P-Bot's official visual identity (egg robot, green 'P' cap, cyan visor eyes, chest badge)
 */

export const PBotGradients: React.FC = () => (
  <defs>
    {/* Cap & Clothes Emerald Gradient */}
    <linearGradient id="pbotGreenGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stopColor="#10b981" />
      <stop offset="100%" stopColor="#059669" />
    </linearGradient>

    {/* Bright Neon Accent */}
    <linearGradient id="pbotNeonGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stopColor="#34d399" />
      <stop offset="100%" stopColor="#10b981" />
    </linearGradient>

    {/* Body White Shading */}
    <linearGradient id="pbotBodyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stopColor="#ffffff" />
      <stop offset="85%" stopColor="#f8fafc" />
      <stop offset="100%" stopColor="#e2e8f0" />
    </linearGradient>

    {/* Visor Screen Dark Glass */}
    <linearGradient id="pbotVisorGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stopColor="#1e293b" />
      <stop offset="100%" stopColor="#0f172a" />
    </linearGradient>

    {/* Holographic Cyan Glow */}
    <linearGradient id="pbotHoloGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.8" />
      <stop offset="100%" stopColor="#10b981" stopOpacity="0.2" />
    </linearGradient>

    {/* Soft Shadow */}
    <filter id="pbotSoftShadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="6" stdDeviation="8" floodColor="#062319" floodOpacity="0.15" />
    </filter>
  </defs>
);

export default PBotGradients;
