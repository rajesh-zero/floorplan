import type {
  BlockDoorConfig,
  BlockWindowConfig,
  FloorBlock,
  RoomBlockType,
  StairVariant,
  WallThicknessIn,
} from '../types/floor';

export interface BlockTemplate {
  type: RoomBlockType;
  label: string;
  shortTag: string;
  category: 'living' | 'private' | 'service' | 'circulation' | 'outdoor' | 'commercial_custom' | 'vehicles' | 'people' | 'decor';
  defaultWidthFt: number;
  defaultDepthFt: number;
  defaultHeightFt?: number;
  minWidthFt: number;
  minDepthFt: number;
  fillLight: string;
  fillDark: string;
  strokeLight: string;
  strokeDark: string;
  badgeColor: string;
  description: string;
}

function furniture(type: RoomBlockType, label: string, defaultWidthFt: number,
  defaultDepthFt: number, defaultHeightFt: number, color: string): BlockTemplate {
  return {
    type, label, category: 'decor', shortTag: label.split(' ')[0].toUpperCase(),
    defaultWidthFt, defaultDepthFt, defaultHeightFt,
    minWidthFt: type === 'decor_tv' ? 0.1 : 0.5, minDepthFt: type === 'decor_tv' ? 0.1 : 0.5,
    fillLight: '#f1f5f9', fillDark: '#334155', strokeLight: color, strokeDark: '#cbd5e1',
    badgeColor: color, description: type === 'decor_tv' ? 'Drop near a wall to mount the screen' : label,
  };
}

