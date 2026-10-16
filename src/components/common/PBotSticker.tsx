import React from 'react';

export type PBotPose = 'waving' | 'confused' | 'pointing' | 'showing_app' | 'holding_sign';

interface PBotStickerProps {
  pose?: PBotPose;
  size?: number; // Chiều rộng sticker (px)
  tilt?: number; // Góc nghiêng của sticker (độ)
  className?: string;
}

const POSE_IMAGES: Record<PBotPose, string> = {
  waving: '/mascot/pbot_waving.png',
  confused: '/mascot/pbot_confused.png',
  pointing: '/mascot/pbot_pointing.png',
  showing_app: '/mascot/pbot_showing_app.png',
  holding_sign: '/mascot/pbot_holding_sign.png',
};

export const PBotSticker: React.FC<PBotStickerProps> = ({
  pose = 'waving',
  size = 72,
  tilt = 0,
  className = '',
}) => {
  return (
    <div
      style={{
        transform: tilt ? `rotate(${tilt}deg)` : undefined,
      }}
      className={`inline-block select-none pointer-events-none ${className}`}
    >
      <img
        src={POSE_IMAGES[pose]}
        alt={`P-Bot Sticker ${pose}`}
        style={{ width: `${size}px` }}
        className="object-contain"
        draggable={false}
      />
    </div>
  );
};

export default PBotSticker;
