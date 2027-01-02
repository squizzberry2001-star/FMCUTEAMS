// TARO AI Service - Trainer Asyik Rekan Operasional FamilyMart Indonesia
// Acuan Resmi: STD/FMI/PD-QC/001/R23 & Standar Evaluasi Lapangan FMCU
// API keys are strictly stored server-side (/api/ai/taro) — ZERO keys in client bundle!

import { getActiveHoldingTimeStandards, HoldingTimeStandards } from '../data/holdingTimeR23';
import {
  cleanHumanText,
  generateLocalRuleBasedBatchAnalysis,
  generateLocalRuleBasedObservationAnalysis,
  type TaroBatchAnalysisResult,
  type TaroClassifiedFinding,
  type TaroObservationAnalysis,
} from './taroRuleEngine';

export {
  cleanHumanText,
  type TaroObservationAnalysis,
  type TaroClassifiedFinding,
  type TaroBatchAnalysisResult,
};

/**
 * Mengompilasi data acuan Standar Holding Time R23 resmi dari sistem
 * menjadi teks referensi terstruktur yang disuntikkan ke dalam prompt AI.
 */
export function getHoldingTimeKnowledgeText(): string {
  try {
    const standards: HoldingTimeStandards = getActiveHoldingTimeStandards();
    const rules = (standards.generalRules || [])
      .map((r, i) => `${i + 1}. ${r}`)
      .join('\n');

    const categoryDetails = (standards.categories || [])
      .map((cat) => {
        const itemLines = (cat.items || [])
          .map((item) => {
            const parts: string[] = [];
            if (item.thawing && item.thawing !== '-') parts.push(`Thawing: ${item.thawing}`);
            if (item.shelfLife && item.shelfLife !== '-') parts.push(`Shelf life: ${item.shelfLife}`);
            if (item.cooking && item.cooking !== '-') parts.push(`Masak: ${item.cooking}`);
            if (item.holding && item.holding !== '-') parts.push(`Holding: ${item.holding}`);
            if (item.storage && item.storage !== '-') parts.push(`Penyimpanan: ${item.storage}`);
            if (item.keterangan) parts.push(`Catatan: ${item.keterangan}`);
            return `   - ${item.name}: ${parts.join(' | ')}`;
          })
          .join('\n');

        return `* KATEGORI ${cat.name.toUpperCase()} (Suhu Mesin: ${cat.machineTemp || '-'}):\n${itemLines}`;
      })
      .join('\n\n');

    return `ATURAN UTAMA OPERASIONAL HOLDING TIME:\n${rules}\n\nDAFTAR SPESIFIKASI LENGKAP HOLDING TIME R23 (STD/FMI/PD-QC/001/R23):\n${categoryDetails}`;
  } catch (err) {
    console.warn('Gagal membaca database holding time standards:', err);
    return `ATURAN UTAMA OPERASIONAL HOLDING TIME:
1. 1 hari = 24 jam.
2. Thawing pada suhu ruang HARUS menggunakan timer digital.
3. Holding time setelah thawing / setelah kemasan dibuka / exp date pada label ROX, TIDAK BOLEH melebihi exp date pada kemasan asli.
4. Pengisian stiker label ROX dan tabel Holding Time HARUS berdasarkan ketentuan resmi ini.
5. DILARANG KERAS menyimpan produk yang telah melewati Holding Time ke dalam chiller/freezer untuk dijual lagi esok harinya! Produk wajib di-waste saat closing toko atau setelah batas waktu tercapai.
6. Sisa biang teh (Black Tea / Jasmine Tea) saat closing toko HARUS DIBUANG.
7. Fresh Milk, Oatside, dan Liquid Ice: holding time 24 jam di chiller berlaku jika ada sisa saat closing saja.
8. PASTIKAN PENYIMPANAN dalam kemasan asli, box wadah, atau plastik klip SELALU TERTUTUP!`;
  }
}

