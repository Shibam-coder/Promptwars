import { normalizeForMatching } from '../security/sanitize';
import type { LocationInfo, LocationPrecision } from '@/lib/schema';

export interface GazetteerPlace {
  key: string;
  name: string;
  bn: string;
  hi: string;
  district: string;
  lat: number;
  lng: number;
  precision: Exclude<LocationPrecision, 'unknown'>;
  aliases: string[];
  nearestBase: string;
}

/**
 * Curated, verified West Bengal coastal / flood-prone locations (Haldia, Purba Medinipur,
 * South 24 Parganas / Sundarbans, Howrah, Kolkata). Coordinates come ONLY from this table.
 */
export const GAZETTEER: GazetteerPlace[] = [
  {
    key: 'haldia_dock',
    name: 'Haldia Dock Complex',
    bn: 'হলদিয়া ডক কমপ্লেক্স',
    hi: 'हल्दिया डॉक परिसर',
    district: 'Purba Medinipur',
    lat: 22.0467,
    lng: 88.0603,
    precision: 'landmark',
    aliases: ['haldia dock', 'haldia dock complex', 'dock gate 3', 'dock gate', 'হলদিয়া ডক', 'हल्दिया डॉक', 'holdia dock'],
    nearestBase: 'haldia_control',
  },
  {
    key: 'haldia_township',
    name: 'Haldia Township',
    bn: 'হলদিয়া টাউনশিপ',
    hi: 'हल्दिया टाउनशिप',
    district: 'Purba Medinipur',
    lat: 22.0667,
    lng: 88.0698,
    precision: 'locality',
    aliases: ['haldia township', 'haldia town', 'haldia', 'holdia', 'হলদিয়া', 'হলদিয়া টাউনশিপ', 'हल्दिया', 'haldea'],
    nearestBase: 'haldia_control',
  },
  {
    key: 'durgachak',
    name: 'Durgachak',
    bn: 'দুর্গাচক',
    hi: 'दुर्गाचक',
    district: 'Purba Medinipur',
    lat: 22.0525,
    lng: 88.1186,
    precision: 'locality',
    aliases: ['durgachak', 'durgachok', 'দুর্গাচক', 'दुर्गाचक'],
    nearestBase: 'haldia_control',
  },
  {
    key: 'sutahata',
    name: 'Sutahata',
    bn: 'সুতাহাটা',
    hi: 'सुताहाटा',
    district: 'Purba Medinipur',
    lat: 22.0774,
    lng: 88.0726,
    precision: 'locality',
    aliases: ['sutahata', 'sutahata bazar', 'সুতাহাটা', 'सुताहाटा'],
    nearestBase: 'haldia_control',
  },
  {
    key: 'nayachar',
    name: 'Nayachar Island',
    bn: 'নয়াচর',
    hi: 'नयाचर द्वीप',
    district: 'Purba Medinipur',
    lat: 22.0312,
    lng: 88.0712,
    precision: 'locality',
    aliases: ['nayachar', 'noyachar', 'naya char', 'নয়াচর', 'नयाचर'],
    nearestBase: 'haldia_control',
  },
  {
    key: 'geonkhali',
    name: 'Geonkhali',
    bn: 'জিওনখালী',
    hi: 'जिओनखाली',
    district: 'Purba Medinipur',
    lat: 22.2103,
    lng: 88.0548,
    precision: 'locality',
    aliases: ['geonkhali', 'geokhali', 'gionkhali', 'জিওনখালী', 'जिओनखाली'],
    nearestBase: 'kolaghat_unit',
  },
  {
    key: 'kolaghat',
    name: 'Kolaghat',
    bn: 'কোলাঘাট',
    hi: 'कोलाघाट',
    district: 'Purba Medinipur',
    lat: 22.4483,
    lng: 87.8731,
    precision: 'locality',
    aliases: ['kolaghat', 'kolaghat thermal', 'কোলাঘাট', 'कोलाघाट'],
    nearestBase: 'kolaghat_unit',
  },
  {
    key: 'nandigram',
    name: 'Nandigram',
    bn: 'নন্দীগ্রাম',
    hi: 'नंदीग्राम',
    district: 'Purba Medinipur',
    lat: 22.0058,
    lng: 87.9886,
    precision: 'locality',
    aliases: ['nandigram', 'nondigram', 'নন্দীগ্রাম', 'नंदीग्राम'],
    nearestBase: 'haldia_control',
  },
  {
    key: 'tamluk',
    name: 'Tamluk',
    bn: 'তামলুক',
    hi: 'तामलुक',
    district: 'Purba Medinipur',
    lat: 22.2989,
    lng: 87.9259,
    precision: 'locality',
    aliases: ['tamluk', 'tamralipta', 'তামলুক', 'तामलुक'],
    nearestBase: 'tamluk_sdrf',
  },
  {
    key: 'moyna',
    name: 'Moyna',
    bn: 'ময়না',
    hi: 'मोयना',
    district: 'Purba Medinipur',
    lat: 22.2333,
    lng: 87.7833,
    precision: 'locality',
    aliases: ['moyna', 'moyna ghat', 'ময়না', 'मोयना'],
    nearestBase: 'tamluk_sdrf',
  },
  {
    key: 'contai',
    name: 'Contai (Kanthi)',
    bn: 'কাঁথি',
    hi: 'कांथी (कॉन्टाई)',
    district: 'Purba Medinipur',
    lat: 21.7799,
    lng: 87.7449,
    precision: 'locality',
    aliases: ['contai', 'kanthi', 'kaththi', 'কাঁথি', 'कांथी', 'कॉन्टाई'],
    nearestBase: 'contai_unit',
  },
  {
    key: 'digha',
    name: 'Digha Mohana',
    bn: 'দিঘা মোহনা',
    hi: 'दीघा मोहना',
    district: 'Purba Medinipur',
    lat: 21.6267,
    lng: 87.5134,
    precision: 'landmark',
    aliases: ['digha', 'digha mohana', 'old digha', 'new digha', 'দিঘা', 'दीघा'],
    nearestBase: 'contai_unit',
  },
  {
    key: 'khejuri',
    name: 'Khejuri',
    bn: 'খেজুরী',
    hi: 'खेजुरी',
    district: 'Purba Medinipur',
    lat: 21.8514,
    lng: 87.9819,
    precision: 'locality',
    aliases: ['khejuri', 'khejuri ghat', 'খেজুরী', 'खेजुरी'],
    nearestBase: 'haldia_control',
  },
  {
    key: 'diamond_harbour',
    name: 'Diamond Harbour',
    bn: 'ডায়মন্ড হারবার',
    hi: 'डायमंड हार्बर',
    district: 'South 24 Parganas',
    lat: 22.191,
    lng: 88.1905,
    precision: 'locality',
    aliases: ['diamond harbour', 'diamond harbor', 'dimond harbour', 'ডায়মন্ড হারবার', 'डायमंड हार्बर'],
    nearestBase: 'diamond_harbour_sdrf',
  },
  {
    key: 'kulpi',
    name: 'Kulpi',
    bn: 'কুলপি',
    hi: 'कुलपी',
    district: 'South 24 Parganas',
    lat: 22.0774,
    lng: 88.2445,
    precision: 'locality',
    aliases: ['kulpi', 'kulpi ferry ghat', 'কুলপি', 'कुलपी'],
    nearestBase: 'diamond_harbour_sdrf',
  },
  {
    key: 'kakdwip',
    name: 'Kakdwip',
    bn: 'কাকদ্বীপ',
    hi: 'काकद्वीप',
    district: 'South 24 Parganas',
    lat: 21.8793,
    lng: 88.1867,
    precision: 'locality',
    aliases: ['kakdwip', 'kakdeep', 'কাকদ্বীপ', 'काकद्वीप'],
    nearestBase: 'kakdwip_ndrf',
  },
  {
    key: 'namkhana',
    name: 'Namkhana',
    bn: 'নামখানা',
    hi: 'नामखाना',
    district: 'South 24 Parganas',
    lat: 21.7664,
    lng: 88.2321,
    precision: 'locality',
    aliases: ['namkhana', 'namkhana ferry', 'নামখানা', 'नामखाना'],
    nearestBase: 'kakdwip_ndrf',
  },
  {
    key: 'sagar_island',
    name: 'Sagar Island',
    bn: 'সাগর দ্বীপ',
    hi: 'सागर द्वीप',
    district: 'South 24 Parganas',
    lat: 21.7224,
    lng: 88.0917,
    precision: 'locality',
    aliases: ['sagar island', 'gangasagar', 'ganga sagar', 'sagar dip', 'সাগর দ্বীপ', 'গঙ্গাসাগর', 'सागर द्वीप', 'गंगासागर'],
    nearestBase: 'kakdwip_ndrf',
  },
  {
    key: 'bakkhali',
    name: 'Bakkhali',
    bn: 'বকখালি',
    hi: 'बक्खाली',
    district: 'South 24 Parganas',
    lat: 21.5636,
    lng: 88.2597,
    precision: 'locality',
    aliases: ['bakkhali', 'bakhali', 'বকখালি', 'बक्खाली'],
    nearestBase: 'kakdwip_ndrf',
  },
  {
    key: 'fraserganj',
    name: 'Fraserganj',
    bn: 'ফ্রেজারগঞ্জ',
    hi: 'फ्रेजरगंज',
    district: 'South 24 Parganas',
    lat: 21.5833,
    lng: 88.25,
    precision: 'locality',
    aliases: ['fraserganj', 'frasergunj', 'ফ্রেজারগঞ্জ', 'फ्रेजरगंज'],
    nearestBase: 'kakdwip_ndrf',
  },
  {
    key: 'patharpratima',
    name: 'Patharpratima',
    bn: 'পাথরপ্রতিমা',
    hi: 'पाथरप्रतिमा',
    district: 'South 24 Parganas',
    lat: 21.7947,
    lng: 88.3544,
    precision: 'locality',
    aliases: ['patharpratima', 'pothorprotima', 'পাথরপ্রতিমা', 'पाथरप्रतिमा'],
    nearestBase: 'kakdwip_ndrf',
  },
  {
    key: 'raidighi',
    name: 'Raidighi',
    bn: 'রায়দিঘি',
    hi: 'रायदीघी',
    district: 'South 24 Parganas',
    lat: 21.9956,
    lng: 88.4442,
    precision: 'locality',
    aliases: ['raidighi', 'roydighi', 'রায়দিঘি', 'रायदीघी'],
    nearestBase: 'baruipur_control',
  },
  {
    key: 'gosaba',
    name: 'Gosaba',
    bn: 'গোসাবা',
    hi: 'गोसाबा',
    district: 'South 24 Parganas',
    lat: 22.1645,
    lng: 88.8078,
    precision: 'locality',
    aliases: ['gosaba', 'gosaba bazar', 'গোসাবা', 'गोसाबा'],
    nearestBase: 'canning_ndrf',
  },
  {
    key: 'canning',
    name: 'Canning',
    bn: 'ক্যানিং',
    hi: 'कैनिंग',
    district: 'South 24 Parganas',
    lat: 22.3139,
    lng: 88.665,
    precision: 'locality',
    aliases: ['canning', 'canning ghat', 'ক্যানিং', 'कैनिंग'],
    nearestBase: 'canning_ndrf',
  },
  {
    key: 'baruipur',
    name: 'Baruipur',
    bn: 'বারুইপুর',
    hi: 'बारुईपुर',
    district: 'South 24 Parganas',
    lat: 22.3656,
    lng: 88.4325,
    precision: 'locality',
    aliases: ['baruipur', 'বারুইপুর', 'बारुईपुर'],
    nearestBase: 'baruipur_control',
  },
  {
    key: 'howrah',
    name: 'Howrah',
    bn: 'হাওড়া',
    hi: 'हावड़ा',
    district: 'Howrah',
    lat: 22.5892,
    lng: 88.3103,
    precision: 'district',
    aliases: ['howrah', 'haora', 'হাওড়া', 'हावड़ा'],
    nearestBase: 'howrah_control',
  },
  {
    key: 'uluberia',
    name: 'Uluberia',
    bn: 'উলুবেড়িয়া',
    hi: 'उलुबेरिया',
    district: 'Howrah',
    lat: 22.4744,
    lng: 88.1008,
    precision: 'locality',
    aliases: ['uluberia', 'ulubaria', 'উলুবেড়িয়া', 'उलुबेरिया'],
    nearestBase: 'howrah_control',
  },
  {
    key: 'kolkata',
    name: 'Kolkata',
    bn: 'কলকাতা',
    hi: 'कोलकाता',
    district: 'Kolkata',
    lat: 22.5726,
    lng: 88.3639,
    precision: 'district',
    aliases: ['kolkata', 'calcutta', 'কলকাতা', 'कोलकाता'],
    nearestBase: 'kolkata_control',
  },
];

