import { describe, expect, it } from 'vitest';
import {
  cleanHumanText,
  generateLocalRuleBasedBatchAnalysis,
  generateLocalRuleBasedObservationAnalysis,
  matchHoldingTimeRule,
} from './taroRuleEngine';

describe('cleanHumanText', () => {
  it('strips markdown bold, italic, bullets, and hashtags cleanly', () => {
    const raw = '**Penting**: *Cek suhu*\n- Poin satu\n• Poin dua\n#Catatan';
    expect(cleanHumanText(raw)).toBe('Penting: Cek suhu\nPoin satu\nPoin dua\nCatatan');
  });

  it('returns empty string for non-string inputs', () => {
    expect(cleanHumanText(null)).toBe('');
    expect(cleanHumanText(undefined)).toBe('');
    expect(cleanHumanText(123)).toBe('');
  });
});

describe('matchHoldingTimeRule (R23 standards)', () => {
  it('matches Chicken Parting / Fami Chiki with 4-hour warmer limit', () => {
    const rule = matchHoldingTimeRule('Ayam crispy di warmer sudah lewat jam display');
    expect(rule?.product).toBe('Chicken Parting / Fami Chiki');
    expect(rule?.idealHolding).toContain('4 jam');
  });

  it('matches Korean Corn with 30-minute digital timer thawing rule', () => {
    const rule = matchHoldingTimeRule('Thawing korean corn tanpa timer');
    expect(rule?.product).toBe('Korean Corn');
    expect(rule?.idealHolding).toContain('30 menit');
  });

  it('matches Aneka Oden with 60°C and 10-hour limit', () => {
    const rule = matchHoldingTimeRule('Kuah oden terlalu pekat sejak pagi');
    expect(rule?.product).toBe('Aneka Oden');
    expect(rule?.idealHolding).toContain('10 jam');
    expect(rule?.idealHolding).toContain('60°C');
  });

  it('matches Biang Tea waste-at-closing rule', () => {
    const rule = matchHoldingTimeRule('Sisa biang jasmine tea disimpan di chiller');
    expect(rule?.product).toBe('Biang Black Tea / Jasmine Tea');
    expect(rule?.idealHolding).toContain('12 jam');
    expect(rule?.idealHolding).toContain('HARUS DIBUANG');
  });

  it('returns null for unrelated store topics', () => {
    expect(matchHoldingTimeRule('Crew kasir tidak memakai PIN merah')).toBeNull();
  });
});

describe('generateLocalRuleBasedObservationAnalysis', () => {
  it('classifies grooming/PIN findings under Standar Atribut & Seragam', () => {
    const res = generateLocalRuleBasedObservationAnalysis('Crew kasir tidak memakai PIN peran dan apron kotor', 'QSC');
    expect(res.category).toBe('Standar Atribut & Seragam');
    expect(res.idealCondition).toContain('PIN Merah');
  });

  it('classifies sanitation findings under Kebersihan & Sanitasi', () => {
    const res = generateLocalRuleBasedObservationAnalysis('Kolong meja wastafel kotor dan banyak sampah', 'QSC');
    expect(res.category).toBe('Kebersihan & Sanitasi');
  });

  it('classifies OPI fallback under Operasional Kasir & Barista', () => {
    const res = generateLocalRuleBasedObservationAnalysis('Antrean transaksi kasir lambat saat jam makan siang', 'OPI');
    expect(res.category).toBe('Operasional Kasir & Barista');
  });
});

describe('generateLocalRuleBasedBatchAnalysis', () => {
  it('deduplicates repeated product topics and strips HTML tags from captions', () => {
    const res = generateLocalRuleBasedBatchAnalysis([
      { index: 1, caption: '<b>Ayam parting</b> di warmer lewat 4 jam' },
      { index: 2, caption: 'Fami chiki tidak ditempel jam display' },
      { index: 3, caption: 'Lantai area sales kotor berdebu' },
    ]);
    expect(res.findings).toHaveLength(2);
    expect(res.findings[0].category).toBe('Food Safety & Holding Time');
    expect(res.findings[0].auditFinding).toBe('Ayam parting di warmer lewat 4 jam');
    expect(res.findings[1].category).toBe('Kebersihan & Sanitasi');
    expect(res.summary).toContain('R23');
  });

  it('provides a safe fallback finding when captions have no specific keyword', () => {
    const res = generateLocalRuleBasedBatchAnalysis([
      { index: 1, caption: 'Koordinasi antrean perlu ditingkatkan' },
    ]);
    expect(res.findings).toHaveLength(1);
    expect(res.findings[0].auditFinding).toBe('Koordinasi antrean perlu ditingkatkan');
  });
});