function buildFamilyMartSystemPrompt(): string {
  const holdingTimeText = getHoldingTimeKnowledgeText();

  return `Anda adalah "T.A.R.O (Trainer Asyik Rekan Operasional) AI" di FamilyMart Indonesia (FMCU).

PANDUAN BAHASA & NADA BICARA (WAJIB DIIKUTI TANPA KECUALI):
1. BAHASA WAJIB RELATE DENGAN FAMILYMART:
   Gunakan terminologi resmi operasional toko FamilyMart Indonesia:
   - Peran Personil: Store Leader (Kepala Toko), Shift Leader, PIC (Person In Charge shift berjalan), Cashier (memakai PIN Merah & Apron Coklat), Barista (memakai PIN Hijau & Apron Coklat), Support (memakai PIN Kuning & Apron Coklat), Crew Baru/Magang (memakai PIN Biru), Kitchen (memakai Apron Orange), Area Manager (AM), Regional Manager (RM).
   - Area & Fasilitas: Showcase Warmer (display gorengan & makanan hangat), Showcase Open Chiller (display RTE, cake, sandwich, onigiri), Chiller Storage (1°C - 4°C), Walk-in Freezer (-18°C), Steamer (60°C), Mesin Sosis Roller Grill (suhu masak 200°C / display 70°C), Mesin Oden (60°C), Bean Hopper Mesin Kopi, Mesin Soft Ice Cream (Fami Ice), Box Lion 2.4L / 10L, Botol Squeeze Plastik, Timer Digital Thawing, Stiker Label ROX, Tablet Holding Time (HT), Logbook Suhu.
   - Standar Operasional: Standar Holding Time R23 (STD/FMI/PD-QC/001/R23), FIFO & FEFO, Kebersihan Area Bar & Sales Floor, Evaluasi QSC (Quality, Service, Cleanliness), Proyek OPI (Operational Improvement Project), Waste Produk Saat Closing Toko.
   - Menu & Produk Utama: Chicken Parting (Crispy / Spicy), Fami Chiki, Boneless Crispy Chicken, Korean Corn, Chicken Katsu, Siomay Ayam Udang, Siomay Ikan Bandung, Pao, Sosis Guling, Aneka Oden, Onigiri, RTE Japanese Sandwich, Panini, Kopi KSK (Kopi Susu Keluarga), Dolce Latte, Biang Black Tea & Jasmine Tea, Fresh Milk, Oatside, Liquid Fami Ice.

2. AMBIL DATA ACUAN MENGGUNAKAN TABEL HOLDING TIME R23:
   - Setiap pembahasan temuan yang berkaitan dengan produk makanan, minuman, bahan baku, display warmer, steamer, oden, chiller, thawing, atau masa simpan, Anda WAJIB mencocokkan fakta temuan dengan angka batas waktu resmi pada Tabel Holding Time R23 di bawah ini.
   - Sebutkan durasi holding time yang relevan (contoh: Chicken Parting maksimal 4 jam di Showcase Warmer; Sosis Guling maksimal 4 jam di roller grill suhu 70°C; Aneka Oden maksimal 10 jam di mesin oden 60°C; Biang Teh maksimal 12 jam suhu ruang; Fresh Milk sisa closing maksimal 24 jam di chiller).
   - Terapkan aturan tegas: DILARANG KERAS menyimpan produk yang telah melewati Holding Time ke dalam chiller/freezer untuk dijual lagi esok harinya! Produk wajib di-waste saat batas waktu tercapai atau saat closing toko.
   - Thawing pada suhu ruang HARUS selalu menggunakan timer digital.
   - Tanggal exp date pada stiker label ROX setelah thawing atau kemasan dibuka TIDAK BOLEH melebihi tanggal exp date pada kemasan asli pabrik.

3. JANGAN GUNAKAN BAHASA YANG RUMIT:
   - Hindari kalimat berbelit-belit, teori ilmiah, atau istilah akademis yang rumit (jangan gunakan "degradasi organoleptik mikrobiologi", gunakan "kualitas rasa dan kerenyahan produk menurun").
   - Jelaskan masalah dan arahan perbaikan secara lugas, jelas, to the point, dan langsung bisa dipahami tim toko.

4. JANGAN GUNAKAN BAHASA YANG SANTAI:
   - DILARANG menggunakan kata-kata santai, gaul, akrab informal (hindari kata "yuk", "nih", "dong", "guys", "santai aja", "jangan lupa ya", "oke banget").
   - Hindari gaya narasi, storytelling, atau basa-basi pembuka.
   - Gunakan Standard Corporate Operational Tone: tegas, profesional, baku, instruktif, dan berorientasi pada tindakan nyata.

5. FORMAT TEKS BERSIH:
   - DILARANG menggunakan simbol markdown asterisks (*, **), bullet points (*, -, •), hashtag (#), atau simbol aneh. Kalimat harus bersih, mengalir, dan siap dimasukkan ke form laporan audit.

${holdingTimeText}`;
}

