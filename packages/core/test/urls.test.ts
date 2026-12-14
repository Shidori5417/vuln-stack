import { describe, expect, it } from 'vitest';
import { advisoryUrl, safeHttpUrl } from '../src/advisories/urls.js';

describe('safeHttpUrl', () => {
  it('accepts absolute http(s) URLs unchanged', () => {
    expect(safeHttpUrl('https://nvd.nist.gov/vuln/detail/CVE-2024-1')).toBe(
      'https://nvd.nist.gov/vuln/detail/CVE-2024-1',
    );
    expect(safeHttpUrl('  http://example.com/a?b=1#c ')).toBe('http://example.com/a?b=1#c');
  });

  it('rejects script, data, file and relative links', () => {
    for (const bad of [
      'javascript:alert(1)',
      'JaVaScRiPt:alert(1)',
      ' javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox(1)',
      'file:///etc/passwd',
      'ftp://example.com/x',
      'https://example.com/a\nb',
      '//evil.example/x',
      '/relative/path',
      'not a url',
      '',
    ]) {
      expect(safeHttpUrl(bad), bad).toBeNull();
    }
    expect(safeHttpUrl(undefined)).toBeNull();
    expect(safeHttpUrl(42)).toBeNull();
    expect(safeHttpUrl(`https://example.com/${'a'.repeat(3000)}`)).toBeNull();
  });

  it('still builds advisory links', () => {
    expect(safeHttpUrl(advisoryUrl('CVE-2024-1'))).not.toBeNull();
  });
});