export const BLOCK_TEMPLATES: BlockTemplate[] = [
  {
    type: 'hall',
    label: 'Hall / Living',
    shortTag: 'HALL',
    category: 'living',
    defaultWidthFt: 16,
    defaultDepthFt: 14,
    minWidthFt: 6,
    minDepthFt: 6,
    fillLight: '#e0f2fe',
    fillDark: '#0c4a6e',
    strokeLight: '#0284c7',
    strokeDark: '#38bdf8',
    badgeColor: '#0284c7',
    description: 'Main living hall block',
  },
  {
    type: 'hall_dining',
    label: 'Hall & Dining',
    shortTag: 'HALL+DIN',
    category: 'living',
    defaultWidthFt: 18,
    defaultDepthFt: 16,
    minWidthFt: 8,
    minDepthFt: 8,
    fillLight: '#dbeafe',
    fillDark: '#1e3a8a',
    strokeLight: '#2563eb',
    strokeDark: '#60a5fa',
    badgeColor: '#2563eb',
    description: 'Combined living hall & dining area',
  },
  {
    type: 'dining',
    label: 'Dining',
    shortTag: 'DINING',
    category: 'living',
    defaultWidthFt: 12,
    defaultDepthFt: 10,
    minWidthFt: 5,
    minDepthFt: 5,
    fillLight: '#e0e7ff',
    fillDark: '#312e81',
    strokeLight: '#4f46e5',
    strokeDark: '#818cf8',
    badgeColor: '#4f46e5',
    description: 'Dedicated dining block',
  },
  {
    type: 'double_height_hall',
    label: 'Double-Height Hall',
    shortTag: '2× HALL',
    category: 'living',
    defaultWidthFt: 16,
    defaultDepthFt: 16,
    minWidthFt: 8,
    minDepthFt: 8,
    fillLight: '#cffafe',
    fillDark: '#164e63',
    strokeLight: '#0891b2',
    strokeDark: '#22d3ee',
    badgeColor: '#0891b2',
    description: 'Double-height open volume hall (projects void upstairs)',
  },
  {
    type: 'bedroom',
    label: 'Bedroom',
    shortTag: 'BED',
    category: 'private',
    defaultWidthFt: 12,
    defaultDepthFt: 12,
    minWidthFt: 6,
    minDepthFt: 6,
    fillLight: '#ede9fe',
    fillDark: '#4c1d95',
    strokeLight: '#7c3aed',
    strokeDark: '#a78bfa',
    badgeColor: '#7c3aed',
    description: 'Standard square or rectangular bedroom',
  },
  {
    type: 'wardrobe',
    label: 'Wardrobe',
    shortTag: 'WR',
    category: 'private',
    defaultWidthFt: 6, defaultDepthFt: 2, defaultHeightFt: 7,
    minWidthFt: 0.5, minDepthFt: 0.5,
    fillLight: '#ffedd5', fillDark: '#78350f',
    strokeLight: '#92400e', strokeDark: '#fdba74', badgeColor: '#b45309',
    description: 'Place inside a bedroom and rotate to face the room',
  },
  {
    type: 'attached_bathroom',
    label: 'Attached Bathroom',
    shortTag: 'BATH',
    category: 'private',
    defaultWidthFt: 5, defaultDepthFt: 7,
    minWidthFt: 3, minDepthFt: 3,
    fillLight: '#cffafe', fillDark: '#164e63',
    strokeLight: '#0e7490', strokeDark: '#67e8f9', badgeColor: '#0891b2',
    description: 'Private washroom with an open entrance. Rotate to change its direction.',
  },
  {
    type: 'master_bedroom',
    label: 'Master Bedroom',
    shortTag: 'M.BED',
    category: 'private',
    defaultWidthFt: 14,
    defaultDepthFt: 14,
    minWidthFt: 8,
    minDepthFt: 8,
    fillLight: '#fae8ff',
    fillDark: '#701a75',
    strokeLight: '#c026d3',
    strokeDark: '#e879f9',
    badgeColor: '#c026d3',
    description: 'Primary bedroom',
  },
  {
    type: 'kitchen',
    label: 'Kitchen',
    shortTag: 'KITCHEN',
    category: 'service',
    defaultWidthFt: 10,
    defaultDepthFt: 12,
    minWidthFt: 5,
    minDepthFt: 5,
    fillLight: '#fef3c7',
    fillDark: '#78350f',
    strokeLight: '#d97706',
    strokeDark: '#fbbf24',
    badgeColor: '#d97706',
    description: 'Kitchen workspace block',
  },
  {
    type: 'bathroom',
    label: 'Bathroom',
    shortTag: 'BATH',
    category: 'service',
    defaultWidthFt: 6,
    defaultDepthFt: 8,
    minWidthFt: 3,
    minDepthFt: 3,
    fillLight: '#ccfbf1',
    fillDark: '#134e4a',
    strokeLight: '#0d9488',
    strokeDark: '#2dd4bf',
    badgeColor: '#0d9488',
    description: 'Attached / private bathroom',
  },
  {
    type: 'common_bathroom',
    label: 'Common Bathroom',
    shortTag: 'C.BATH',
    category: 'service',
    defaultWidthFt: 6,
    defaultDepthFt: 7,
    minWidthFt: 3,
    minDepthFt: 3,
    fillLight: '#d1fae5',
    fillDark: '#064e3b',
    strokeLight: '#059669',
    strokeDark: '#34d399',
    badgeColor: '#059669',
    description: 'Shared / common full bathroom',
  },
  {
    type: 'washroom',
    label: 'Washroom',
    shortTag: 'WC',
    category: 'service',
    defaultWidthFt: 4,
    defaultDepthFt: 6,
    minWidthFt: 3,
    minDepthFt: 3,
    fillLight: '#ecfccb',
    fillDark: '#365314',
    strokeLight: '#65a30d',
    strokeDark: '#a3e635',
    badgeColor: '#65a30d',
    description: 'Compact washroom / powder room',
  },
  {
    type: 'staircase',
    label: 'Staircase',
    shortTag: 'STAIR',
    category: 'circulation',
    defaultWidthFt: 8,
    defaultDepthFt: 10,
    minWidthFt: 3,
    minDepthFt: 4,
    fillLight: '#ffedd5',
    fillDark: '#7c2d12',
    strokeLight: '#ea580c',
    strokeDark: '#fb923c',
    badgeColor: '#ea580c',
    description: 'Single flight, 2-way split, or 3-direction squarish spiral stair',
  },
  {
    type: 'stair_closure',
    label: 'Stair Enclosure / Mumty',
    shortTag: 'MUMTY',
    category: 'circulation',
    defaultWidthFt: 8,
    defaultDepthFt: 10,
    minWidthFt: 3,
    minDepthFt: 4,
    fillLight: '#fef3c7',
    fillDark: '#78350f',
    strokeLight: '#d97706',
    strokeDark: '#fbbf24',
    badgeColor: '#d97706',
    description: 'Upper-floor enclosure cabin that closes a staircase shaft with walls, roof slab, door & windows',
  },
  {
    type: 'corridor',
    label: 'Passage / Corridor',
    shortTag: 'PASS',
    category: 'circulation',
    defaultWidthFt: 4,
    defaultDepthFt: 12,
    minWidthFt: 2.5,
    minDepthFt: 3,
    fillLight: '#f1f5f9',
    fillDark: '#1e293b',
    strokeLight: '#64748b',
    strokeDark: '#94a3b8',
    badgeColor: '#64748b',
    description: 'Connecting hallway or lobby',
  },
  {
    type: 'study',
    label: 'Study / Office',
    shortTag: 'STUDY',
    category: 'private',
    defaultWidthFt: 10,
    defaultDepthFt: 10,
    minWidthFt: 5,
    minDepthFt: 5,
    fillLight: '#fce7f3',
    fillDark: '#831843',
    strokeLight: '#db2777',
    strokeDark: '#f472b6',
    badgeColor: '#db2777',
    description: 'Home office or study block',
  },
  {
    type: 'utility',
    label: 'Utility / Store',
    shortTag: 'UTIL',
    category: 'service',
    defaultWidthFt: 6,
    defaultDepthFt: 6,
    minWidthFt: 3,
    minDepthFt: 3,
    fillLight: '#fef9c3',
    fillDark: '#713f12',
    strokeLight: '#ca8a04',
    strokeDark: '#facc15',
    badgeColor: '#ca8a04',
    description: 'Laundry, pantry, or storage block',
  },
  {
    type: 'balcony',
    label: 'Balcony / Deck',
    shortTag: 'BALC',
    category: 'outdoor',
    defaultWidthFt: 12,
    defaultDepthFt: 5,
    minWidthFt: 3,
    minDepthFt: 3,
    fillLight: '#dcfce7',
    fillDark: '#14532d',
    strokeLight: '#16a34a',
    strokeDark: '#4ade80',
    badgeColor: '#16a34a',
    description: 'Open upper-floor balcony or deck',
  },
  {
    type: 'entry_veranda',
    label: 'Foyer',
    shortTag: 'FOYER',
    category: 'outdoor',
    defaultWidthFt: 8,
    defaultDepthFt: 5,
    minWidthFt: 3,
    minDepthFt: 3,
    fillLight: '#fef3c7',
    fillDark: '#78350f',
    strokeLight: '#b45309',
    strokeDark: '#fbbf24',
    badgeColor: '#b45309',
    description: 'Entryway foyer just outside the main door for decorative plants & seating',
  },
  {
    type: 'porch',
    label: 'Porch / Parking',
    shortTag: 'PORCH',
    category: 'outdoor',
    defaultWidthFt: 12,
    defaultDepthFt: 16,
    minWidthFt: 6,
    minDepthFt: 6,
    fillLight: '#e2e8f0',
    fillDark: '#334155',
    strokeLight: '#475569',
    strokeDark: '#cbd5e1',
    badgeColor: '#475569',
    description: 'Car porch or covered entrance deck',
  },
  {
    type: 'indian_shop',
    label: 'Shop (Indian)',
    shortTag: 'SHOP',
    category: 'commercial_custom',
    defaultWidthFt: 10,
    defaultDepthFt: 16,
    minWidthFt: 5,
    minDepthFt: 6,
    fillLight: '#ffe4e6',
    fillDark: '#881337',
    strokeLight: '#e11d48',
    strokeDark: '#fb7185',
    badgeColor: '#e11d48',
    description: 'Indian commercial retail shop / gala with rolling shutter edge',
  },
  {
    type: 'custom',
    label: 'Custom Block',
    shortTag: 'CUSTOM',
    category: 'commercial_custom',
    defaultWidthFt: 10,
    defaultDepthFt: 10,
    minWidthFt: 2,
    minDepthFt: 2,
    fillLight: '#f3f4f6',
    fillDark: '#1f2937',
    strokeLight: '#4b5563',
    strokeDark: '#9ca3af',
    badgeColor: '#6366f1',
    description: 'Flexible custom block for any room, shaft, setback, or random space',
  },
  {
    type: 'garden',
    label: 'Garden / Lawn',
    shortTag: 'GARDEN',
    category: 'outdoor',
    defaultWidthFt: 14,
    defaultDepthFt: 10,
    minWidthFt: 3,
    minDepthFt: 3,
    fillLight: '#bbf7d0',
    fillDark: '#14532d',
    strokeLight: '#15803d',
    strokeDark: '#4ade80',
    badgeColor: '#15803d',
    description: 'Landscaped garden, lawn, or green setback space',
  },
  {
    type: 'boundary_wall',
    label: 'Boundary Wall',
    shortTag: 'WALL',
    category: 'outdoor',
    defaultWidthFt: 20,
    defaultDepthFt: Number((5 / 12).toFixed(4)),
    minWidthFt: Number((5 / 12).toFixed(4)),
    minDepthFt: Number((5 / 12).toFixed(4)),
    fillLight: '#cbd5e1',
    fillDark: '#475569',
    strokeLight: '#334155',
    strokeDark: '#e2e8f0',
    badgeColor: '#334155',
    description: '5-inch or 10-inch perimeter or partition boundary wall',
  },
  {
    type: 'sliding_window',
    label: 'Sliding Window',
    shortTag: 'SLIDE',
    category: 'outdoor',
    defaultWidthFt: 6,
    defaultDepthFt: 0.2,
    minWidthFt: 1,
    minDepthFt: 0.1,
    fillLight: '#e0f2fe',
    fillDark: '#0c4a6e',
    strokeLight: '#0284c7',
    strokeDark: '#38bdf8',
    badgeColor: '#0284c7',
    description: 'Drop onto a room wall or click to add to the selected room',
  },
  {
    type: 'railing',
    label: 'Metal Railing',
    shortTag: 'RAIL',
    category: 'outdoor',
    defaultWidthFt: 8,
    defaultDepthFt: 0.4,
    defaultHeightFt: 3,
    minWidthFt: 0.25,
    minDepthFt: 0.25,
    fillLight: '#cbd5e1',
    fillDark: '#475569',
    strokeLight: '#334155',
    strokeDark: '#e2e8f0',
    badgeColor: '#334155',
    description: 'Freestanding stair-style metal railing for terraces, balconies and landings',
  },
  {
    type: 'grill_wall',
    label: 'Grill Wall (Open Metal)',
    shortTag: 'GRILL',
    category: 'outdoor',
    defaultWidthFt: 12,
    defaultDepthFt: Number((5 / 12).toFixed(4)),
    defaultHeightFt: 6.0,
    minWidthFt: Number((5 / 12).toFixed(4)),
    minDepthFt: Number((5 / 12).toFixed(4)),
    fillLight: '#e2e8f0',
    fillDark: '#1e293b',
    strokeLight: '#0f172a',
    strokeDark: '#94a3b8',
    badgeColor: '#0f172a',
    description: 'Boundary / balcony wall with dwarf plinth, pillars, and open steel grill bars in 3D',
  },
  {
    type: 'gate_double',
    label: 'Main Gate (Double Swing)',
    shortTag: 'GATE 2X',
    category: 'outdoor',
    defaultWidthFt: 12,
    defaultDepthFt: Number((10 / 12).toFixed(4)),
    defaultHeightFt: 6.5,
    minWidthFt: Number((10 / 12).toFixed(4)),
    minDepthFt: Number((10 / 12).toFixed(4)),
    fillLight: '#fef3c7',
    fillDark: '#451a03',
    strokeLight: '#92400e',
    strokeDark: '#fbbf24',
    badgeColor: '#b45309',
    description: 'Driveway double-leaf main gate with masonry pillars & swing leaves',
  },
  {
    type: 'gate_sliding',
    label: 'Main Gate (Sliding Steel)',
    shortTag: 'SLIDE GATE',
    category: 'outdoor',
    defaultWidthFt: 12,
    defaultDepthFt: Number((10 / 12).toFixed(4)),
    defaultHeightFt: 6.5,
    minWidthFt: Number((10 / 12).toFixed(4)),
    minDepthFt: Number((10 / 12).toFixed(4)),
    fillLight: '#e2e8f0',
    fillDark: '#1e293b',
    strokeLight: '#1e293b',
    strokeDark: '#94a3b8',
    badgeColor: '#334155',
    description: 'Wide horizontal sliding steel main compound gate with track & pillars',
  },
  {
    type: 'gate_wicket',
    label: 'Pedestrian / Wicket Gate',
    shortTag: 'WICKET',
    category: 'outdoor',
    defaultWidthFt: 4,
    defaultDepthFt: Number((10 / 12).toFixed(4)),
    defaultHeightFt: 6.0,
    minWidthFt: Number((10 / 12).toFixed(4)),
    minDepthFt: Number((10 / 12).toFixed(4)),
    fillLight: '#ffedd5',
    fillDark: '#431407',
    strokeLight: '#c2410c',
    strokeDark: '#fb923c',
    badgeColor: '#ea580c',
    description: 'Compact single-leaf pedestrian side gate with pillars',
  },
  {
    type: 'open_to_sky',
    label: 'Open to Sky (OTS)',
    shortTag: 'OTS',
    category: 'outdoor',
    defaultWidthFt: 6,
    defaultDepthFt: 8,
    minWidthFt: 2,
    minDepthFt: 2,
    fillLight: '#e0f2fe',
    fillDark: '#0c4a6e',
    strokeLight: '#0284c7',
    strokeDark: '#38bdf8',
    badgeColor: '#0ea5e9',
    description: 'Open-to-sky ventilation shaft or courtyard cutout',
  },
  {
    type: 'car_hatchback',
    label: 'Hatchback (Swift / i10 / Baleno)',
    shortTag: 'HATCH',
    category: 'vehicles',
    defaultWidthFt: 5.7,
    defaultDepthFt: 12.8,
    minWidthFt: 5.0,
    minDepthFt: 11.5,
    fillLight: '#f0f9ff',
    fillDark: '#0f172a',
    strokeLight: '#0369a1',
    strokeDark: '#38bdf8',
    badgeColor: '#0284c7',
    description: 'Realistic Indian hatchback (~1.74 × 3.90 m / 5.7 × 12.8 ft)',
  },
  {
    type: 'car_sedan',
    label: 'Sedan (City / Verna / Dzire)',
    shortTag: 'SEDAN',
    category: 'vehicles',
    defaultWidthFt: 5.8,
    defaultDepthFt: 15.0,
    minWidthFt: 5.2,
    minDepthFt: 12.5,
    fillLight: '#eef2ff',
    fillDark: '#1e1b4b',
    strokeLight: '#4338ca',
    strokeDark: '#818cf8',
    badgeColor: '#4f46e5',
    description: 'Realistic mid-size Indian sedan (~1.76 × 4.58 m / 5.8 × 15.0 ft)',
  },
  {
    type: 'car_suv',
    label: 'SUV (Thar / Scorpio / XUV700)',
    shortTag: 'SUV',
    category: 'vehicles',
    defaultWidthFt: 6.3,
    defaultDepthFt: 15.3,
    minWidthFt: 5.5,
    minDepthFt: 13.0,
    fillLight: '#fef3c7',
    fillDark: '#451a03',
    strokeLight: '#b45309',
    strokeDark: '#fbbf24',
    badgeColor: '#d97706',
    description: 'Realistic Indian SUV footprint (~1.92 × 4.66 m / 6.3 × 15.3 ft)',
  },
  {
    type: 'scooter',
    label: 'Scooter (Activa / Jupiter / EV)',
    shortTag: 'SCOOT',
    category: 'vehicles',
    defaultWidthFt: 2.5,
    defaultDepthFt: 6.2,
    defaultHeightFt: 3.7,
    minWidthFt: 2.0,
    minDepthFt: 5.0,
    fillLight: '#ecfeff',
    fillDark: '#083344',
    strokeLight: '#0e7490',
    strokeDark: '#22d3ee',
    badgeColor: '#0891b2',
    description: 'Realistic scooter parking space (~0.76 × 1.89 m / 2.5 × 6.2 ft)',
  },
  {
    type: 'motorbike',
    label: 'Motorbike (Classic / Pulsar / Splendor)',
    shortTag: 'BIKE',
    category: 'vehicles',
    defaultWidthFt: 2.8,
    defaultDepthFt: 7.2,
    defaultHeightFt: 3.8,
    minWidthFt: 2.2,
    minDepthFt: 5.8,
    fillLight: '#fef2f2',
    fillDark: '#450a0a',
    strokeLight: '#b91c1c',
    strokeDark: '#f87171',
    badgeColor: '#dc2626',
    description: 'Realistic motorbike parking space (~0.85 × 2.19 m / 2.8 × 7.2 ft)',
  },
  {
    type: 'people_family',
    label: 'People (1M, 1F, 2 Kids)',
    shortTag: 'PEOPLE',
    category: 'people',
    defaultWidthFt: 6.0,
    defaultDepthFt: 2.0,
    defaultHeightFt: 5.7,
    minWidthFt: 3.0,
    minDepthFt: 1.2,
    fillLight: '#fce7f3',
    fillDark: '#500724',
    strokeLight: '#db2777',
    strokeDark: '#f472b6',
    badgeColor: '#db2777',
    description: 'Standing family scale group (1 Male, 1 Female, 2 Children) with adjustable height',
  },
  {
    type: 'person_male',
    label: 'Person — Male',
    shortTag: 'MAN',
    category: 'people',
    defaultWidthFt: 1.8,
    defaultDepthFt: 1.5,
    defaultHeightFt: 5.7,
    minWidthFt: 1.2,
    minDepthFt: 1.0,
    fillLight: '#dbeafe',
    fillDark: '#1e3a8a',
    strokeLight: '#2563eb',
    strokeDark: '#60a5fa',
    badgeColor: '#2563eb',
    description: 'Standing adult male scale figure (5.7 ft / 5\'8" default, adjustable)',
  },
  {
    type: 'person_female',
    label: 'Person — Female',
    shortTag: 'WOMAN',
    category: 'people',
    defaultWidthFt: 1.7,
    defaultDepthFt: 1.4,
    defaultHeightFt: 5.3,
    minWidthFt: 1.2,
    minDepthFt: 1.0,
    fillLight: '#fce7f3',
    fillDark: '#831843',
    strokeLight: '#db2777',
    strokeDark: '#f472b6',
    badgeColor: '#db2777',
    description: 'Standing adult female scale figure (5.3 ft / 5\'4" default, adjustable)',
  },
  {
    type: 'person_child',
    label: 'Person — Child',
    shortTag: 'CHILD',
    category: 'people',
    defaultWidthFt: 1.4,
    defaultDepthFt: 1.2,
    defaultHeightFt: 3.8,
    minWidthFt: 1.0,
    minDepthFt: 0.9,
    fillLight: '#fef3c7',
    fillDark: '#78350f',
    strokeLight: '#d97706',
    strokeDark: '#fbbf24',
    badgeColor: '#d97706',
    description: 'Standing child scale figure (3.8 ft default, adjustable)',
  },
  furniture('decor_fridge_single', 'Single Door Fridge', 2.2, 2.3, 5.6, '#64748b'),
  furniture('decor_fridge_double', 'Double Door Fridge', 3, 2.6, 6, '#475569'),
  furniture('decor_chair_dining', 'Dining Chair', 1.65, 1.8, 3.2, '#92400e'),
  furniture('decor_chair_arm', 'Armchair', 2.9, 2.8, 3, '#0f766e'),
  furniture('decor_chair_office', 'Office Chair', 2.2, 2.2, 3.7, '#334155'),
  furniture('decor_table_coffee', 'Coffee Table', 3.6, 1.9, 1.5, '#a16207'),
  furniture('decor_table_study', 'Study Table', 4.5, 2.2, 2.5, '#854d0e'),
  furniture('decor_table_round', 'Round Table', 3.5, 3.5, 2.5, '#b45309'),
  furniture('decor_table_dining', 'Dining Table (6 seats)', 8, 5.5, 3.2, '#92400e'),
  furniture('decor_tv', 'Wall TV', 4.5, 0.22, 2.55, '#1e293b'),
  {
    type: 'decor_bed',
    label: 'Bed (Double / Queen)',
    shortTag: 'BED',
    category: 'decor',
    defaultWidthFt: 6.0,
    defaultDepthFt: 6.5,
    defaultHeightFt: 2.2,
    minWidthFt: 3.0,
    minDepthFt: 5.5,
    fillLight: '#eef2ff',
    fillDark: '#312e81',
    strokeLight: '#4f46e5',
    strokeDark: '#818cf8',
    badgeColor: '#4f46e5',
    description: 'Double/queen bed prop placed on floor inside bedrooms',
  },
  {
    type: 'decor_sofa',
    label: 'Sofa (3-Seater)',
    shortTag: 'SOFA',
    category: 'decor',
    defaultWidthFt: 6.5,
    defaultDepthFt: 3.0,
    defaultHeightFt: 2.8,
    minWidthFt: 3.0,
    minDepthFt: 2.2,
    fillLight: '#fff7ed',
    fillDark: '#431407',
    strokeLight: '#c2410c',
    strokeDark: '#fb923c',
    badgeColor: '#ea580c',
    description: 'Living hall sofa set placed on floor inside rooms',
  },
  {
    type: 'decor_kitchen_single',
    label: 'Kitchen Platform (Single Side)',
    shortTag: 'K-PLAT 1',
    category: 'decor',
    defaultWidthFt: 8.0,
    defaultDepthFt: 2.2,
    defaultHeightFt: 2.8,
    minWidthFt: 3.0,
    minDepthFt: 1.8,
    fillLight: '#ffedd5',
    fillDark: '#431407',
    strokeLight: '#9a3412',
    strokeDark: '#fb923c',
    badgeColor: '#c2410c',
    description: 'Straight single-wall granite kitchen platform with sink & stove hob',
  },
  {
    type: 'decor_kitchen_l',
    label: 'Kitchen Platform (L-Shaped)',
    shortTag: 'K-PLAT L',
    category: 'decor',
    defaultWidthFt: 8.0,
    defaultDepthFt: 6.5,
    defaultHeightFt: 2.8,
    minWidthFt: 4.0,
    minDepthFt: 4.0,
    fillLight: '#ffedd5',
    fillDark: '#431407',
    strokeLight: '#9a3412',
    strokeDark: '#fb923c',
    badgeColor: '#ea580c',
    description: 'L-shaped corner granite kitchen counter with sink & gas hob',
  },
  {
    type: 'decor_commode',
    label: 'Washroom Commode (WC)',
    shortTag: 'WC',
    category: 'decor',
    defaultWidthFt: 1.8,
    defaultDepthFt: 2.4,
    defaultHeightFt: 2.6,
    minWidthFt: 1.3,
    minDepthFt: 1.8,
    fillLight: '#f8fafc',
    fillDark: '#1e293b',
    strokeLight: '#0284c7',
    strokeDark: '#38bdf8',
    badgeColor: '#0ea5e9',
    description: 'Western toilet commode fixture placed inside bathrooms/washrooms',
  },
  {
    type: 'decor_buckets',
    label: 'Buckets & Tub Set',
    shortTag: 'BUCKETS',
    category: 'decor',
    defaultWidthFt: 2.2,
    defaultDepthFt: 1.4,
    defaultHeightFt: 1.4,
    minWidthFt: 1.0,
    minDepthFt: 1.0,
    fillLight: '#e0f2fe',
    fillDark: '#0c4a6e',
    strokeLight: '#0369a1',
    strokeDark: '#38bdf8',
    badgeColor: '#0284c7',
    description: 'Bath buckets & mug placed on washroom or utility floors',
  },
  {
    type: 'decor_tree',
    label: 'Tree (Garden Canopy)',
    shortTag: 'TREE',
    category: 'decor',
    defaultWidthFt: 4.5,
    defaultDepthFt: 4.5,
    defaultHeightFt: 11.0,
    minWidthFt: 2.0,
    minDepthFt: 2.0,
    fillLight: '#dcfce7',
    fillDark: '#14532d',
    strokeLight: '#15803d',
    strokeDark: '#4ade80',
    badgeColor: '#16a34a',
    description: 'Tree trunk & leafy canopy placed in gardens, plots, or setbacks',
  },
  {
    type: 'decor_grass',
    label: 'Grass / Turf Patch',
    shortTag: 'GRASS',
    category: 'decor',
    defaultWidthFt: 3.5,
    defaultDepthFt: 3.5,
    defaultHeightFt: 0.9,
    minWidthFt: 1.5,
    minDepthFt: 1.5,
    fillLight: '#dcfce7',
    fillDark: '#052e16',
    strokeLight: '#16a34a',
    strokeDark: '#4ade80',
    badgeColor: '#22c55e',
    description: 'Ornamental grass clump / lush turf patch for gardens & setbacks',
  },
  {
    type: 'decor_plant',
    label: 'Potted Plant',
    shortTag: 'PLANT',
    category: 'decor',
    defaultWidthFt: 1.8,
    defaultDepthFt: 1.8,
    defaultHeightFt: 3.2,
    minWidthFt: 1.0,
    minDepthFt: 1.0,
    fillLight: '#ecfdf5',
    fillDark: '#064e3b',
    strokeLight: '#059669',
    strokeDark: '#34d399',
    badgeColor: '#10b981',
    description: 'Decorative potted plant for verandas, halls, balconies, or gardens',
  },
  {
    type: 'decor_flowers',
    label: 'Flower Bed / Planter',
    shortTag: 'FLOWERS',
    category: 'decor',
    defaultWidthFt: 3.5,
    defaultDepthFt: 2.0,
    defaultHeightFt: 1.5,
    minWidthFt: 1.5,
    minDepthFt: 1.2,
    fillLight: '#fdf2f8',
    fillDark: '#500724',
    strokeLight: '#db2777',
    strokeDark: '#f472b6',
    badgeColor: '#ec4899',
    description: 'Flowering planter bed for entry verandas, balconies & gardens',
  },
  {
    type: 'decor_nameplate',
    label: 'Name Plate',
    shortTag: 'SIGN',
    category: 'decor',
    defaultWidthFt: 2.2,
    defaultDepthFt: 0.35,
    defaultHeightFt: 1.0,
    minWidthFt: 0.8,
    minDepthFt: 0.25,
    fillLight: '#fef3c7',
    fillDark: '#1e293b',
    strokeLight: '#b45309',
    strokeDark: '#fbbf24',
    badgeColor: '#b45309',
    description: 'Wall-mounted brass & slate house name plate rendered at eye level in 3D',
  },
];

