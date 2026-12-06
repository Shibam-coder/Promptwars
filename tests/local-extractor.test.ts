import { describe, it, expect } from 'vitest';
import { localExtract, detectLanguage, extractPeopleCount } from '@/server/agents/local-extractor';

describe('Multilingual language detection', () => {
  it('detects romanized Bengali', () => {
    expect(detectLanguage('Haldia dock e jol dhukche, amader 8 jon atke ache').primary).toBe('bn');
  });
  it('detects romanized Hindi', () => {
    expect(detectLanguage('namkhana mein pani badh raha hai ghar ke andar, bachao madad').primary).toBe('hi');
  });
  it('detects Bengali script', () => {
    const info = detectLanguage('নামখানায় বাঁধ ভেঙে জল ঢুকছে, ১০ জন আটকে আছে');
    expect(info.primary).toBe('bn');
    expect(info.script).toBe('bengali');
  });
  it('detects Devanagari Hindi', () => {
    const info = detectLanguage('हल्दिया में पानी बढ़ रहा है, 5 लोग छत पर फंसे हैं');
    expect(info.primary).toBe('hi');
    expect(info.script).toBe('devanagari');
  });
  it('detects code-mixed Bangla-English', () => {
    expect(detectLanguage('Please send boat urgently, Haldia te amader 12 jon atke ache').primary).toBe('mixed');
  });
});

describe('People count extraction (no guessing)', () => {
  it('extracts explicit counts across scripts and romanized words', () => {
    expect(extractPeopleCount('12 jon chader upore').count).toBe(12);
    expect(extractPeopleCount('নামখানায় ১০ জন আটকে').count).toBe(10);
    expect(extractPeopleCount('पांच लोग फंसे हैं').count).toBe(5);
    expect(extractPeopleCount('dui jon injured').count).toBe(2);
    expect(extractPeopleCount('we are 7 trapped').count).toBe(7);
  });
  it('uses upper bound of ranges and flags lower-bound quantifiers', () => {
    expect(extractPeopleCount('10-15 people on roof').count).toBe(15);
    const over = extractPeopleCount('more than 20 people in shelter');
    expect(over.count).toBe(20);
    expect(over.isLowerBound).toBe(true);
  });
  it('never confuses water depth, gate numbers or time with headcount', () => {
    expect(extractPeopleCount('Gate 3 e 4 feet jol').count).toBeNull();
    expect(extractPeopleCount('waterlogging 3 feet on road at 8 pm').count).toBeNull();
  });
  it('keeps unknown headcount null when unspecified', () => {
    expect(extractPeopleCount('Haldia te onek jol, khabar pathao').count).toBeNull();
    expect(extractPeopleCount('We are all trapped on the roof in Digha').count).toBeNull();
  });
});

describe('Local extraction engine', () => {
  it('extracts Critical trapped flood report with gazetteer-grounded location and elderly vulnerability', () => {
    const ex = localExtract('Haldia dock gate 3 e jol dhukche, 12 jon chader upore atke ache, 2 jon buro critical, boat pathao!! 🙏');
    expect(ex.location.canonicalKey).toBe('haldia_dock');
    expect(ex.location.lat).toBeCloseTo(22.0467);
    expect(ex.peopleCount).toBe(12);
    expect(ex.vulnerableGroups).toContain('elderly');
    expect(ex.hazards).toEqual(expect.arrayContaining(['flood', 'trapped']));
    expect(ex.resourcesNeeded.map((r) => r.type)).toContain('boat');
    expect(ex.urgency).toBe('Critical');
    expect(ex.evidenceSpans.location).toBeTruthy();
    expect(ex.evidenceSpans.people).toBeTruthy();
  });

  it('keeps missing location strictly null and lowers confidence on panic message', () => {
    const ex = localExtract('pani badh raha hai ghar ke andar, kahan ho sab 😭😭 bachao');
    expect(ex.location.canonicalKey).toBeNull();
    expect(ex.location.lat).toBeNull();
    expect(ex.location.lng).toBeNull();
    expect(ex.location.normalizedName).toBeNull();
    expect(ex.location.precision).toBe('unknown');
    expect(ex.peopleCount).toBeNull();
    expect(ex.urgency).toBe('High');
    expect(ex.confidence).toBeLessThan(0.65);
  });

  it('handles medium relief request without inventing headcount or injuries', () => {
    const ex = localExtract('Namkhana te onek jol, khabar jol pathiye din');
    expect(ex.location.canonicalKey).toBe('namkhana');
    expect(ex.peopleCount).toBeNull();
    expect(ex.injuries.severity).toBe('unknown');
    expect(ex.injuries.count).toBeNull();
    expect(ex.resourcesNeeded.map((r) => r.type)).toEqual(expect.arrayContaining(['drinking_water', 'dry_food']));
    expect(ex.urgency).toBe('Medium');
  });

  it('classifies general inquiry as Low with empty resources', () => {
    const ex = localExtract('hello cyclone kobe jabe? radio te ki bollo');
    expect(ex.urgency).toBe('Low');
    expect(ex.hazards).toContain('inquiry');
    expect(ex.resourcesNeeded).toHaveLength(0);
  });

  it('flags pranks and emoji-only reports as suspicious and low confidence', () => {
    const prank = localExtract('zombie flood in Haldia lol just testing 😂');
    expect(prank.suspicion.isSuspicious).toBe(true);
    expect(prank.confidence).toBeLessThan(0.65);
    const emoji = localExtract('😭😭🙏');
    expect(emoji.suspicion.isSuspicious || emoji.confidence < 0.4).toBe(true);
    expect(emoji.urgency).toBe('Unknown');
  });

  it('grounds typos via gazetteer fuzzy match without inventing coordinates', () => {
    const ex = localExtract('Holdia te jol dhukche 6 jon atke');
    expect(ex.location.canonicalKey).toBe('haldia_township');
    expect(ex.peopleCount).toBe(6);
  });

  it('does NOT ground unknown villages into nearest city', () => {
    const ex = localExtract('Bheramari char er kache 4 jon atke ache');
    expect(ex.location.canonicalKey).toBeNull();
    expect(ex.location.lat).toBeNull();
  });
});