const PLACE_BY_KEY = new Map(GAZETTEER.map((p) => [p.key, p]));

interface IndexedAlias {
  place: GazetteerPlace;
  rawAlias: string;
  normalizedAlias: string;
}

const INDEXED_ALIASES: IndexedAlias[] = GAZETTEER.flatMap((place) => {
  const all = [place.name, place.bn, place.hi, ...place.aliases];
  return all.map((rawAlias) => ({
    place,
    rawAlias,
    normalizedAlias: normalizeForMatching(rawAlias),
  }));
})
  .filter((a) => a.normalizedAlias.length >= 3)
  .sort((a, b) => b.normalizedAlias.length - a.normalizedAlias.length);

export function getPlaceByKey(key: string | null | undefined): GazetteerPlace | null {
  if (!key) return null;
  return PLACE_BY_KEY.get(key) ?? null;
}

export function placeToLocation(place: GazetteerPlace, rawText: string | null, evidence: string | null): LocationInfo {
  return {
    rawText,
    normalizedName: place.name,
    canonicalKey: place.key,
    district: place.district,
    lat: place.lat,
    lng: place.lng,
    precision: place.precision,
    evidence,
  };
}

function levenshtein(a: string, b: string, maxDist = 1): number {
  if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prevDiag = prev[0];
    prev[0] = i;
    let minRow = prev[0];
    for (let j = 1; j <= b.length; j++) {
      const temp = prev[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, prevDiag + cost);
      prevDiag = temp;
      if (prev[j] < minRow) minRow = prev[j];
    }
    if (minRow > maxDist) return maxDist + 1;
  }
  return prev[b.length];
}

