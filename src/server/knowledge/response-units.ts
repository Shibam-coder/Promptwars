import type { ResourceType } from '@/lib/schema';
import { getPlaceByKey, haversineKm } from './gazetteer';

export interface ResponseUnit {
  teamId: string;
  teamName: string;
  baseKey: string;
  baseName: string;
  lat: number;
  lng: number;
  unitType: string;
  capabilities: ResourceType[];
  capacity: string;
  roadSpeedKmh: number;
}

const BASE_COORDS: Record<string, { name: string; lat: number; lng: number }> = {
  haldia_control: { name: 'Haldia Control Room', lat: 22.0667, lng: 88.0698 },
  kolaghat_unit: { name: 'Kolaghat Flood Unit', lat: 22.4483, lng: 87.8731 },
  tamluk_sdrf: { name: 'Tamluk SDRF Base', lat: 22.2989, lng: 87.9259 },
  contai_unit: { name: 'Contai Coastal Unit', lat: 21.7799, lng: 87.7449 },
  diamond_harbour_sdrf: { name: 'Diamond Harbour SDRF', lat: 22.191, lng: 88.1905 },
  kakdwip_ndrf: { name: 'Kakdwip NDRF Forward Base', lat: 21.8793, lng: 88.1867 },
  canning_ndrf: { name: 'Canning NDRF Base', lat: 22.3139, lng: 88.665 },
  baruipur_control: { name: 'Baruipur DD Block Control', lat: 22.3656, lng: 88.4325 },
  howrah_control: { name: 'Howrah District Control', lat: 22.5892, lng: 88.3103 },
  kolkata_control: { name: 'Kolkata State EOC', lat: 22.5726, lng: 88.3639 },
};

function unit(
  teamId: string,
  teamName: string,
  baseKey: string,
  unitType: string,
  capabilities: ResourceType[],
  capacity: string,
  roadSpeedKmh = 28,
): ResponseUnit {
  const base = BASE_COORDS[baseKey];
  return {
    teamId,
    teamName,
    baseKey,
    baseName: base.name,
    lat: base.lat,
    lng: base.lng,
    unitType,
    capabilities,
    capacity,
    roadSpeedKmh,
  };
}

export const RESPONSE_UNITS: ResponseUnit[] = [
  unit('HD-BOAT-01', 'Haldia Civil Defence Boat Squad A', 'haldia_control', 'Water Rescue', ['boat', 'rescue_team'], '2 motorized boats · 16 persons/trip', 18),
  unit('HD-MED-01', 'Haldia Sub-Divisional 108 Ambulance', 'haldia_control', 'Medical', ['ambulance', 'medical_team'], '1 ALS ambulance + paramedic', 32),
  unit('HD-PWD-01', 'Haldia PWD / Irrigation Rapid Team', 'haldia_control', 'Engineering', ['sandbags', 'pump', 'power_generator'], '500 sandbags, 2 pumps, 1 generator', 25),
  unit('HD-REL-01', 'Haldia BDO Relief Truck', 'haldia_control', 'Relief', ['drinking_water', 'dry_food', 'shelter'], '400 water pouches, 300 ration kits', 26),
  unit('KG-BOAT-01', 'Kolaghat Rupnarayan Boat Unit', 'kolaghat_unit', 'Water Rescue', ['boat', 'rescue_team'], '2 boats · 12 persons/trip', 18),
  unit('TM-SDRF-01', 'Tamluk SDRF Rescue Coy', 'tamluk_sdrf', 'Search & Rescue', ['rescue_team', 'boat', 'medical_team'], '12 rescuers, 1 inflatable boat, trauma kit', 26),
  unit('TM-MED-01', 'Tamluk District Hospital 108', 'tamluk_sdrf', 'Medical', ['ambulance', 'medical_team'], '2 BLS ambulances', 30),
  unit('CN-BOAT-01', 'Contai Coastal Rescue Boats', 'contai_unit', 'Water Rescue', ['boat', 'rescue_team'], '2 FRP boats · 14 persons/trip', 18),
  unit('CN-PWD-01', 'Contai Irrigation & PWD Team', 'contai_unit', 'Engineering', ['sandbags', 'pump'], '400 sandbags, 1 heavy pump', 24),
  unit('DH-SDRF-01', 'Diamond Harbour SDRF Squad', 'diamond_harbour_sdrf', 'Search & Rescue', ['rescue_team', 'boat'], '10 rescuers, 2 inflatable boats', 24),
  unit('KD-NDRF-01', 'Kakdwip NDRF 2nd Bn Team Alpha', 'kakdwip_ndrf', 'NDRF Specialist', ['boat', 'rescue_team', 'medical_team'], '4 deep-water boats, 24 rescuers, first-aid', 20),
  unit('KD-REL-01', 'Kakdwip Block Relief Convoy', 'kakdwip_ndrf', 'Relief', ['drinking_water', 'dry_food', 'shelter', 'power_generator'], '1000 water pouches, 600 dry rations', 24),
  unit('CN2-NDRF-01', 'Canning NDRF Sundarbans Team', 'canning_ndrf', 'NDRF Specialist', ['boat', 'rescue_team', 'medical_team'], '3 boats, 18 rescuers', 20),
  unit('CN2-MED-01', 'Canning SD Hospital 108', 'canning_ndrf', 'Medical', ['ambulance', 'medical_team'], '1 ALS ambulance', 26),
  unit('BR-REL-01', 'Baruipur Relief & Shelter Team', 'baruipur_control', 'Relief', ['drinking_water', 'dry_food', 'shelter'], 'Shelter management + 500 kits', 30),
  unit('HW-MED-01', 'Howrah District 108 Ambulance Pool', 'howrah_control', 'Medical', ['ambulance', 'medical_team'], '3 ambulances', 28),
  unit('HW-PWD-01', 'Howrah Municipal Dewatering Squad', 'howrah_control', 'Engineering', ['pump', 'power_generator', 'rescue_team'], '3 heavy pumps, tree-cutting crew', 24),
  unit('KO-NDRF-01', 'State EOC NDRF Reserve (Kolkata)', 'kolkata_control', 'NDRF Reserve', ['rescue_team', 'boat', 'ambulance', 'medical_team'], 'Heavy rescue column (long ETA)', 30),
];

export function getBaseForLocationKey(locationKey: string | null): string | null {
  const place = getPlaceByKey(locationKey);
  return place?.nearestBase ?? null;
}
