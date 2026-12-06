import {
  UNKNOWN_LOCATION,
  type Extraction,
  type HazardType,
  type LanguageInfo,
  type ResourceNeed,
  type ResourceType,
  type SuspicionInfo,
  type UrgencyLevel,
  type VulnerableGroup,
} from '@/lib/schema';
import { matchGazetteer, placeToLocation } from '../knowledge/gazetteer';
import { normalizeForMatching } from '../security/sanitize';

/** Unicode-aware whole-phrase matcher (works for Latin, Devanagari, and Bengali scripts). */
function UB(body: string): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${body})(?![\\p{L}\\p{M}])`, 'iu');
}

const DIGIT_MAP: Record<string, string> = {
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
  '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4', '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9',
};

export function normalizeIndicDigits(text: string): string {
  return text.replace(/[०-९০-৯]/g, (ch) => DIGIT_MAP[ch] ?? ch);
}

const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100, dozen: 12,
  ek: 1, ekta: 1, ekjon: 1, akjon: 1, dui: 2, do: 2, tin: 3, teen: 3, char: 4, chaar: 4, pach: 5, paach: 5,
  paanch: 5, panch: 5, chhoy: 6, choy: 6, chhe: 6, chhah: 6, saat: 7, sat: 7, aat: 8, aath: 8, ath: 8,
  noy: 9, nau: 9, dos: 10, dosh: 10, das: 10, baro: 12, barah: 12, ponero: 15, pandrah: 15, kuri: 20,
  bish: 20, bees: 20, trish: 30, tiris: 30, ponchash: 50, pachas: 50, pachash: 50, sau: 100, hajar: 1000,
  hazaar: 1000, dojon: 12, couple: 2,
  'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5, 'छह': 6, 'छः': 6, 'सात': 7, 'आठ': 8, 'नौ': 9,
  'दस': 10, 'बारह': 12, 'पंद्रह': 15, 'बीस': 20, 'तीस': 30, 'पचास': 50, 'सौ': 100,
  'এক': 1, 'একজন': 1, 'দুই': 2, 'দুজন': 2, 'তিন': 3, 'তিনজন': 3, 'চার': 4, 'চারজন': 4, 'পাঁচ': 5, 'পাঁচজন': 5,
  'ছয়': 6, 'সাত': 7, 'আট': 8, 'নয়': 9, 'দশ': 10, 'বারো': 12, 'পনেরো': 15, 'কুড়ি': 20, 'বিশ': 20, 'পঞ্চাশ': 50, 'একশ': 100,
};

const BN_ROMAN = new Set([
  'dhukche', 'dhukse', 'atke', 'atka', 'ache', 'achhe', 'ase', 'jon', 'pathao', 'pathan', 'pathiye', 'din',
  'khabar', 'buro', 'buri', 'chader', 'chade', 'upore', 'bari', 'barir', 'ghor', 'ghore', 'badh', 'bhenge',
  'bhege', 'bhetore', 'amader', 'amar', 'amra', 'kichu', 'ekhon', 'khub', 'onek', 'mara', 'dubche', 'dub',
  'jol', 'jole', 'nouko', 'nauko', 'dorkar', 'lagbe', 'kore', 'hoyeche', 'geche', 'achhi', 'achi', 'nei',
  'keu', 'sob', 'sobai', 'taratari', 'ahoto', 'rokto', 'khun', 'kothay', 'kobe', 'egulo', 'para', 'more',
  'ghat', 'bajar', 'bazar', 'theke', 'kache', 'khelar', 'osudh', 'behosh', 'sense', 'uthte', 'parchi',
]);

const HI_ROMAN = new Set([
  'raha', 'rahi', 'rahe', 'hai', 'hain', 'hoon', 'hu', 'pathaiye', 'bhejo', 'bhejiye', 'bhej', 'andar',
  'gaon', 'gav', 'bachao', 'bachaye', 'madad', 'log', 'ghar', 'paani', 'bujurg', 'bachcha', 'bachche',
  'chhat', 'upar', 'fasa', 'fase', 'phase', 'phasa', 'doob', 'doobne', 'kripya', 'turant', 'jaldi', 'bahut',
  'zyada', 'badh', 'pani', 'nauka', 'zaroorat', 'chahiye', 'wala', 'wali', 'mein', 'mai', 'hum', 'hamara',
  'mera', 'meri', 'koi', 'sab', 'sabhi', 'zakhmi', 'khoon', 'behosh', 'kab', 'kahan', 'se', 'tak', 'par',
]);

const EN_WORDS = new Set([
  'water', 'flood', 'flooded', 'flooding', 'people', 'person', 'trapped', 'stranded', 'injured', 'please',
  'send', 'boat', 'boats', 'help', 'roof', 'house', 'home', 'urgent', 'urgently', 'cyclone', 'bleeding',
  'unconscious', 'children', 'child', 'kids', 'elderly', 'old', 'need', 'needed', 'food', 'drinking',
  'ambulance', 'doctor', 'medical', 'shelter', 'road', 'blocked', 'tree', 'fallen', 'wire', 'electric',
  'current', 'rising', 'inside', 'feet', 'foot', 'my', 'we', 'are', 'is', 'there', 'near', 'at', 'in',
]);

const PEOPLE_NOUNS =
  '(?:jon|jan|joner|log|lok|people|persons?|members?|bachche|kids|children|জন|জনের|লোক|বাচ্চা|लोग|जन|बच्चे|व्यक्ति)';
const NON_PEOPLE_UNITS =
  '(?:feet|foot|ft|meter|meters|metre|cm|inch|inches|hath|haat|baje|pm|am|gate|ward|house no|barir no|no|number|ফুট|হাত|मीटर|फीट|बजे)';

function parseNumberToken(token: string): number | null {
  const clean = token.toLowerCase().trim();
  if (/^\d+$/.test(clean)) {
    const n = parseInt(clean, 10);
    return Number.isFinite(n) ? n : null;
  }
  return NUMBER_WORDS[clean] ?? null;
}

export function detectLanguage(text: string): LanguageInfo {
  const hasBnScript = /[\u0980-\u09FF]/.test(text);
  const hasHiScript = /[\u0900-\u097F]/.test(text);
  const tokens = normalizeForMatching(normalizeIndicDigits(text)).split(' ').filter(Boolean);

  let bnScore = hasBnScript ? 4 : 0;
  let hiScore = hasHiScript ? 4 : 0;
  let enScore = 0;
  let bnRomanHits = 0;
  let hiRomanHits = 0;
  let enHits = 0;

  for (const t of tokens) {
    if (BN_ROMAN.has(t)) { bnScore += 1; bnRomanHits += 1; }
    if (HI_ROMAN.has(t)) { hiScore += 1; hiRomanHits += 1; }
    if (EN_WORDS.has(t)) { enScore += 1; enHits += 1; }
  }

  // Disambiguate shared words (pani/badh/jon etc.) by distinctive markers.
  if (UB(`jol|dhukche|atke|ache|achhe|pathao|amader|bhetore|chader|buro|nouko`).test(text)) bnScore += 2;
  if (UB(`raha|rahi|hai|hain|bhejo|bhejiye|madad|bachao|fasa|fase|chhat|andar|mein`).test(text)) hiScore += 2;
  if (UB(`the|please|urgent|help|send|trapped|people|injured|water`).test(text)) enScore += 1.5;

  const rawScores: Array<{ lang: 'bn' | 'hi' | 'en'; score: number }> = [
    { lang: 'bn', score: bnScore },
    { lang: 'hi', score: hiScore },
    { lang: 'en', score: enScore },
  ];
  const scores: Array<{ lang: 'bn' | 'hi' | 'en'; score: number }> = [...rawScores].sort((a, b) => b.score - a.score);

  const detected = scores.filter((s) => s.score > 0).map((s) => s.lang);
  const top = scores[0];
  const second = scores[1];
  let primary: LanguageInfo['primary'] = top.score > 0 ? top.lang : 'en';
  if (top.score > 0 && second.score >= Math.max(1.5, top.score * 0.45) && top.lang !== second.lang) {
    primary = 'mixed';
  }

  let script: LanguageInfo['script'] = 'latin';
  if (hasBnScript && (hasHiScript || enHits + bnRomanHits + hiRomanHits >= 2)) script = 'mixed';
  else if (hasBnScript) script = 'bengali';
  else if (hasHiScript && (enHits + bnRomanHits + hiRomanHits >= 2)) script = 'mixed';
  else if (hasHiScript) script = 'devanagari';

  const names: Record<string, string> = { bn: 'Bengali', hi: 'Hindi', en: 'English' };
  const label =
    primary === 'mixed'
      ? `Code-mixed (${detected.slice(0, 2).map((d) => names[d]).join(' + ')})`
      : `${names[primary]}${script === 'latin' && primary !== 'en' ? ' (Romanized)' : ''}`;

  return { primary, detected: detected.length ? detected : ['en'], script, label };
}

interface PeopleExtraction {
  count: number | null;
  evidence: string | null;
  isLowerBound: boolean;
}

export function extractPeopleCount(text: string): PeopleExtraction {
  const digitText = normalizeIndicDigits(text);
  const lower = digitText.toLowerCase();

  // 1) Range pattern: "10-12 jon", "5 to 8 people" -> upper bound (conservative for rescue capacity).
  const rangeRe = new RegExp(`(\\d{1,5})\\s*(?:-|–|to|theke|se)\\s*(\\d{1,5})\\s*${PEOPLE_NOUNS}`, 'gi');
  const rangeMatch = rangeRe.exec(lower);
  if (rangeMatch) {
    const high = Math.max(parseInt(rangeMatch[1], 10), parseInt(rangeMatch[2], 10));
    if (high > 0 && high <= 100000) {
      return { count: high, evidence: text.slice(rangeMatch.index, rangeMatch.index + rangeMatch[0].length), isLowerBound: false };
    }
  }

  // 2) "more than / over / above N people" -> lower bound
  const overRe = new RegExp(`(?:more than|over|above|besi|beshi|upore|jyada|zyada|अधिक|বেশি)\\s+(\\d{1,5}|[a-z\\u0900-\\u097F\\u0980-\\u09FF]+)\\s*${PEOPLE_NOUNS}`, 'gi');
  const overMatch = overRe.exec(lower);
  if (overMatch) {
    const n = parseNumberToken(overMatch[1]);
    if (n && n > 0) {
      return { count: n, evidence: text.slice(overMatch.index, overMatch.index + overMatch[0].length), isLowerBound: true };
    }
  }

  // 3) "<num> people-noun" (ensure num isn't water depth / time / gate).
  const beforeRe = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(\\d{1,5}|[a-z\\u0900-\\u097F\\u0980-\\u09FF]+)\\s*${PEOPLE_NOUNS}(?![\\p{L}\\p{M}])`, 'giu');
  let m: RegExpExecArray | null;
  while ((m = beforeRe.exec(lower)) !== null) {
    const n = parseNumberToken(m[1]);
    if (n !== null && n > 0 && n <= 100000) {
      return { count: n, evidence: text.slice(m.index, m.index + m[0].length), isLowerBound: false };
    }
  }

  // 4) "people-noun <num>" e.g. "log 8 fase hain"
  const afterRe = new RegExp(`(?<![\\p{L}\\p{M}])${PEOPLE_NOUNS}\\s+(\\d{1,5}|[a-z\\u0900-\\u097F\\u0980-\\u09FF]+)(?![\\p{L}\\p{M}])(?!\\s*${NON_PEOPLE_UNITS})`, 'giu');
  while ((m = afterRe.exec(lower)) !== null) {
    const n = parseNumberToken(m[1]);
    if (n !== null && n > 0 && n <= 100000) {
      return { count: n, evidence: text.slice(m.index, m.index + m[0].length), isLowerBound: false };
    }
  }

  // 5) "we are N" / "amra N" / "hum N"
  const weAre = /(?<![\p{L}])(?:we are|amra|hum|ham)\s+(\d{1,5}|[a-z]+)(?![\p{L}])/iu.exec(lower);
  if (weAre) {
    const n = parseNumberToken(weAre[1]);
    if (n && n > 0) return { count: n, evidence: text.slice(weAre.index, weAre.index + weAre[0].length), isLowerBound: false };
  }

  // 5b) Explicit singular family member / person cue ("my father is unconscious", "ekjon behosh")
  const singularCue = /(?<![\p{L}\p{M}])(my father|my mother|my husband|my wife|my son|my daughter|one person|amar baba|amar ma|mera pita|meri maa|ekjon|একজন|एक व्यक्ति)(?![\p{L}\p{M}])/iu.exec(text);
  if (singularCue) {
    return { count: 1, evidence: singularCue[0], isLowerBound: false };
  }

  // 6) Explicit first-person singular ONLY when no plural family/group cue exists.
  const hasPluralSelf = UB(`amra|we are|my family|amader poribar|hamara parivar|hum sab|we all|আমরা|हम सब`).test(lower);
  if (!hasPluralSelf && UB(`i am|ami|main|आमी|আমি|मैं`).test(lower) && UB(`trapped|stuck|atke|fasa|phasa|alone|ekla|अकेला|একা`).test(lower)) {
    const match = UB(`trapped|stuck|atke|fasa|phasa|alone|ekla|अकेला|একা`).exec(text)!;
    return { count: 1, evidence: match[0], isLowerBound: false };
  }

  return { count: null, evidence: null, isLowerBound: false };
}