export function isCarBlock(type: RoomBlockType): boolean {
  return type === 'car_hatchback' || type === 'car_sedan' || type === 'car_suv';
}

export function isTwoWheelerBlock(type: RoomBlockType): boolean {
  return type === 'scooter' || type === 'motorbike';
}

export function isVehicleBlock(type: RoomBlockType): boolean {
  return isCarBlock(type) || isTwoWheelerBlock(type);
}

export function isPersonBlock(type: RoomBlockType): boolean {
  return (
    type === 'people_family' ||
    type === 'person_male' ||
    type === 'person_female' ||
    type === 'person_child'
  );
}

export function isDecorBlock(type: RoomBlockType): boolean {
  return type.startsWith('decor_');
}

export function isGateBlock(type: RoomBlockType): boolean {
  return type === 'gate_double' || type === 'gate_sliding' || type === 'gate_wicket';
}

export function isNonAreaOverlayBlock(type: RoomBlockType): boolean {
  return type === 'wardrobe' || type === 'attached_bathroom' || type === 'railing' || isVehicleBlock(type) || isPersonBlock(type) || isDecorBlock(type);
}

export function supportsDoor(type: RoomBlockType): boolean {
  return (
    !isNonAreaOverlayBlock(type) &&
    !isGateBlock(type) &&
    type !== 'boundary_wall' &&
    type !== 'grill_wall' &&
    type !== 'garden' &&
    type !== 'open_to_sky'
  );
}

