import React, { useMemo } from 'react';
import { encodeQrMatrix, buildQrSvgPath } from '@/utils/qrCode';

interface QrCodeSvgProps {
  value: string;
  className?: string;
  quietZone?: number;
  ariaLabel?: string;
}

/**
 * Renders a scannable ISO/IEC 18004 QR code SVG with high-contrast modules and a 4-module white quiet zone.
 */
export const QrCodeSvg: React.FC<QrCodeSvgProps> = ({
  value,
  className = 'w-40 h-40',
  quietZone = 4,
  ariaLabel,
}) => {
  const { viewBoxSize, pathData, version } = useMemo(() => {
    const encoded = encodeQrMatrix(value);
    return {
      viewBoxSize: encoded.size + quietZone * 2,
      pathData: buildQrSvgPath(encoded.modules, quietZone),
      version: encoded.version,
    };
  }, [value, quietZone]);

  return (
    <svg
      viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
      className={className}
      role="img"
      aria-label={ariaLabel || `Mã QR vé ${value}`}
      data-qr-version={version}
      shapeRendering="crispEdges"
    >
      <rect width={viewBoxSize} height={viewBoxSize} fill="#ffffff" />
      <path d={pathData} fill="#000000" />
    </svg>
  );
};