export interface GazetteerMatch {
  place: GazetteerPlace;
  evidence: string;
  method: 'exact' | 'fuzzy';
  score: number;
}

/**
 * Grounds location mentions in raw text against the curated gazetteer only.
 * Word-boundary aware for Latin aliases; substring match for Indic scripts.
 */
export function matchGazetteer(text: string): GazetteerMatch | null {
  const normalized = normalizeForMatching(text);
  if (!normalized) return null;
  const padded = ` ${normalized} `;

  for (const entry of INDEXED_ALIASES) {
    const alias = entry.normalizedAlias;
    const isLatin = /^[a-z0-9 ]+$/.test(alias);
    const idx = isLatin ? padded.indexOf(` ${alias} `) : normalized.indexOf(alias);
    if (idx !== -1) {
      return { place: entry.place, evidence: entry.rawAlias, method: 'exact', score: 1 };
    }
  }

  // Typo tolerance for single-word Latin aliases >= 6 chars (e.g., "holdia", "dimond").
  const tokens = normalized.split(' ');
  for (const entry of INDEXED_ALIASES) {
    const alias = entry.normalizedAlias;
    if (!/^[a-z]+$/.test(alias) || alias.length < 6) continue;
    for (const token of tokens) {
      if (!/^[a-z]+$/.test(token) || Math.abs(token.length - alias.length) > 1) continue;
      if (levenshtein(token, alias, 1) <= 1) {
        return { place: entry.place, evidence: token, method: 'fuzzy', score: 0.82 };
      }
    }
  }

  return null;
}

export function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function listPublicGazetteer() {
  return GAZETTEER.map(({ key, name, bn, hi, district, lat, lng, precision, nearestBase }) => ({
    key,
    name,
    bn,
    hi,
    district,
    lat,
    lng,
    precision,
    nearestBase,
  }));
}