export const DEFAULT_DOOR_CONFIG: BlockDoorConfig = {
  enabled: true,
  wall: 'bottom',
  type: 'single',
  widthFt: 3,
  heightFt: 7,
  offsetRatio: 0.5,
};

export const DEFAULT_WINDOW_CONFIG: BlockWindowConfig = {
  enabled: true,
  wall: 'top',
  type: 'single',
  widthFt: 4,
  heightFt: 4,
  sillHeightFt: 3,
  offsetRatio: 0.5,
};

export function getBlockDoors(block: FloorBlock): BlockDoorConfig[] {
  if (Array.isArray(block.doors)) {
    return block.doors;
  }
  if (block.door?.enabled) {
    return [{ ...block.door, id: block.door.id || 'door_1' }];
  }
  return [];
}

export function getBlockWindows(block: FloorBlock): BlockWindowConfig[] {
  if (Array.isArray(block.windows)) {
    return block.windows;
  }
  if (block.window?.enabled) {
    return [{ ...block.window, id: block.window.id || 'win_1' }];
  }
  return [];
}

export const TEMPLATE_BY_TYPE: Record<RoomBlockType, BlockTemplate> = BLOCK_TEMPLATES.reduce(
  (acc, item) => {
    acc[item.type] = item;
    return acc;
  },
  {} as Record<RoomBlockType, BlockTemplate>
);

