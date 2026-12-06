export interface PiiMaskResult {
  text: string;
  count: number;
  types: string[];
}

interface PiiRule {
  type: string;
  token: string;
  pattern: RegExp;
  groupIndex?: number;
}

/**
 * Order matters: 12-digit government IDs are masked before 10-digit phone numbers.
 * Self-identified personal names are masked after multilingual "my name is" cues while
 * keeping location landmarks and hazard details intact for rescue operations.
 */
const PII_RULES: PiiRule[] = [
  {
    type: 'email',
    token: '[EMAIL_REDACTED]',
    pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
  },
  {
    type: 'upi_id',
    token: '[UPI_REDACTED]',
    pattern: /\b[A-Za-z0-9._-]{2,}@(?:upi|ybl|ibl|axl|paytm|apl|okaxis|okhdfcbank|okicici|oksbi|sbi|kotak|fbl|rbl)\b/gi,
  },
  {
    type: 'govt_id',
    token: '[GOVT_ID_REDACTED]',
    pattern: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g,
  },
  {
    type: 'phone',
    token: '[PHONE_REDACTED]',
    pattern: /(?<!\d)(?:\+?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}(?!\d)/g,
  },
  {
    type: 'phone',
    token: '[PHONE_REDACTED]',
    pattern: /(?<!\d)0(?:33|3224|3228|3210|3222|3229)[\s-]?\d{6,8}(?!\d)/g,
  },
  {
    type: 'url',
    token: '[LINK_REDACTED]',
    pattern: /\bhttps?:\/\/[^\s<>]+|\bwww\.[^\s<>]+\.[a-z]{2,}[^\s<>]*/gi,
  },
];

const NAME_CUE_PATTERN =
  /\b(my name is|mera naam|mere naam|amar naam|amader naam|mora nam|mujhe)\s+([A-Z][a-zA-Z]{2,}(?:\s+[A-Z][a-zA-Z]{2,}){0,1})(?=\s+(?:bol|from|se|theke|achhi|achi|hu|hoon|hai|here|calling|[.,!?])|[.,!?]|$)/gi;

const INDIC_NAME_CUE_PATTERN =
  /(আমার নাম|মোর নাম|मेरा नाम)\s+([\p{L}\p{M}]{2,}(?:\s+[\p{L}\p{M}]{2,}){0,1})/gu;

export function maskPii(input: string): PiiMaskResult {
  let text = input;
  let count = 0;
  const types = new Set<string>();

  for (const rule of PII_RULES) {
    text = text.replace(rule.pattern, (match) => {
      // Avoid masking strings that were already redacted by an earlier rule.
      if (match.includes('_REDACTED]')) return match;
      count += 1;
      types.add(rule.type);
      return rule.token;
    });
  }

  text = text.replace(NAME_CUE_PATTERN, (_full, cue: string) => {
    count += 1;
    types.add('person_name');
    return `${cue} [NAME_REDACTED]`;
  });

  text = text.replace(INDIC_NAME_CUE_PATTERN, (_full, cue: string) => {
    count += 1;
    types.add('person_name');
    return `${cue} [NAME_REDACTED]`;
  });

  return { text, count, types: Array.from(types) };
}
