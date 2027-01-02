// ============================================================================
// T.A.R.O AI — OFFLINE DETERMINISTIC RULE ENGINE (FAMILYMART & HOLDING TIME R23)
// Pure zero-network fallback engine extracted from taroAiService.ts
// ============================================================================

export interface TaroObservationAnalysis {
  category: string;
  idealCondition: string;
  operationalImpact: string;
  rootCause: string;
  actionPlan: string;
  expectedResult: string;
}

export interface TaroClassifiedFinding {
  title: string;
  type: 'QSC' | 'OPI';
  category: string;
  auditFinding: string;
  idealCondition: string;
  operationalImpact: string;
  rootCause: string;
  actionPlan: string;
  expectedResult: string;
}

export interface TaroBatchAnalysisResult {
  summary: string;
  findings: TaroClassifiedFinding[];
}

export interface MatchedHoldingRule {
  product: string;
  idealHolding: string;
  thawingRule: string;
  impact: string;
  rootCause: string;
  actionPlan: string;
}

/**
 * Pembersih teks agar jawaban tidak terlihat seperti format AI:
 * Menghilangkan asterisks (*, **), bullet points (*, -, •), hashtag, dan simbol dekoratif.
 */
export const cleanHumanText = (txt: unknown): string => {
  if (!txt || typeof txt !== 'string') return '';
  return txt
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/^[\s*•\-–—]+\s*/gm, '')
    .replace(/[#_~`]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
};

export function matchHoldingTimeRule(text: string): MatchedHoldingRule | null {
  const lower = text.toLowerCase();

  if (lower.includes('ayam') || lower.includes('chicken') || lower.includes('parting') || lower.includes('chiki')) {
    return {
      product: 'Chicken Parting / Fami Chiki',
      idealHolding: 'Masa simpan display Chicken Parting di Showcase Warmer adalah maksimal 4 jam pada suhu standar, dan wajib di-waste saat closing toko sesuai Tabel Holding Time R23 (STD/FMI/PD-QC/001/R23). Thawing di chiller dilakukan selama 1 hari dengan shelf life maksimal 36 jam.',
      thawingRule: 'Thawing di chiller selama 1 hari, digoreng di fryer 165°C selama 12 menit.',
      impact: 'Produk ayam berisiko mengalami penurunan tekstur renyah, suhu daging menurun di bawah batas aman pangan, serta berpotensi menimbulkan keluhan pelanggan.',
      rootCause: 'Crew fryer tidak memasang stiker jam display saat mengangkat ayam dari fryer dan PIC belum rutin memantau tablet holding time.',
      actionPlan: 'Segera lakukan pengecekan fisik dan waktu display ayam. Lakukan waste jika telah melewati batas 4 jam di warmer. Store Leader dan Shift Leader wajib memastikan setiap batch goreng langsung ditempel label jam display dan PIC memverifikasi tablet holding time setiap 2 jam.',
    };
  }

  if (lower.includes('corn') || lower.includes('korean corn')) {
    return {
      product: 'Korean Corn',
      idealHolding: 'Masa simpan Korean Corn di Showcase Warmer adalah maksimal 6 jam atau di-waste saat closing toko. Proses thawing pada suhu ruang wajib menggunakan timer digital dengan durasi tepat 30 menit sesuai ketentuan resmi R23.',
      thawingRule: 'Thawing suhu ruang 30 menit wajib menggunakan timer digital, shelf life chiller 12 jam, digoreng di fryer 165°C selama 5 menit.',
      impact: 'Thawing suhu ruang tanpa timer berisiko menyebabkan bahan baku mengalami kerusakan tekstur adonan dan perkembangbiakan bakteri sebelum digoreng.',
      rootCause: 'Crew kitchen meletakkan produk di suhu ruang tanpa menyalakan timer digital dan pengawasan Shift Leader belum berjalan optimal.',
      actionPlan: 'Pastikan proses thawing suhu ruang selalu disertai timer digital yang berbunyi saat 30 menit tercapai. Segera simpan sisa bahan ke chiller dengan batas 12 jam dan pantau disiplin crew di area kitchen.',
    };
  }

  if (lower.includes('katsu') || lower.includes('chicken katsu')) {
    return {
      product: 'Chicken Katsu',
      idealHolding: 'Masa simpan Chicken Katsu di Showcase Warmer adalah maksimal 6 jam atau di-waste saat closing toko sesuai Tabel Holding Time R23. Thawing di chiller selama 12 jam dengan shelf life chiller 3 hari.',
      thawingRule: 'Thawing di chiller 12 jam, digoreng di fryer 165°C selama 5 menit.',
      impact: 'Produk katsu yang melebihi batas waktu holding akan menjadi keras, berminyak, dan mutu rasa menurun drastis.',
      rootCause: 'Crew mengangkat katsu tanpa mencatat waktu masak dan tidak menerapkan sistem rotasi FIFO/FEFO pada rak warmer.',
      actionPlan: 'Lakukan pemeriksaan display katsu di warmer, buang produk yang telah melewati 6 jam, dan pastikan crew memasang label waktu pada wadah saji.',
    };
  }

  if (lower.includes('siomay') || lower.includes('pao')) {
    return {
      product: 'Siomay & Pao Steamer',
      idealHolding: 'Produk Siomay dan Pao di mesin steamer suhu 60°C memiliki holding time maksimal 6 jam atau wajib di-waste saat closing toko. Thawing di chiller selama 12 jam dan dikukus minimal 20 menit sebelum disajikan.',
      thawingRule: 'Thawing di chiller 12 jam, dikukus di steamer 60°C minimal 20 menit.',
      impact: 'Siomay atau pao yang terlalu lama di steamer akan mengalami kulit mengering atau lembek berlebihan, merusak cita rasa, dan menurunkan kepuasan pelanggan.',
      rootCause: 'Crew tidak mencatat jam masuk produk ke mesin steamer dan tidak membuang sisa produk saat closing toko.',
      actionPlan: 'PIC shift segera memeriksa kondisi fisik siomay dan pao di steamer. Buang produk yang telah melewati 6 jam atau sisa dari shift sebelumnya, serta bersihkan wadah steamer secara higienis.',
    };
  }

  if (lower.includes('sosis') || lower.includes('hotdog') || lower.includes('roller')) {
    return {
      product: 'Sosis Guling',
      idealHolding: 'Sosis Guling yang dimasak di roller grill suhu 200°C selama 10 menit memiliki batas holding display pada suhu 70°C maksimal 4 jam atau wajib di-waste saat closing toko. Thawing di chiller dilakukan selama 12 jam.',
      thawingRule: 'Thawing di chiller 12 jam, dimasak di mesin roller grill 200°C selama 10 menit.',
      impact: 'Sosis yang melampaui batas holding display akan mengkerut, kering, dan menurunkan selera makan pelanggan.',
      rootCause: 'Crew support tidak memantau jam pasang sosis pada roller grill dan suhu display tidak dikontrol pada 70°C.',
      actionPlan: 'Periksa suhu roller grill agar stabil pada 70°C, catat jam display pada form monitoring holding time, dan lakukan waste terhadap sosis yang telah melewati 4 jam.',
    };
  }

  if (lower.includes('oden') || lower.includes('odeng')) {
    return {
      product: 'Aneka Oden',
      idealHolding: 'Aneka Oden dimasak pada mesin oden suhu 60°C (minimal 30 menit saat opening toko dan minimal 15 menit setiap refill) dengan batas holding maksimal 10 jam atau wajib di-waste saat closing toko sesuai Standar R23. Thawing di chiller selama 12 jam.',
      thawingRule: 'Thawing di chiller 12 jam, dimasak minimal 30 menit saat opening dan 15 menit saat refill pada suhu 60°C.',
      impact: 'Oden yang melebihi batas 10 jam akan menjadi terlalu lunak, kuah menjadi terlalu pekat/asin, dan kualitas visual produk tidak menarik.',
      rootCause: 'Crew tidak memisahkan batch oden baru dengan batch lama dan waktu memasak opening tidak dicatat pada logbook oden.',
      actionPlan: 'PIC shift memastikan suhu mesin oden berada di 60°C, lakukan rotasi kuah dan bahan oden secara tepat, serta wajib buang seluruh sisa oden saat closing toko tanpa disimpan ulang ke chiller.',
    };
  }

  if (lower.includes('teh') || lower.includes('tea') || lower.includes('jasmine') || lower.includes('biang')) {
    return {
      product: 'Biang Black Tea / Jasmine Tea',
      idealHolding: 'Biang Black Tea dan Jasmine Tea disimpan pada suhu ruang dalam jug tertutup maksimal 12 jam. Sisa biang teh saat closing toko HARUS DIBUANG (waste) dan DILARANG disimpan ke chiller untuk dipakai esok hari.',
      thawingRule: 'Penyeduhan daun teh standar, simpan dalam jug bertutup rapat.',
      impact: 'Biang teh yang disimpan lebih dari 12 jam atau disimpan semalaman di chiller akan berubah menjadi keruh, berasa sepat masam, dan merusak standar rasa minuman racikan barista.',
      rootCause: 'Barista ingin menghemat bahan baku dan belum memahami larangan penyimpanan sisa biang teh ke chiller saat closing.',
      actionPlan: 'Segera buang biang teh yang tersisa dari shift sebelumnya, buat seduhan biang teh baru yang segar, dan Store Leader memberikan briefing tegas mengenai SOP waste biang teh saat closing.',
    };
  }

  if (lower.includes('kopi') || lower.includes('coffee') || lower.includes('bean') || lower.includes('hopper') || lower.includes('grinder')) {
    return {
      product: 'Biji Kopi & Area Barista',
      idealHolding: 'Bean hopper mesin kopi wajib selalu dalam kondisi tertutup rapat dan bersih. Biji kopi disimpan pada suhu ruang dengan batas H-1 dari expired date kemasan asli dalam box wadah 10L tertutup rapat.',
      thawingRule: 'Simpan tertutup rapat di suhu ruang.',
      impact: 'Bean hopper yang terbuka menyebabkan biji kopi terpapar kelembapan udara sehingga aroma cepat hilang, rasa espresso menjadi asam/flat, dan grinder mesin mudah berkerak.',
      rootCause: 'Barista lalai menutup rapat tutup bean hopper setelah menuang biji kopi dan kurang teliti mengawasi kebersihan area bar.',
      actionPlan: 'Tutup rapat bean hopper sekarang juga, bersihkan sisa bubuk kopi pada area grinder dan meja bar, serta lakukan kalibrasi rasa espresso bersama Store Leader.',
    };
  }

  if (lower.includes('susu') || lower.includes('milk') || lower.includes('oatside')) {
    return {
      product: 'Fresh Milk & Oatside Plain',
      idealHolding: 'Holding time Fresh Milk dan Oatside Plain yang telah dibuka adalah maksimal 24 jam di chiller dan ketentuan 24 jam ini berlaku jika ada sisa saat closing saja sesuai aturan resmi R23.',
      thawingRule: 'Wajib disimpan di chiller 1°C - 4°C dalam kondisi tertutup rapat.',
      impact: 'Susu cair yang disimpan di luar chiller atau melewati batas 24 jam berisiko cepat basi, asam, dan menggumpal saat diracik bersama kopi panas.',
      rootCause: 'Barista membiarkan kemasan susu di meja counter saat tidak ada antrean dan tidak menempelkan label jam buka kemasan.',
      actionPlan: 'Segera periksa suhu chiller bar, pastikan susu selalu dikembalikan ke chiller setelah pemakaian, dan pasang label jam buka kemasan dengan batas maksimal 24 jam.',
    };
  }

  if (lower.includes('es krim') || lower.includes('fami ice') || lower.includes('liquid ice')) {
    return {
      product: 'Liquid Fami Ice',
      idealHolding: 'Sisa liquid dari mesin soft ice cream saat closing memiliki batas holding time maksimal 24 jam di chiller dan wajib disimpan dalam box 2.4L tertutup rapat sesuai ketentuan R23.',
      thawingRule: 'Simpan di chiller 1°C - 4°C dalam wadah higienis bertutup.',
      impact: 'Penyimpanan liquid es krim yang tidak higienis dapat menyebabkan kontaminasi silang dan merusak tekstur es krim pada hari berikutnya.',
      rootCause: 'Crew closing tidak membersihkan hopper mesin es krim sesuai prosedur sanitasi harian.',
      actionPlan: 'Pastikan penampungan sisa liquid es krim menggunakan wadah box 2.4L bersih, tempelkan label jam simpan chiller 24 jam, dan sanitasi suku cadang mesin secara menyeluruh.',
    };
  }

  if (lower.includes('thawing') || lower.includes('timer') || lower.includes('beku')) {
    return {
      product: 'Standar Thawing & Timer Digital',
      idealHolding: 'Seluruh proses thawing pada suhu ruang HARUS menggunakan timer digital sesuai durasi resmi R23. Holding time setelah thawing tidak boleh melebihi tanggal expired date pada kemasan asli.',
      thawingRule: 'Wajib timer digital aktif saat thawing di suhu ruang.',
      impact: 'Pencairan bahan baku tanpa timer menyebabkan produk thawing terlalu lama di suhu berbahaya (danger zone) sehingga bakteri berkembang biak dengan cepat.',
      rootCause: 'Crew mengandalkan perkiraan waktu manual dan fasilitas timer digital tidak diletakkan di dekat area preparation.',
      actionPlan: 'Shift Leader wajib menyediakan timer digital yang berfungsi baik di meja kitchen, mewajibkan kru menyalakan timer setiap kali thawing suhu ruang dimulai, dan menandai batas waktu pada wadah.',
    };
  }

  if (lower.includes('label') || lower.includes('rox') || lower.includes('expired') || lower.includes('exp') || lower.includes('stiker')) {
    return {
      product: 'Stiker Label ROX & Masa Simpan',
      idealHolding: 'Pengisian stiker label ROX dan tabel Holding Time HARUS berdasarkan ketentuan resmi STD/FMI/PD-QC/001/R23. DILARANG KERAS menyimpan produk yang telah melewati Holding Time ke dalam chiller/freezer untuk dijual lagi esok harinya.',
      thawingRule: 'Isi lengkap tanggal, jam masak, jam expired, dan paraf PIC.',
      impact: 'Ketiadaan label ROX menyulitkan kontrol kualitas produk, meningkatkan risiko penjualan produk basi kepada customer, dan melanggar audit kepatuhan QSC.',
      rootCause: 'Crew terburu-buru saat menyiapkan produk dan PIC shift tidak melakukan verifikasi fisik kelengkapan label.',
      actionPlan: 'Lakukan audit menyeluruh terhadap seluruh produk display dan chiller, segera buang produk yang tidak memiliki label kejelasan waktu, dan sediakan stiker label ROX yang memadai di station kerja.',
    };
  }

  return null;
}

export function generateLocalRuleBasedObservationAnalysis(
  findingText: string,
  type: 'QSC' | 'OPI'
): TaroObservationAnalysis {
  const matched = matchHoldingTimeRule(findingText);
  const lower = findingText.toLowerCase();

  if (matched) {
    return {
      category: 'Food Safety & Holding Time',
      idealCondition: matched.idealHolding,
      operationalImpact: matched.impact,
      rootCause: matched.rootCause,
      actionPlan: matched.actionPlan,
      expectedResult: 'Kepatuhan standar holding time dan kelengkapan label tercapai 100% konsisten pada visit berikutnya.',
    };
  }

  if (lower.includes('pin') || lower.includes('apron') || lower.includes('seragam') || lower.includes('topi') || lower.includes('name tag') || lower.includes('grooming')) {
    return {
      category: 'Standar Atribut & Seragam',
      idealCondition: 'Seluruh personil toko wajib mengenakan seragam resmi FamilyMart secara rapi dan bersih, lengkap dengan topi, name tag, serta PIN peran yang sesuai (Cashier memakai PIN Merah & Apron Coklat, Barista memakai PIN Hijau & Apron Coklat, Support memakai PIN Kuning & Apron Coklat, Kitchen memakai Apron Orange, dan Crew Baru memakai PIN Biru).',
      operationalImpact: 'Penampilan personil yang tidak rapi dan atribut yang tidak lengkap memberikan kesan operasional yang tidak profesional kepada pelanggan serta menyulitkan koordinasi alur kerja di toko.',
      rootCause: 'Crew kurang disiplin memperhatikan kelengkapan atribut sebelum memulai jam kerja dan Shift Leader tidak melakukan briefing inspeksi seragam saat pergantian shift.',
      actionPlan: 'Store Leader meminta crew segera merapikan atribut seragam saat ini juga, memasang PIN peran yang tepat, dan menerapkan checklist pengecekan atribut pada briefing awal setiap shift.',
      expectedResult: 'Seluruh personil bertugas mengenakan seragam dan PIN peran lengkap secara konsisten pada visit berikutnya.',
    };
  }

  if (lower.includes('kotor') || lower.includes('debu') || lower.includes('lantai') || lower.includes('meja') || lower.includes('sampah') || lower.includes('minyak') || lower.includes('wastafel') || lower.includes('sanitasi')) {
    return {
      category: 'Kebersihan & Sanitasi',
      idealCondition: 'Area sales floor, counter bar, kitchen preparation, dan tempat duduk pelanggan harus selalu dalam kondisi bersih, kering, bebas debu, dan bebas dari tumpahan minyak atau sisa makanan.',
      operationalImpact: 'Kebersihan area toko yang kurang terjaga dapat menimbulkan bau tidak sedap, memicu datangnya hama, dan menurunkan kenyamanan pelanggan saat berbelanja.',
      rootCause: 'Jadwal pembersihan harian (daily cleaning routine) tidak dijalankan secara disiplin oleh crew shift dan PIC tidak melakukan inspeksi area secara berkala.',
      actionPlan: 'Lakukan pembersihan dan sanitasi area terdampak saat ini juga, pastikan tempat sampah tidak penuh, dan PIC membagi tugas pembersihan berkala setiap pergantian shift.',
      expectedResult: 'Area operasional toko selalu bersih, rapi, dan higienis pada visit evaluasi berikutnya.',
    };
  }

  if (lower.includes('chiller') || lower.includes('freezer') || lower.includes('suhu') || lower.includes('rusak') || lower.includes('bocor') || lower.includes('lampu') || lower.includes('ac')) {
    return {
      category: 'Pemeliharaan Mesin & Fasilitas',
      idealCondition: 'Suhu Chiller penyimpanan wajib berada di kisaran 1°C hingga 4°C, suhu Freezer minimal -18°C, dan pencatatan logbook suhu dilakukan secara berkala 3 kali sehari oleh PIC shift. Fasilitas operasional toko harus berfungsi normal.',
      operationalImpact: 'Fluktuasi suhu pada fasilitas pendingin berpotensi mempercepat kerusakan bahan baku sensitif, menyebabkan basi, dan menimbulkan kerugian biaya waste yang besar.',
      rootCause: 'Pintu chiller sering terbuka terlalu lama saat proses loading barang dan verifikasi suhu pada logbook tidak dicatat tepat waktu.',
      actionPlan: 'Segera periksa setting thermostat mesin pendingin, pastikan pintu tertutup rapat, catat suhu aktual pada logbook, dan laporkan kendala teknis ke tim maintenance jika suhu tidak kunjung stabil.',
      expectedResult: 'Suhu fasilitas chiller dan freezer selalu terpantau stabil sesuai standar pada visit berikutnya.',
    };
  }

  return {
    category: type === 'OPI' ? 'Operasional Kasir & Barista' : 'Standar Operasional QSC',
    idealCondition: 'Seluruh tahapan operasional toko, kecepatan pelayanan transaksi kasir, dan standar penyajian minuman barista wajib memenuhi pedoman standar pelayanan resmi FamilyMart Indonesia.',
    operationalImpact: 'Ketidaksesuaian prosedur operasional dapat memperpanjang waktu tunggu antrean pelanggan dan menurunkan skor kepuasan belanja toko.',
    rootCause: 'Koordinasi antar personil di area counter belum optimal dan personil Support belum tanggap membackup saat antrean transaksi meningkat.',
    actionPlan: 'Store Leader memberikan arahan langsung kepada tim shift untuk meningkatkan koordinasi, memfungsikan peran Support PIN Kuning saat antrean ramai, dan memastikan alur kerja sesuai SOP.',
    expectedResult: 'Kualitas operasional dan kecepatan layanan toko berjalan tertib dan teratur pada visit berikutnya.',
  };
}

export function generateLocalRuleBasedBatchAnalysis(
  allCaptions: { index: number; caption: string }[]
): TaroBatchAnalysisResult {
  const findings: TaroClassifiedFinding[] = [];
  const coveredTopics = new Set<string>();

  for (const item of allCaptions) {
    const cleanCap = String(item.caption || '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const matched = matchHoldingTimeRule(cleanCap);
    const lower = cleanCap.toLowerCase();

    if (matched && !coveredTopics.has(matched.product)) {
      coveredTopics.add(matched.product);
      findings.push({
        title: `Kepatuhan ${matched.product}`,
        type: 'QSC',
        category: 'Food Safety & Holding Time',
        auditFinding: cleanCap,
        idealCondition: matched.idealHolding,
        operationalImpact: matched.impact,
        rootCause: matched.rootCause,
        actionPlan: matched.actionPlan,
        expectedResult: 'Kepatuhan standar holding time dan kelengkapan label tercapai 100% pada visit berikutnya.',
      });
      continue;
    }

    if ((lower.includes('pin') || lower.includes('apron') || lower.includes('seragam') || lower.includes('topi')) && !coveredTopics.has('seragam')) {
      coveredTopics.add('seragam');
      findings.push({
        title: 'Kelengkapan Seragam & Atribut PIN Peran',
        type: 'QSC',
        category: 'Standar Atribut & Seragam',
        auditFinding: item.caption,
        idealCondition: 'Seluruh personil toko wajib mengenakan seragam rapi dan bersih, lengkap dengan topi, name tag, dan PIN penanda peran (Cashier PIN Merah, Barista PIN Hijau, Support PIN Kuning, Kitchen Apron Orange, dan Crew Baru PIN Biru).',
        operationalImpact: 'Penampilan personil yang tidak lengkap mengurangi citra profesional toko dan menyulitkan pembagian alur kerja layanan.',
        rootCause: 'Shift Leader belum menjalankan pengecekan kelengkapan atribut seragam secara konsisten saat briefing awal shift.',
        actionPlan: 'Store Leader meminta seluruh personil melengkapi atribut saat ini juga dan mewajibkan pengecekan seragam pada setiap sesi briefing pergantian shift.',
        expectedResult: 'Seluruh personil mengenakan seragam dan atribut resmi secara lengkap pada visit berikutnya.',
      });
      continue;
    }

    if ((lower.includes('kotor') || lower.includes('debu') || lower.includes('sampah') || lower.includes('lantai')) && !coveredTopics.has('kebersihan')) {
      coveredTopics.add('kebersihan');
      findings.push({
        title: 'Kebersihan & Sanitasi Area Toko',
        type: 'QSC',
        category: 'Kebersihan & Sanitasi',
        auditFinding: item.caption,
        idealCondition: 'Area sales floor, counter bar, dining area, dan fasilitas toko harus selalu dalam kondisi bersih, kering, rapi, dan bebas dari sampah serta sisa makanan.',
        operationalImpact: 'Kondisi area yang kotor dapat menurunkan kenyamanan belanja pelanggan dan berpotensi memicu timbulnya hama di area toko.',
        rootCause: 'Jadwal pembersihan berkala belum dijalankan dengan disiplin oleh crew dan PIC shift kurang aktif mengontrol kebersihan fisik.',
        actionPlan: 'Segera lakukan pembersihan menyeluruh pada area temuan, kosongkan tempat sampah yang penuh, dan jadwalkan inspeksi kebersihan rutin setiap 2 jam oleh PIC.',
        expectedResult: 'Kebersihan dan sanitasi seluruh area toko terpelihara dengan baik pada visit berikutnya.',
      });
      continue;
    }

    if ((lower.includes('chiller') || lower.includes('freezer') || lower.includes('suhu') || lower.includes('mesin')) && !coveredTopics.has('mesin')) {
      coveredTopics.add('mesin');
      findings.push({
        title: 'Pemeliharaan Suhu Chiller & Fasilitas',
        type: 'QSC',
        category: 'Pemeliharaan Mesin & Fasilitas',
        auditFinding: item.caption,
        idealCondition: 'Suhu Chiller penyimpanan wajib berada pada 1°C - 4°C, Freezer minimal -18°C, dan pencatatan logbook suhu dilakukan secara berkala 3 kali sehari.',
        operationalImpact: 'Suhu penyimpanan yang tidak stabil berisiko mempercepat kerusakan bahan baku makanan dan menyebabkan kerugian waste produk.',
        rootCause: 'PIC shift belum disiplin memeriksa display suhu mesin pendingin dan pintu penyimpanan sering terbuka terlalu lama.',
        actionPlan: 'Periksa setting thermostat mesin pendingin, pastikan pintu selalu tertutup rapat, dan lakukan pencatatan berkala pada logbook suhu toko.',
        expectedResult: 'Suhu fasilitas penyimpanan selalu stabil dan tercatat rapi pada visit berikutnya.',
      });
      continue;
    }
  }

  if (findings.length === 0) {
    const first = allCaptions[0];
    findings.push({
      title: 'Kepatuhan Standar Operasional Toko',
      type: 'QSC',
      category: 'Food Safety & Holding Time',
      auditFinding: first?.caption || '',
      idealCondition: 'Seluruh tahapan operasional, penanganan produk siap saji, dan kebersihan toko wajib mengacu pada SOP resmi FamilyMart dan Standar Holding Time R23.',
      operationalImpact: 'Ketidaksesuaian operasional dapat berdampak langsung pada kualitas produk yang disajikan dan tingkat kepuasan pelanggan.',
      rootCause: 'Kurangnya pemantauan intensif oleh PIC shift saat jam sibuk operasional toko.',
      actionPlan: 'Store Leader dan Shift Leader segera melakukan perbaikan di lapangan dan memberikan briefing ulang mengenai SOP kerja kepada seluruh crew.',
      expectedResult: 'Kepatuhan standar operasional tercapai 100% pada visit berikutnya.',
    });
  }

  const summary = `Berdasarkan kumpulan bukti temuan visit toko, evaluasi operasional menunjukkan beberapa poin penting yang memerlukan tindakan perbaikan terarah dari tim toko. Fokus utama perbaikan mencakup penegakan Standar Holding Time R23 (STD/FMI/PD-QC/001/R23), kepatuhan penggunaan timer digital pada proses thawing, kedisiplinan pemasangan label masa simpan, serta penerapan aturan mutlak larangan menyimpan kembali produk yang telah melewati holding time ke dalam chiller untuk dijual esok harinya. Store Leader dan Shift Leader wajib memimpin briefing shift harian, memastikan personil mengenakan atribut PIN peran secara lengkap, dan menugaskan PIC untuk memverifikasi tablet holding time secara konsisten guna mencegah ketidaksesuaian berulang.`;

  return {
    summary,
    findings,
  };
}
