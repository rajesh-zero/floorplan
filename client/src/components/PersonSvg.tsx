import React from 'react';
import type { RoomBlockType } from '../types/floor';

interface PersonSvgProps {
  x: number;
  y: number;
  width: number;
  height: number;
  type: RoomBlockType;
  rotation: 0 | 90 | 180 | 270;
  strokeColor: string;
}

/**
 * Renders top-down architectural human scale silhouettes (head + shoulders)
 * for a Family of 4 (1 Male, 1 Female, 2 Children) or individual figures.
 */
export const PersonSvg: React.FC<PersonSvgProps> = ({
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

  const drawFigure = (
    fx: number,
    fy: number,
    shoulderR: number,
    headR: number,
    color: string,
    key: string
  ) => (
    <g key={key} transform={`translate(${fx}, ${fy})`}>
      <ellipse
        cx={0}
        cy={0}
        rx={shoulderR}
        ry={Math.max(2, shoulderR * 0.52)}
        fill={color}
        fillOpacity={0.32}
        stroke={color}
        strokeWidth={1.3}
      />
      <circle
        cx={0}
        cy={-shoulderR * 0.08}
        r={headR}
        fill={color}
        fillOpacity={0.78}
        stroke="#ffffff"
        strokeWidth={0.8}
      />
    </g>
  );

  if (type === 'people_family') {
    const step = localW / 4;
    const baseR = Math.min(step * 0.42, localH * 0.42);
    const figures = [
      { x: -localW / 2 + step * 0.5, s: baseR, h: baseR * 0.48, c: '#2563eb' },
      { x: -localW / 2 + step * 1.5, s: baseR * 0.9, h: baseR * 0.45, c: '#db2777' },
      { x: -localW / 2 + step * 2.5, s: baseR * 0.72, h: baseR * 0.4, c: '#d97706' },
      { x: -localW / 2 + step * 3.5, s: baseR * 0.62, h: baseR * 0.36, c: '#059669' },
    ];
    return (
      <g transform={`translate(${cx}, ${cy}) rotate(${rotation})`} pointerEvents="none">
        {figures.map((f, idx) => drawFigure(f.x, 0, Math.max(3, f.s), Math.max(2, f.h), f.c, `p-${idx}`))}
      </g>
    );
  }

  const scale = type === 'person_child' ? 0.75 : type === 'person_female' ? 0.9 : 1;
  const sr = Math.max(3.5, Math.min(localW, localH) * 0.42 * scale);
  const hr = Math.max(2, sr * 0.48);

  return (
    <g transform={`translate(${cx}, ${cy}) rotate(${rotation})`} pointerEvents="none">
      {drawFigure(0, 0, sr, hr, strokeColor, 'single-person')}
    </g>
  );
};