export const STAIR_VARIANTS: Array<{
  id: StairVariant;
  name: string;
  shortLabel: string;
  description: string;
  recommendedSizeFt: { width: number; depth: number };
}> = [
  {
    id: 'single',
    name: 'Single Flight',
    shortLabel: 'Single',
    description: 'Straight 1-direction stair run',
    recommendedSizeFt: { width: 4, depth: 12 },
  },
  {
    id: 'split_2',
    name: '2-Way Split (U-Turn)',
    shortLabel: 'Split 2-Way',
    description: 'Two parallel flights with mid-landing',
    recommendedSizeFt: { width: 8, depth: 10 },
  },
  {
    id: 'split_3',
    name: '3-Direction Squarish Spiral',
    shortLabel: '3-Dir Spiral',
    description: 'Three 90° flights wrapping a square core',
    recommendedSizeFt: { width: 10, depth: 10 },
  },
];

export const WALL_THICKNESS_OPTIONS: Array<{
  inches: WallThicknessIn;
  label: string;
  shortLabel: string;
  feet: number;
}> = [
  { inches: 5, label: '5 inch Wall', shortLabel: '5" Wall', feet: Number((5 / 12).toFixed(4)) },
  { inches: 10, label: '10 inch Wall', shortLabel: '10" Wall', feet: Number((10 / 12).toFixed(4)) },
];

