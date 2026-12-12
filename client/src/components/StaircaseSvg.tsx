import React from 'react';
import type { StairDirection, StairVariant } from '../types/floor';

interface StaircaseSvgProps {
  x: number;
  y: number;
  width: number;
  height: number;
  variant: StairVariant;
  direction: StairDirection;
  rotation: 0 | 90 | 180 | 270;
  strokeColor: string;
}

export const StaircaseSvg: React.FC<StaircaseSvgProps> = ({
  x,
  y,
  width,
  height,
  variant,
  direction,
  rotation,
  strokeColor,
}) => {
  const cx = x + width / 2;
  const cy = y + height / 2;
  const isOddRot = rotation === 90 || rotation === 270;
  const localW = isOddRot ? height : width;
  const localH = isOddRot ? width : height;
  const lx = -localW / 2;
  const ly = -localH / 2;

  const transform = `translate(${cx}, ${cy}) rotate(${rotation})${
    direction === 'ccw' ? ' scale(-1, 1)' : ''
  }`;

  const renderSingle = () => {
    const steps = Math.max(6, Math.min(18, Math.round(localH / 12)));
    const stepH = localH / steps;
    const lines = [];
    for (let i = 1; i < steps; i++) {
      lines.push(
        <line
          key={i}
          x1={lx + 2}
          y1={ly + i * stepH}
          x2={lx + localW - 2}
          y2={ly + i * stepH}
          stroke={strokeColor}
          strokeOpacity={0.55}
          strokeWidth={1}
        />
      );
    }
    return (
      <>
        {lines}
        <line
          x1={0}
          y1={ly + localH - 8}
          x2={0}
          y2={ly + 10}
          stroke={strokeColor}
          strokeWidth={1.6}
        />
        <polyline
          points={`-5,${ly + 16} 0,${ly + 9} 5,${ly + 16}`}
          fill="none"
          stroke={strokeColor}
          strokeWidth={1.6}
        />
      </>
    );
  };

  const renderSplit2 = () => {
    const landingH = localH * 0.28;
    const runH = localH - landingH;
    const halfW = localW / 2;
    const steps = Math.max(5, Math.min(12, Math.round(runH / 12)));
    const stepH = runH / steps;
    const treads = [];

    for (let i = 1; i < steps; i++) {
      const ty = ly + landingH + i * stepH;
      treads.push(
        <line
          key={`l-${i}`}
          x1={lx + 2}
          y1={ty}
          x2={-1}
          y2={ty}
          stroke={strokeColor}
          strokeOpacity={0.55}
          strokeWidth={1}
        />,
        <line
          key={`r-${i}`}
          x1={1}
          y1={ty}
          x2={lx + localW - 2}
          y2={ty}
          stroke={strokeColor}
          strokeOpacity={0.55}
          strokeWidth={1}
        />
      );
    }

    return (
      <>
        <line
          x1={lx + 2}
          y1={ly + landingH}
          x2={lx + localW - 2}
          y2={ly + landingH}
          stroke={strokeColor}
          strokeOpacity={0.75}
          strokeWidth={1.2}
        />
        <line
          x1={0}
          y1={ly + landingH}
          x2={0}
          y2={ly + localH - 2}
          stroke={strokeColor}
          strokeWidth={1.8}
        />
        {treads}
        <path
          d={`M ${-halfW / 2} ${ly + localH - 8} L ${-halfW / 2} ${ly + landingH * 0.5} L ${halfW / 2} ${
            ly + landingH * 0.5
          } L ${halfW / 2} ${ly + localH - 10}`}
          fill="none"
          stroke={strokeColor}
          strokeWidth={1.5}
        />
        <polyline
          points={`${halfW / 2 - 4},${ly + localH - 16} ${halfW / 2},${ly + localH - 9} ${halfW / 2 + 4},${
            ly + localH - 16
          }`}
          fill="none"
          stroke={strokeColor}
          strokeWidth={1.5}
        />
      </>
    );
  };

  /**
   * 3-Direction Squarish Spiral:
   * 3 flights wrapping 90 deg around a central square core:
   * - Flight 1 (Left side, going Up)
   * - Landing 1 (Top-Left corner)
   * - Flight 2 (Top side, going Right)
   * - Landing 2 (Top-Right corner)
   * - Flight 3 (Right side, going Down)
   */
  const renderSplit3Spiral = () => {
    const armW = Math.min(localW, localH) * 0.34;
    const innerL = lx + armW;
    const innerR = lx + localW - armW;
    const innerT = ly + armW;
    const innerB = ly + localH;

    const flightSteps = 5;
    const f1Step = (localH - armW) / flightSteps;
    const f2Step = (localW - armW * 2) / flightSteps;
    const f3Step = (localH - armW) / flightSteps;
    const treads = [];

    for (let i = 1; i < flightSteps; i++) {
      // Left flight treads
      const y1 = ly + armW + i * f1Step;
      treads.push(
        <line
          key={`s1-${i}`}
          x1={lx + 2}
          y1={y1}
          x2={innerL}
          y2={y1}
          stroke={strokeColor}
          strokeOpacity={0.55}
          strokeWidth={1}
        />
      );
      // Top flight treads
      const x2 = innerL + i * f2Step;
      treads.push(
        <line
          key={`s2-${i}`}
          x1={x2}
          y1={ly + 2}
          x2={x2}
          y2={innerT}
          stroke={strokeColor}
          strokeOpacity={0.55}
          strokeWidth={1}
        />
      );
      // Right flight treads
      const y3 = ly + armW + i * f3Step;
      treads.push(
        <line
          key={`s3-${i}`}
          x1={innerR}
          y1={y3}
          x2={lx + localW - 2}
          y2={y3}
          stroke={strokeColor}
          strokeOpacity={0.55}
          strokeWidth={1}
        />
      );
    }

    const midLeft = lx + armW / 2;
    const midTop = ly + armW / 2;
    const midRight = lx + localW - armW / 2;

    return (
      <>
        {/* Inner square core well */}
        <rect
          x={innerL}
          y={innerT}
          width={Math.max(4, innerR - innerL)}
          height={Math.max(4, innerB - innerT - 2)}
          fill={strokeColor}
          fillOpacity={0.08}
          stroke={strokeColor}
          strokeOpacity={0.65}
          strokeWidth={1.3}
        />
        {/* Corner landing dividers */}
        <line x1={lx + 2} y1={innerT} x2={innerL} y2={innerT} stroke={strokeColor} strokeOpacity={0.7} strokeWidth={1.1} />
        <line x1={innerL} y1={ly + 2} x2={innerL} y2={innerT} stroke={strokeColor} strokeOpacity={0.7} strokeWidth={1.1} />
        <line x1={innerR} y1={ly + 2} x2={innerR} y2={innerT} stroke={strokeColor} strokeOpacity={0.7} strokeWidth={1.1} />
        <line x1={innerR} y1={innerT} x2={lx + localW - 2} y2={innerT} stroke={strokeColor} strokeOpacity={0.7} strokeWidth={1.1} />
        {treads}
        {/* 3-turn squarish spiral path */}
        <path
          d={`M ${midLeft} ${ly + localH - 6} L ${midLeft} ${midTop} L ${midRight} ${midTop} L ${midRight} ${
            ly + localH - 8
          }`}
          fill="none"
          stroke={strokeColor}
          strokeWidth={1.5}
        />
        <polyline
          points={`${midRight - 4},${ly + localH - 14} ${midRight},${ly + localH - 7} ${midRight + 4},${
            ly + localH - 14
          }`}
          fill="none"
          stroke={strokeColor}
          strokeWidth={1.5}
        />
      </>
    );
  };

  return (
    <g transform={transform}>
      {variant === 'single' && renderSingle()}
      {variant === 'split_2' && renderSplit2()}
      {variant === 'split_3' && renderSplit3Spiral()}
    </g>
  );
};

