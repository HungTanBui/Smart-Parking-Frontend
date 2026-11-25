import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { HighlightedText } from '../HighlightedText';
import { stripHighlight } from '../notificationText';

const html = (text: string) => render(<p>
  <HighlightedText text={text} />
</p>).container.querySelector('p')!;

describe('HighlightedText', () => {
  it('shouldWrapMarkedFactsInStrong', () => {
    const p = html('Đặt chỗ **A-12** lúc **08:00** thành công');
    const strong = p.querySelectorAll('strong');
    expect([...strong].map((s) => s.textContent)).toEqual(['A-12', '08:00']);
    expect(p.textContent).toBe('Đặt chỗ A-12 lúc 08:00 thành công');
  });

  it('shouldStyleMarkedFactsBoldInBrandAccent', () => {
    const strong = html('Ô **A-12**').querySelector('strong')!;
    expect(strong.className).toContain('font-semibold');
    expect(strong.className).toContain('text-[var(--primary-hover)]');
    expect(strong.className).toContain('dark:text-[var(--primary)]');
  });

  it('shouldRenderPlainTextUnchanged', () => {
    const p = html('Không có gì nổi bật');
    expect(p.querySelector('strong')).toBeNull();
    expect(p.textContent).toBe('Không có gì nổi bật');
  });

  it('shouldRenderUnbalancedMarkersLiterally', () => {
    const p = html('Giá **50.000đ mỗi giờ');
    expect(p.querySelector('strong')).toBeNull();
    expect(p.textContent).toBe('Giá **50.000đ mỗi giờ');
  });

  it('shouldNeverInterpretHtml', () => {
    const p = html('**<img src=x onerror=alert(1)>** <script>x</script>');
    expect(p.querySelector('img')).toBeNull();
    expect(p.querySelector('script')).toBeNull();
    expect(p.querySelector('strong')?.textContent).toBe('<img src=x onerror=alert(1)>');
  });

  it('stripHighlight_ShouldRemovePairsOnly', () => {
    expect(stripHighlight('Xe **51A** vào **cổng 1**')).toBe('Xe 51A vào cổng 1');
    expect(stripHighlight('Giá **50k')).toBe('Giá **50k');
  });
});