function findEvidence(text: string, pattern: RegExp): string | null {
  const m = pattern.exec(text);
  return m ? m[0] : null;
}

export function localExtract(maskedText: string): Extraction {
  const digitText = normalizeIndicDigits(maskedText);
  const lower = digitText.toLowerCase();
  const language = detectLanguage(maskedText);

  const suspicionFlags: string[] = [];
  let suspicionScore = 0;

  // Prank / joke / test indicators
  const prankPattern = UB(`zombie|zombies|alien|aliens|ufo|just testing|test message|testing 123|prank|joke|maza[k]?|mojak|lol+|lmao|haha+|hehe+|masti|timepass`);
  if (prankPattern.test(lower)) {
    suspicionFlags.push('prank_or_test_language');
    suspicionScore += 0.65;
  }
  if (UB(`buy crypto|best offer|click here|earn money|discount code|lottery|prize winner|subscribe now|loan approval|crypto`).test(lower)) {
    suspicionFlags.push('promotional_spam');
    suspicionScore += 0.75;
  }
  if (UB(`(?:100000|99999|\d{6,})\s*(?:people|jon|log)`).test(lower)) {
    suspicionFlags.push('implausible_headcount');
    suspicionScore += 0.6;
  }
  const alphaChars = (maskedText.match(/[\p{L}]/gu) ?? []).length;
  if (alphaChars < 3) {
    suspicionFlags.push('unclear_or_nonverbal');
    suspicionScore += 0.35;
  }
  const noWater = UB(`no water|jol nei|pani nahi|pani nahin|जल নেই|পানি নেই|पानी नहीं`).test(lower);
  const deepWater = UB(`\d{2,}\s*(?:feet|ft)|10\s*feet|ghore jol|ghar ke andar pani|घर में पानी|ঘরে জল`).test(lower);
  if (noWater && deepWater) {
    suspicionFlags.push('contradictory_water_claim');
    suspicionScore += 0.5;
  }
  suspicionScore = Math.min(1, suspicionScore);
  const suspicion: SuspicionInfo = {
    isSuspicious: suspicionScore >= 0.4,
    score: suspicionScore,
    flags: suspicionFlags,
  };

  // Gazetteer grounding (authoritative)
  const gaz = matchGazetteer(maskedText);
  const location = gaz ? placeToLocation(gaz.place, gaz.evidence, gaz.evidence) : { ...UNKNOWN_LOCATION };

  // People count
  const people = extractPeopleCount(maskedText);

  // Vulnerable groups
  const vulnerableGroups: VulnerableGroup[] = [];
  const vulnPatterns: Array<[VulnerableGroup, RegExp]> = [
    ['infants', UB(`infant|newborn|nobo jatok|শিশু|নবজাতক|शिशु|नवजात`)],
    ['children', UB(`bacha|bachcha|bachche|chele|meye|children|child|kids|বাচ্চা|ছেলে|मेये|बच्चे|बच्चा|बालक`)],
    ['elderly', UB(`buro|buri|burha|budha|elderly|old man|old woman|বৃদ্ধ|বুড়ো|बुजुर्ग|बूढ़े`)],
    ['pregnant', UB(`pregnant|gorbhoboti|garbhavati|গর্ভবতী|गर्भवती`)],
    ['disabled', UB(`disabled|wheelchair|protibondhi|divyang|প্রতিবন্ধী|दिव्यांग|अपंग`)],
  ];
  for (const [group, re] of vulnPatterns) {
    if (re.test(lower)) vulnerableGroups.push(group);
  }

  // Injuries
  const critInjuryRe = UB(`unconscious|not breathing|behosh|acetan|sense nei|hos nei|severe bleeding|heavy bleeding|bleeding heavily|current kheye|shock kheye|(?:jon|buro|buri|log|patient|person|people|manush)\\s+critical|critical condition|গুরুতর আহত|गंभीर घायल|khoop rokto|khoon bah|bleeding badly|heart attack|drowning|dubche|doob raha|doob rahe|electrocuted|current legeche|current shock|critical condition|ডুবছে|অজ্ঞান|রক্তপাত|বিদ্যুৎস্পৃষ্ট|बेहोश|डूब|बिजली का झटका|खून बह`);
  const seriousInjuryRe = UB(`injured|injury|ahoto|chot|jakhm|zakhmi|zakhmi hai|hurt|fracture|haddi bhenge|pa bhenge|haat bhenge|leg broken|hand broken|cut badly|blood|rakta|rokto|serious|आहত|আহত|চোট|রক্ত|घायल|जख्मी|चोट|फ्रैक्चर`);
  const minorInjuryRe = UB(`minor injury|minor cut|minor wound|cut on hand|cut on leg|bruise|scrape|halka chot|chhoto chot|halka jakhm|छोटी चोट|हल्की चोट`);
  const noInjuryRe = UB(`no injuries|nobody injured|keu ahoto nei|sabai thik ache|sobai safe|soboka safe|soboka thik|koi injured nahi|sab safe|all safe|কেউ আহত নেই|कोई घायल नहीं`);

  let injurySeverity: Extraction['injuries']['severity'] = 'unknown';
  let injuryEvidence: string | null = null;
  const injuryTypes: string[] = [];

  if (noInjuryRe.test(lower) && !critInjuryRe.test(lower)) {
    injurySeverity = 'none';
    injuryEvidence = findEvidence(maskedText, noInjuryRe);
  } else if (critInjuryRe.test(lower)) {
    injurySeverity = 'critical';
    injuryEvidence = findEvidence(maskedText, critInjuryRe);
    if (/drowning|dubche|doob|ডুব|डूब/i.test(injuryEvidence ?? '')) injuryTypes.push('drowning');
    else if (/bleed|blood|rokto|khoon|रक্ত|खून/i.test(injuryEvidence ?? '')) injuryTypes.push('severe_bleeding');
    else if (/electrocut|current|shock|বিদ্যুৎ|बिजली/i.test(injuryEvidence ?? '')) injuryTypes.push('electrocution');
    else if (/unconscious|behosh|acetan|hos nei|অজ্ঞান|बेहोश/i.test(injuryEvidence ?? '')) injuryTypes.push('unconscious');
    else if (/breathing/i.test(injuryEvidence ?? '')) injuryTypes.push('respiratory_distress');
    else injuryTypes.push('life_threatening');
  } else if (
    UB(`kina janina|kina jani na|hoyeche kina|injured kina|pata nahi|malum nahi|জানিনা|पता नहीं`).test(lower) &&
    UB(`ahoto|injured|chot|hurt|jakhm|আহত|चोट|घायल`).test(lower)
  ) {
    injurySeverity = 'unknown';
    injuryEvidence = findEvidence(maskedText, UB(`kina janina|hoyeche kina|pata nahi|জানিনা|पता नहीं`));
  } else if (minorInjuryRe.test(lower)) {
    injurySeverity = 'minor';
    injuryEvidence = findEvidence(maskedText, minorInjuryRe);
    injuryTypes.push('minor_trauma');
  } else if (seriousInjuryRe.test(lower)) {
    injurySeverity = 'serious';
    injuryEvidence = findEvidence(maskedText, seriousInjuryRe);
    if (/fracture|broken|bhenge|फ्रैक्चर/i.test(lower)) injuryTypes.push('fracture_or_trauma');
    else if (/blood|rakta|rokto|রক্ত/i.test(lower)) injuryTypes.push('bleeding');
    else injuryTypes.push('physical_injury');
  }

  let injuryCount: number | null = null;
  if (injurySeverity === 'none') {
    injuryCount = 0;
  } else if (injuryEvidence) {
    const idx = lower.indexOf(injuryEvidence.toLowerCase());
    const windowStart = Math.max(0, idx - 28);
    const windowEnd = Math.min(lower.length, idx + injuryEvidence.length + 12);
    const nearby = lower.slice(windowStart, windowEnd);
    const countMatch = /(?<![\p{L}\p{N}])(\d{1,4}|[a-z\u0900-\u097F\u0980-\u09FF]+)\s*(?:jon|log|people|জন|लोग)(?![\p{L}])/iu.exec(nearby);
    if (countMatch) {
      const n = parseNumberToken(countMatch[1]);
      if (n !== null && n > 0) injuryCount = n;
    } else if (UB(`my father|my mother|amar baba|amar ma|mera pita|meri maa|ekjon|ek jan|one person`).test(nearby)) {
      injuryCount = 1;
    }
  }

  // Hazards — neutralize potable-water & receding-water phrases before flood-hazard matching
  // so "peene ka pani chahiye" (drinking water needed) isn't itself an active flood hazard.
  const hazardText = lower
    .replace(UB(`peene ka pani|pine ka pani|peene ka paani|drinking water|khabar jol|jol khabar|পানীয় জল|খাবার জল|पीने का पानी|पीने के पानी`), ' potable_supply ')
    .replace(UB(`pani kome geche|paani kam ho gaya|jol kome geche|jol neme geche|water receded|water receding|water level down|জল কমে গেছে|पानी कम हो गया`), ' water_receded ');

  const recedingWater = /water_receded/.test(hazardText);
  const onAnyRoof = UB(`(?:on|onto|up on)\\s+(?:[a-z]+\\s+){0,2}roof|rooftop|school roof|warehouse roof|hotel er chade`).test(hazardText);
  const ambulanceAccessOnly = UB(`ambulance aana mushkil|ambulance atke|ambulance stuck|অ্যাম্বুলেন্স আটকে|ambulance cannot reach`).test(hazardText);

  const hazards = new Set<HazardType>();
  if (UB(`embankment|badh bhenge|baadh tuta|baandh toot|badh e fatav|badh fata|badh topkacche|badh e jol topkacche|storm surge|jolochchhash|surge|বাঁধ ভেঙে|বাঁধে ফাটল|জলোচ্ছাস|[बব][ाা][ंँঁ]ধ`).test(hazardText)) hazards.add('storm_surge');
  if (UB(`wire|live wire|electric|biddut|current|tar pore|bijli|বিদ্যুৎ|তার|बिजली|तार`).test(hazardText) && /(shock|pore|fallen|water|jol|pani|lege|kheye|झटका|চাপা)/i.test(hazardText)) hazards.add('electrocution');
  if (UB(`collapse|collapsed|chad bhenge|chhat gir|ghor bhenge|ghar gir|barir chad bhenge|bhenge geche|dhose|roof blown|chala ure|छत उड़|घर गिर|ছাদ ভেঙে|ঘর ভেঙে|ধসে`).test(hazardText)) hazards.add('structural_collapse');
  if (UB(`trapped|stranded|stuck|atke|atka|fasa|fase|phase|phasa|chader upore|chhat par|on roof|আটকে|ফাঁস|फंसे|फंसा|छत पर`).test(hazardText) || (onAnyRoof && (people.count ?? 0) > 0)) hazards.add('trapped');
  if (UB(`flood|floodwater|flooded|flooding|waterlog|waterlogging|water rising|rising water|water entered|water inside|submerged|jol|jole|joler|pani|paani|banya|bannya|বন্যা|জল|बाढ़|पानी|जल`).test(hazardText)) hazards.add('flood');
  if (UB(`cyclone|ghurnijhor|ghurni|toofan|tufan|storm|jhor|jhawr|hawa khub jor|strong wind|high wind|heavy wind|ঘূর্ণিঝড়|ঝড়|तूफान|चक्रवात`).test(hazardText)) hazards.add('cyclone');
  if (UB(`landslide|dhus|ভূমিধস|भूस्खलन`).test(hazardText)) hazards.add('landslide');
  if (UB(`fire|agun|aag|আগুন|आग`).test(hazardText)) hazards.add('fire');
  if (
    UB(`heart attack|asthma|oxygen|not breathing|unconscious|behosh|drowning|dubche|doob raha|doob rahe|ডুবছে|अজ্ঞान|অজ্ঞান|बेहोश|डूब|snakebite|sap kamre|সাপে কামড়|सांप`).test(hazardText) ||
    (UB(`ambulance`).test(hazardText) && !ambulanceAccessOnly && (injurySeverity !== 'unknown' || UB(`patient|injured|behosh|unconscious|bleeding|rokto|khoon|emergency`).test(hazardText))) ||
    injurySeverity === 'critical' ||
    injurySeverity === 'serious'
  ) hazards.add('medical_emergency');
  if (UB(`road blocked|rasta bondho|rasta band|rasta pura band|road closed|tree fallen|gach pore|ped gir|ped gira|bridge|culvert|power cut|power nei|current nei|no electricity|सड़क जाम|पेड़ गिर|রাস্তা বন্ধ|গাছ পড়ে|বিদ্যুৎ নেই`).test(hazardText)) hazards.add('infrastructure');
  const isInquiry = UB(`kobe|kobe jabe|when will|where is|kab tak|kab aayega|weather|forecast|radio|helpline|hotline|list of shelters|shelter list|ki khobor|कब तक|मौसम|কবে`).test(hazardText);
  const concreteIncident = Array.from(hazards).some((h) => h !== 'cyclone');
  const inquiryOnly = isInquiry && !concreteIncident;
  if (inquiryOnly) {
    hazards.clear();
    hazards.add('inquiry');
  }
  if (hazards.size === 0) hazards.add(alphaChars >= 3 ? 'other' : 'unknown');

  // Resources needed
  const resourceMap = new Map<ResourceType, ResourceNeed>();
  const addResource = (type: ResourceType, note: string, quantity: number | null = null) => {
    if (!resourceMap.has(type)) resourceMap.set(type, { type, quantity, note });
  };

  if (!inquiryOnly) {
  if (UB(`boat|boats|nouko|nauko|nauka|nao|নৌকা|बोट|नाव`).test(lower)) addResource('boat', 'Explicitly requested in message');
  if (UB(`rescue team|ndrf|sdrf|civil defence|uddhar|उद्धार|উদ্ধার`).test(lower)) addResource('rescue_team', 'Explicitly requested in message');
  if (UB(`ambulance|108|অ্যাম্বুলেন্স|एम्बुलेंस`).test(lower)) addResource('ambulance', 'Explicitly requested in message');
  if (UB(`doctor|daktar|osudh|oushodh|medicine|dawa|first aid|oxygen|চিকিৎসা|ঔষধ|ডাক্তার|दवाई|डॉक्टर`).test(lower)) addResource('medical_team', 'Explicitly requested in message');
  if (UB(`khabar|khana|food|ration|chira|chire|gur|biscuit|খাবার|চিড়া|खाना|राशन`).test(lower)) addResource('dry_food', 'Explicitly requested in message');
  if (UB(`drinking water|khabar jol|jol khabar|pani pene|pine ka pani|clean water|safe water|পানীয় জল|खাবার জল|पीने का पानी`).test(lower)) addResource('drinking_water', 'Explicitly requested in message');
  if (UB(`shelter|asroy|ashray|relief camp|আশ্রয়|शेल्टर|आश्रय`).test(lower)) addResource('shelter', 'Explicitly requested in message');
  if (UB(`sandbag|sand bag|bali bag|bastabhorti|বালির বস্তা|रेत की बोरी`).test(lower)) addResource('sandbags', 'Explicitly requested in message');
  if (UB(`pump|dewater|পাম্প|पंप`).test(lower)) addResource('pump', 'Explicitly requested in message');
  if (UB(`generator|জেনারেটর|जनरेटर`).test(lower)) addResource('power_generator', 'Explicitly requested in message');

  }

  // Directly implied life-safety needs (documented as implied, never fabricated quantities)
  if ((hazards.has('trapped') && (hazards.has('flood') || hazards.has('storm_surge'))) || /dubche|drowning|doob/i.test(lower)) {
    addResource('boat', 'Implied: people stranded/trapped in floodwater');
    addResource('rescue_team', 'Implied: water rescue required');
  }
  if (hazards.has('trapped') && hazards.has('structural_collapse')) {
    addResource('rescue_team', 'Implied: collapsed structure extraction');
  }
  if (injurySeverity === 'critical' || injurySeverity === 'serious' || hazards.has('medical_emergency')) {
    addResource('ambulance', 'Implied: injury/medical emergency reported');
    addResource('medical_team', 'Implied: medical assessment needed');
  }

  // Urgency
  let urgency: UrgencyLevel = 'Low';
  let urgencyEvidence: string | null = null;

  const risingWaterInside = UB(`jol dhukche|jol barche|jol gale|jol komche na|জল ঢুকছে|जल ঢুকছে|জল বাড়ছে|जल ढुक|water rising|rising fast|floodwater rising|pani badh raha|pani ghar ke andar|ghore jol|waist deep|koma|gale|গলা|কোমর|घर में पानी|पानी बढ़`).test(lower);
  const urgentPlea = UB(`taratari|jaldi|urgent|urgently|turant|as soon as possible|please help|bachao|সাহায্য|तुरंत|जल्दी|बचाओ`).test(lower);

  if (
    injurySeverity === 'critical' ||
    hazards.has('electrocution') ||
    (hazards.has('structural_collapse') && (hazards.has('trapped') || (people.count ?? 0) > 0)) ||
    (hazards.has('storm_surge') && (hazards.has('trapped') || risingWaterInside || vulnerableGroups.length > 0))
  ) {
    urgency = 'Critical';
    urgencyEvidence = injuryEvidence ?? findEvidence(maskedText, UB(`electrocuted|current|badh bhenge|collapse|trapped|atke|fasa|ডুব|डूब`));
  } else if (
    hazards.has('trapped') ||
    hazards.has('storm_surge') ||
    (hazards.has('flood') && risingWaterInside) ||
    injurySeverity === 'serious' ||
    (hazards.has('flood') && vulnerableGroups.length > 0) ||
    hazards.has('medical_emergency')
  ) {
    urgency = 'High';
    urgencyEvidence = findEvidence(maskedText, UB(`trapped|atke|fasa|jol dhukche|pani badh raha|ghore jol|injured|ahoto|buro|bacha`)) ?? injuryEvidence;
    // Escalate trapped + children/elderly + rising water to Critical
    if (hazards.has('trapped') && risingWaterInside && (vulnerableGroups.length > 0 || (people.count ?? 0) >= 5)) {
      urgency = 'Critical';
    }
  } else if (
    hazards.has('flood') ||
    hazards.has('structural_collapse') ||
    hazards.has('infrastructure') ||
    hazards.has('cyclone') ||
    resourceMap.has('dry_food') ||
    resourceMap.has('drinking_water') ||
    resourceMap.has('shelter') ||
    injurySeverity === 'minor'
  ) {
    urgency = 'Medium';
    urgencyEvidence = findEvidence(maskedText, UB(`jol|pani|flood|khabar|food|water|shelter|gach pore|road blocked|cyclone|jhor`));
    if (urgentPlea && hazards.has('flood') && UB(`rising fast|jol barche|pani badh raha|rapidly`).test(lower)) {
      urgency = 'High';
    }
  } else if (hazards.has('inquiry')) {
    urgency = 'Low';
    urgencyEvidence = findEvidence(maskedText, UB(`kobe|when will|kab tak|weather|radio|helpline`));
  } else if (hazards.has('unknown') || alphaChars < 3) {
    urgency = 'Unknown';
  }

  if (
    hazards.size === 1 &&
    hazards.has('cyclone') &&
    injurySeverity === 'none' &&
    resourceMap.size === 0
  ) {
    urgency = 'Low';
  }

  if (
    recedingWater &&
    !hazards.has('trapped') &&
    injurySeverity !== 'critical' &&
    injurySeverity !== 'serious' &&
    resourceMap.size === 0
  ) {
    urgency = 'Low';
    hazards.clear();
    hazards.add('inquiry');
  }

  if (suspicion.isSuspicious && (suspicion.flags.includes('prank_or_test_language') || suspicion.flags.includes('promotional_spam')) && injurySeverity !== 'critical' && !hazards.has('trapped')) {
    urgency = 'Low';
  }

  // Confidence calibration
  let confidence = 0.78;
  if (gaz?.method === 'exact') confidence += 0.12;
  else if (gaz?.method === 'fuzzy') confidence += 0.02;
  else if (!hazards.has('inquiry') && urgency !== 'Low') confidence -= 0.25;
  if (people.count !== null) confidence += 0.04;
  if (urgency === 'Unknown' || hazards.has('unknown')) confidence -= 0.35;
  if (hazards.has('other') && !gaz) confidence -= 0.25;
  if (suspicion.score > 0) confidence -= suspicion.score * 0.4;
  if (suspicion.flags.includes('unclear_or_nonverbal')) confidence -= 0.25;
  confidence = Math.max(0.15, Math.min(0.95, Number(confidence.toFixed(2))));

  // Operator reason
  const parts: string[] = [];
  if (urgency === 'Critical' || urgency === 'High') {
    const triggers: string[] = [];
    if (hazards.has('trapped')) triggers.push('people trapped/stranded');
    if (risingWaterInside) triggers.push('water rising inside/rapidly');
    if (injurySeverity === 'critical') triggers.push(`critical injury/medical sign ("${injuryEvidence}")`);
    else if (injurySeverity === 'serious') triggers.push(`injuries reported ("${injuryEvidence}")`);
    if (hazards.has('electrocution')) triggers.push('live electrical hazard');
    if (hazards.has('structural_collapse')) triggers.push('structural collapse');
    if (hazards.has('storm_surge')) triggers.push('embankment breach / surge');
    if (vulnerableGroups.length) triggers.push(`vulnerable present (${vulnerableGroups.join(', ')})`);
    parts.push(`${urgency}: ${triggers.length ? triggers.join('; ') : 'urgent distress reported'}.`);
  } else if (urgency === 'Medium') {
    parts.push(`Medium: ${Array.from(hazards).join('/')} without confirmed immediate life-threat${resourceMap.size ? `; needs ${Array.from(resourceMap.keys()).join(', ')}` : ''}.`);
  } else if (urgency === 'Low') {
    parts.push(suspicion.isSuspicious ? 'Low priority: likely prank/test/non-actionable message pending review.' : 'Low: general inquiry or non-urgent information.');
  } else {
    parts.push('Urgency unknown: message is too short/unclear to classify safely.');
  }

  if (gaz) {
    parts.push(`Location grounded from "${gaz.evidence}" (${gaz.place.name})${gaz.method === 'fuzzy' ? ' [typo-tolerant match]' : ''}.`);
  } else if (!hazards.has('inquiry')) {
    parts.push('Location unknown — do not merge or plot; verify with caller.');
  }
  if (people.count !== null) {
    parts.push(`${people.isLowerBound ? 'At least ' : ''}${people.count} people stated ("${people.evidence}").`);
  }
  if (suspicion.flags.length) {
    parts.push(`Flagged: ${suspicion.flags.join(', ')}.`);
  }

  return {
    language,
    location,
    peopleCount: people.count,
    vulnerableGroups,
    injuries: {
      count: injuryCount,
      severity: injurySeverity,
      types: injuryTypes,
      evidence: injuryEvidence,
    },
    hazards: Array.from(hazards),
    resourcesNeeded: Array.from(resourceMap.values()),
    urgency,
    confidence,
    reason: parts.join(' '),
    suspicion,
    evidenceSpans: {
      location: gaz?.evidence ?? null,
      people: people.evidence,
      injuries: injuryEvidence,
      urgency: urgencyEvidence,
    },
  };
}