export const StaircaseMiniIcon: React.FC<{ variant: StairVariant; className?: string }> = ({
  variant,
  className = 'h-6 w-6',
}) => {
  return (
    <svg viewBox="0 0 36 36" className={className}>
      <rect x="2" y="2" width="32" height="32" rx="4" fill="none" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.5" />
      {variant === 'single' && (
        <>
          {[8, 13, 18, 23, 28].map((yPos) => (
            <line key={yPos} x1="8" y1={yPos} x2="28" y2={yPos} stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.3" />
          ))}
          <path d="M18 30 L18 7 M14 11 L18 7 L22 11" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
      {variant === 'split_2' && (
        <>
          <line x1="18" y1="12" x2="18" y2="33" stroke="currentColor" strokeWidth="1.5" />
          <line x1="4" y1="12" x2="32" y2="12" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.2" />
          {[17, 22, 27].map((yPos) => (
            <React.Fragment key={yPos}>
              <line x1="5" y1={yPos} x2="17" y2={yPos} stroke="currentColor" strokeOpacity="0.4" strokeWidth="1.2" />
              <line x1="19" y1={yPos} x2="31" y2={yPos} stroke="currentColor" strokeOpacity="0.4" strokeWidth="1.2" />
            </React.Fragment>
          ))}
          <path d="M11 30 L11 7 L25 7 L25 28 M22 25 L25 29 L28 25" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
      {variant === 'split_3' && (
        <>
          <rect x="13" y="13" width="10" height="19" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeOpacity="0.5" strokeWidth="1.2" />
          <path d="M8 30 L8 8 L28 8 L28 29 M25 25 L28 30 L31 25" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
    </svg>
  );
};
