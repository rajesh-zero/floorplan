import type { FloorPlanData, MeasurementUnit } from '../types/floor';
import { getBlockAreaSqFt } from './mergeGeometry';
import { areaFromSqFt, fromFeet } from './units';

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

export function sanitizeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  if (FORMULA_PREFIX_RE.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportScheduleCsv(title: string, unit: MeasurementUnit, data: FloorPlanData) {
  const headers = [
    'Label',
    'Block Type',
    'Floor',
    `Width (${unit})`,
    `Depth (${unit})`,
    `Area (sq ${unit})`,
    'Stair Variant',
    'Notes',
  ];

  const rows = data.blocks.map((b) => {
    const w = fromFeet(b.widthFt, unit);
    const d = fromFeet(b.depthFt, unit);
    const area = areaFromSqFt(getBlockAreaSqFt(b), unit);
    return [
      b.label,
      b.type,
      b.floor,
      w.toFixed(2),
      d.toFixed(2),
      area.toFixed(2),
      b.type === 'staircase' ? b.stairVariant || 'single' : '',
      b.notes || '',
    ];
  });

  const csvContent = [
    headers.map(sanitizeCsvCell).join(','),
    ...rows.map((r) => r.map(sanitizeCsvCell).join(',')),
  ].join('\r\n');

  downloadBlob(
    new Blob([csvContent], { type: 'text/csv;charset=utf-8;' }),
    `${safeSlug(title)}_schedule.csv`
  );
}

export function exportPlanJson(title: string, unit: MeasurementUnit, designMode: string, data: FloorPlanData) {
  const payload = {
    title,
    designMode,
    unit,
    exportedAt: new Date().toISOString(),
    planData: data,
  };
  downloadBlob(
    new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
    `${safeSlug(title)}.floorplan.json`
  );
}

export function exportCanvasSvg(svgEl: SVGSVGElement | null, title: string) {
  if (!svgEl) return;
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const serializer = new XMLSerializer();
  const source = serializer.serializeToString(clone);
  downloadBlob(
    new Blob([source], { type: 'image/svg+xml;charset=utf-8' }),
    `${safeSlug(title)}.svg`
  );
}

export function exportCanvasPng(svgEl: SVGSVGElement | null, title: string) {
  if (!svgEl) return;
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const serializer = new XMLSerializer();
  const svgStr = serializer.serializeToString(clone);
  const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  const img = new Image();
  img.onload = () => {
    const rect = svgEl.getBoundingClientRect();
    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1200, Math.round(rect.width * scale));
    canvas.height = Math.max(800, Math.round(rect.height * scale));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = document.documentElement.classList.contains('dark') ? '#0b1120' : '#f8fafc';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((pngBlob) => {
        if (pngBlob) {
          downloadBlob(pngBlob, `${safeSlug(title)}.png`);
        }
        URL.revokeObjectURL(url);
      }, 'image/png');
    } else {
      URL.revokeObjectURL(url);
    }
  };
  img.src = url;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function safeSlug(input: string): string {
  return input.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '_') || 'floor_plan';
}
