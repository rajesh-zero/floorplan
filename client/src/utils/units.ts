import type { MeasurementUnit } from '../types/floor';

const FEET_TO_INCHES = 12;
const FEET_TO_METERS = 0.3048;

export function fromFeet(feet: number, unit: MeasurementUnit): number {
  if (unit === 'in') return feet * FEET_TO_INCHES;
  if (unit === 'm') return feet * FEET_TO_METERS;
  return feet;
}

export function toFeet(value: number, unit: MeasurementUnit): number {
  if (unit === 'in') return value / FEET_TO_INCHES;
  if (unit === 'm') return value / FEET_TO_METERS;
  return value;
}

export function areaFromSqFt(sqFt: number, unit: MeasurementUnit): number {
  if (unit === 'in') return sqFt * FEET_TO_INCHES * FEET_TO_INCHES;
  if (unit === 'm') return sqFt * FEET_TO_METERS * FEET_TO_METERS;
  return sqFt;
}

export function roundForUnit(value: number, unit: MeasurementUnit): number {
  if (unit === 'in') return Math.round(value * 10) / 10;
  if (unit === 'm') return Math.round(value * 100) / 100;
  return Math.round(value * 100) / 100;
}

export function formatLength(feet: number, unit: MeasurementUnit, includeUnit = true): string {
  const converted = fromFeet(feet, unit);
  const rounded = roundForUnit(converted, unit);
  const numStr = Number.isInteger(rounded) ? String(rounded) : String(Number(rounded.toFixed(2)));
  return includeUnit ? `${numStr} ${unit}` : numStr;
}

export function formatArea(sqFt: number, unit: MeasurementUnit): string {
  const area = areaFromSqFt(sqFt, unit);
  const rounded = unit === 'm' ? Number(area.toFixed(2)) : Math.round(area * 10) / 10;
  const formatted = rounded.toLocaleString(undefined, { maximumFractionDigits: unit === 'm' ? 2 : 1 });
  return `${formatted} sq ${unit}`;
}

export function getUnitSnapPresets(unit: MeasurementUnit): Array<{ label: string; stepFt: number }> {
  if (unit === 'in') {
    return [
      { label: '3 in', stepFt: 0.25 },
      { label: '6 in', stepFt: 0.5 },
      { label: '12 in', stepFt: 1 },
      { label: '24 in', stepFt: 2 },
    ];
  }
  if (unit === 'm') {
    return [
      { label: '0.1 m', stepFt: toFeet(0.1, 'm') },
      { label: '0.25 m', stepFt: toFeet(0.25, 'm') },
      { label: '0.5 m', stepFt: toFeet(0.5, 'm') },
      { label: '1.0 m', stepFt: toFeet(1.0, 'm') },
    ];
  }
  return [
    { label: '0.5 ft', stepFt: 0.5 },
    { label: '1 ft', stepFt: 1 },
    { label: '2 ft', stepFt: 2 },
    { label: '5 ft', stepFt: 5 },
  ];
}

export function getDefaultGridStepFt(unit: MeasurementUnit): number {
  if (unit === 'in') return 0.5;
  if (unit === 'm') return toFeet(0.5, 'm');
  return 1;
}
