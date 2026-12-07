/** A web link an admin pastes for residents to open. */
export function webLinkError(value: string): string | undefined {
  const link = value.trim();
  if (!link) return undefined;
  try {
    const url = new URL(link);
    if (url.protocol === 'https:' || url.protocol === 'http:') return undefined;
  } catch {
    // Not a URL at all: fall through to the message.
  }
  return 'Paste a web link starting with https://, or leave it blank.';
}
