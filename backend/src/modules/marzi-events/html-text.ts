/**
 * Marzi's event descriptions are HTML (`about_event_html`: p, strong, ul/li,
 * br, entities). The app shows text, so the HTML becomes plain paragraphs and
 * "•" bullets here — tags never reach a resident, and no HTML is rendered.
 */

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  bull: '•',
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, body: string) => {
    if (body.startsWith('#')) {
      const hex = body[1] === 'x' || body[1] === 'X';
      const code = parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : match;
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? match;
  });
}

const BULLET = '• ';

/** HTML → plain paragraphs (blank line between) and bullets (one per line). */
export function htmlToText(html: string | null | undefined): string | null {
  if (!html) return null;
  const marked = html
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li[^>]*>/gi, `\n${BULLET}`)
    .replace(/<\/(p|div|h[1-6]|ul|ol|li|blockquote|section)>/gi, '\n\n')
    .replace(/<[^>]*>/g, '');

  const out: string[] = [];
  let pendingBullet = false;
  for (const raw of decodeEntities(marked).split('\n')) {
    let line = raw.replace(/[ \t ]+/g, ' ').trim();
    if (line === '•') {
      // "<li>" with its text on a later line.
      pendingBullet = true;
      continue;
    }
    if (line === '') {
      if (out.length > 0 && out[out.length - 1] !== '') out.push('');
      continue;
    }
    if (pendingBullet) {
      line = `${BULLET}${line}`;
      pendingBullet = false;
    }
    if (line.startsWith(BULLET)) {
      // A list sits under the line before it, one bullet per line.
      while (out.length > 0 && out[out.length - 1] === '') out.pop();
    }
    out.push(line);
  }
  while (out.length > 0 && out[out.length - 1] === '') out.pop();
  return out.length > 0 ? out.join('\n') : null;
}