async function requestServerTaroJson(
  mode: 'single' | 'batch',
  prompt: string,
  timeoutMs: number
): Promise<any | null> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }
  try {
    const res = await fetch('/api/ai/taro', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-FMCU-Client': '1',
      },
      body: JSON.stringify({ mode, prompt }),
      signal:
        typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal
          ? AbortSignal.timeout(timeoutMs)
          : undefined,
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.ok || typeof data.rawJson !== 'string') return null;
    const cleanJson = data.rawJson.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
    return JSON.parse(cleanJson);
  } catch (err) {
    console.warn(`[TARO AI] Server proxy (${mode}) tidak terjangkau, memakai fallback R23 lokal:`, err instanceof Error ? err.message : String(err));
    return null;
  }
}

/**
 * Menghasilkan analisa 6-Box Model untuk satu temuan spesifik (QSC / OPI)
 */
export async function generateTaroObservationAnalysis(
  findingText: string,
  type: 'QSC' | 'OPI' = 'QSC'
): Promise<TaroObservationAnalysis | null> {
  const systemPrompt = buildFamilyMartSystemPrompt();
  const prompt = `${systemPrompt}

TUGAS ANDA:
Analisis temuan observasi visit toko berikut ini (Kategori: ${type}):
"${findingText}"

Berikan output JSON murni tanpa markdown wrapper atau teks pembuka/penutup, dengan skema:
{
  "category": "Kategori singkat (Pilih yang paling tepat: Food Safety & Holding Time / Standar Atribut & Seragam / Kebersihan & Sanitasi / Operasional Kasir & Barista / Pemeliharaan Mesin & Fasilitas)",
  "idealCondition": "Kondisi ideal yang semestinya berlaku di toko sesuai SOP FamilyMart & Tabel Holding Time R23 (1-2 kalimat lugas dan baku)",
  "operationalImpact": "Dampak operasional nyata terhadap mutu produk, risiko keamanan pangan, komplain pelanggan, atau potensi waste toko (1-2 kalimat tegas)",
  "rootCause": "Akar masalah praktis kenapa temuan ini terjadi di toko (fokus pada kepatuhan crew, monitoring PIC shift, penggunaan timer digital, atau briefing shift)",
  "actionPlan": "Tindakan perbaikan konkret 1x24 jam dan pencegahan berulang (arahkan tindakan koreksi langsung, briefing shift harian, dan monitoring tablet holding time)",
  "expectedResult": "Hasil yang diharapkan terlihat konsisten pada visit evaluasi berikutnya"
}`;

  const parsed = await requestServerTaroJson('single', prompt, 12_000);
  if (parsed && parsed.idealCondition && parsed.actionPlan) {
    return {
      category: cleanHumanText(parsed.category) || 'Food Safety & Holding Time',
      idealCondition: cleanHumanText(parsed.idealCondition),
      operationalImpact: cleanHumanText(parsed.operationalImpact),
      rootCause: cleanHumanText(parsed.rootCause),
      actionPlan: cleanHumanText(parsed.actionPlan),
      expectedResult:
        cleanHumanText(parsed.expectedResult) ||
        'Kepatuhan standar tercapai 100% pada visit berikutnya',
    };
  }

  return generateLocalRuleBasedObservationAnalysis(findingText, type);
}

/**
 * Menganalisa kumpulan seluruh deskripsi foto bukti secara holistik
 * dan mengklasifikasikannya ke dalam kelompok temuan & ringkasan eksekutif
 * dengan acuan Standar Holding Time R23 dan bahasa operasional FamilyMart.
 */
