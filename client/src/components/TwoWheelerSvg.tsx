import React from 'react';
import type { RoomBlockType } from '../types/floor';

interface TwoWheelerSvgProps {
  x: number;
  y: number;
  width: number;
  height: number;
  type: RoomBlockType;
  rotation: 0 | 90 | 180 | 270;
  strokeColor: string;
}

/**
 * Renders a top-down architectural 2-wheeler silhouette (Scooter or Motorbike)
 * scaled inside its parking footprint and oriented by block rotation.
 */
export const TwoWheelerSvg: React.FC<TwoWheelerSvgProps> = ({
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

  const bw = Math.max(8, localW * 0.78);
  const bh = Math.max(16, localH * 0.9);
  const halfH = bh / 2;
  const handleW = Math.max(bw, localW * 0.88);
  const handleY = -halfH + bh * (type === 'scooter' ? 0.2 : 0.24);

  if (type === 'scooter') {
    const bodyW = bw * 0.62;
    const cowlW = bw * 0.72;
    return (
      <g transform={`translate(${cx}, ${cy}) rotate(${rotation})`} pointerEvents="none">
        {/* Front & rear tires */}
        <rect
          x={-bodyW * 0.16}
          y={-halfH}
          width={bodyW * 0.32}
          height={bh * 0.22}
          rx={2}
          fill={strokeColor}
          fillOpacity={0.6}
        />
        <rect
          x={-bodyW * 0.18}
          y={halfH - bh * 0.16}
          width={bodyW * 0.36}
          height={bh * 0.16}
          rx={2}
          fill={strokeColor}
          fillOpacity={0.6}
        />

        {/* Scooter front apron + step-through deck + rounded rear cowl */}
        <path
          d={`M ${-bodyW * 0.42} ${-halfH + bh * 0.14}
              Q 0 ${-halfH + bh * 0.06} ${bodyW * 0.42} ${-halfH + bh * 0.14}
              L ${bodyW * 0.36} ${-halfH + bh * 0.48}
              L ${cowlW * 0.5} ${-halfH + bh * 0.56}
              Q ${cowlW * 0.54} ${halfH - bh * 0.08} 0 ${halfH - bh * 0.04}
              Q ${-cowlW * 0.54} ${halfH - bh * 0.08} ${-cowlW * 0.5} ${-halfH + bh * 0.56}
              L ${-bodyW * 0.36} ${-halfH + bh * 0.48} Z`}
          fill={strokeColor}
          fillOpacity={0.16}
          stroke={strokeColor}
          strokeWidth={1.4}
        />

        {/* Step-through flat floorboard */}
        <rect
          x={-bodyW * 0.3}
          y={-halfH + bh * 0.29}
          width={bodyW * 0.6}
          height={bh * 0.19}
          rx={2}
          fill={strokeColor}
          fillOpacity={0.1}
          stroke={strokeColor}
          strokeOpacity={0.55}
          strokeWidth={0.9}
        />

        {/* Cushioned scooter seat */}
        <rect
          x={-cowlW * 0.28}
          y={-halfH + bh * 0.49}
          width={cowlW * 0.56}
          height={bh * 0.39}
          rx={cowlW * 0.22}
          fill={strokeColor}
          fillOpacity={0.34}
          stroke={strokeColor}
          strokeWidth={1}
        />

        {/* Handlebar + grips + mirrors + front headlight */}
        <line
          x1={-handleW / 2}
          y1={handleY}
          x2={handleW / 2}
          y2={handleY}
          stroke={strokeColor}
          strokeWidth={2.2}
          strokeLinecap="round"
        />
        <circle cx={-handleW * 0.4} cy={handleY - 2.5} r={1.8} fill={strokeColor} />
        <circle cx={handleW * 0.4} cy={handleY - 2.5} r={1.8} fill={strokeColor} />
        <rect
          x={-bodyW * 0.14}
          y={handleY - bh * 0.07}
          width={bodyW * 0.28}
          height={bh * 0.06}
          rx={1.5}
          fill={strokeColor}
        />
      </g>
    );
  }

  // Motorbike silhouette
  const tankW = bw * 0.48;
  const tireW = Math.max(2.6, bw * 0.2);

  return (
    <g transform={`translate(${cx}, ${cy}) rotate(${rotation})`} pointerEvents="none">
      {/* Exposed Front & Rear Tires */}
      <rect
        x={-tireW / 2}
        y={-halfH}
        width={tireW}
        height={bh * 0.26}
        rx={2}
        fill={strokeColor}
        fillOpacity={0.68}
      />
      <rect
        x={-tireW * 0.58}
        y={halfH - bh * 0.24}
        width={tireW * 1.16}
        height={bh * 0.24}
        rx={2}
        fill={strokeColor}
        fillOpacity={0.68}
      />

      {/* Side Exhaust Muffler */}
      <rect
        x={tankW * 0.34}
        y={bh * 0.08}
        width={Math.max(2, bw * 0.12)}
        height={bh * 0.34}
        rx={1}
        fill={strokeColor}
        fillOpacity={0.5}
      />

      {/* Teardrop Fuel Tank */}
      <path
        d={`M ${-tankW * 0.48} ${-halfH + bh * 0.27}
            Q 0 ${-halfH + bh * 0.21} ${tankW * 0.48} ${-halfH + bh * 0.27}
            L ${tankW * 0.36} ${-halfH + bh * 0.51}
            Q 0 ${-halfH + bh * 0.54} ${-tankW * 0.36} ${-halfH + bh * 0.51} Z`}
        fill={strokeColor}
        fillOpacity={0.28}
        stroke={strokeColor}
        strokeWidth={1.3}
      />

      {/* Narrow Dual Rider/Pillion Saddle */}
      <rect
        x={-tankW * 0.3}
        y={-halfH + bh * 0.51}
        width={tankW * 0.6}
        height={bh * 0.33}
        rx={tankW * 0.2}
        fill={strokeColor}
        fillOpacity={0.4}
        stroke={strokeColor}
        strokeWidth={1.1}
      />

      {/* Wide Handlebar + Grips + Mirrors + Round Headlight */}
      <line
        x1={-handleW / 2}
        y1={handleY}
        x2={handleW / 2}
        y2={handleY}
        stroke={strokeColor}
        strokeWidth={2.4}
        strokeLinecap="round"
      />
      <circle cx={-handleW * 0.42} cy={handleY - 2.6} r={1.8} fill={strokeColor} />
      <circle cx={handleW * 0.42} cy={handleY - 2.6} r={1.8} fill={strokeColor} />
      <circle
        cx={0}
        cy={-halfH + bh * 0.14}
        r={Math.max(2.2, bw * 0.14)}
        fill={strokeColor}
        fillOpacity={0.85}
      />
    </g>
  );
};
