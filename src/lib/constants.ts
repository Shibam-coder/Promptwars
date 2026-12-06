import type { HazardType, PriorityLevel, ResourceType } from './schema';

export const APP_NAME = 'AapdaSetu';
export const APP_TAGLINE = 'Control-Room Triage & Action Queue';

export const PRIORITY_ORDER: PriorityLevel[] = ['Critical', 'High', 'Medium', 'Low'];

export const PRIORITY_META: Record<
  PriorityLevel,
  { rank: number; slaMinutes: number; badge: string; dot: string; border: string; text: string; bg: string; hex: string }
> = {
  Critical: {
    rank: 4,
    slaMinutes: 15,
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
    dot: 'bg-rose-500',
    border: 'border-l-rose-500',
    text: 'text-rose-300',
    bg: 'bg-rose-500/10',
    hex: '#f43f5e',
  },
  High: {
    rank: 3,
    slaMinutes: 60,
    badge: 'bg-orange-500/15 text-orange-300 border-orange-500/40',
    dot: 'bg-orange-400',
    border: 'border-l-orange-400',
    text: 'text-orange-300',
    bg: 'bg-orange-500/10',
    hex: '#fb923c',
  },
  Medium: {
    rank: 2,
    slaMinutes: 240,
    badge: 'bg-yellow-500/15 text-yellow-200 border-yellow-500/40',
    dot: 'bg-yellow-400',
    border: 'border-l-yellow-400',
    text: 'text-yellow-200',
    bg: 'bg-yellow-500/10',
    hex: '#facc15',
  },
  Low: {
    rank: 1,
    slaMinutes: 720,
    badge: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
    dot: 'bg-sky-400',
    border: 'border-l-sky-400',
    text: 'text-sky-300',
    bg: 'bg-sky-500/10',
    hex: '#38bdf8',
  },
};

export const HAZARD_LABELS: Record<HazardType, string> = {
  flood: 'Flooding / Waterlogging',
  cyclone: 'Cyclone / High Wind',
  storm_surge: 'Storm Surge / Embankment Breach',
  structural_collapse: 'Structural Collapse',
  electrocution: 'Electrocution / Live Wire',
  trapped: 'People Trapped / Stranded',
  medical_emergency: 'Medical Emergency',
  landslide: 'Landslide',
  fire: 'Fire',
  infrastructure: 'Road / Bridge / Power Damage',
  inquiry: 'General Inquiry / Info',
  other: 'Other Hazard',
  unknown: 'Unknown Hazard',
};

export const RESOURCE_LABELS: Record<ResourceType, string> = {
  boat: 'Rescue Boats',
  rescue_team: 'NDRF / Civil Defence Rescue Team',
  ambulance: 'Ambulance (108)',
  medical_team: 'Medical Team / First Aid',
  drinking_water: 'Drinking Water Pouches',
  dry_food: 'Dry Food / Ration Kits',
  shelter: 'Cyclone / Relief Shelter',
  sandbags: 'Sandbags (Embankment)',
  pump: 'Dewatering Pump',
  power_generator: 'Mobile Power Generator',
  other: 'Other Supplies',
};
