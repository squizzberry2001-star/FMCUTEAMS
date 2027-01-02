import { describe, expect, it } from 'vitest';
import {
  applyInlineMarkdownToEscaped,
  escapeRichTextHtml,
  isRichHtmlEmpty,
  sanitizeVisitRichHtml,
} from './VisitRichTextEditor';
import { normalizeCaptionPlainText, toLightweightThumbUrl } from './EvidencePhotoCard';

describe('VisitRichTextEditor security & formatting helpers', () => {
  it('escapes HTML angle brackets and ampersands', () => {
    expect(escapeRichTextHtml('Suhu < 4°C & > 1°C')).toBe('Suhu &lt; 4°C &amp; &gt; 1°C');
  });

  it('converts inline **bold** and *italic* on already-escaped strings without mangling < signs', () => {
    const escaped = escapeRichTextHtml('**Suhu** < 4°C dan *stabil*');
    expect(applyInlineMarkdownToEscaped(escaped)).toBe('<b>Suhu</b> &lt; 4°C dan <i>stabil</i>');
  });

  it('detects empty vs non-empty rich HTML accurately', () => {
    expect(isRichHtmlEmpty('')).toBe(true);
    expect(isRichHtmlEmpty('<div><br></div>')).toBe(true);
    expect(isRichHtmlEmpty('<p>&nbsp;  </p>')).toBe(true);
    expect(isRichHtmlEmpty('<ul><li><br></li></ul>')).toBe(false);
    expect(isRichHtmlEmpty('<b>OK</b>')).toBe(false);
  });

  it('sanitizeVisitRichHtml escapes raw tags safely when DOMParser is unavailable (Node SSR/test fallback)', () => {
    const out = sanitizeVisitRichHtml('<script>alert(1)</script>**Aman**', true);
    expect(out).not.toContain('<script>');
    expect(out).toContain('<b>Aman</b>');
  });
});

describe('EvidencePhotoCard helpers', () => {
  it('strips rich HTML tags into clean multi-line plain text captions', () => {
    const raw = '<div><b>Temuan 1</b><br>Suhu &lt; 4°C &amp; bersih</div>';
    expect(normalizeCaptionPlainText(raw)).toBe('Temuan 1\nSuhu < 4°C & bersih');
  });

  it('leaves plain text untouched (including < signs)', () => {
    expect(normalizeCaptionPlainText('Suhu chiller < 4°C')).toBe('Suhu chiller < 4°C');
  });

  it('downscales bare Google Fife lh3 URLs to =w480 thumbnails and guards __IDB__', () => {
    expect(toLightweightThumbUrl('__IDB__')).toBe('');
    expect(toLightweightThumbUrl('')).toBe('');
    expect(toLightweightThumbUrl('https://lh3.googleusercontent.com/d/1AbCdEfGhIjKlMnOp')).toBe(
      'https://lh3.googleusercontent.com/d/1AbCdEfGhIjKlMnOp=w480'
    );
    expect(toLightweightThumbUrl('https://lh3.googleusercontent.com/d/1AbCdEfGhIjKlMnOp=w2400')).toBe(
      'https://lh3.googleusercontent.com/d/1AbCdEfGhIjKlMnOp=w2400'
    );
  });
});