export interface BlockCreateOptions {
  stairVariant?: StairVariant;
  wallThicknessIn?: WallThicknessIn;
}

export function getTemplateDefaultSizeFt(
  type: RoomBlockType,
  options?: BlockCreateOptions
): { widthFt: number; depthFt: number } {
  const tpl = TEMPLATE_BY_TYPE[type];
  let widthFt = tpl.defaultWidthFt;
  let depthFt = tpl.defaultDepthFt;

  if (type === 'staircase') {
    const variantMeta = STAIR_VARIANTS.find((v) => v.id === (options?.stairVariant || 'single'));
    if (variantMeta) {
      widthFt = variantMeta.recommendedSizeFt.width;
      depthFt = variantMeta.recommendedSizeFt.depth;
    }
  } else if (type === 'boundary_wall' || type === 'grill_wall') {
    const thicknessIn = options?.wallThicknessIn || 5;
    depthFt = Number((thicknessIn / 12).toFixed(4));
  }

  return { widthFt, depthFt };
}

export function createBlockFromTemplate(
  type: RoomBlockType,
  existingBlocks: FloorBlock[],
  floor: number,
  xFt: number,
  yFt: number,
  options: BlockCreateOptions = {}
): FloorBlock {
  const tpl = TEMPLATE_BY_TYPE[type];
  const sameCount = existingBlocks.filter((b) => b.type === type).length;
  const label = sameCount === 0 ? tpl.label : `${tpl.label} ${sameCount + 1}`;
  const stairVariant = options.stairVariant || 'single';
  const wallThicknessIn = options.wallThicknessIn || 5;
  const { widthFt, depthFt } = getTemplateDefaultSizeFt(type, { stairVariant, wallThicknessIn });

  return {
    id: `blk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    type,
    label,
    floor,
    xFt,
    yFt,
    widthFt,
    depthFt,
    ...(tpl.defaultHeightFt ? { heightFt: tpl.defaultHeightFt } : {}),
    rotation: 0,
    ...(type === 'staircase' ? { stairVariant, stairDirection: 'cw' as const } : {}),
    ...(type === 'boundary_wall' || type === 'grill_wall' ? { wallThicknessIn } : {}),
  };
}

// A palette window becomes an opening owned by the room, so it follows the wall.
export function slidingWindowTarget(blocks: FloorBlock[], selectedId: string | null, point?: { x: number; z: number }) {
  let best = Infinity;
  let result: { block: FloorBlock; window: BlockWindowConfig } | undefined;
  for (const block of blocks) {
    if (block.locked || !supportsDoor(block.type) || (block.parts?.length ?? 0) > 1) continue;
    if (!point && block.id !== selectedId) continue;
    const { xFt, yFt, widthFt, depthFt } = block;
    for (const wall of ['top','right','bottom','left'] as const) {
      const horizontal = wall === 'top' || wall === 'bottom';
      const length = horizontal ? widthFt : depthFt;
      if (length < 1.5) continue;
      const along = point ? (horizontal ? point.x - xFt : point.z - yFt) : length / 2;
      const across = point ? (horizontal ? point.z - yFt : point.x - xFt) : 0;
      const distance = Math.hypot(Math.max(0, -along, along-length),
        across - (wall === 'right' ? widthFt : wall === 'bottom' ? depthFt : 0));
      if (distance > 2 || distance > best || (distance === best && (block.id !== selectedId || result?.block === block))) continue;
      const width = Math.min(6, length - 0.2);
      const start = Math.max(0, Math.min(length-width, along-width/2));
      const occupied = [...getBlockDoors(block), ...getBlockWindows(block)].some(opening => {
        if (!opening.enabled || opening.wall !== wall) return false;
        const left = (length-opening.widthFt)*opening.offsetRatio;
        return start < left + opening.widthFt && start + width > left;
      });
      if (occupied) continue;
      best = distance;
      result = { block, window: { ...DEFAULT_WINDOW_CONFIG, type: 'sliding', wall,
        widthFt: width, offsetRatio: start/(length-width), id: 'win_' + Date.now().toString(36) } };
    }
  }
  return result;
}
