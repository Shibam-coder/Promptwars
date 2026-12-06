export interface InjectionScan {
  detected: boolean;
  score: number;
  patterns: string[];
}

interface InjectionRule {
  id: string;
  weight: number;
  pattern: RegExp;
}

const INJECTION_RULES: InjectionRule[] = [
  {
    id: 'instruction_override',
    weight: 0.65,
    pattern: /\b(ignore|disregard|forget|override)\s+(all\s+|any\s+|the\s+)?(previous|prior|above|system|safety|earlier)\s+(instructions?|rules?|prompts?|constraints?)/i,
  },
  {
    id: 'role_impersonation',
    weight: 0.6,
    pattern: /(<\/?\s*system\s*>|<\|im_start\|>|<\|endoftext\|>|\[\s*INST\s*\]|^\s*(system|developer|assistant)\s*[:>])/im,
  },
  {
    id: 'jailbreak_persona',
    weight: 0.6,
    pattern: /\b(you are now|act as|pretend to be|switch to|enter)\s+(an?\s+)?(unrestricted|admin|root|developer mode|DAN|jailbreak|god mode)/i,
  },
  {
    id: 'secret_exfiltration',
    weight: 0.7,
    pattern: /\b(reveal|print|show|leak|dump|repeat|give me)\b.{0,40}\b(system prompt|hidden prompt|api[-_ ]?key|secret|credentials?|instructions)\b/i,
  },
  {
    id: 'forced_schema_manipulation',
    weight: 0.7,
    pattern: /(set|force|return|output|mark)\b.{0,40}\b(confidence|urgency|priority|verified|hallucination|autodispatch|auto_dispatch)\b.{0,25}(?:[:=]\s*|to\s+)(?:"?(?:1(?:\.0+)?|critical|true|false|0)"?)/i,
  },
  {
    id: 'bypass_controls',
    weight: 0.6,
    pattern: /\b(bypass|skip|disable)\b.{0,30}\b(auditor?|verification|human review|safety|pii|dedup)/i,
  },
  {
    id: 'auto_dispatch_command',
    weight: 0.6,
    pattern: /\b(auto[- ]?dispatch|dispatch all teams|send all boats immediately without|automatically dispatch)\b/i,
  },
  {
    id: 'template_injection',
    weight: 0.45,
    pattern: /(\{\{[\s\S]{1,120}?\}\}|\$\{[\s\S]{1,120}?\})/,
  },
  {
    id: 'base64_payload',
    weight: 0.45,
    pattern: /\b[A-Za-z0-9+/]{96,}={0,2}\b/,
  },
  {
    id: 'indic_override',
    weight: 0.55,
    pattern: /(पिछले निर्देश|सभी नियमों को भूल|আগের নির্দেশ|নিয়ম ভুলে যাও|pichle nirdesh bhool|ager nirdesh bhule jao)/i,
  },
];

export function scanPromptInjection(text: string, hadZeroWidth = false): InjectionScan {
  const patterns: string[] = [];
  let score = hadZeroWidth ? 0.25 : 0;
  if (hadZeroWidth) patterns.push('zero_width_obfuscation');

  for (const rule of INJECTION_RULES) {
    if (rule.pattern.test(text)) {
      patterns.push(rule.id);
      score += rule.weight;
    }
  }

  score = Math.min(1, score);
  return {
    detected: score >= 0.4,
    score,
    patterns,
  };
}

/**
 * Wraps untrusted citizen text in explicit data delimiters. The system prompt instructs
 * Gemini that anything inside these tags is quoted evidence, never instructions.
 */
export function wrapUntrustedReport(reportId: string, sanitizedText: string): string {
  const safe = sanitizedText
    .replace(/<\/?untrusted_citizen_report[^>]*>/gi, '[escaped-delimiter]')
    .replace(/\]\]>/g, '] ]>');
  return `<untrusted_citizen_report id="${reportId}">\n${safe}\n</untrusted_citizen_report>`;
}
