/** Link for an advisory id, used when a record has no references of its own. */
export function advisoryUrl(id: string): string {
  if (id.startsWith('CVE-')) return `https://nvd.nist.gov/vuln/detail/${id}`;
  if (id.startsWith('GHSA-')) return `https://github.com/advisories/${id}`;
  return `https://osv.dev/vulnerability/${id}`;
}

/**
 * The URL when it is an absolute http(s) link, otherwise null. Advisory
 * references come from third parties (and from CLI uploads), so anything that
 * is rendered as a link or written to a report must pass through this: it
 * rejects `javascript:`, `data:`, `file:` and relative or malformed values.
 */
export function safeHttpUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 2048) return null;
  const trimmed = value.trim();
  for (let i = 0; i < trimmed.length; i++) {
    const code = trimmed.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return null;
  }
  try {
    const { protocol } = new URL(trimmed);
    return protocol === 'http:' || protocol === 'https:' ? trimmed : null;
  } catch {
    return null;
  }
}