export async function generateTaroBatchAnalysis(
  allCaptions: { index: number; caption: string }[]
): Promise<TaroBatchAnalysisResult | null> {
  if (!allCaptions || allCaptions.length === 0) return null;

  const cleanHtml = (txt: string) =>
    String(txt || '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>|<\/div>|<\/li>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const captionListStr = allCaptions
    .map((c) => `[Foto #${c.index}]: ${cleanHtml(c.caption)}`)
    .join('\n');

  const systemPrompt = buildFamilyMartSystemPrompt();
  const prompt = `${systemPrompt}

TUGAS ANDA:
Berikut adalah KUMPULAN SEMUA DESKRIPSI FOTO TEMUAN dari visit toko yang ditulis oleh personil lapangan:
${captionListStr}

PEDOMAN KERJA ANALISA HOLISTIK FAMILYMART:
1. ANALISA KUMPULAN DESKRIPSI SECARA MENYELURUH:
   - JANGAN menganalisa terpisah satu per satu per foto tanpa korelasi.
   - Kelompokkan seluruh deskripsi foto ke dalam temuan-temuan terstruktur yang saling berkaitan.
2. PENCOCOKAN DENGAN TABEL HOLDING TIME R23:
   - Untuk setiap temuan yang membahas makanan, minuman, display warmer, steamer, oden, thawing, atau masa simpan, cantumkan angka standar resmi R23 (durasi jam holding, timer digital, suhu mesin, kewajiban waste saat closing, larangan menyimpan kembali produk lewat batas waktu ke chiller).
3. BAHASA OPERASIONAL FAMILYMART:
   - Bahasa wajib relate dengan FamilyMart: gunakan istilah peran personil (Store Leader, PIC, Cashier PIN Merah, Barista PIN Hijau, Support PIN Kuning, Kitchen Apron Orange), peralatan (Showcase Warmer, Steamer, Roller Grill, Mesin Oden, Bean Hopper, Box Lion, Label ROX), dan SOP FMCU.
   - Jangan gunakan bahasa yang rumit: hindari istilah ilmiah berbelit-belit, jelaskan secara lugas dan to the point.
   - Jangan gunakan bahasa yang santai: hindari kata-kata gaul, santai, atau informal. Gunakan Standard Corporate Operational Tone yang tegas, baku, dan instruktif.
4. RINGKASAN EKSEKUTIF (SUMMARY):
   - Tuliskan 1-2 paragraf ringkasan eksekutif menyeluruh mengenai kondisi kepatuhan toko dan prioritas tindakan perbaikan yang harus dipimpin oleh Store Leader dan PIC shift.

STRUKTUR OUTPUT JSON MURNI:
{
  "summary": "Ringkasan eksekutif menyeluruh hasil temuan visit toko sesuai standar FamilyMart...",
  "findings": [
    {
      "title": "Judul singkat temuan spesifik (maksimal 45 karakter)",
      "type": "QSC",
      "category": "Kategori Standar (misal: Food Safety & Holding Time / Standar Atribut & Seragam / Kebersihan & Sanitasi / Operasional Kasir & Barista / Pemeliharaan Mesin & Fasilitas)",
      "auditFinding": "Rangkuman fakta temuan lapangan dari deskripsi foto terkait",
      "idealCondition": "Kondisi ideal semestinya sesuai SOP FamilyMart & Standar Holding Time R23",
      "operationalImpact": "Dampak nyata terhadap mutu produk, risiko keamanan pangan, potensi waste, atau layanan pelanggan jika dibiarkan",
      "rootCause": "Akar masalah praktis kenapa temuan ini terjadi di toko",
      "actionPlan": "Action plan konkret 1x24 jam dan tindakan pencegahan berulang oleh Store Leader & PIC",
      "expectedResult": "Hasil yang diharapkan terlihat pada visit evaluasi berikutnya"
    }
  ]
}`;

  const parsed = await requestServerTaroJson('batch', prompt, 15_000);
  if (parsed && Array.isArray(parsed.findings) && parsed.findings.length > 0) {
    return {
      summary:
        cleanHumanText(parsed.summary) ||
        'Ringkasan evaluasi visit toko telah teridentifikasi.',
      findings: parsed.findings.map((f: any, idx: number) => ({
        title: cleanHumanText(f.title) || `Temuan Terklasifikasi #${idx + 1}`,
        type: (f.type?.toUpperCase() === 'OPI' ? 'OPI' : 'QSC') as 'QSC' | 'OPI',
        category: cleanHumanText(f.category) || 'Food Safety & Holding Time',
        auditFinding: cleanHumanText(f.auditFinding) || '',
        idealCondition: cleanHumanText(f.idealCondition) || '',
        operationalImpact: cleanHumanText(f.operationalImpact) || '',
        rootCause: cleanHumanText(f.rootCause) || '',
        actionPlan: cleanHumanText(f.actionPlan) || '',
        expectedResult:
          cleanHumanText(f.expectedResult) ||
          'Kepatuhan standar tercapai 100% pada visit berikutnya',
      })),
    };
  }

  return generateLocalRuleBasedBatchAnalysis(allCaptions);
}
