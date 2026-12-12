import React from 'react';
import type { RoomBlockType } from '../types/floor';

interface CarSvgProps {
  x: number;
  y: number;
  width: number;
  height: number;
  type: RoomBlockType;
  rotation: 0 | 90 | 180 | 270;
  strokeColor: string;
}

/**
 * Renders a top-down architectural vehicle silhouette (Hatchback, Sedan, or SUV)
 * scaled inside its realistic footprint rectangle and oriented by block rotation.
 */
export const CarSvg: React.FC<CarSvgProps> = ({
  x,
  y,
  width,
  height,
  type,
  rotation,
  strokeColor,
}) => {
  const cx = x + width / 2;
  const cy = y + height / 2;
  const isOddRot = rotation === 90 || rotation === 270;
  const localW = isOddRot ? height : width;
  const localH = isOddRot ? width : height;

  const padX = Math.max(2, localW * 0.08);
  const padY = Math.max(2, localH * 0.04);
  const bw = Math.max(8, localW - padX * 2);
  const bh = Math.max(12, localH - padY * 2);
  const lx = -bw / 2;
  const ly = -bh / 2;

  const isSuv = type === 'car_suv';
  const isSedan = type === 'car_sedan';
  const bodyRx = isSuv ? Math.min(bw * 0.2, 6) : Math.min(bw * 0.28, 8);

  // Windshield & cabin proportions differ cleanly by vehicle segment
  const frontGlassTop = ly + bh * (isSuv ? 0.25 : 0.27);
  const frontGlassBot = ly + bh * (isSuv ? 0.42 : 0.43);
  const rearGlassTop = ly + bh * (isSuv ? 0.78 : isSedan ? 0.69 : 0.77);
  const rearGlassBot = ly + bh * (isSuv ? 0.91 : isSedan ? 0.82 : 0.9);
  const cabinMargin = bw * 0.14;

  return (
    <g transform={`translate(${cx}, ${cy}) rotate(${rotation})`} pointerEvents="none">
      {/* Main body outline */}
      <rect
        x={lx}
        y={ly}
        width={bw}
        height={bh}
        rx={bodyRx}
        fill={strokeColor}
        fillOpacity={0.14}
        stroke={strokeColor}
        strokeWidth={1.5}
      />

      {/* Side mirrors */}
      <rect x={lx - 2.5} y={ly + bh * 0.26} width={2.5} height={bh * 0.06} rx={1} fill={strokeColor} />
      <rect x={lx + bw} y={ly + bh * 0.26} width={2.5} height={bh * 0.06} rx={1} fill={strokeColor} />

      {/* Front windshield */}
      <path
        d={`M ${lx + cabinMargin} ${frontGlassTop} L ${lx + bw - cabinMargin} ${frontGlassTop} L ${
          lx + bw - cabinMargin * 1.15
        } ${frontGlassBot} L ${lx + cabinMargin * 1.15} ${frontGlassBot} Z`}
        fill={strokeColor}
        fillOpacity={0.35}
        stroke={strokeColor}
        strokeWidth={1}
      />

      {/* Rear glass */}
      <path
        d={`M ${lx + cabinMargin * 1.15} ${rearGlassTop} L ${lx + bw - cabinMargin * 1.15} ${rearGlassTop} L ${
          lx + bw - cabinMargin
        } ${rearGlassBot} L ${lx + cabinMargin} ${rearGlassBot} Z`}
        fill={strokeColor}
        fillOpacity={0.3}
        stroke={strokeColor}
        strokeWidth={1}
      />

      {/* Roof rack lines for SUV */}
      {isSuv && (
        <>
          <line
            x1={lx + cabinMargin * 1.3}
            y1={frontGlassBot + 2}
            x2={lx + cabinMargin * 1.3}
            y2={rearGlassTop - 2}
            stroke={strokeColor}
            strokeOpacity={0.55}
            strokeWidth={1.1}
          />
          <line
            x1={lx + bw - cabinMargin * 1.3}
            y1={frontGlassBot + 2}
            x2={lx + bw - cabinMargin * 1.3}
            y2={rearGlassTop - 2}
            stroke={strokeColor}
            strokeOpacity={0.55}
            strokeWidth={1.1}
          />
        </>
      )}

      {/* Front headlight indicators */}
      <line
        x1={lx + bw * 0.14}
        y1={ly + 2}
        x2={lx + bw * 0.34}
        y2={ly + 2}
        stroke={strokeColor}
        strokeWidth={2}
      />
      <line
        x1={lx + bw * 0.66}
        y1={ly + 2}
        x2={lx + bw * 0.86}
        y2={ly + 2}
        stroke={strokeColor}
        strokeWidth={2}
      />
    </g>
  );
};
