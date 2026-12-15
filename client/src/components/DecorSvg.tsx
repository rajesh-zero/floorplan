import React from 'react';
import type { RoomBlockType } from '../types/floor';

interface DecorSvgProps {
  x: number;
  y: number;
  width: number;
  height: number;
  type: RoomBlockType;
  rotation: 0 | 90 | 180 | 270;
  strokeColor: string;
}

/**
 * Renders a top-down 2D architectural symbol for furniture, bath fixtures,
 * and nature artifacts (Bed, Sofa, Commode, Buckets, Tree, Grass, Plant, Flowers).
 */
export const DecorSvg: React.FC<DecorSvgProps> = ({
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
  const pad = Math.min(3, Math.min(localW, localH) * 0.08);
  const bw = Math.max(8, localW - pad * 2);
  const bh = Math.max(8, localH - pad * 2);
  const lx = -bw / 2;
  const ly = -bh / 2;

  return (
    <g transform={`translate(${cx}, ${cy}) rotate(${rotation})`} pointerEvents="none">
      <g stroke={strokeColor} strokeWidth={1.3} fill="none">
        {type.startsWith('decor_fridge') && <>
          <rect x={lx} y={ly} width={bw} height={bh} rx={2} />
          <path d={`M${lx} ${bh*.32} h${bw}`} />
          {type === 'decor_fridge_double' && <path d={`M0 ${ly} V${bh/2}`} />}
        </>}
        {type.startsWith('decor_chair') && <>
          <rect x={lx} y={ly} width={bw} height={bh} rx={type === 'decor_chair_office' ? bw*.4 : 3} />
          <rect x={lx} y={ly} width={bw} height={bh*.2} rx={2} fill={strokeColor} />
          {type === 'decor_chair_arm' && [-1,1].map(i =>
            <rect key={i} x={i*bw*.41-bw*.07} y={ly} width={bw*.14} height={bh*.85} rx={2} />)}
        </>}
        {type === 'decor_table_round' && <ellipse rx={bw/2} ry={bh/2} />}
        {type === 'decor_table_dining' && <>
          <rect x={-bw*.34} y={-bh*.28} width={bw*.68} height={bh*.56} rx={3} />
          {[-1,1].map(i => [-1,0,1].map(j =>
            <rect key={i+'-'+j} x={j*bw*.235-bw*.09} y={i*bh*.385-bh*.105} width={bw*.18} height={bh*.21} rx={2} />))}
        </>}
        {(type === 'decor_table_coffee' || type === 'decor_table_study') &&
          <rect x={lx} y={ly} width={bw} height={bh} rx={type === 'decor_table_coffee'?5:1} />}
        {type === 'decor_table_study' && <path d={`M${bw*.18} ${ly} v${bh}`} />}
        {type === 'decor_tv' && <rect x={-localW/2} y={-2} width={localW} height={4} fill={strokeColor} />}
      </g>
      {type === 'decor_bed' && (
        <>
          {/* Bed mattress frame */}
          <rect
            x={lx}
            y={ly}
            width={bw}
            height={bh}
            rx={3}
            fill={strokeColor}
            fillOpacity={0.12}
            stroke={strokeColor}
            strokeWidth={1.4}
          />
          {/* Headboard */}
          <rect
            x={lx}
            y={ly}
            width={bw}
            height={Math.max(3.5, bh * 0.08)}
            rx={1.5}
            fill={strokeColor}
            fillOpacity={0.55}
          />
          {/* Two pillows */}
          <rect
            x={lx + bw * 0.1}
            y={ly + bh * 0.13}
            width={bw * 0.36}
            height={bh * 0.17}
            rx={2.5}
            fill="#ffffff"
            fillOpacity={0.75}
            stroke={strokeColor}
            strokeWidth={1}
          />
          <rect
            x={lx + bw * 0.54}
            y={ly + bh * 0.13}
            width={bw * 0.36}
            height={bh * 0.17}
            rx={2.5}
            fill="#ffffff"
            fillOpacity={0.75}
            stroke={strokeColor}
            strokeWidth={1}
          />
          {/* Folded duvet / blanket */}
          <rect
            x={lx + 1}
            y={ly + bh * 0.4}
            width={Math.max(4, bw - 2)}
            height={bh * 0.58}
            rx={2}
            fill={strokeColor}
            fillOpacity={0.26}
            stroke={strokeColor}
            strokeWidth={1}
          />
          <line
            x1={lx + 2}
            y1={ly + bh * 0.48}
            x2={lx + bw - 2}
            y2={ly + bh * 0.48}
            stroke={strokeColor}
            strokeDasharray="3 2"
            strokeWidth={0.9}
          />
        </>
      )}

      {type === 'decor_sofa' && (
        <>
          {/* Sofa base */}
          <rect
            x={lx}
            y={ly}
            width={bw}
            height={bh}
            rx={4}
            fill={strokeColor}
            fillOpacity={0.16}
            stroke={strokeColor}
            strokeWidth={1.4}
          />
          {/* Backrest */}
          <rect
            x={lx + bw * 0.08}
            y={ly + 1.5}
            width={bw * 0.84}
            height={bh * 0.25}
            rx={2.5}
            fill={strokeColor}
            fillOpacity={0.38}
            stroke={strokeColor}
            strokeWidth={1}
          />
          {/* Armrests */}
          <rect
            x={lx + 1.5}
            y={ly + 1.5}
            width={bw * 0.11}
            height={bh - 3}
            rx={2}
            fill={strokeColor}
            fillOpacity={0.34}
            stroke={strokeColor}
            strokeWidth={0.9}
          />
          <rect
            x={lx + bw - bw * 0.11 - 1.5}
            y={ly + 1.5}
            width={bw * 0.11}
            height={bh - 3}
            rx={2}
            fill={strokeColor}
            fillOpacity={0.34}
            stroke={strokeColor}
            strokeWidth={0.9}
          />
          {/* 3-seater cushion divisions */}
          <line x1={lx + bw * 0.37} y1={ly + bh * 0.28} x2={lx + bw * 0.37} y2={ly + bh - 2} stroke={strokeColor} strokeOpacity={0.6} strokeWidth={1} />
          <line x1={lx + bw * 0.63} y1={ly + bh * 0.28} x2={lx + bw * 0.63} y2={ly + bh - 2} stroke={strokeColor} strokeOpacity={0.6} strokeWidth={1} />
        </>
      )}

      {type === 'decor_kitchen_single' && (() => {
        const sinkW = Math.min(bw * 0.24, bh * 1.15);
        const sinkH = bh * 0.62;
        const hobW = Math.min(bw * 0.28, bh * 1.35);
        const hobH = bh * 0.66;
        const br = Math.max(1.8, Math.min(hobW, hobH) * 0.16);
        return (
          <>
            {/* Granite counter slab */}
            <rect
              x={lx}
              y={ly}
              width={bw}
              height={bh}
              rx={2}
              fill={strokeColor}
              fillOpacity={0.22}
              stroke={strokeColor}
              strokeWidth={1.5}
            />
            {/* Wall backsplash strip along rear (-Y) */}
            <line x1={lx} y1={ly + 3} x2={lx + bw} y2={ly + 3} stroke={strokeColor} strokeWidth={2} />
            {/* Stainless steel sink + faucet */}
            <rect
              x={lx + bw * 0.12}
              y={ly + (bh - sinkH) * 0.58}
              width={sinkW}
              height={sinkH}
              rx={2.5}
              fill="#e2e8f0"
              fillOpacity={0.85}
              stroke={strokeColor}
              strokeWidth={1.1}
            />
            <circle cx={lx + bw * 0.12 + sinkW / 2} cy={ly + (bh - sinkH) * 0.58 + sinkH * 0.24} r={1.6} fill={strokeColor} />
            <circle cx={lx + bw * 0.12 + sinkW / 2} cy={ly + (bh - sinkH) * 0.58 + sinkH * 0.55} r={1.4} fill={strokeColor} fillOpacity={0.55} />
            {/* 3-Burner Gas Stove / Hob */}
            <rect
              x={lx + bw * 0.58}
              y={ly + (bh - hobH) * 0.55}
              width={hobW}
              height={hobH}
              rx={2}
              fill="#0f172a"
              fillOpacity={0.78}
              stroke={strokeColor}
              strokeWidth={1}
            />
            <circle cx={lx + bw * 0.58 + hobW * 0.26} cy={ly + bh * 0.54} r={br} fill="none" stroke="#f8fafc" strokeWidth={1.1} />
            <circle cx={lx + bw * 0.58 + hobW * 0.52} cy={ly + bh * 0.44} r={br * 0.8} fill="none" stroke="#f8fafc" strokeWidth={1} />
            <circle cx={lx + bw * 0.58 + hobW * 0.76} cy={ly + bh * 0.54} r={br} fill="none" stroke="#f8fafc" strokeWidth={1.1} />
          </>
        );
      })()}

      {type === 'decor_kitchen_l' && (() => {
        const arm = Math.max(10, Math.min(bw * 0.38, bh * 0.4));
        const sinkW = arm * 0.62;
        const sinkH = Math.min((bh - arm) * 0.44, arm * 1.15);
        const hobW = Math.min((bw - arm) * 0.46, arm * 1.45);
        const hobH = arm * 0.64;
        const br = Math.max(1.8, Math.min(hobW, hobH) * 0.17);
        const hobX = lx + arm + (bw - arm - hobW) * 0.48;
        const hobY = ly + (arm - hobH) * 0.56;
        const sinkX = lx + (arm - sinkW) * 0.56;
        const sinkY = ly + arm + (bh - arm - sinkH) * 0.45;
        return (
          <>
            {/* L-shaped granite counter */}
            <path
              d={`M ${lx} ${ly} H ${lx + bw} V ${ly + arm} H ${lx + arm} V ${ly + bh} H ${lx} Z`}
              fill={strokeColor}
              fillOpacity={0.22}
              stroke={strokeColor}
              strokeWidth={1.5}
              strokeLinejoin="round"
            />
            {/* Wall backsplash lines along top & left wall */}
            <polyline
              points={`${lx + 2.5},${ly + bh} ${lx + 2.5},${ly + 2.5} ${lx + bw},${ly + 2.5}`}
              fill="none"
              stroke={strokeColor}
              strokeWidth={2}
            />
            {/* 3-Burner Hob on Top Arm */}
            <rect x={hobX} y={hobY} width={hobW} height={hobH} rx={2} fill="#0f172a" fillOpacity={0.78} stroke={strokeColor} strokeWidth={1} />
            <circle cx={hobX + hobW * 0.25} cy={hobY + hobH * 0.55} r={br} fill="none" stroke="#f8fafc" strokeWidth={1.1} />
            <circle cx={hobX + hobW * 0.5} cy={hobY + hobH * 0.35} r={br * 0.8} fill="none" stroke="#f8fafc" strokeWidth={1} />
            <circle cx={hobX + hobW * 0.75} cy={hobY + hobH * 0.55} r={br} fill="none" stroke="#f8fafc" strokeWidth={1.1} />
            {/* Stainless Sink on Left Wing */}
            <rect x={sinkX} y={sinkY} width={sinkW} height={sinkH} rx={2.5} fill="#e2e8f0" fillOpacity={0.85} stroke={strokeColor} strokeWidth={1.1} />
            <circle cx={sinkX + sinkW * 0.25} cy={sinkY + sinkH / 2} r={1.6} fill={strokeColor} />
            <circle cx={sinkX + sinkW * 0.55} cy={sinkY + sinkH / 2} r={1.4} fill={strokeColor} fillOpacity={0.55} />
          </>
        );
      })()}

      {type === 'decor_commode' && (
        <>
          {/* Cistern tank along back wall */}
          <rect
            x={lx + bw * 0.08}
            y={ly}
            width={bw * 0.84}
            height={bh * 0.28}
            rx={2.5}
            fill={strokeColor}
            fillOpacity={0.3}
            stroke={strokeColor}
            strokeWidth={1.3}
          />
          {/* Ceramic bowl */}
          <ellipse
            cx={0}
            cy={ly + bh * 0.63}
            rx={bw * 0.38}
            ry={bh * 0.35}
            fill="#ffffff"
            fillOpacity={0.85}
            stroke={strokeColor}
            strokeWidth={1.4}
          />
          <ellipse
            cx={0}
            cy={ly + bh * 0.64}
            rx={bw * 0.22}
            ry={bh * 0.21}
            fill={strokeColor}
            fillOpacity={0.18}
            stroke={strokeColor}
            strokeWidth={1}
          />
        </>
      )}

      {type === 'decor_buckets' && (() => {
        const r1 = Math.max(4, Math.min(bw * 0.28, bh * 0.44));
        const r2 = Math.max(3, r1 * 0.72);
        return (
          <>
            {/* Main bath bucket */}
            <circle cx={-bw * 0.2} cy={0} r={r1} fill="#38bdf8" fillOpacity={0.35} stroke={strokeColor} strokeWidth={1.4} />
            <circle cx={-bw * 0.2} cy={0} r={r1 * 0.68} fill="#bae6fd" fillOpacity={0.55} stroke={strokeColor} strokeWidth={0.9} />
            <path d={`M ${-bw * 0.2 - r1} 0 A ${r1} ${r1} 0 0 1 ${-bw * 0.2 + r1} 0`} fill="none" stroke={strokeColor} strokeWidth={1.1} />
            {/* Second utility bucket */}
            <circle cx={bw * 0.24} cy={bh * 0.08} r={r2} fill={strokeColor} fillOpacity={0.25} stroke={strokeColor} strokeWidth={1.3} />
            <circle cx={bw * 0.24} cy={bh * 0.08} r={r2 * 0.62} fill="#ffffff" fillOpacity={0.45} />
          </>
        );
      })()}

      {type === 'decor_tree' && (() => {
        const r = Math.max(6, Math.min(bw, bh) * 0.46);
        return (
          <>
            <circle cx={0} cy={0} r={r} fill="#22c55e" fillOpacity={0.28} stroke="#15803d" strokeWidth={1.5} />
            <circle cx={-r * 0.28} cy={-r * 0.22} r={r * 0.56} fill="#16a34a" fillOpacity={0.22} stroke="#15803d" strokeOpacity={0.55} strokeWidth={0.9} />
            <circle cx={r * 0.26} cy={r * 0.2} r={r * 0.52} fill="#4ade80" fillOpacity={0.25} stroke="#15803d" strokeOpacity={0.55} strokeWidth={0.9} />
            {/* Trunk core */}
            <circle cx={0} cy={0} r={Math.max(2.2, r * 0.16)} fill="#92400e" stroke="#78350f" strokeWidth={1} />
          </>
        );
      })()}

      {type === 'decor_grass' && (
        <>
          <rect
            x={lx}
            y={ly}
            width={bw}
            height={bh}
            rx={6}
            fill="#4ade80"
            fillOpacity={0.28}
            stroke="#16a34a"
            strokeDasharray="4 2"
            strokeWidth={1.2}
          />
          {[-0.28, 0, 0.28].map((ox) =>
            [-0.22, 0.22].map((oy) => (
              <path
                key={`${ox}-${oy}`}
                d={`M ${ox * bw - 3} ${oy * bh + 2} L ${ox * bw} ${oy * bh - 3} L ${ox * bw + 3} ${oy * bh + 2}`}
                fill="none"
                stroke="#15803d"
                strokeWidth={1.2}
                strokeLinecap="round"
              />
            ))
          )}
        </>
      )}

      {type === 'decor_plant' && (() => {
        const r = Math.max(4, Math.min(bw, bh) * 0.42);
        return (
          <>
            {/* Pot base */}
            <circle cx={0} cy={0} r={r * 0.52} fill="#c2410c" fillOpacity={0.45} stroke="#9a3412" strokeWidth={1.1} />
            {/* Radiating leaf rosette */}
            {[0, 60, 120, 180, 240, 300].map((deg) => (
              <ellipse
                key={deg}
                cx={0}
                cy={-r * 0.56}
                rx={r * 0.22}
                ry={r * 0.42}
                transform={`rotate(${deg})`}
                fill="#16a34a"
                fillOpacity={0.55}
                stroke="#14532d"
                strokeWidth={0.8}
              />
            ))}
          </>
        );
      })()}

      {type === 'decor_flowers' && (
        <>
          <rect
            x={lx}
            y={ly}
            width={bw}
            height={bh}
            rx={4}
            fill="#22c55e"
            fillOpacity={0.26}
            stroke="#15803d"
            strokeWidth={1.2}
          />
          {[
            { fx: -bw * 0.28, fy: -bh * 0.14, c: '#ec4899' },
            { fx: 0, fy: bh * 0.14, c: '#f59e0b' },
            { fx: bw * 0.28, fy: -bh * 0.12, c: '#ef4444' },
            { fx: -bw * 0.12, fy: bh * 0.18, c: '#a855f7' },
            { fx: bw * 0.14, fy: -bh * 0.18, c: '#ec4899' },
          ].map((fl, i) => (
            <g key={i}>
              <circle cx={fl.fx} cy={fl.fy} r={Math.max(2.6, Math.min(bw, bh) * 0.16)} fill={fl.c} fillOpacity={0.82} />
              <circle cx={fl.fx} cy={fl.fy} r={Math.max(1, Math.min(bw, bh) * 0.06)} fill="#fef08a" />
            </g>
          ))}
        </>
      )}

      {type === 'decor_nameplate' && (
        <>
          <rect
            x={lx}
            y={ly}
            width={bw}
            height={bh}
            rx={1.5}
            fill="#1e293b"
            fillOpacity={0.85}
            stroke="#b45309"
            strokeWidth={1.3}
          />
          {/* Front engraved face indicator (+Y side at rotation 0°) */}
          <line
            x1={lx + 1}
            y1={ly + bh}
            x2={lx + bw - 1}
            y2={ly + bh}
            stroke="#f59e0b"
            strokeWidth={2}
          />
          <circle cx={lx + 3} cy={0} r={1.2} fill="#fbbf24" />
          <circle cx={lx + bw - 3} cy={0} r={1.2} fill="#fbbf24" />
        </>
      )}
    </g>
  );
};
