const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const ZERO_WIDTH = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g;

function decodeBasicEntities(input: string): string {
  return input
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&');
}

/**
 * Neutralizes XSS vectors and invisible control / bidi-override characters before storage,
 * prompting, or rendering. React additionally escapes text nodes at render time.
 */
export function sanitizeRawInput(raw: string, maxLength = 4000): { text: string; htmlStripped: boolean; hadZeroWidth: boolean } {
  const truncated = raw.slice(0, maxLength);
  const hadZeroWidth = ZERO_WIDTH.test(truncated);
  ZERO_WIDTH.lastIndex = 0;

  const withoutZeroWidth = truncated.replace(ZERO_WIDTH, '');
  const withoutControls = withoutZeroWidth.replace(CONTROL_CHARS, ' ');

  let text = withoutControls;
  let htmlStripped = false;

  // Remove dangerous blocks entirely (script/style/iframe/object contents).
  const blockPattern = /<(script|style|iframe|object|embed|svg|math)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
  if (blockPattern.test(text)) htmlStripped = true;
  blockPattern.lastIndex = 0;
  text = text.replace(blockPattern, ' ');

  // Neutralize javascript:/data:/vbscript: URIs.
  const uriPattern = /\b(javascript|vbscript|data)\s*:/gi;
  if (uriPattern.test(text)) htmlStripped = true;
  uriPattern.lastIndex = 0;
  text = text.replace(uriPattern, 'blocked-scheme:');

  // Strip any HTML/XML tags (double-decode once to catch &lt;script&gt; tricks).
  const decodedOnce = decodeBasicEntities(text);
  const tagPattern = /<\/?[a-zA-Z!][^>]*>/g;
  if (tagPattern.test(decodedOnce)) htmlStripped = true;
  tagPattern.lastIndex = 0;
  text = decodedOnce.replace(tagPattern, ' ');

  // Strip inline event handlers that might survive malformed markup.
  text = text.replace(/\bon\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, ' ');

  // Normalize whitespace while preserving newlines.
  text = text
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { text, htmlStripped, hadZeroWidth };
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Normalizes text for evidence-substring grounding checks (case/diacritic/whitespace tolerant). */
export function normalizeForMatching(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[\u200B-\u200F\uFEFF]/g, '')
    .replace(/[.,!?;:'"“”‘’()[\]{}|/\\\-_—–…]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
