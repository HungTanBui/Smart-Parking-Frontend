import { describe, it, expect } from 'vitest';
import { safeUrl } from '../NaviChatbot';

describe('safeUrl', () => {
  it('keeps https links', () => {
    expect(safeUrl('https://www.google.com/maps/dir/?api=1&destination=10.7,106.7')).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=10.7,106.7'
    );
  });

  it.each(['javascript:alert(1)', 'data:text/html,<script>1</script>', 'http://example.com', 'not a url', '', null, undefined])(
    'drops %s',
    (url) => {
      expect(safeUrl(url)).toBeUndefined();
    }
  );
});
