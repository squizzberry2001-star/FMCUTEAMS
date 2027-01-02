/**
 * ============================================================================
 * FMCU TEAMS — REALTIME MONITORING AUTO-SYNC & INSTANT WEBHOOK (GOOGLE APPS SCRIPT)
 * ============================================================================
 * Spreadsheet Target : Visit Store Bestie (1l27YUUQ5ZTFtYikIS6v14o-oIKqoywyAGEDJPOT6Ges)
 * Akun Eksekusi      : regional.bestie@familymartindonesia.com
 *
 * FITUR UTAMA:
 * 1. Auto-Sync 24/7 (Time-Driven Trigger tiap 5 menit / 15 menit / 1 jam):
 *    - Menarik jadwal live & Actual IN/OUT dari Cloudflare D1 ('schedules') PRIMARY + fallback GAS Vault
 *    - Menarik laporan Visit live dari Cloudflare D1 ('reports') + fallback GAS ('visit_reports')
 *    - Menarik laporan NSO live dari Firebase Firestore ('nso-system/stores')
 *    - Memindai Google Drive untuk link PDF terbaru (Hasil Kunjungan, QSC, Regional Bestie NSO Report)
 *    - Membaca kotak masuk & terkirim Gmail (GmailApp) untuk mendeteksi email laporan & tanggal kirim otomatis
 *    - Membaca catatan manual ('Tidak Visit', izin sakit, ganti off) dari tab asli 'Agenda Visit' & 'Summary Visit Bestie'
 *      secara READ-ONLY (TIDAK PERNAH mengubah 3 tab asli!)
 *    - Mempertahankan centang 'Verifikasi Admin' yang sudah dicentang manual
 *    - Menulis hyperlink native yang 100% bisa langsung diklik + update timestamp WIB live di Row 2
 *
 * 2. Instant Webhook (doPost):
 *    - Menerima notifikasi langsung dari Web App FMCU Teams saat user Check-IN/OUT, Submit / Sync GDrive Visit,
 *      atau Download PDF NSO — langsung memperbarui baris terkait dalam <1 detik!
 *
 * CARA PASANG (2 MENIT):
 * 1. Buka Spreadsheet "Visit Store Bestie" menggunakan akun regional.bestie@familymartindonesia.com
 * 2. Klik menu: Extensions -> Apps Script
 * 3. Hapus isi default Code.gs, lalu tempel SEMUA kode ini -> klik Simpan (Ctrl+S)
 * 4. Refresh Spreadsheet -> akan muncul menu baru "🔄 FMCU Sync Realtime" di toolbar atas
 * 5. Klik "🔄 FMCU Sync Realtime" -> "⚡ Aktifkan Auto-Sync Tiap 5 Menit (Recommended)" (izinkan akses Sheets, Drive, Gmail, URLFetch)
 * 6. (Untuk Webhook Instant <1 detik dari Web App):
 *    - Di Apps Script klik Deploy -> New deployment -> pilih "Web app"
 *    - Execute as: Me (regional.bestie@familymartindonesia.com)
 *    - Who has access: Anyone
 *    - Klik Deploy -> Salin Web App URL (akhiran /exec) -> masukkan ke Vercel env MONITORING_SHEET_WEBHOOK_URL (atau VITE_MONITORING_SHEET_WEBHOOK_URL)
 * ============================================================================
 */

const CONFIG = {
  SPREADSHEET_ID: '1l27YUUQ5ZTFtYikIS6v14o-oIKqoywyAGEDJPOT6Ges',
  D1_API_URL: 'https://fmcuonegatesystem-edge-api.pages.dev/api',
  GAS_VAULT_URL: 'https://script.google.com/macros/s/AKfycbxC29L4Cb3NNvUl4IRe0MGDnrluvCvv1neuTjQieA8j7C4n7zgGfQ3dMA8SLXYBG0AWtw/exec',
  FIRESTORE_NSO_URL:
    'https://firestore.googleapis.com/v1/projects/nso-system/databases/(default)/documents/stores?pageSize=300' +
    '&mask.fieldPaths=storeName&mask.fieldPaths=storeKey&mask.fieldPaths=updatedAt' +
    '&mask.fieldPaths=reportData.storeName&mask.fieldPaths=reportData.storeKey&mask.fieldPaths=reportData.updatedAt' +
    '&mask.fieldPaths=reportData.general&mask.fieldPaths=reportData.crews&mask.fieldPaths=reportData.speedGroups',
  DRIVE_VISIT_ROOT_ID: '17tAUOQ81qtIDz5SlFMRu0VE9SLBkuHmj', // 01. VISIT BESTIE 2026
  DRIVE_REPORT_ROOT_ID: '15Nb6vesuhbx5yZCqHekV8Fo5e9kyB0i8', // 05. VISIT STORE
  START_DATE_FILTER: '2026-11-01', // Tarik seluruh jadwal mulai Nov 2026 sampai seterusnya
  GMAIL_LOOKBACK_DAYS: 120,
  TABS: {
    // 3 tab asli (READ-ONLY — TIDAK PERNAH DIUBAH!)
    ORIG_AGENDA_VISIT: 'Agenda Visit',
    ORIG_SUMMARY: 'Summary Visit Bestie',
    // 4 tab baru realtime
    DASHBOARD: 'Dashboard Interaktif',
    VISIT: 'Laporan Visit Realtime',
    NSO: 'Laporan NSO Realtime',
    COMBINED: 'Rekap Gabungan User',
  },
};

// ============================================================================
// 1. MENU TOOLBAR SPREADSHEET & TRIGGER SETUP
// ============================================================================
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('🔄 FMCU Sync Realtime')
    .addItem('▶ Sync Semua Data Sekarang (D1 + App + Drive + Gmail)', 'syncAllMonitoringRealtime')
    .addSeparator()
    .addItem('⚡ Aktifkan Auto-Sync Tiap 5 Menit (Recommended)', 'setupAutoSyncTrigger5Min')
    .addItem('⏰ Aktifkan Auto-Sync Tiap 15 Menit', 'setupAutoSyncTrigger15Min')
    .addItem('⏰ Aktifkan Auto-Sync Tiap 1 Jam', 'setupAutoSyncTrigger1Hour')
    .addItem('⏹ Matikan Auto-Sync', 'removeAutoSyncTriggers')
    .addToUi();
}

function setupAutoSyncTrigger5Min() {
  removeAutoSyncTriggers_(true);
  ScriptApp.newTrigger('syncAllMonitoringRealtime')
    .timeBased()
    .everyMinutes(5)
    .create();
  syncAllMonitoringRealtime();
  safeAlert_('✅ Auto-Sync Realtime aktif setiap 5 menit (24/7)! Seluruh jadwal D1, Actual IN/OUT, Form Visit, NSO, PDF Drive, dan Gmail akan selalu update otomatis.');
}

function setupAutoSyncTrigger15Min() {
  removeAutoSyncTriggers_(true);
  ScriptApp.newTrigger('syncAllMonitoringRealtime')
    .timeBased()
    .everyMinutes(15)
    .create();
  safeAlert_('✅ Auto-Sync aktif setiap 15 menit! Laporan Visit, NSO, PDF Drive, dan Gmail akan selalu update otomatis.');
}

function setupAutoSyncTrigger1Hour() {
  removeAutoSyncTriggers_(true);
  ScriptApp.newTrigger('syncAllMonitoringRealtime')
    .timeBased()
    .everyHours(1)
    .create();
  safeAlert_('✅ Auto-Sync aktif setiap 1 jam! Laporan akan selalu update otomatis.');
}

function removeAutoSyncTriggers() {
  removeAutoSyncTriggers_(false);
}

function removeAutoSyncTriggers_(silent) {
  const triggers = ScriptApp.getProjectTriggers();
  let removed = 0;
  triggers.forEach(function (t) {
    if (t.getHandlerFunction() === 'syncAllMonitoringRealtime') {
      ScriptApp.deleteTrigger(t);
      removed++;
    }
  });
  if (!silent) {
    safeAlert_('⏹ Auto-Sync dimatikan (' + removed + ' trigger dihapus).');
  }
}

function safeAlert_(msg) {
  try {
    SpreadsheetApp.getUi().alert(msg);
  } catch (e) {
    Logger.log(msg);
  }
}

// ============================================================================
// 2. INSTANT WEBHOOK ENDPOINT (DIPANGGIL LANGSUNG DARI WEB APP FMCU TEAMS)
//    Mendukung FULL REALTIME CRUD: CREATE, EDIT, DELETE, IMPORT, DRAFT,
//    SUBMIT, EMAIL, ATTENDANCE (IN/OUT), KENDALA, RESCHEDULE & NSO (<1 DETIK!)
// ============================================================================
function doGet(e) {
  var ssName = 'Visit Store Bestie';
  try {
    ssName = getTargetSpreadsheet_().getName();
  } catch (err) {}
  return ContentService.createTextOutput(
    JSON.stringify({
      ok: true,
      status: 'ONLINE',
      version: '2.2.0-hardened',
      service: 'FMCU Monitoring Auto-Sync Webhook',
      spreadsheetId: CONFIG.SPREADSHEET_ID,
      spreadsheetName: ssName,
      supportedEvents: [
        'agenda_created',
        'agendas_batch_created',
        'agenda_updated',
        'agenda_deleted',
        'schedules_synced',
        'visit_draft_updated',
        'visit_attendance',
        'visit_kendala',
        'visit_reschedule',
        'visit_submitted',
        'nso_exported',
        'trigger_full_sync',
      ],
      timestamp: new Date().toISOString(),
    })
  ).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(25000);
    const rawBody = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const body = JSON.parse(rawBody);
    const eventType = String(body.event || body.action || '').trim();

    if (eventType === 'ping' || eventType === 'status') {
      return doGet(e);
    }

    // Optional shared-secret verification (set Script Property MONITORING_WEBHOOK_SECRET in GAS to enforce)
    const configuredSecret = String(
      PropertiesService.getScriptProperties().getProperty('MONITORING_WEBHOOK_SECRET') || ''
    ).trim();
    if (configuredSecret && String(body.secret || '').trim() !== configuredSecret) {
      return jsonResponse_({ ok: false, status: 'UNAUTHORIZED', message: 'Invalid webhook secret' });
    }

    if (eventType === 'trigger_full_sync') {
      const summary = syncAllMonitoringRealtime_(true);
      return jsonResponse_({ ok: true, status: 'SUCCESS', event: 'trigger_full_sync', summary: summary });
    }

    if (eventType === 'agenda_created') {
      const result = handleInstantAgendaCreateWebhook_(body);
      return jsonResponse_({ ok: true, status: 'SUCCESS', event: eventType, result: result });
    }

    if (eventType === 'agendas_batch_created') {
      const result = handleInstantAgendasBatchCreateWebhook_(body);
      return jsonResponse_({ ok: true, status: 'SUCCESS', event: eventType, result: result });
    }

    if (eventType === 'agenda_updated') {
      const result = handleInstantAgendaUpdateWebhook_(body);
      return jsonResponse_({ ok: true, status: 'SUCCESS', event: eventType, result: result });
    }

    if (eventType === 'agenda_deleted') {
      const result = handleInstantAgendaDeleteWebhook_(body);
      return jsonResponse_({ ok: true, status: 'SUCCESS', event: eventType, result: result });
    }

    if (eventType === 'schedules_synced') {
      const result = handleInstantSchedulesSyncedWebhook_(body);
      return jsonResponse_({ ok: true, status: 'SUCCESS', event: eventType, result: result });
    }

    if (eventType === 'visit_draft_updated') {
      const result = handleInstantVisitDraftWebhook_(body);
      return jsonResponse_({ ok: true, status: 'SUCCESS', event: eventType, result: result });
    }

    if (eventType === 'visit_attendance') {
      const result = handleInstantAttendanceWebhook_(body);
      return jsonResponse_({ ok: true, status: 'SUCCESS', event: eventType, result: result });
    }

    if (eventType === 'visit_kendala' || eventType === 'agenda_kendala' || eventType === 'visit_reschedule') {
      const result = handleInstantAgendaNoteWebhook_(body);
      return jsonResponse_({ ok: true, status: 'SUCCESS', event: eventType, result: result });
    }

    if (eventType === 'visit_submitted' || eventType === 'visit_updated') {
      const result = handleInstantVisitWebhook_(body);
      return jsonResponse_({ ok: true, status: 'SUCCESS', event: eventType, result: result });
    }

    if (eventType === 'nso_exported' || eventType === 'nso_updated') {
      const result = handleInstantNsoWebhook_(body);
      return jsonResponse_({ ok: true, status: 'SUCCESS', event: eventType, result: result });
    }

    return jsonResponse_({ ok: false, status: 'IGNORED', message: 'Unknown event: ' + eventType });
  } catch (err) {
    return jsonResponse_({ ok: false, status: 'ERROR', message: String(err && err.message ? err.message : err) });
  } finally {
    try {
      lock.releaseLock();
    } catch (ignore) {}
  }
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * Format catatan Kendala & status Reschedule dari agenda Web App untuk kolom Keterangan
 */
function formatAgendaKendalaNote_(obj) {
  if (!obj) return '';
  const parts = [];
  const rawKendala = String(obj.kendala || '').replace(/\s+/g, ' ').trim();
  if (rawKendala) {
    const catMap = {
      TOKO_TUTUP: 'Toko Tutup/Renovasi',
      CUACA_AKSES: 'Cuaca/Akses',
      AKSES_LOKASI: 'Akses Lokasi / Jalan',
      CUACA_EKSTREM: 'Cuaca Ekstrem',
      KENDARAAN: 'Kendaraan / Transportasi',
      OPERASIONAL_TOKO: 'Operasional Toko',
      SISTEM_JARINGAN: 'Sistem / Jaringan',
      KESEHATAN_PRIBADI: 'Kesehatan / Izin Pribadi',
      IZIN_SAKIT: 'Izin / Sakit',
      DARURAT: 'Darurat',
      RESCHEDULE: 'Reschedule',
      TEKNIS: 'Teknis',
      LAINNYA: 'Lainnya',
    };
    const catRaw = String(obj.kendalaCategory || '').trim().toUpperCase();
    const catLabel = catMap[catRaw] || catRaw;
    parts.push('Kendala' + (catLabel ? ' (' + catLabel + ')' : '') + ': ' + rawKendala);
  }

  const req = obj.rescheduleRequest;
  if (req && typeof req === 'object' && req.requestedDate) {
    const status = String(req.status || 'PENDING').toUpperCase();
    const orig = toYmd_(req.originalDate) || String(req.originalDate || '-');
    const target = toYmd_(req.requestedDate) || String(req.requestedDate || '-');
    const reason = String(req.reason || '').replace(/\s+/g, ' ').trim();
    const adminNote = String(req.adminNote || '').replace(/\s+/g, ' ').trim();
    if (status === 'PENDING') {
      parts.push('Req Reschedule (' + orig + ' -> ' + target + ')' + (reason ? ': ' + reason : ''));
    } else if (status === 'APPROVED') {
      parts.push(
        'Reschedule ACC (' + orig + ' -> ' + target + ')' +
        (reason ? ': ' + reason : '') +
        (adminNote ? ' [Admin: ' + adminNote + ']' : '')
      );
    } else if (status === 'REJECTED') {
      parts.push(
        'Reschedule Ditolak (' + orig + ' -> ' + target + ')' +
        (adminNote ? ': ' + adminNote : reason ? ': ' + reason : '')
      );
    }
  }
  return parts.join(' | ');
}

function isAgendaNoteSegment_(seg) {
  const s = String(seg || '').trim();
  return /^(Kendala(\s*\([^)]+\))?:|Req Reschedule\b|Reschedule ACC\b|Reschedule Ditolak\b)/i.test(s);
}

function extractPreservedAgendaNotes_(existingKet) {
  return String(existingKet || '')
    .split('|')
    .map(function (p) { return p.trim(); })
    .filter(function (p) { return p && isAgendaNoteSegment_(p); })
    .join(' | ');
}

function mergeKeteranganWithAgendaNote_(existingKet, agendaNote) {
  const cleanOthers = String(existingKet || '')
    .split('|')
    .map(function (p) { return p.trim(); })
    .filter(function (p) { return p && p !== '-' && !isAgendaNoteSegment_(p); });
  const merged = [];
  if (agendaNote) merged.push(agendaNote);
  cleanOthers.forEach(function (p) { merged.push(p); });
  return merged.join(' | ') || '-';
}

/**
 * Upsert kolom Keterangan (Kendala & Reschedule) secara instant (<1 detik) dari Web App
 */
function handleInstantAgendaNoteWebhook_(payload) {
  const ss = getTargetSpreadsheet_();
  const visitSheet = ss.getSheetByName(CONFIG.TABS.VISIT);
  const nsoSheet = ss.getSheetByName(CONFIG.TABS.NSO);
  const combinedSheet = ss.getSheetByName(CONFIG.TABS.COMBINED);
  if (!visitSheet || !combinedSheet) {
    return { skipped: true, reason: 'Target tabs not found' };
  }

  const category = String(payload.category || 'VISIT').toUpperCase();
  const date = toYmd_(payload.visitDate || payload.date) || todayYmd_();
  const prevDate = toYmd_(payload.previousDate || (payload.rescheduleRequest && payload.rescheduleRequest.originalDate));
  const pic = String(payload.visitorName || payload.pic || '').trim() || '-';
  const storeCode = cleanStoreCode_(payload.storeCode);
  const storeName = String(payload.storeName || payload.title || '-').trim();
  const agendaNote = formatAgendaKendalaNote_(payload);
  const isRescheduleApproved = Boolean(
    payload.rescheduleRequest &&
    String(payload.rescheduleRequest.status || '').toUpperCase() === 'APPROVED' &&
    prevDate &&
    prevDate !== date
  );
  const today = todayYmd_();

  const matchesDate = function (rDate) {
    return rDate === date || (prevDate && rDate === prevDate);
  };

  if (category === 'NSO' && nsoSheet) {
    const lastRow = Math.max(4, nsoSheet.getLastRow());
    let matchRow = -1;
    let existingKet = '';
    if (lastRow >= 5) {
      const existing = nsoSheet.getRange(5, 1, lastRow - 4, 14).getDisplayValues();
      for (let i = 0; i < existing.length; i++) {
        const rDate = toYmd_(existing[i][1]);
        const rCode = cleanStoreCode_(existing[i][2]);
        const rStore = existing[i][3];
        if (matchesDate(rDate) && ((storeCode !== '-' && rCode === storeCode) || storeNamesMatch_(rStore, storeName))) {
          matchRow = 5 + i;
          existingKet = existing[i][13] || '';
          break;
        }
      }
    }
    if (matchRow !== -1) {
      if (isRescheduleApproved) {
        nsoSheet.getRange(matchRow, 2).setValue(date);
      }
      const nextKet = mergeKeteranganWithAgendaNote_(existingKet, agendaNote);
      nsoSheet.getRange(matchRow, 14).setValue(nextKet);
      stampRealtimeHeader_(nsoSheet, 'nso');
    }

    // Update Rekap Gabungan User col 10 (Keterangan) + Date col 1 bila reschedule disetujui
    const combLast = Math.max(4, combinedSheet.getLastRow());
    if (combLast >= 5) {
      const vals = combinedSheet.getRange(5, 1, combLast - 4, 10).getDisplayValues();
      for (let i = 0; i < vals.length; i++) {
        const rDate = toYmd_(vals[i][0]);
        if (
          matchesDate(rDate) &&
          picsMatch_(vals[i][1], pic) &&
          vals[i][2] === 'NSO' &&
          ((storeCode !== '-' && cleanStoreCode_(vals[i][3]) === storeCode) || storeNamesMatch_(vals[i][4], storeName))
        ) {
          if (isRescheduleApproved) {
            combinedSheet.getRange(5 + i, 1).setValue(date);
          }
          combinedSheet.getRange(5 + i, 10).setValue(mergeKeteranganWithAgendaNote_(vals[i][9], agendaNote));
          break;
        }
      }
    }
    stampRealtimeHeader_(combinedSheet, 'combined');
    return { action: 'updated_nso_note', matchRow: matchRow, storeName: storeName, note: agendaNote };
  }

  // Default: Laporan Visit Realtime (Col 15 = Keterangan)
  const lastRow = Math.max(4, visitSheet.getLastRow());
  let matchRow = -1;
  let existingRow = null;
  if (lastRow >= 5) {
    const existing = visitSheet.getRange(5, 1, lastRow - 4, 15).getDisplayValues();
    for (let i = 0; i < existing.length; i++) {
      const rDate = toYmd_(existing[i][1]);
      const rPic = existing[i][2];
      const rCode = cleanStoreCode_(existing[i][3]);
      const rStore = existing[i][4];
      if (
        matchesDate(rDate) &&
        picsMatch_(rPic, pic) &&
        ((storeCode !== '-' && rCode === storeCode) || storeNamesMatch_(rStore, storeName))
      ) {
        matchRow = 5 + i;
        existingRow = existing[i];
        break;
      }
    }
  }

  if (matchRow !== -1) {
    const nextKet = mergeKeteranganWithAgendaNote_(existingRow[14], agendaNote);
    if (isRescheduleApproved) {
      visitSheet.getRange(matchRow, 2).setValue(date);
    }
    visitSheet.getRange(matchRow, 15).setValue(nextKet);
  } else if (agendaNote && category === 'VISIT') {
    const targetRow = lastRow + 1;
    const isFuture = date > today;
    visitSheet.getRange(targetRow, 1, 1, 11).setValues([
      [
        targetRow - 4,
        date,
        pic,
        storeCode,
        storeName,
        isFuture ? 'Akan Datang' : 'Terjadwal (Belum Konfirmasi)',
        '-',
        '-',
        isFuture ? 'Akan Datang' : 'Belum Isi di App',
        isFuture ? 'Akan Datang' : 'Belum Email',
        '-',
      ],
    ]);
    visitSheet.getRange(targetRow, 4).setNumberFormat('@').setValue(storeCode);
    visitSheet.getRange(targetRow, 12, 1, 2).setValues([[isFuture ? '-' : 'Belum di Drive', '-']]);
    visitSheet.getRange(targetRow, 14).insertCheckboxes().setValue(false);
    visitSheet.getRange(targetRow, 15).setValue(agendaNote);
    matchRow = targetRow;
  }

  // Update Rekap Gabungan User (Col 10 = Keterangan, dan Col 1 = Tanggal bila Reschedule ACC)
  const combLast = Math.max(4, combinedSheet.getLastRow());
  let combMatchRow = -1;
  let combExistingKet = '';
  if (combLast >= 5) {
    const vals = combinedSheet.getRange(5, 1, combLast - 4, 10).getDisplayValues();
    for (let i = 0; i < vals.length; i++) {
      const rDate = toYmd_(vals[i][0]);
      if (
        matchesDate(rDate) &&
        picsMatch_(vals[i][1], pic) &&
        vals[i][2] === 'Visit Store' &&
        ((storeCode !== '-' && cleanStoreCode_(vals[i][3]) === storeCode) || storeNamesMatch_(vals[i][4], storeName))
      ) {
        combMatchRow = 5 + i;
        combExistingKet = vals[i][9] || '';
        break;
      }
    }
  }

  if (combMatchRow !== -1) {
    if (isRescheduleApproved) {
      combinedSheet.getRange(combMatchRow, 1).setValue(date);
    }
    combinedSheet.getRange(combMatchRow, 10).setValue(mergeKeteranganWithAgendaNote_(combExistingKet, agendaNote));
  } else if (agendaNote && category === 'VISIT') {
    const isFuture = date > today;
    upsertCombinedRow_(combinedSheet, {
      date: date,
      pic: pic,
      kategori: 'Visit Store',
      storeCode: storeCode,
      storeName: storeName,
      statusAktual: isFuture ? 'Akan Datang' : 'Terjadwal (Belum Konfirmasi)',
      detailAktual: isFuture ? 'Akan Datang' : 'Belum Email',
      statusRingkas: isFuture ? 'Akan Datang' : 'Belum Report / Pending',
      pdfUrl: '',
      keterangan: agendaNote,
    });
  }

  stampRealtimeHeader_(visitSheet, 'visit');
  stampRealtimeHeader_(combinedSheet, 'combined');
  ensureUserInDashboard_(ss, pic);
  return { action: 'updated_visit_note', row: matchRow, storeName: storeName, note: agendaNote };
}

/**
 * Upsert 1 baris Visit Attendance (Actual IN / Actual OUT) secara instant (<1 detik)
 */
function handleInstantAttendanceWebhook_(payload) {
  const ss = getTargetSpreadsheet_();
  const visitSheet = ss.getSheetByName(CONFIG.TABS.VISIT);
  const combinedSheet = ss.getSheetByName(CONFIG.TABS.COMBINED);
  if (!visitSheet || !combinedSheet) {
    return { skipped: true, reason: 'Target tabs not found' };
  }

  const date = toYmd_(payload.visitDate || payload.date) || todayYmd_();
  const pic = String(payload.visitorName || payload.pic || '').trim() || '-';
  const storeCode = cleanStoreCode_(payload.storeCode);
  const storeName = String(payload.storeName || '-').trim();
  const actualIn = String(payload.actualIn || '').trim();
  const actualOut = String(payload.actualOut || '').trim();
  if (!actualIn && !actualOut) return { skipped: true, reason: 'No actualIn/actualOut' };

  const lastRow = Math.max(4, visitSheet.getLastRow());
  let matchRow = -1;
  let existingRow = null;
  let placeholderRow = -1;
  let placeholderValues = null;
  if (lastRow >= 5) {
    const existing = visitSheet.getRange(5, 1, lastRow - 4, 15).getDisplayValues();
    for (let i = 0; i < existing.length; i++) {
      const rDate = toYmd_(existing[i][1]);
      const rPic = existing[i][2];
      const rCode = cleanStoreCode_(existing[i][3]);
      const rStore = existing[i][4];
      if (rDate === date && picsMatch_(rPic, pic)) {
        if ((storeCode !== '-' && rCode === storeCode) || storeNamesMatch_(rStore, storeName)) {
          matchRow = 5 + i;
          existingRow = existing[i];
          break;
        }
        if (placeholderRow === -1 && /belum ditentukan/i.test(String(rStore || ''))) {
          placeholderRow = 5 + i;
          placeholderValues = existing[i];
        }
      }
    }
  }
  if (matchRow === -1 && placeholderRow !== -1) {
    matchRow = placeholderRow;
    existingRow = placeholderValues;
  }

  const finalIn = actualIn || (existingRow && existingRow[6]) || '-';
  const finalOut = actualOut || (existingRow && existingRow[7]) || '-';

  if (matchRow !== -1) {
    if (placeholderRow === matchRow && storeName && storeName !== '-') {
      visitSheet.getRange(matchRow, 4).setNumberFormat('@').setValue(storeCode);
      visitSheet.getRange(matchRow, 5).setValue(storeName);
    }
    visitSheet.getRange(matchRow, 6, 1, 3).setValues([['Visit Terlaksana', finalIn, finalOut]]);
  } else {
    const targetRow = lastRow + 1;
    visitSheet.getRange(targetRow, 1, 1, 11).setValues([
      [targetRow - 4, date, pic, storeCode, storeName, 'Visit Terlaksana', finalIn, finalOut, 'Belum Isi di App', 'Belum Email', '-'],
    ]);
    visitSheet.getRange(targetRow, 4).setNumberFormat('@').setValue(storeCode);
    visitSheet.getRange(targetRow, 12, 1, 2).setValues([['Belum di Drive', '-']]);
    visitSheet.getRange(targetRow, 14).insertCheckboxes().setValue(false);
    visitSheet.getRange(targetRow, 15).setValue('Check-in/out realtime dari Web App');
    matchRow = targetRow;
  }

  const detParts = [];
  if (finalIn !== '-') detParts.push('IN ' + finalIn);
  if (finalOut !== '-') detParts.push('OUT ' + finalOut);
  const existingForm = (existingRow && existingRow[8]) || '';
  if (existingForm && !/belum isi|akan datang|-/i.test(existingForm)) detParts.push(existingForm);

  const preservedAttendanceNote =
    existingRow && existingRow[14] ? extractPreservedAgendaNotes_(existingRow[14]) : '';
  const attendanceKet = mergeKeteranganWithAgendaNote_(
    'Update IN/OUT realtime (' + nowWibLabel_() + ')',
    preservedAttendanceNote
  );

  upsertCombinedRow_(combinedSheet, {
    date: date,
    pic: pic,
    kategori: 'Visit Store',
    storeCode: storeCode,
    storeName: storeName,
    statusAktual: 'Visit Terlaksana',
    detailAktual: detParts.join(' | ') || 'Sedang Visit di Lokasi',
    statusRingkas: existingRow && /sudah/i.test(existingRow[9]) ? 'Sudah Report / PDF' : 'Belum Report / Pending',
    pdfUrl: '',
    keterangan: attendanceKet,
  });

  stampRealtimeHeader_(visitSheet, 'visit');
  stampRealtimeHeader_(combinedSheet, 'combined');
  ensureUserInDashboard_(ss, pic);
  return { action: 'updated_attendance', row: matchRow, storeName: storeName, actualIn: finalIn, actualOut: finalOut };
}

/**
 * Upsert 1 baris Visit secara instant (<1 detik) saat user Submit / Sync GDrive / Kirim Email di Web App.
 * Non-destructive: TIDAK PERNAH menghapus link PDF Drive/QSC yang sudah ada atau menurunkan status "Sudah Email"!
 */
function handleInstantVisitWebhook_(payload) {
  const ss = getTargetSpreadsheet_();
  const visitSheet = ss.getSheetByName(CONFIG.TABS.VISIT);
  const combinedSheet = ss.getSheetByName(CONFIG.TABS.COMBINED);
  if (!visitSheet || !combinedSheet) {
    return { skipped: true, reason: 'Target tabs not found' };
  }

  const date = toYmd_(payload.visitDate || payload.date) || todayYmd_();
  const pic = String(payload.visitorName || payload.pic || '').trim() || '-';
  const storeCode = String(payload.storeCode || '-').replace(/^STORE$/i, '-').trim() || '-';
  const storeName = String(payload.storeName || '-').trim();
  const inRaw = String(payload.actualIn || '').trim();
  const outRaw = String(payload.actualOut || '').trim();
  const obsCount = Number(payload.obsCount || 0);
  const photoCount = Number(payload.photoCount || 0);
  const incomingPdfUrl = String(payload.pdfUrl || '').trim();
  const incomingQscUrl = String(payload.qscPdfUrl || '').trim();
  const statusForm =
    (String(payload.status || '').toUpperCase() === 'SUBMITTED' ? 'SUBMITTED' : 'DRAFT') +
    ' (' + obsCount + ' Obs, ' + photoCount + ' Foto)';
  const today = todayYmd_();

  // Cari baris yang cocok di Laporan Visit Realtime (exact Date+PIC+Store, atau placeholder "Toko Belum Ditentukan")
  const lastRow = Math.max(4, visitSheet.getLastRow());
  let matchRow = -1;
  let existingRow = null;
  let placeholderRow = -1;
  let placeholderValues = null;
  if (lastRow >= 5) {
    const existing = visitSheet.getRange(5, 1, lastRow - 4, 15).getDisplayValues();
    for (let i = 0; i < existing.length; i++) {
      const rDate = toYmd_(existing[i][1]);
      const rPic = existing[i][2];
      const rCode = String(existing[i][3] || '').trim();
      const rStore = existing[i][4];
      if (rDate === date && picsMatch_(rPic, pic)) {
        if ((storeCode !== '-' && rCode === storeCode) || storeNamesMatch_(rStore, storeName)) {
          matchRow = 5 + i;
          existingRow = existing[i];
          break;
        }
        if (placeholderRow === -1 && /belum ditentukan/i.test(String(rStore || ''))) {
          placeholderRow = 5 + i;
          placeholderValues = existing[i];
        }
      }
    }
  }
  if (matchRow === -1 && placeholderRow !== -1) {
    matchRow = placeholderRow;
    existingRow = placeholderValues;
  }

  // Pertahankan link PDF/QSC & status "Sudah Email" yang sudah ada agar tidak pernah tertimpa kosong!
  let existingPdfUrl = '';
  let existingQscUrl = '';
  if (matchRow !== -1) {
    const rtvPdf = visitSheet.getRange(matchRow, 12).getRichTextValue();
    const rtvQsc = visitSheet.getRange(matchRow, 13).getRichTextValue();
    existingPdfUrl = rtvPdf ? String(rtvPdf.getLinkUrl() || '').trim() : '';
    existingQscUrl = rtvQsc ? String(rtvQsc.getLinkUrl() || '').trim() : '';
  }

  const finalPdfUrl = incomingPdfUrl || existingPdfUrl;
  const finalQscUrl = incomingQscUrl || existingQscUrl;
  const actualIn = (inRaw && inRaw !== '-' ? inRaw : (existingRow && existingRow[6])) || '-';
  const actualOut = (outRaw && outRaw !== '-' ? outRaw : (existingRow && existingRow[7])) || '-';
  const alreadyEmailed = Boolean(existingRow && String(existingRow[9] || '').trim() === 'Sudah Email');
  const isEmailed = Boolean(payload.emailSent || alreadyEmailed);
  const statusEmail = isEmailed ? 'Sudah Email' : 'Sudah Submit / PDF Drive';
  const tanggalReport =
    isEmailed && existingRow && existingRow[10] && existingRow[10] !== '-' && !payload.emailSent
      ? existingRow[10]
      : today;

  const ketBase =
    obsCount + ' temuan, ' + photoCount + ' foto' +
    (isEmailed && finalPdfUrl
      ? ' | Email terkirim & PDF tersimpan di Drive'
      : isEmailed
      ? ' | Email terkirim dari Web App'
      : finalPdfUrl
      ? ' | PDF tersimpan di Drive (Sync instant)'
      : ' | Submitted di Web App');

  const targetRow = matchRow !== -1 ? matchRow : lastRow + 1;
  const rowNo = targetRow - 4;
  const preservedAgendaNote =
    matchRow !== -1 ? extractPreservedAgendaNotes_(visitSheet.getRange(matchRow, 15).getDisplayValue()) : '';
  const finalKet = mergeKeteranganWithAgendaNote_(ketBase, preservedAgendaNote);

  visitSheet.getRange(targetRow, 1, 1, 11).setValues([
    [rowNo, date, pic, storeCode, storeName, 'Visit Terlaksana', actualIn, actualOut, statusForm, statusEmail, tanggalReport],
  ]);
  visitSheet.getRange(targetRow, 4).setNumberFormat('@').setValue(storeCode);
  applyRichLinkCell_(visitSheet.getRange(targetRow, 12), finalPdfUrl, finalPdfUrl ? 'Buka PDF Laporan' : 'Belum di Drive');
  applyRichLinkCell_(visitSheet.getRange(targetRow, 13), finalQscUrl, finalQscUrl ? 'Buka PDF QSC' : '-');
  if (matchRow === -1) {
    visitSheet.getRange(targetRow, 14).insertCheckboxes().setValue(Boolean(finalPdfUrl || isEmailed));
  } else if (finalPdfUrl || isEmailed) {
    visitSheet.getRange(targetRow, 14).setValue(true);
  }
  visitSheet.getRange(targetRow, 15).setValue(finalKet);

  // Upsert juga di Rekap Gabungan User agar Dashboard Interaktif (KPI + FILTER) berubah detik itu juga!
  upsertCombinedRow_(combinedSheet, {
    date: date,
    pic: pic,
    kategori: 'Visit Store',
    storeCode: storeCode,
    storeName: storeName,
    statusAktual: 'Visit Terlaksana',
    detailAktual:
      (actualIn !== '-' ? 'IN ' + actualIn + ' | ' : '') +
      (actualOut !== '-' ? 'OUT ' + actualOut + ' | ' : '') +
      statusForm +
      (isEmailed ? ' | Sudah Email' : ''),
    statusRingkas: 'Sudah Report / PDF',
    pdfUrl: finalPdfUrl,
    keterangan: finalKet,
  });

  stampRealtimeHeader_(visitSheet, 'visit');
  stampRealtimeHeader_(combinedSheet, 'combined');
  ensureUserInDashboard_(ss, pic);
  return {
    action: matchRow !== -1 ? 'updated' : 'inserted',
    row: targetRow,
    storeName: storeName,
    statusEmail: statusEmail,
    hasPdfDrive: Boolean(finalPdfUrl),
  };
}

/**
 * Upsert 1 baris NSO secara instant (<1 detik) saat Facilitator download/export PDF NSO di Web App
 */
function handleInstantNsoWebhook_(payload) {
  const ss = getTargetSpreadsheet_();
  const nsoSheet = ss.getSheetByName(CONFIG.TABS.NSO);
  const combinedSheet = ss.getSheetByName(CONFIG.TABS.COMBINED);
  if (!nsoSheet || !combinedSheet) {
    return { skipped: true, reason: 'Target tabs not found' };
  }

  const date = toYmd_(payload.date) || todayYmd_();
  const storeCode = String(payload.storeCode || '-').trim() || '-';
  const storeName = String(payload.storeName || '-').trim();
  const facilitator = String(payload.facilitator || '-').trim();
  const crewsCount = Number(payload.crewsCount || 0);
  const groupsCount = Number(payload.groupsCount || 0);
  const pdfUrl = String(payload.pdfUrl || '').trim();
  const today = todayYmd_();

  const lastRow = Math.max(4, nsoSheet.getLastRow());
  let matchRow = -1;
  let existingPics = facilitator;
  if (lastRow >= 5) {
    const existing = nsoSheet.getRange(5, 1, lastRow - 4, 14).getDisplayValues();
    for (let i = 0; i < existing.length; i++) {
      const rDate = toYmd_(existing[i][1]);
      const rCode = String(existing[i][2] || '').trim();
      const rStore = existing[i][3];
      const dateClose = !rDate || !date || Math.abs(dateDiffDays_(rDate, date)) <= 3;
      if (dateClose && ((storeCode !== '-' && rCode === storeCode) || storeNamesMatch_(rStore, storeName))) {
        matchRow = 5 + i;
        existingPics = existing[i][5] || facilitator;
        break;
      }
    }
  }

  const targetRow = matchRow !== -1 ? matchRow : lastRow + 1;
  const statusForm = 'Sudah Isi di App (' + crewsCount + ' Crew, ' + groupsCount + ' Grup)';
  const statusDrive = pdfUrl ? 'Sudah di Drive' : (matchRow !== -1 ? nsoSheet.getRange(matchRow, 11).getDisplayValue() : 'Belum di Drive');
  const ket =
    (payload.regionalManager ? 'RM: ' + payload.regionalManager + ' | ' : '') +
    (payload.areaManager ? 'AM: ' + payload.areaManager + ' | ' : '') +
    'Export PDF NSO dari Web App (' + today + ')';

  if (matchRow === -1) {
    nsoSheet.getRange(targetRow, 1, 1, 11).setValues([
      [targetRow - 4, date, storeCode, storeName, 'Simulasi NSO', existingPics, facilitator, statusForm, crewsCount || '-', today, statusDrive],
    ]);
    nsoSheet.getRange(targetRow, 3).setNumberFormat('@').setValue(storeCode);
    applyRichLinkCell_(nsoSheet.getRange(targetRow, 12), pdfUrl, pdfUrl ? 'Buka PDF NSO' : 'Belum di Drive');
    nsoSheet.getRange(targetRow, 13).insertCheckboxes().setValue(Boolean(pdfUrl));
    nsoSheet.getRange(targetRow, 14).setValue(ket);
  } else {
    nsoSheet.getRange(targetRow, 7, 1, 4).setValues([[facilitator, statusForm, crewsCount || '-', today]]);
    if (pdfUrl) {
      nsoSheet.getRange(targetRow, 11).setValue('Sudah di Drive');
      applyRichLinkCell_(nsoSheet.getRange(targetRow, 12), pdfUrl, 'Buka PDF NSO');
      nsoSheet.getRange(targetRow, 13).setValue(true);
    }
    nsoSheet.getRange(targetRow, 14).setValue(ket);
  }

  // Update semua PIC di Rekap Gabungan User
  const picList = String(existingPics || facilitator)
    .split(',')
    .map(function (x) { return x.trim(); })
    .filter(Boolean);
  picList.forEach(function (p) {
    upsertCombinedRow_(combinedSheet, {
      date: date,
      pic: p,
      kategori: 'NSO',
      storeCode: storeCode,
      storeName: storeName,
      statusAktual: 'Simulasi NSO',
      detailAktual: 'Form NSO App (' + crewsCount + ' Crew)',
      statusRingkas: pdfUrl ? 'Sudah Report / PDF' : 'Belum Report / Pending',
      pdfUrl: pdfUrl,
      keterangan: ket,
    });
    ensureUserInDashboard_(ss, p);
  });

  stampRealtimeHeader_(nsoSheet, 'nso');
  stampRealtimeHeader_(combinedSheet, 'combined');
  return { action: matchRow !== -1 ? 'updated' : 'inserted', row: targetRow, storeName: storeName };
}

// ============================================================================
// 2B. INSTANT FULL CRUD HANDLERS (CREATE, EDIT, DELETE, BATCH, IMPORT & DRAFT)
// ============================================================================
function extractCleanStoreNameFromAgenda_(ag) {
  if (!ag) return '-';
  const cat = String(ag.category || '').toUpperCase();
  if (cat === 'NSO') {
    const title = String(ag.title || '').trim();
    const cleaned = title
      .replace(/^NSO\s+Simulasi\s+Reopening\s+/i, '')
      .replace(/^Simulasi\s+NSO\s+/i, '')
      .replace(/^NSO\s+/i, '')
      .trim();
    return cleaned || String(ag.storeName || ag.location || '-').trim() || '-';
  }
  const raw = String(ag.refStoreName || ag.storeName || ag.location || ag.title || '')
    .replace(/^Visit\s*(Store|Toko)\s*[-–:]?\s*/i, '')
    .trim();
  return raw || '-';
}

function renumberSheetColumnA_(sheet) {
  if (!sheet) return;
  const lastRow = sheet.getLastRow();
  if (lastRow < 5) return;
  const count = lastRow - 4;
  const nums = [];
  for (let i = 0; i < count; i++) {
    nums.push([i + 1]);
  }
  sheet.getRange(5, 1, count, 1).setValues(nums);
}

function findVisitRowIndex_(visitSheet, date, pic, storeCode, storeName) {
  if (!visitSheet) return { row: -1, values: null };
  const lastRow = visitSheet.getLastRow();
  if (lastRow < 5) return { row: -1, values: null };
  const rows = visitSheet.getRange(5, 1, lastRow - 4, 15).getDisplayValues();
  for (let i = 0; i < rows.length; i++) {
    const rDate = toYmd_(rows[i][1]);
    const rPic = rows[i][2];
    const rCode = cleanStoreCode_(rows[i][3]);
    const rStore = rows[i][4];
    if (
      rDate === date &&
      picsMatch_(rPic, pic) &&
      ((storeCode !== '-' && rCode === storeCode) || storeNamesMatch_(rStore, storeName))
    ) {
      return { row: 5 + i, values: rows[i] };
    }
  }
  return { row: -1, values: null };
}

function findNsoRowIndex_(nsoSheet, date, storeCode, storeName) {
  if (!nsoSheet) return { row: -1, values: null };
  const lastRow = nsoSheet.getLastRow();
  if (lastRow < 5) return { row: -1, values: null };
  const rows = nsoSheet.getRange(5, 1, lastRow - 4, 14).getDisplayValues();
  for (let i = 0; i < rows.length; i++) {
    const rDate = toYmd_(rows[i][1]);
    const rCode = cleanStoreCode_(rows[i][2]);
    const rStore = rows[i][3];
    if (
      rDate === date &&
      ((storeCode !== '-' && rCode === storeCode) || storeNamesMatch_(rStore, storeName))
    ) {
      return { row: 5 + i, values: rows[i] };
    }
  }
  return { row: -1, values: null };
}

function deleteCombinedRow_(combinedSheet, date, pic, kategori, storeCode, storeName) {
  if (!combinedSheet) return false;
  const lastRow = combinedSheet.getLastRow();
  if (lastRow < 5) return false;
  const vals = combinedSheet.getRange(5, 1, lastRow - 4, 10).getDisplayValues();
  for (let i = vals.length - 1; i >= 0; i--) {
    const rDate = toYmd_(vals[i][0]);
    if (
      rDate === date &&
      picsMatch_(vals[i][1], pic) &&
      vals[i][2] === kategori &&
      ((storeCode !== '-' && cleanStoreCode_(vals[i][3]) === storeCode) || storeNamesMatch_(vals[i][4], storeName))
    ) {
      combinedSheet.deleteRow(5 + i);
      return true;
    }
  }
  return false;
}

function upsertVisitAgendaInstant_(ss, visitSheet, combinedSheet, ag, prevMatch) {
  const date = toYmd_(ag.date || ag.visitDate) || todayYmd_();
  if (date < CONFIG.START_DATE_FILTER) return { skipped: true, reason: 'Before START_DATE_FILTER' };

  const pic = String(ag.pic || ag.visitorName || '').trim() || '-';
  const storeCode = cleanStoreCode_(ag.refStoreCode || ag.storeCode);
  const storeName = extractCleanStoreNameFromAgenda_(ag);
  const actualIn = String(ag.actualIn || '').trim();
  const actualOut = String(ag.actualOut || '').trim();
  const agendaNote = formatAgendaKendalaNote_(ag);
  const today = todayYmd_();
  const isFuture = date > today;

  let hit = { row: -1, values: null };
  if (prevMatch) {
    hit = findVisitRowIndex_(visitSheet, prevMatch.date, prevMatch.pic, prevMatch.storeCode, prevMatch.storeName);
  }
  if (hit.row === -1) {
    hit = findVisitRowIndex_(visitSheet, date, pic, storeCode, storeName);
  }

  const existing = hit.values;
  const existingIn = existing ? String(existing[6] || '-').trim() : '-';
  const existingOut = existing ? String(existing[7] || '-').trim() : '-';
  const finalIn = actualIn || existingIn || '-';
  const finalOut = actualOut || existingOut || '-';

  const existingForm = existing ? String(existing[8] || '').trim() : '';
  const existingEmail = existing ? String(existing[9] || '').trim() : '';
  const existingEmailDate = existing ? String(existing[10] || '-').trim() : '-';
  const existingPdfLabel = existing ? String(existing[11] || '').trim() : '';
  const existingQscLabel = existing ? String(existing[12] || '-').trim() : '-';
  const existingKet = existing ? String(existing[14] || '').trim() : '';

  const hasProof = Boolean(
    ag.completed ||
    (finalIn && finalIn !== '-') ||
    (finalOut && finalOut !== '-') ||
    /SUBMITTED|DRAFT/i.test(existingForm) ||
    /Sudah/i.test(existingEmail)
  );

  const statusAktual = hasProof
    ? 'Visit Terlaksana'
    : isFuture
    ? 'Akan Datang'
    : 'Terjadwal (Belum Konfirmasi)';
  const statusForm =
    existingForm && /SUBMITTED|DRAFT/i.test(existingForm)
      ? existingForm
      : isFuture
      ? 'Akan Datang'
      : 'Belum Isi di App';
  const statusEmail =
    existingEmail && /Sudah/i.test(existingEmail)
      ? existingEmail
      : isFuture
      ? 'Akan Datang'
      : 'Belum Email';
  const finalKet = mergeKeteranganWithAgendaNote_(
    existingKet && existingKet !== 'Jadwal mendatang'
      ? existingKet
      : isFuture
      ? 'Jadwal mendatang'
      : 'Sync realtime jadwal dari Web App',
    agendaNote
  );

  let targetRow = hit.row;
  if (targetRow === -1) {
    targetRow = Math.max(4, visitSheet.getLastRow()) + 1;
    visitSheet.getRange(targetRow, 1, 1, 11).setValues([
      [targetRow - 4, date, pic, storeCode, storeName, statusAktual, finalIn, finalOut, statusForm, statusEmail, existingEmailDate || '-'],
    ]);
    visitSheet.getRange(targetRow, 4).setNumberFormat('@').setValue(storeCode);
    visitSheet.getRange(targetRow, 12, 1, 2).setValues([[isFuture ? '-' : 'Belum di Drive', '-']]);
    visitSheet.getRange(targetRow, 14).insertCheckboxes().setValue(false);
    visitSheet.getRange(targetRow, 15).setValue(finalKet);
  } else {
    visitSheet.getRange(targetRow, 2, 1, 10).setValues([
      [date, pic, storeCode, storeName, statusAktual, finalIn, finalOut, statusForm, statusEmail, existingEmailDate || '-'],
    ]);
    visitSheet.getRange(targetRow, 4).setNumberFormat('@').setValue(storeCode);
    if (!existingPdfLabel || existingPdfLabel === '-') {
      visitSheet.getRange(targetRow, 12).setValue(isFuture ? '-' : 'Belum di Drive');
    }
    if (!existingQscLabel) {
      visitSheet.getRange(targetRow, 13).setValue('-');
    }
    visitSheet.getRange(targetRow, 15).setValue(finalKet);
  }

  // Jika key lama (tanggal / PIC / toko) berubah saat edit, hapus baris lama di Rekap Gabungan
  if (
    prevMatch &&
    (prevMatch.date !== date || !picsMatch_(prevMatch.pic, pic) || !storeNamesMatch_(prevMatch.storeName, storeName))
  ) {
    deleteCombinedRow_(combinedSheet, prevMatch.date, prevMatch.pic, 'Visit Store', prevMatch.storeCode, prevMatch.storeName);
  }

  const detParts = [];
  if (finalIn !== '-') detParts.push('IN ' + finalIn);
  if (finalOut !== '-') detParts.push('OUT ' + finalOut);
  if (statusForm && !/belum isi|akan datang|-/i.test(statusForm)) detParts.push(statusForm);

  let statusRingkas = 'Belum Report / Pending';
  if (/Sudah/i.test(statusEmail)) statusRingkas = 'Sudah Report / PDF';
  else if (isFuture && !hasProof) statusRingkas = 'Akan Datang';

  const existingPdfUrl =
    targetRow !== -1 && visitSheet.getRange(targetRow, 12).getRichTextValue()
      ? String(visitSheet.getRange(targetRow, 12).getRichTextValue().getLinkUrl() || '')
      : '';

  upsertCombinedRow_(combinedSheet, {
    date: date,
    pic: pic,
    kategori: 'Visit Store',
    storeCode: storeCode,
    storeName: storeName,
    statusAktual: statusAktual,
    detailAktual: detParts.join(' | ') || statusEmail,
    statusRingkas: statusRingkas,
    pdfUrl: existingPdfUrl,
    keterangan: finalKet,
  });

  ensureUserInDashboard_(ss, pic);
  return { action: hit.row === -1 ? 'inserted_visit' : 'updated_visit', row: targetRow, storeName: storeName };
}

function upsertNsoAgendaInstant_(ss, nsoSheet, combinedSheet, ag, prevMatch) {
  if (!nsoSheet) return { skipped: true, reason: 'NSO tab missing' };
  const date = toYmd_(ag.date) || todayYmd_();
  if (date < CONFIG.START_DATE_FILTER) return { skipped: true, reason: 'Before START_DATE_FILTER' };

  const pic = String(ag.pic || '').trim() || '-';
  const storeCode = cleanStoreCode_(ag.refStoreCode || ag.storeCode);
  const storeName = extractCleanStoreNameFromAgenda_(ag);
  const jenisAgenda = /reopening/i.test(String(ag.title || '')) ? 'NSO Reopening' : 'Simulasi NSO';
  const agendaNote = formatAgendaKendalaNote_(ag);
  const today = todayYmd_();
  const isFuture = date > today;

  let hit = { row: -1, values: null };
  if (prevMatch) {
    hit = findNsoRowIndex_(nsoSheet, prevMatch.date, prevMatch.storeCode, prevMatch.storeName);
  }
  if (hit.row === -1) {
    hit = findNsoRowIndex_(nsoSheet, date, storeCode, storeName);
  }

  let targetRow = hit.row;
  let existingPdfUrl = '';
  let finalKet = agendaNote || (isFuture ? 'Jadwal mendatang' : 'Belum ada form NSO & belum ada PDF di Drive');

  if (targetRow === -1) {
    targetRow = Math.max(4, nsoSheet.getLastRow()) + 1;
    nsoSheet.getRange(targetRow, 1, 1, 11).setValues([
      [
        targetRow - 4,
        date,
        storeCode,
        storeName,
        jenisAgenda,
        pic,
        '-',
        isFuture ? 'Akan Datang' : 'Belum Isi di App',
        '-',
        '-',
        isFuture ? 'Akan Datang' : 'Belum di Drive',
      ],
    ]);
    nsoSheet.getRange(targetRow, 3).setNumberFormat('@').setValue(storeCode);
    nsoSheet.getRange(targetRow, 12).setValue(isFuture ? '-' : 'Belum di Drive');
    nsoSheet.getRange(targetRow, 13).insertCheckboxes().setValue(false);
    nsoSheet.getRange(targetRow, 14).setValue(finalKet);
  } else {
    const existing = hit.values;
    const oldPics = String(existing[5] || '')
      .split(',')
      .map(function (p) { return p.trim(); })
      .filter(function (p) { return p && p !== '-'; });
    if (prevMatch && prevMatch.pic && !picsMatch_(prevMatch.pic, pic)) {
      for (let i = oldPics.length - 1; i >= 0; i--) {
        if (picsMatch_(oldPics[i], prevMatch.pic)) oldPics.splice(i, 1);
      }
    }
    if (pic !== '-' && !oldPics.some(function (p) { return picsMatch_(p, pic); })) {
      oldPics.push(pic);
    }
    finalKet = mergeKeteranganWithAgendaNote_(existing[13] || '', agendaNote);
    nsoSheet.getRange(targetRow, 2, 1, 5).setValues([[date, storeCode, storeName, jenisAgenda, oldPics.join(', ') || pic]]);
    nsoSheet.getRange(targetRow, 3).setNumberFormat('@').setValue(storeCode);
    nsoSheet.getRange(targetRow, 14).setValue(finalKet);
    const rtv = nsoSheet.getRange(targetRow, 12).getRichTextValue();
    existingPdfUrl = rtv ? String(rtv.getLinkUrl() || '') : '';
  }

  if (
    prevMatch &&
    (prevMatch.date !== date || !picsMatch_(prevMatch.pic, pic) || !storeNamesMatch_(prevMatch.storeName, storeName))
  ) {
    deleteCombinedRow_(combinedSheet, prevMatch.date, prevMatch.pic, 'NSO', prevMatch.storeCode, prevMatch.storeName);
  }

  upsertCombinedRow_(combinedSheet, {
    date: date,
    pic: pic,
    kategori: 'NSO',
    storeCode: storeCode,
    storeName: storeName,
    statusAktual: jenisAgenda,
    detailAktual: isFuture ? 'Akan Datang' : 'Belum Isi',
    statusRingkas: existingPdfUrl ? 'Sudah Report / PDF' : isFuture ? 'Akan Datang' : 'Belum Report / Pending',
    pdfUrl: existingPdfUrl,
    keterangan: finalKet,
  });

  ensureUserInDashboard_(ss, pic);
  return { action: hit.row === -1 ? 'inserted_nso' : 'updated_nso', row: targetRow, storeName: storeName };
}

function deleteAgendaInstant_(visitSheet, nsoSheet, combinedSheet, ag) {
  if (!ag) return { deleted: false, reason: 'Empty agenda' };
  const category = String(ag.category || '').toUpperCase();
  const date = toYmd_(ag.date || ag.visitDate);
  const pic = String(ag.pic || ag.visitorName || '').trim();
  const storeCode = cleanStoreCode_(ag.refStoreCode || ag.storeCode);
  const storeName = extractCleanStoreNameFromAgenda_(ag);
  if (!date) return { deleted: false, reason: 'No date' };

  if (category === 'VISIT') {
    const hit = findVisitRowIndex_(visitSheet, date, pic, storeCode, storeName);
    let removedMain = false;
    if (hit.row !== -1) {
      visitSheet.deleteRow(hit.row);
      renumberSheetColumnA_(visitSheet);
      removedMain = true;
    }
    const removedComb = deleteCombinedRow_(combinedSheet, date, pic, 'Visit Store', storeCode, storeName);
    return { deleted: removedMain || removedComb, category: 'VISIT', storeName: storeName, removedMain: removedMain, removedComb: removedComb };
  }

  if (category === 'NSO' && nsoSheet) {
    const hit = findNsoRowIndex_(nsoSheet, date, storeCode, storeName);
    let removedMain = false;
    if (hit.row !== -1) {
      const existingPics = String(hit.values[5] || '')
        .split(',')
        .map(function (p) { return p.trim(); })
        .filter(Boolean);
      const remainingPics = pic
        ? existingPics.filter(function (p) { return !picsMatch_(p, pic); })
        : [];
      if (remainingPics.length === 0) {
        nsoSheet.deleteRow(hit.row);
        renumberSheetColumnA_(nsoSheet);
      } else {
        nsoSheet.getRange(hit.row, 6).setValue(remainingPics.join(', '));
      }
      removedMain = true;
    }
    const removedComb = deleteCombinedRow_(combinedSheet, date, pic, 'NSO', storeCode, storeName);
    return { deleted: removedMain || removedComb, category: 'NSO', storeName: storeName, removedMain: removedMain, removedComb: removedComb };
  }

  return { deleted: false, reason: 'Non-monitored category: ' + category };
}

function handleInstantAgendaCreateWebhook_(payload) {
  const ss = getTargetSpreadsheet_();
  const visitSheet = ss.getSheetByName(CONFIG.TABS.VISIT);
  const nsoSheet = ss.getSheetByName(CONFIG.TABS.NSO);
  const combinedSheet = ss.getSheetByName(CONFIG.TABS.COMBINED);
  const ag = payload.agenda || payload;
  const cat = String(ag.category || '').toUpperCase();

  let res;
  if (cat === 'VISIT') {
    res = upsertVisitAgendaInstant_(ss, visitSheet, combinedSheet, ag, null);
    stampRealtimeHeader_(visitSheet, 'visit');
    stampRealtimeHeader_(combinedSheet, 'combined');
  } else if (cat === 'NSO') {
    res = upsertNsoAgendaInstant_(ss, nsoSheet, combinedSheet, ag, null);
    stampRealtimeHeader_(nsoSheet, 'nso');
    stampRealtimeHeader_(combinedSheet, 'combined');
  } else {
    res = { skipped: true, reason: 'Category ' + cat + ' not in Visit/NSO tabs' };
  }
  return res;
}

function handleInstantAgendasBatchCreateWebhook_(payload) {
  const ss = getTargetSpreadsheet_();
  const visitSheet = ss.getSheetByName(CONFIG.TABS.VISIT);
  const nsoSheet = ss.getSheetByName(CONFIG.TABS.NSO);
  const combinedSheet = ss.getSheetByName(CONFIG.TABS.COMBINED);
  const list = Array.isArray(payload.agendas) ? payload.agendas : [];
  let visitTouched = 0;
  let nsoTouched = 0;

  list.forEach(function (ag) {
    if (!ag) return;
    const cat = String(ag.category || '').toUpperCase();
    if (cat === 'VISIT') {
      upsertVisitAgendaInstant_(ss, visitSheet, combinedSheet, ag, null);
      visitTouched++;
    } else if (cat === 'NSO') {
      upsertNsoAgendaInstant_(ss, nsoSheet, combinedSheet, ag, null);
      nsoTouched++;
    }
  });

  if (visitTouched > 0) stampRealtimeHeader_(visitSheet, 'visit');
  if (nsoTouched > 0) stampRealtimeHeader_(nsoSheet, 'nso');
  if (visitTouched > 0 || nsoTouched > 0) stampRealtimeHeader_(combinedSheet, 'combined');
  return { action: 'batch_created', visitTouched: visitTouched, nsoTouched: nsoTouched };
}

function handleInstantAgendaUpdateWebhook_(payload) {
  const ss = getTargetSpreadsheet_();
  const visitSheet = ss.getSheetByName(CONFIG.TABS.VISIT);
  const nsoSheet = ss.getSheetByName(CONFIG.TABS.NSO);
  const combinedSheet = ss.getSheetByName(CONFIG.TABS.COMBINED);
  const ag = payload.agenda || payload;
  const prev = payload.previousAgenda || null;
  const newCat = String(ag.category || '').toUpperCase();
  const oldCat = prev ? String(prev.category || newCat).toUpperCase() : newCat;

  const prevMatch = prev
    ? {
        date: toYmd_(prev.date || prev.visitDate),
        pic: String(prev.pic || prev.visitorName || '').trim(),
        storeCode: cleanStoreCode_(prev.refStoreCode || prev.storeCode),
        storeName: extractCleanStoreNameFromAgenda_(prev),
      }
    : null;

  let res = { action: 'noop' };

  // Jika kategori berubah dari VISIT/NSO ke kategori lain -> hapus baris lama dulu agar tidak duplikat/nyangkut!
  if (prev && oldCat !== newCat && (oldCat === 'VISIT' || oldCat === 'NSO')) {
    deleteAgendaInstant_(visitSheet, nsoSheet, combinedSheet, prev);
    if (oldCat === 'VISIT') stampRealtimeHeader_(visitSheet, 'visit');
    if (oldCat === 'NSO') stampRealtimeHeader_(nsoSheet, 'nso');
  }

  if (newCat === 'VISIT') {
    res = upsertVisitAgendaInstant_(ss, visitSheet, combinedSheet, ag, oldCat === 'VISIT' ? prevMatch : null);
    stampRealtimeHeader_(visitSheet, 'visit');
    stampRealtimeHeader_(combinedSheet, 'combined');
  } else if (newCat === 'NSO') {
    res = upsertNsoAgendaInstant_(ss, nsoSheet, combinedSheet, ag, oldCat === 'NSO' ? prevMatch : null);
    stampRealtimeHeader_(nsoSheet, 'nso');
    stampRealtimeHeader_(combinedSheet, 'combined');
  } else if (prev && (oldCat === 'VISIT' || oldCat === 'NSO')) {
    stampRealtimeHeader_(combinedSheet, 'combined');
    res = { action: 'removed_after_category_change', from: oldCat, to: newCat };
  }

  return res;
}

function handleInstantAgendaDeleteWebhook_(payload) {
  const ss = getTargetSpreadsheet_();
  const visitSheet = ss.getSheetByName(CONFIG.TABS.VISIT);
  const nsoSheet = ss.getSheetByName(CONFIG.TABS.NSO);
  const combinedSheet = ss.getSheetByName(CONFIG.TABS.COMBINED);
  const ag = payload.agenda || payload;
  const res = deleteAgendaInstant_(visitSheet, nsoSheet, combinedSheet, ag);
  const cat = String(ag.category || '').toUpperCase();
  if (cat === 'VISIT') stampRealtimeHeader_(visitSheet, 'visit');
  if (cat === 'NSO') stampRealtimeHeader_(nsoSheet, 'nso');
  if (res.deleted) stampRealtimeHeader_(combinedSheet, 'combined');
  return res;
}

function handleInstantSchedulesSyncedWebhook_(payload) {
  const added = Array.isArray(payload.addedAgendas) ? payload.addedAgendas : [];
  const removed = Array.isArray(payload.removedAgendas) ? payload.removedAgendas : [];
  const relevantAdded = added.filter(function (a) {
    const c = String((a && a.category) || '').toUpperCase();
    return c === 'VISIT' || c === 'NSO';
  });
  const relevantRemoved = removed.filter(function (a) {
    const c = String((a && a.category) || '').toUpperCase();
    return c === 'VISIT' || c === 'NSO';
  });

  // Jika impor Excel besar (> 35 perubahan), langsung jalankan rekonsiliasi penuh agar 100% akurat
  if (relevantAdded.length + relevantRemoved.length > 35 || (relevantAdded.length === 0 && relevantRemoved.length === 0)) {
    return { action: 'full_reconcile', summary: syncAllMonitoringRealtime_(true) };
  }

  const ss = getTargetSpreadsheet_();
  const visitSheet = ss.getSheetByName(CONFIG.TABS.VISIT);
  const nsoSheet = ss.getSheetByName(CONFIG.TABS.NSO);
  const combinedSheet = ss.getSheetByName(CONFIG.TABS.COMBINED);

  relevantRemoved.forEach(function (ag) {
    deleteAgendaInstant_(visitSheet, nsoSheet, combinedSheet, ag);
  });
  relevantAdded.forEach(function (ag) {
    const c = String(ag.category || '').toUpperCase();
    if (c === 'VISIT') upsertVisitAgendaInstant_(ss, visitSheet, combinedSheet, ag, null);
    else if (c === 'NSO') upsertNsoAgendaInstant_(ss, nsoSheet, combinedSheet, ag, null);
  });

  stampRealtimeHeader_(visitSheet, 'visit');
  stampRealtimeHeader_(nsoSheet, 'nso');
  stampRealtimeHeader_(combinedSheet, 'combined');
  return { action: 'delta_synced', added: relevantAdded.length, removed: relevantRemoved.length };
}

function handleInstantVisitDraftWebhook_(payload) {
  const ss = getTargetSpreadsheet_();
  const visitSheet = ss.getSheetByName(CONFIG.TABS.VISIT);
  const combinedSheet = ss.getSheetByName(CONFIG.TABS.COMBINED);
  if (!visitSheet || !combinedSheet) return { skipped: true, reason: 'Target tabs not found' };

  const date = toYmd_(payload.visitDate || payload.date) || todayYmd_();
  const pic = String(payload.visitorName || payload.pic || '').trim() || '-';
  const storeCode = cleanStoreCode_(payload.storeCode);
  const storeName = String(payload.storeName || '-').trim();
  const actualIn = String(payload.actualIn || '').trim();
  const actualOut = String(payload.actualOut || '').trim();
  const obsCount = Number(payload.obsCount || 0);
  const photoCount = Number(payload.photoCount || 0);
  const isSubmitted = String(payload.status || '').toUpperCase() === 'SUBMITTED';

  const hit = findVisitRowIndex_(visitSheet, date, pic, storeCode, storeName);
  const existing = hit.values;
  const existingForm = existing ? String(existing[8] || '') : '';
  const keepSubmitted = isSubmitted || /^SUBMITTED/i.test(existingForm);
  const statusForm = (keepSubmitted ? 'SUBMITTED' : 'DRAFT') + ' (' + obsCount + ' Obs, ' + photoCount + ' Foto)';
  const finalIn = actualIn || (existing && existing[6]) || '-';
  const finalOut = actualOut || (existing && existing[7]) || '-';
  const existingEmail = existing ? String(existing[9] || 'Belum Email') : 'Belum Email';
  const existingEmailDate = existing ? String(existing[10] || '-') : '-';
  const preservedNote = existing ? extractPreservedAgendaNotes_(existing[14]) : '';
  const ket = mergeKeteranganWithAgendaNote_(
    obsCount + ' temuan, ' + photoCount + ' foto' + (finalOut === '-' ? ' | Sedang Visit di Lokasi' : ''),
    preservedNote
  );

  let targetRow = hit.row;
  if (targetRow === -1) {
    targetRow = Math.max(4, visitSheet.getLastRow()) + 1;
    visitSheet.getRange(targetRow, 1, 1, 11).setValues([
      [targetRow - 4, date, pic, storeCode, storeName, 'Visit Terlaksana', finalIn, finalOut, statusForm, existingEmail, existingEmailDate],
    ]);
    visitSheet.getRange(targetRow, 4).setNumberFormat('@').setValue(storeCode);
    visitSheet.getRange(targetRow, 12, 1, 2).setValues([['Belum di Drive', '-']]);
    visitSheet.getRange(targetRow, 14).insertCheckboxes().setValue(false);
    visitSheet.getRange(targetRow, 15).setValue(ket);
  } else {
    visitSheet.getRange(targetRow, 6, 1, 4).setValues([['Visit Terlaksana', finalIn, finalOut, statusForm]]);
    visitSheet.getRange(targetRow, 15).setValue(ket);
  }

  const rtv = visitSheet.getRange(targetRow, 12).getRichTextValue();
  const existingPdfUrl = rtv ? String(rtv.getLinkUrl() || '') : '';

  upsertCombinedRow_(combinedSheet, {
    date: date,
    pic: pic,
    kategori: 'Visit Store',
    storeCode: storeCode,
    storeName: storeName,
    statusAktual: 'Visit Terlaksana',
    detailAktual:
      (finalIn !== '-' ? 'IN ' + finalIn + ' | ' : '') +
      (finalOut !== '-' ? 'OUT ' + finalOut + ' | ' : '') +
      statusForm,
    statusRingkas: /Sudah/i.test(existingEmail) ? 'Sudah Report / PDF' : 'Belum Report / Pending',
    pdfUrl: existingPdfUrl,
    keterangan: ket,
  });

  stampRealtimeHeader_(visitSheet, 'visit');
  stampRealtimeHeader_(combinedSheet, 'combined');
  ensureUserInDashboard_(ss, pic);
  return { action: hit.row === -1 ? 'inserted_draft' : 'updated_draft', row: targetRow, storeName: storeName };
}

// ============================================================================
// 3. FULL REALTIME AUTO-SYNC ENGINE (JADWAL + D1/GAS + FIRESTORE + DRIVE + GMAIL)
// ============================================================================
function syncAllMonitoringRealtime() {
  return syncAllMonitoringRealtime_(false);
}

function syncAllMonitoringRealtime_(callerHoldsLock) {
  const lock = callerHoldsLock ? null : LockService.getScriptLock();
  if (lock) {
    lock.waitLock(30000);
  }
  try {
    const ss = getTargetSpreadsheet_();
    const today = todayYmd_();

    // 1. Baca semua sumber live (Cloudflare D1 PRIMARY + GAS fallback!)
    const liveSchedules = fetchMergedSchedules_();
    const appVisitReports = fetchMergedVisitReports_();
    const nsoFirestore = fetchFirestoreNsoDocs_();
    const driveIndex = scanGoogleDrivePdfs_();
    const gmailIndex = scanGmailReportEmails_();
    const origNotes = readOriginalVisitTabsReadOnly_(ss);

    // Simpan status centang manual Verifikasi Admin & bukti PDF/Email yg sudah tercatat sebelum refresh
    const visitSheetObj = ss.getSheetByName(CONFIG.TABS.VISIT);
    const nsoSheetObj = ss.getSheetByName(CONFIG.TABS.NSO);
    const visitChecks = readExistingCheckboxes_(visitSheetObj, 14, [1, 2, 4]);
    const visitExistingProofs = readExistingVisitProofs_(visitSheetObj);
    const nsoChecks = readExistingCheckboxes_(nsoSheetObj, 13, [1, 3]);

    // 2. Rekonsiliasi Visit Store (Jadwal Curated + Jadwal Live D1 + Laporan Aktual tanpa jadwal)
    const visitRows = buildVisitRows_(liveSchedules, appVisitReports, driveIndex, gmailIndex, origNotes, today, visitExistingProofs);

    // 3. Rekonsiliasi NSO
    const nsoResult = buildNsoRows_(liveSchedules, nsoFirestore, driveIndex, gmailIndex, today);
    const nsoRows = nsoResult.events;
    const nsoPerUser = nsoResult.perUser;

    // 4. Gabungkan untuk Engine Dashboard Interaktif (terbaru di atas)
    const combinedRows = buildCombinedRows_(visitRows, nsoRows, nsoPerUser);

    // 5. Tulis ke 3 tab data (TIDAK PERNAH menyentuh 3 tab asli!)
    writeVisitSheet_(ss.getSheetByName(CONFIG.TABS.VISIT), visitRows, visitChecks);
    writeNsoSheet_(ss.getSheetByName(CONFIG.TABS.NSO), nsoRows, nsoChecks);
    writeCombinedSheet_(ss.getSheetByName(CONFIG.TABS.COMBINED), combinedRows);
    stampRealtimeHeader_(ss.getSheetByName(CONFIG.TABS.VISIT), 'visit');
    stampRealtimeHeader_(ss.getSheetByName(CONFIG.TABS.NSO), 'nso');
    stampRealtimeHeader_(ss.getSheetByName(CONFIG.TABS.COMBINED), 'combined');

    // 6. Perbarui daftar User unik & Dropdown Filter di Dashboard Interaktif jika ada user baru
    const allUsers = collectAllUsers_(visitRows, nsoPerUser);
    syncDashboardUsersAndDropdown_(ss.getSheetByName(CONFIG.TABS.DASHBOARD), allUsers);

    const summary = {
      syncedAt: Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd HH:mm:ss') + ' WIB',
      visitCount: visitRows.length,
      nsoCount: nsoRows.length,
      combinedCount: combinedRows.length,
      drivePdfsFound: driveIndex.visit.length + driveIndex.qsc.length + driveIndex.nso.length,
      gmailEmailsMatched: gmailIndex.length,
      usersCount: allUsers.length,
    };
    Logger.log('FMCU Auto-Sync OK: ' + JSON.stringify(summary));
    return summary;
  } finally {
    if (lock) {
      try {
        lock.releaseLock();
      } catch (ignore) {}
    }
  }
}

// ============================================================================
// 4. DATA FETCHERS (GAS VAULT, CLOUDFLARE D1, FIRESTORE, GOOGLE DRIVE, GMAIL)
// ============================================================================
function fetchGasCollection_(collection) {
  try {
    const res = UrlFetchApp.fetch(CONFIG.GAS_VAULT_URL + '?t=' + Date.now(), {
      method: 'post',
      contentType: 'text/plain;charset=utf-8',
      payload: JSON.stringify({ action: 'db_get_collection', collection: collection }),
      muteHttpExceptions: true,
    });
    if (res.getResponseCode() === 200) {
      const json = JSON.parse(res.getContentText());
      if (json && Array.isArray(json.data)) return json.data;
    }
  } catch (e) {
    Logger.log('fetchGasCollection_ error (' + collection + '): ' + e);
  }
  return [];
}

function fetchMergedSchedules_() {
  // PRIMARY: Cloudflare D1 'schedules' adalah Source of Truth live (CREATE, EDIT & DELETE akurat!).
  // Jangan campur ulang jadwal GAS lama jika D1 sukses agar agenda yang sudah dihapus tidak muncul kembali.
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = UrlFetchApp.fetch(CONFIG.D1_API_URL + '?t=' + Date.now(), {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify({ action: 'db_get_collection', collection: 'schedules' }),
        muteHttpExceptions: true,
      });
      if (res.getResponseCode() === 200) {
        const json = JSON.parse(res.getContentText());
        if (json && Array.isArray(json.data) && json.data.length > 0) {
          return json.data.filter(function (s) { return s && s.id; });
        }
      }
    } catch (e) {
      Logger.log('D1 schedules attempt ' + attempt + ' warn: ' + e);
    }
    Utilities.sleep(800);
  }
  // Fallback ke GAS Vault HANYA jika D1 sedang tidak bisa diakses
  return fetchGasCollection_('schedules');
}

function nowWibLabel_() {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const d = new Date(Date.now() + 7 * 3600 * 1000);
  return (
    d.getUTCDate() + ' ' + months[d.getUTCMonth()] + ' ' + d.getUTCFullYear() + ' ' +
    pad2_(d.getUTCHours()) + ':' + pad2_(d.getUTCMinutes()) + ' WIB'
  );
}

function stampRealtimeHeader_(sheet, kind) {
  if (!sheet) return;
  const label = nowWibLabel_();
  if (kind === 'visit') {
    sheet.getRange('A2').setValue(
      'Periode: Mulai Nov 2026 (Live) | Update Realtime: ' + label + ' | Sumber: D1 Live + App + Drive + Gmail | Klik "Buka PDF Laporan" / "Buka PDF QSC"'
    );
  } else if (kind === 'nso') {
    sheet.getRange('A2').setValue(
      'Periode: Mulai Nov 2026 (Live) | Update Realtime: ' + label + ' | Sumber: Jadwal D1 Live + Firebase Firestore NSO + Google Drive'
    );
  } else if (kind === 'combined') {
    sheet.getRange('A2').setValue(
      'Periode: Mulai Nov 2026 (Live) | Update Realtime: ' + label + ' | Urutan terbaru di atas | Sumber Engine Dashboard Interaktif'
    );
  }
}

function fetchMergedVisitReports_() {
  // PRIMARY: Cloudflare D1 'reports' (~1.2 MB, ~500ms!) — hindari menarik 22 MB GAS Vault jika D1 sehat
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = UrlFetchApp.fetch(CONFIG.D1_API_URL + '?t=' + Date.now(), {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify({ action: 'db_get_collection', collection: 'reports' }),
        muteHttpExceptions: true,
      });
      if (res.getResponseCode() === 200) {
        const json = JSON.parse(res.getContentText());
        if (json && Array.isArray(json.data) && json.data.length > 0) {
          const byAgenda = {};
          json.data.forEach(function (r) {
            if (!r || !r.agendaId) return;
            const k = String(r.agendaId);
            if (!byAgenda[k] || reportRichness_(r) >= reportRichness_(byAgenda[k])) {
              byAgenda[k] = r;
            }
          });
          return Object.keys(byAgenda).map(function (k) { return byAgenda[k]; });
        }
      }
    } catch (e) {
      Logger.log('D1 reports attempt ' + attempt + ' warn: ' + e);
    }
    Utilities.sleep(800);
  }
  // Fallback ke GAS Vault HANYA jika D1 gagal
  return fetchGasCollection_('visit_reports');
}

function fetchFirestoreNsoDocs_() {
  try {
    const allDocs = [];
    let pageToken = '';
    for (let page = 0; page < 10; page++) {
      const url = pageToken
        ? CONFIG.FIRESTORE_NSO_URL + '&pageToken=' + encodeURIComponent(pageToken)
        : CONFIG.FIRESTORE_NSO_URL;
      const res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
      if (res.getResponseCode() !== 200) break;
      const json = JSON.parse(res.getContentText());
      const docs = json.documents || [];
      for (let i = 0; i < docs.length; i++) {
        allDocs.push(docs[i]);
      }
      pageToken = json.nextPageToken ? String(json.nextPageToken) : '';
      if (!pageToken) break;
    }
    return allDocs
      .map(function (d) {
        const f = d.fields || {};
        const rd = (f.reportData && f.reportData.mapValue && f.reportData.mapValue.fields) || {};
        const gen = (rd.general && rd.general.mapValue && rd.general.mapValue.fields) || {};
        const gv = function (obj, key) {
          return obj && obj[key] && obj[key].stringValue ? String(obj[key].stringValue).trim() : '';
        };
        const crews = (rd.crews && rd.crews.arrayValue && rd.crews.arrayValue.values) || [];
        const groups = (rd.speedGroups && rd.speedGroups.arrayValue && rd.speedGroups.arrayValue.values) || [];
        return {
          id: d.name.split('/').pop(),
          storeName: gv(f, 'storeName') || gv(rd, 'storeName'),
          storeCode: gv(gen, 'storeCode') || gv(f, 'storeKey') || gv(rd, 'storeKey'),
          date: gv(gen, 'date'),
          facilitator: gv(gen, 'facilitator'),
          areaManager: gv(gen, 'areaManager'),
          regionalManager: gv(gen, 'regionalManager'),
          crewsCount: crews.length,
          groupsCount: groups.length,
          updatedAt: gv(f, 'updatedAt') || gv(rd, 'updatedAt'),
        };
      })
      .filter(function (n) {
        return n.storeName && !/TEST SYSTEM/i.test(n.storeName) && (n.crewsCount > 0 || Boolean(n.facilitator));
      });
  } catch (e) {
    Logger.log('fetchFirestoreNsoDocs_ error: ' + e);
    return [];
  }
}

/**
 * Native Google Drive PDF Scanner (cepat & tanpa batas API eksternal)
 */
function scanGoogleDrivePdfs_() {
  const visit = [];
  const qsc = [];
  const nso = [];
  const seen = {};

  const pushFile = function (file, personnelHint) {
    const id = file.getId();
    if (seen[id]) return;
    seen[id] = true;
    const name = file.getName();
    const modDate = Utilities.formatDate(file.getLastUpdated(), 'Asia/Jakarta', 'yyyy-MM-dd');
    const fileDate = extractDateFromFilename_(name);
    const entry = {
      id: id,
      name: name,
      url: 'https://drive.google.com/file/d/' + id + '/view',
      fileDate: fileDate,
      modDate: modDate,
      personnelName: personnelHint || '',
      storeName: name.replace(/\.pdf$/i, '').replace(/-\d{2}-\d{2}-\d{4}$/, ''),
    };
    if (/NSO|SIMULASI|GRAND OPENING/i.test(name)) {
      nso.push(entry);
    } else if (/QSC/i.test(name)) {
      qsc.push(entry);
    } else {
      visit.push(entry);
    }
  };

  // Query 1: Semua PDF Visit ("Hasil Kunjungan" & "Visit Report"), QSC, dan NSO sejak Okt 2026
  const queries = [
    "mimeType = 'application/pdf' and trashed = false and modifiedDate >= '2026-10-01' and name contains 'Hasil Kunjungan'",
    "mimeType = 'application/pdf' and trashed = false and modifiedDate >= '2026-10-01' and name contains 'Visit Report'",
    "mimeType = 'application/pdf' and trashed = false and modifiedDate >= '2026-10-01' and name contains 'QSC'",
    "mimeType = 'application/pdf' and trashed = false and modifiedDate >= '2026-10-01' and name contains 'NSO'",
  ];

  queries.forEach(function (q) {
    try {
      const it = DriveApp.searchFiles(q);
      let count = 0;
      while (it.hasNext() && count < 600) {
        pushFile(it.next(), '');
        count++;
      }
    } catch (e) {
      Logger.log('DriveApp.searchFiles warn: ' + e);
    }
  });

  return { visit: visit, qsc: qsc, nso: nso };
}

/**
 * Native Gmail Scanner — membaca langsung email laporan Visit & NSO yang terkirim/masuk!
 * ZERO binary attachment download (tanpa getAttachments()) agar 50x lebih cepat & kebal OOM/timeout 6 menit.
 */
function scanGmailReportEmails_() {
  const results = [];
  try {
    const query =
      'subject:("Hasil Kunjungan" OR "Visit Store" OR "Laporan Visit" OR "Report Visit" OR "NSO" OR "Simulasi" OR "FamiTrack" OR "QSC") ' +
      'newer_than:' + CONFIG.GMAIL_LOOKBACK_DAYS + 'd';
    const threads = GmailApp.search(query, 0, 150);
    threads.forEach(function (thread) {
      const msgs = thread.getMessages();
      msgs.forEach(function (m) {
        const subject = String(m.getSubject() || '');
        const from = String(m.getFrom() || '');
        const dateStr = Utilities.formatDate(m.getDate(), 'Asia/Jakarta', 'yyyy-MM-dd');
        let bodySnippet = '';
        try {
          bodySnippet = String(m.getPlainBody() || '').slice(0, 500).replace(/\s+/g, ' ');
        } catch (ignore) {}
        const combined = subject + ' ' + bodySnippet;
        results.push({
          date: dateStr,
          subject: subject,
          from: from,
          attNames: '',
          combinedText: combined,
          isNso: /NSO|SIMULASI|GRAND OPENING/i.test(subject),
        });
      });
    });
  } catch (e) {
    Logger.log('GmailApp scan warn (pastikan izin Gmail disetujui): ' + e);
  }
  return results;
}

/**
 * Baca tab asli 'Agenda Visit' & 'Summary Visit Bestie' secara READ-ONLY
 * untuk mempertahankan catatan manual ('Tidak Visit', izin sakit, tanggal email lama)
 */
function readOriginalVisitTabsReadOnly_(ss) {
  const emailByDatePic = {};
  const summaryNotes = {};

  const sumSheet = ss.getSheetByName(CONFIG.TABS.ORIG_SUMMARY);
  if (sumSheet && sumSheet.getLastRow() >= 6) {
    const vals = sumSheet.getRange(6, 1, sumSheet.getLastRow() - 5, 9).getDisplayValues();
    vals.forEach(function (r) {
      const pic = String(r[0] || '').trim();
      const d = toYmd_(r[1]);
      if (pic && d) {
        summaryNotes[d + '|' + normPic_(pic)] = { rencana: r[2], aktual: r[3], ket: r[8] };
      }
    });
  }

  const agSheet = ss.getSheetByName(CONFIG.TABS.ORIG_AGENDA_VISIT);
  const curated = [];
  if (agSheet && agSheet.getLastRow() >= 2) {
    const vals = agSheet.getRange(2, 1, agSheet.getLastRow() - 1, 15).getDisplayValues();
    vals.forEach(function (r) {
      const pic = String(r[0] || '').trim();
      const d = toYmd_(r[2]);
      if (!pic || !d) return;
      const slots = [];
      for (let col = 7; col <= 13; col += 2) {
        const st = String(r[col] || '').trim();
        const em = String(r[col + 1] || '').trim();
        if (st && st !== '-' && !/visit hanya/i.test(st)) {
          slots.push({ store: st, emailDate: toYmd_(em) });
        }
      }
      const key = d + '|' + normPic_(pic);
      const rec = {
        pic: pic,
        date: d,
        locPlan: String(r[4] || '').trim(),
        schedActual: String(r[5] || '').trim(),
        actualSlots: slots,
        note: (summaryNotes[key] && summaryNotes[key].ket) || '',
      };
      emailByDatePic[key] = rec;
      curated.push(rec);
    });
  }

  return { curated: curated, emailByDatePic: emailByDatePic };
}

function readExistingVisitProofs_(visitSheet) {
  const map = {};
  if (!visitSheet || visitSheet.getLastRow() < 5) return map;
  const count = visitSheet.getLastRow() - 4;
  const vals = visitSheet.getRange(5, 1, count, 15).getDisplayValues();
  const pdfRich = visitSheet.getRange(5, 12, count, 1).getRichTextValues();
  const qscRich = visitSheet.getRange(5, 13, count, 1).getRichTextValues();
  for (let i = 0; i < vals.length; i++) {
    const d = toYmd_(vals[i][1]);
    const p = normPic_(vals[i][2]);
    const s = normStoreStrict_(vals[i][4]);
    if (!d || !p || !s) continue;
    const pdfUrl = (pdfRich[i] && pdfRich[i][0] && pdfRich[i][0].getLinkUrl()) || '';
    const qscUrl = (qscRich[i] && qscRich[i][0] && qscRich[i][0].getLinkUrl()) || '';
    const statusEmail = String(vals[i][9] || '').trim();
    const tanggalEmail = String(vals[i][10] || '').trim();
    if (pdfUrl || qscUrl || statusEmail === 'Sudah Email') {
      map[d + '|' + p + '|' + s] = {
        pdfUrl: String(pdfUrl || '').trim(),
        qscUrl: String(qscUrl || '').trim(),
        alreadyEmailed: statusEmail === 'Sudah Email',
        tanggalEmail: tanggalEmail && tanggalEmail !== '-' ? tanggalEmail : '',
      };
    }
  }
  return map;
}

// ============================================================================
// 5. RECONCILIATION BUILDERS (VISIT, NSO, COMBINED)
// ============================================================================
function buildVisitRows_(liveSchedules, appReports, driveIndex, gmailIndex, origNotes, today, existingProofs) {
  const proofs = existingProofs || {};
  const liveVisits = liveSchedules.filter(function (s) {
    return s && s.category === 'VISIT' && toYmd_(s.date) >= CONFIG.START_DATE_FILTER;
  });
  const rows = [];

  // Pass 1: Curated Agenda Visit (preserves exact historical Email dates & Tidak Visit reasons)
  origNotes.curated.forEach(function (cur) {
    if (cur.actualSlots.length === 0) {
      rows.push({
        date: cur.date,
        pic: cur.pic,
        storeCode: '-',
        storeName: cur.locPlan || '-',
        statusAktual: 'Tidak Visit',
        actualIn: '-',
        actualOut: '-',
        statusFormApp: '-',
        statusEmail: 'Tidak Visit',
        tanggalEmail: '-',
        pdfUrl: '',
        pdfLabel: '-',
        qscUrl: '',
        qscLabel: '-',
        keterangan: cur.note || cur.schedActual || 'Tidak Visit',
      });
      return;
    }

    cur.actualSlots.forEach(function (slot) {
      const liveMatch = findLiveVisitMatch_(liveVisits, cur.date, cur.pic, slot.store);
      const code = cleanStoreCode_(liveMatch && (liveMatch.refStoreCode || liveMatch.storeCode));
      const appRep = findBestVisitAppReport_(appReports, cur.date, cur.pic, code, slot.store, liveMatch && liveMatch.id);
      const finalCode = code !== '-' ? code : cleanStoreCode_(appRep && appRep.storeCode);
      const finalStore =
        (appRep && appRep.storeName && !/belum ditentukan/i.test(appRep.storeName) ? appRep.storeName : '') ||
        (liveMatch && liveMatch.storeName && !/belum ditentukan/i.test(liveMatch.storeName) ? liveMatch.storeName : '') ||
        slot.store;

      const pdfHit = findBestDrivePdf_(driveIndex.visit, cur.date, cur.pic, finalCode, finalStore) ||
        findBestDrivePdf_(driveIndex.visit, cur.date, cur.pic, finalCode, slot.store);
      const qscHit = findBestDrivePdf_(driveIndex.qsc, cur.date, cur.pic, finalCode, finalStore);
      const gmailHit = findBestGmailHit_(gmailIndex, cur.date, finalStore, false, finalCode);

      const prevProof = proofs[cur.date + '|' + normPic_(cur.pic) + '|' + normStoreStrict_(finalStore)] || null;
      const emailDate =
        slot.emailDate ||
        (gmailHit ? gmailHit.date : '') ||
        (appRep && appRep.emailSent ? toYmd_(appRep.emailSentAt) || cur.date : '') ||
        (prevProof && prevProof.alreadyEmailed ? prevProof.tanggalEmail || cur.date : '');
      const obsCount = (appRep && appRep.observations && appRep.observations.length) || 0;
      const phoCount = (appRep && appRep.evidencePhotos && appRep.evidencePhotos.length) || 0;
      const statusFormApp = formatAppVisitStatus_(appRep, obsCount, phoCount, false);
      const finalPdfUrl = (pdfHit && pdfHit.url) || (appRep && appRep.pdfUrl) || (prevProof && prevProof.pdfUrl) || '';
      const finalQscUrl = (qscHit && qscHit.url) || (appRep && appRep.qscPdfUrl) || (prevProof && prevProof.qscUrl) || '';

      let statusEmail = 'Belum Email';
      let tanggalEmail = '-';
      if (emailDate) {
        statusEmail = 'Sudah Email';
        tanggalEmail = emailDate;
      } else if (finalPdfUrl || (appRep && appRep.status === 'SUBMITTED')) {
        statusEmail = 'Sudah Submit / PDF Drive';
        tanggalEmail = (pdfHit && pdfHit.modDate) || cur.date;
      }

      const ketParts = [];
      const liveAgendaNote = formatAgendaKendalaNote_(liveMatch);
      if (liveAgendaNote) ketParts.push(liveAgendaNote);
      if (obsCount > 0 || phoCount > 0) ketParts.push(obsCount + ' temuan, ' + phoCount + ' foto');
      if (gmailHit && !slot.emailDate) ketParts.push('Gmail terdeteksi: ' + gmailHit.date);
      if (pdfHit) ketParts.push('PDF: ' + pdfHit.name);
      else if (statusEmail === 'Belum Email') ketParts.push('Belum ada report email / PDF di Drive');

      rows.push({
        date: cur.date,
        pic: cur.pic,
        storeCode: finalCode,
        storeName: finalStore,
        statusAktual: 'Visit Terlaksana',
        actualIn: (appRep && appRep.actualIn) || (liveMatch && liveMatch.actualIn) || '-',
        actualOut: (appRep && appRep.actualOut) || (liveMatch && liveMatch.actualOut) || '-',
        statusFormApp: statusFormApp,
        statusEmail: statusEmail,
        tanggalEmail: tanggalEmail,
        pdfUrl: finalPdfUrl,
        pdfLabel: finalPdfUrl ? 'Buka PDF Laporan' : 'Belum di Drive',
        qscUrl: finalQscUrl,
        qscLabel: finalQscUrl ? 'Buka PDF QSC' : '-',
        keterangan: ketParts.join(' | ') || cur.note || '-',
      });
    });
  });

  // Pass 2: All remaining live schedules (Bandung team, Dec 14+, Jan 2027+, etc.)
  liveVisits.forEach(function (s) {
    const date = toYmd_(s.date);
    const pic = String(s.pic || '').trim();
    const rawStore = String(s.refStoreName || s.storeName || s.title || '')
      .replace(/^Visit\s*(Store|Toko)\s*[-–:]?\s*/i, '')
      .trim();
    if (!date || !pic) return;

    const isPlaceholder = /belum ditentukan/i.test(rawStore);
    const hasSameDay = rows.some(function (r) { return r.date === date && picsMatch_(r.pic, pic); });
    if (isPlaceholder && hasSameDay) return;

    const code = cleanStoreCode_(s.refStoreCode || s.storeCode);
    const alreadyCovered = rows.some(function (r) {
      return (
        r.date === date &&
        picsMatch_(r.pic, pic) &&
        ((code !== '-' && r.storeCode === code) || storeNamesMatch_(r.storeName, rawStore) || r.statusAktual === 'Tidak Visit')
      );
    });
    if (alreadyCovered) return;

    const appRep = findBestVisitAppReport_(appReports, date, pic, code, rawStore, s.id);
    const finalCode = code !== '-' ? code : cleanStoreCode_(appRep && appRep.storeCode);
    const finalStore =
      (appRep && appRep.storeName && !/belum ditentukan/i.test(appRep.storeName) ? appRep.storeName : rawStore) || '-';

    const pdfHit = findBestDrivePdf_(driveIndex.visit, date, pic, finalCode, finalStore);
    const qscHit = findBestDrivePdf_(driveIndex.qsc, date, pic, finalCode, finalStore);
    const gmailHit = findBestGmailHit_(gmailIndex, date, finalStore, false, finalCode);

    const obsCount = (appRep && appRep.observations && appRep.observations.length) || 0;
    const phoCount = (appRep && appRep.evidencePhotos && appRep.evidencePhotos.length) || 0;
    const actualIn = (s.silentAudit && s.silentAudit.manualOverrideIn)
      ? (s.actualIn || '-')
      : (s.actualIn || (appRep && appRep.actualIn) || '-');
    const actualOut = (s.silentAudit && s.silentAudit.manualOverrideOut)
      ? (s.actualOut || '-')
      : (s.actualOut || (appRep && appRep.actualOut) || '-');
    const prevProof = proofs[date + '|' + normPic_(pic) + '|' + normStoreStrict_(finalStore)] || null;
    const finalPdfUrl = (pdfHit && pdfHit.url) || (appRep && appRep.pdfUrl) || (prevProof && prevProof.pdfUrl) || '';
    const finalQscUrl = (qscHit && qscHit.url) || (appRep && appRep.qscPdfUrl) || (prevProof && prevProof.qscUrl) || '';
    const isFuture = date > today;
    const appMarkedEmailed = Boolean(appRep && appRep.emailSent);
    const hasEmailProof = Boolean(gmailHit || appMarkedEmailed || (prevProof && prevProof.alreadyEmailed));

    const curDay = origNotes.emailByDatePic[date + '|' + normPic_(pic)];
    const hasProof = Boolean((appRep && appRep.status === 'SUBMITTED') || s.completed || finalPdfUrl || hasEmailProof || actualIn !== '-' || reportRichness_(appRep) > 0);
    // Hanya tandai Tidak Visit untuk tanggal yang SUDAH LEWAT (date < today), jangan menandai jadwal hari ini yang masih berlangsung!
    const isNotVisited = Boolean(date < today && curDay && curDay.actualSlots.length > 0 && !hasProof);

    let statusAktual = isFuture ? 'Akan Datang' : 'Terjadwal (Belum Konfirmasi)';
    if (isNotVisited) statusAktual = 'Tidak Visit';
    else if (hasProof) statusAktual = 'Visit Terlaksana';

    let statusEmail = isFuture ? 'Akan Datang' : (isNotVisited ? 'Tidak Visit' : 'Belum Email');
    let tanggalEmail = '-';
    if (!isFuture && !isNotVisited) {
      if (hasEmailProof) {
        statusEmail = 'Sudah Email';
        tanggalEmail =
          (gmailHit && gmailHit.date) ||
          (appRep && toYmd_(appRep.emailSentAt)) ||
          (prevProof && prevProof.tanggalEmail) ||
          date;
      } else if (finalPdfUrl || (appRep && appRep.status === 'SUBMITTED')) {
        statusEmail = 'Sudah Submit / PDF Drive';
        tanggalEmail = (pdfHit && pdfHit.modDate) || date;
      }
    }

    const ketParts = [];
    const liveAgendaNote = formatAgendaKendalaNote_(s);
    if (liveAgendaNote) ketParts.push(liveAgendaNote);
    if (isNotVisited) ketParts.push('Tidak dikunjungi (hanya sebagian rencana visit terlaksana)');
    else if (isFuture) ketParts.push('Jadwal mendatang');
    else {
      if (obsCount > 0 || phoCount > 0) ketParts.push(obsCount + ' temuan, ' + phoCount + ' foto');
      if (appMarkedEmailed && finalPdfUrl) ketParts.push('Email terkirim & PDF Drive');
      else if (gmailHit) ketParts.push('Gmail: ' + gmailHit.date);
      if (pdfHit) ketParts.push('PDF: ' + pdfHit.name);
    }

    rows.push({
      date: date,
      pic: pic,
      storeCode: finalCode,
      storeName: finalStore,
      statusAktual: statusAktual,
      actualIn: actualIn,
      actualOut: actualOut,
      statusFormApp: isNotVisited ? '-' : formatAppVisitStatus_(appRep, obsCount, phoCount, isFuture),
      statusEmail: statusEmail,
      tanggalEmail: tanggalEmail,
      pdfUrl: finalPdfUrl,
      pdfLabel: finalPdfUrl ? 'Buka PDF Laporan' : (isFuture || isNotVisited ? '-' : 'Belum di Drive'),
      qscUrl: finalQscUrl,
      qscLabel: finalQscUrl ? 'Buka PDF QSC' : '-',
      keterangan: ketParts.join(' | ') || '-',
    });
  });

  // Pass 3: Laporan Visit AKTUAL dari App (D1 reports) yang belum ada di jadwal Excel/schedules
  //         Memastikan row selalu bertambah otomatis jika visitor membuat laporan aktual di luar jadwal!
  appReports.forEach(function (appRep) {
    if (!appRep || reportRichness_(appRep) === 0) return;
    const date = toYmd_(appRep.visitDate || appRep.date);
    const pic = String(appRep.visitorName || '').trim();
    const finalCode = cleanStoreCode_(appRep.storeCode);
    const finalStore = String(appRep.storeName || '').trim();
    if (!date || date < CONFIG.START_DATE_FILTER || !pic || !finalStore || /belum ditentukan/i.test(finalStore)) return;

    const alreadyCovered = rows.some(function (r) {
      return (
        r.date === date &&
        picsMatch_(r.pic, pic) &&
        ((finalCode !== '-' && r.storeCode === finalCode) || storeNamesMatch_(r.storeName, finalStore))
      );
    });
    if (alreadyCovered) return;

    const prevProof = proofs[date + '|' + normPic_(pic) + '|' + normStoreStrict_(finalStore)] || null;
    const pdfHit = findBestDrivePdf_(driveIndex.visit, date, pic, finalCode, finalStore);
    const qscHit = findBestDrivePdf_(driveIndex.qsc, date, pic, finalCode, finalStore);
    const gmailHit = findBestGmailHit_(gmailIndex, date, finalStore, false, finalCode);
    const obsCount = (appRep.observations && appRep.observations.length) || 0;
    const phoCount = (appRep.evidencePhotos && appRep.evidencePhotos.length) || 0;
    const finalPdfUrl = (pdfHit && pdfHit.url) || appRep.pdfUrl || (prevProof && prevProof.pdfUrl) || '';
    const finalQscUrl = (qscHit && qscHit.url) || appRep.qscPdfUrl || (prevProof && prevProof.qscUrl) || '';
    const hasEmailProof = Boolean(gmailHit || appRep.emailSent || (prevProof && prevProof.alreadyEmailed));

    let statusEmail = 'Belum Email';
    let tanggalEmail = '-';
    if (hasEmailProof) {
      statusEmail = 'Sudah Email';
      tanggalEmail = (gmailHit && gmailHit.date) || toYmd_(appRep.emailSentAt) || (prevProof && prevProof.tanggalEmail) || date;
    } else if (finalPdfUrl || appRep.status === 'SUBMITTED') {
      statusEmail = 'Sudah Submit / PDF Drive';
      tanggalEmail = (pdfHit && pdfHit.modDate) || date;
    }

    const ketParts = [];
    if (obsCount > 0 || phoCount > 0) ketParts.push(obsCount + ' temuan, ' + phoCount + ' foto');
    ketParts.push('Visit Aktual (App)');
    if (pdfHit) ketParts.push('PDF: ' + pdfHit.name);

    rows.push({
      date: date,
      pic: pic,
      storeCode: finalCode,
      storeName: finalStore,
      statusAktual: 'Visit Terlaksana',
      actualIn: appRep.actualIn || '-',
      actualOut: appRep.actualOut || '-',
      statusFormApp: formatAppVisitStatus_(appRep, obsCount, phoCount, false),
      statusEmail: statusEmail,
      tanggalEmail: tanggalEmail,
      pdfUrl: finalPdfUrl,
      pdfLabel: finalPdfUrl ? 'Buka PDF Laporan' : 'Belum di Drive',
      qscUrl: finalQscUrl,
      qscLabel: finalQscUrl ? 'Buka PDF QSC' : '-',
      keterangan: ketParts.join(' | '),
    });
  });

  rows.sort(function (a, b) {
    return a.date.localeCompare(b.date) || a.pic.localeCompare(b.pic) || a.storeName.localeCompare(b.storeName);
  });
  return rows;
}

function buildNsoRows_(liveSchedules, nsoFirestore, driveIndex, gmailIndex, today) {
  const liveNso = liveSchedules.filter(function (s) {
    return s && s.category === 'NSO' && toYmd_(s.date) >= CONFIG.START_DATE_FILTER;
  });

  const grouped = [];
  liveNso.forEach(function (s) {
    const date = toYmd_(s.date);
    const title = String(s.title || '').trim();
    const isReopening = /reopening/i.test(title);
    const cleanStore =
      title
        .replace(/^NSO\s+Simulasi\s+Reopening\s+/i, '')
        .replace(/^Simulasi\s+NSO\s+/i, '')
        .replace(/^NSO\s+/i, '')
        .trim() || String(s.location || '').trim();

    let ev = grouped.find(function (g) {
      return g.date === date && storeNamesMatch_(g.storeName, cleanStore);
    });
    if (!ev) {
      ev = {
        date: date,
        storeCode: s.refStoreCode && s.refStoreCode !== 'NSO' ? String(s.refStoreCode).trim() : '',
        storeName: cleanStore,
        jenisAgenda: isReopening ? 'NSO Reopening' : 'Simulasi NSO',
        pics: [],
        agendaNotes: [],
      };
      grouped.push(ev);
    }
    if (s.pic && ev.pics.indexOf(s.pic) === -1) ev.pics.push(s.pic);
    if (!ev.storeCode && s.refStoreCode && s.refStoreCode !== 'NSO') ev.storeCode = String(s.refStoreCode).trim();
    const nsoNote = formatAgendaKendalaNote_(s);
    if (nsoNote && ev.agendaNotes.indexOf(nsoNote) === -1) {
      ev.agendaNotes.push(nsoNote);
    }
  });

  const matchedFs = {};
  const events = [];

  grouped.forEach(function (ev) {
    const fsCands = nsoFirestore.filter(function (n) {
      const codeHit = ev.storeCode && n.storeCode && ev.storeCode === n.storeCode;
      const nameHit = storeNamesMatch_(ev.storeName, n.storeName);
      if (!codeHit && !nameHit) return false;
      const nDate = toYmd_(n.date) || String(n.updatedAt || '').slice(0, 10);
      if (nDate && ev.date && Math.abs(dateDiffDays_(nDate, ev.date)) > 14) return false;
      return true;
    });
    fsCands.sort(function (a, b) { return (b.crewsCount || 0) - (a.crewsCount || 0); });
    const fsHit = fsCands[0] || null;
    if (fsHit) matchedFs[fsHit.id] = true;

    const finalCode = ev.storeCode || (fsHit && /^\d+$/.test(fsHit.storeCode) ? fsHit.storeCode : '') || '-';
    const pdfHit = findBestNsoPdf_(driveIndex.nso, ev.storeName, finalCode !== '-' ? finalCode : '', ev.date);
    const gmailHit = findBestGmailHit_(gmailIndex, ev.date, ev.storeName, true, ev.storeCode);
    const isFuture = ev.date > today;

    const ketParts = [];
    if (ev.agendaNotes && ev.agendaNotes.length > 0) {
      ev.agendaNotes.forEach(function (n) { ketParts.push(n); });
    }
    if (fsHit && fsHit.regionalManager) ketParts.push('RM: ' + fsHit.regionalManager);
    if (fsHit && fsHit.areaManager) ketParts.push('AM: ' + fsHit.areaManager);
    if (gmailHit) ketParts.push('Gmail: ' + gmailHit.date);
    if (pdfHit) ketParts.push('Upload Drive: ' + pdfHit.modDate);
    else if (fsHit && !isFuture) ketParts.push('Form NSO sudah terisi di sistem, PDF belum tersimpan di Drive');
    else if (!isFuture) ketParts.push('Belum ada form NSO & belum ada PDF di Drive');

    events.push({
      date: ev.date,
      storeCode: finalCode,
      storeName: ev.storeName,
      jenisAgenda: ev.jenisAgenda,
      pics: ev.pics,
      picLabel: ev.pics.join(', '),
      facilitatorAktual: (fsHit && fsHit.facilitator) || '-',
      statusFormApp: fsHit
        ? 'Sudah Isi di App (' + fsHit.crewsCount + ' Crew, ' + fsHit.groupsCount + ' Grup)'
        : (isFuture ? 'Akan Datang' : 'Belum Isi di App'),
      hasFormApp: Boolean(fsHit),
      crewsCount: fsHit ? fsHit.crewsCount : 0,
      updatedAtApp: fsHit && fsHit.updatedAt ? fsHit.updatedAt.slice(0, 10) : '-',
      statusPdfDrive: pdfHit ? 'Sudah di Drive' : (isFuture ? 'Akan Datang' : 'Belum di Drive'),
      hasPdfDrive: Boolean(pdfHit),
      pdfUrl: pdfHit ? pdfHit.url : '',
      pdfLabel: pdfHit ? 'Buka PDF NSO' : (isFuture ? '-' : 'Belum di Drive'),
      keterangan: ketParts.join(' | ') || '-',
    });
  });

  // Tambahkan dokumen Firestore NSO baru (>= START_DATE_FILTER) yang belum ada di jadwal Excel
  nsoFirestore.forEach(function (fsDoc) {
    if (matchedFs[fsDoc.id]) return;
    const d = toYmd_(fsDoc.date) || String(fsDoc.updatedAt || '').slice(0, 10);
    if (!d || d < CONFIG.START_DATE_FILTER) return;
    const pdfHit = findBestNsoPdf_(driveIndex.nso, fsDoc.storeName, fsDoc.storeCode, d);
    events.push({
      date: d,
      storeCode: fsDoc.storeCode || '-',
      storeName: fsDoc.storeName,
      jenisAgenda: 'Simulasi NSO (App)',
      pics: fsDoc.facilitator ? [fsDoc.facilitator] : [],
      picLabel: fsDoc.facilitator || '-',
      facilitatorAktual: fsDoc.facilitator || '-',
      statusFormApp: 'Sudah Isi di App (' + fsDoc.crewsCount + ' Crew, ' + fsDoc.groupsCount + ' Grup)',
      hasFormApp: true,
      crewsCount: fsDoc.crewsCount || 0,
      updatedAtApp: fsDoc.updatedAt ? fsDoc.updatedAt.slice(0, 10) : '-',
      statusPdfDrive: pdfHit ? 'Sudah di Drive' : 'Belum di Drive',
      hasPdfDrive: Boolean(pdfHit),
      pdfUrl: pdfHit ? pdfHit.url : '',
      pdfLabel: pdfHit ? 'Buka PDF NSO' : 'Belum di Drive',
      keterangan: pdfHit ? 'Upload Drive: ' + pdfHit.modDate : 'Tercatat di Form NSO App',
    });
  });

  events.sort(function (a, b) {
    return a.date.localeCompare(b.date) || a.storeName.localeCompare(b.storeName);
  });

  const perUser = [];
  events.forEach(function (nr) {
    const picList = nr.pics.length > 0 ? nr.pics : [nr.facilitatorAktual || '-'];
    picList.forEach(function (pic) {
      const partners = picList.filter(function (p) { return p !== pic; }).join(', ');
      perUser.push({
        pic: pic,
        date: nr.date,
        storeCode: nr.storeCode,
        storeName: nr.storeName,
        jenisAgenda: nr.jenisAgenda,
        partner: partners || 'Mandiri',
        crewsCount: nr.crewsCount,
        statusFormApp: nr.hasFormApp ? 'Sudah Isi' : (nr.date > today ? 'Akan Datang' : 'Belum Isi'),
        statusPdfDrive: nr.statusPdfDrive,
        pdfUrl: nr.pdfUrl,
        keterangan: nr.keterangan,
      });
    });
  });

  return { events: events, perUser: perUser };
}

function buildCombinedRows_(visitRows, nsoRows, nsoPerUser) {
  const combined = [];
  visitRows.forEach(function (v) {
    let statusRingkas = 'Belum Report / Pending';
    if (v.statusEmail === 'Sudah Email' || v.statusEmail === 'Sudah Submit / PDF Drive') statusRingkas = 'Sudah Report / PDF';
    else if (v.statusEmail === 'Akan Datang') statusRingkas = 'Akan Datang';
    else if (v.statusEmail === 'Tidak Visit') statusRingkas = 'Tidak Visit';

    const det = [];
    if (v.actualIn !== '-') det.push('IN ' + v.actualIn);
    if (v.actualOut !== '-') det.push('OUT ' + v.actualOut);
    if (v.statusFormApp && !/belum isi|akan datang|-/i.test(v.statusFormApp)) det.push(v.statusFormApp);
    if (v.tanggalEmail !== '-') det.push('Report: ' + v.tanggalEmail);

    combined.push({
      date: v.date,
      pic: v.pic,
      kategori: 'Visit Store',
      storeCode: v.storeCode,
      storeName: v.storeName,
      statusAktual: v.statusAktual,
      detailAktual: det.join(' | ') || v.statusEmail,
      statusRingkas: statusRingkas,
      pdfUrl: v.pdfUrl,
      pdfText: v.pdfUrl || (statusRingkas === 'Akan Datang' || statusRingkas === 'Tidak Visit' ? '-' : 'Belum di Drive'),
      keterangan: v.keterangan,
    });
  });

  nsoPerUser.forEach(function (nu) {
    let statusRingkas = 'Belum Report / Pending';
    if (nu.statusPdfDrive === 'Sudah di Drive') statusRingkas = 'Sudah Report / PDF';
    else if (nu.statusPdfDrive === 'Akan Datang') statusRingkas = 'Akan Datang';

    const det = [];
    det.push(nu.statusFormApp === 'Sudah Isi' ? 'Form NSO App (' + nu.crewsCount + ' Crew)' : nu.statusFormApp);
    if (nu.partner !== 'Mandiri') det.push('Tim: ' + nu.partner);

    combined.push({
      date: nu.date,
      pic: nu.pic,
      kategori: 'NSO',
      storeCode: nu.storeCode,
      storeName: nu.storeName,
      statusAktual: nu.jenisAgenda,
      detailAktual: det.join(' | '),
      statusRingkas: statusRingkas,
      pdfUrl: nu.pdfUrl,
      pdfText: nu.pdfUrl || (statusRingkas === 'Akan Datang' ? '-' : 'Belum di Drive'),
      keterangan: nu.keterangan,
    });
  });

  combined.sort(function (a, b) {
    return b.date.localeCompare(a.date) || a.kategori.localeCompare(b.kategori) || a.pic.localeCompare(b.pic);
  });
  return combined;
}

// ============================================================================
// 6. SAFE SHEET WRITERS (PRESERVE CHECKBOXES, NATIVE HYPERLINKS & LEADING ZEROS)
// ============================================================================
function writeVisitSheet_(sheet, rows, preservedChecks) {
  if (!sheet) return;
  // CRITICAL: Abort before clearing if upstream fetch returned 0 rows (prevents wiping sheet during outage!)
  if (!rows || rows.length === 0) return;
  const oldLast = sheet.getLastRow();
  if (oldLast >= 5) {
    sheet.getRange(5, 1, oldLast - 4, 15).clearContent();
  }

  const data = rows.map(function (r, idx) {
    const chkKey = r.date + '|' + normPic_(r.pic) + '|' + normStoreStrict_(r.storeName);
    const checked = preservedChecks[chkKey] !== undefined ? preservedChecks[chkKey] : Boolean(r.pdfUrl || r.statusEmail === 'Sudah Email');
    return [
      idx + 1, r.date, r.pic, r.storeCode, r.storeName,
      r.statusAktual, r.actualIn, r.actualOut, r.statusFormApp,
      r.statusEmail, r.tanggalEmail, r.pdfLabel, r.qscLabel,
      checked, r.keterangan,
    ];
  });

  sheet.getRange(5, 4, rows.length, 1).setNumberFormat('@');
  sheet.getRange(5, 1, rows.length, 15).setValues(data);
  sheet.getRange(5, 14, rows.length, 1).insertCheckboxes();

  const pdfRich = rows.map(function (r) { return [buildRichLink_(r.pdfUrl, r.pdfLabel)]; });
  const qscRich = rows.map(function (r) { return [buildRichLink_(r.qscUrl, r.qscLabel)]; });
  sheet.getRange(5, 12, rows.length, 1).setRichTextValues(pdfRich);
  sheet.getRange(5, 13, rows.length, 1).setRichTextValues(qscRich);
}

function writeNsoSheet_(sheet, rows, preservedChecks) {
  if (!sheet) return;
  // CRITICAL: Abort before clearing if upstream fetch returned 0 rows (prevents wiping sheet during outage!)
  if (!rows || rows.length === 0) return;
  const oldLast = sheet.getLastRow();
  if (oldLast >= 5) {
    sheet.getRange(5, 1, oldLast - 4, 14).clearContent();
  }

  const data = rows.map(function (r, idx) {
    const chkKey = r.date + '|' + normStoreStrict_(r.storeName);
    const checked = preservedChecks[chkKey] !== undefined ? preservedChecks[chkKey] : Boolean(r.hasPdfDrive);
    return [
      idx + 1, r.date, r.storeCode, r.storeName, r.jenisAgenda,
      r.picLabel, r.facilitatorAktual, r.statusFormApp,
      r.crewsCount > 0 ? r.crewsCount : '-', r.updatedAtApp,
      r.statusPdfDrive, r.pdfLabel, checked, r.keterangan,
    ];
  });

  sheet.getRange(5, 3, rows.length, 1).setNumberFormat('@');
  sheet.getRange(5, 1, rows.length, 14).setValues(data);
  sheet.getRange(5, 13, rows.length, 1).insertCheckboxes();

  const pdfRich = rows.map(function (r) { return [buildRichLink_(r.pdfUrl, r.pdfLabel)]; });
  sheet.getRange(5, 12, rows.length, 1).setRichTextValues(pdfRich);
}

function writeCombinedSheet_(sheet, rows) {
  if (!sheet) return;
  // CRITICAL: Abort before clearing if upstream fetch returned 0 rows (prevents wiping sheet during outage!)
  if (!rows || rows.length === 0) return;
  const oldLast = sheet.getLastRow();
  if (oldLast >= 5) {
    sheet.getRange(5, 1, oldLast - 4, 10).clearContent();
  }

  const data = rows.map(function (r) {
    return [
      r.date, r.pic, r.kategori, r.storeCode, r.storeName,
      r.statusAktual, r.detailAktual, r.statusRingkas,
      r.pdfText, r.keterangan,
    ];
  });

  sheet.getRange(5, 4, rows.length, 1).setNumberFormat('@');
  sheet.getRange(5, 1, rows.length, 10).setValues(data);

  const linkRich = rows.map(function (r) {
    return [buildRichLink_(r.pdfUrl, r.pdfText)];
  });
  sheet.getRange(5, 9, rows.length, 1).setRichTextValues(linkRich);
}

function upsertCombinedRow_(sheet, item) {
  const lastRow = Math.max(4, sheet.getLastRow());
  let matchRow = -1;
  let existingRow = null;
  if (lastRow >= 5) {
    const vals = sheet.getRange(5, 1, lastRow - 4, 10).getDisplayValues();
    for (let i = 0; i < vals.length; i++) {
      if (
        toYmd_(vals[i][0]) === item.date &&
        picsMatch_(vals[i][1], item.pic) &&
        vals[i][2] === item.kategori &&
        ((item.storeCode !== '-' && String(vals[i][3]).trim() === item.storeCode) || storeNamesMatch_(vals[i][4], item.storeName))
      ) {
        matchRow = 5 + i;
        existingRow = vals[i];
        break;
      }
    }
  }
  // NEVER call sheet.insertRowBefore(5) — doing so shifts Dashboard Interaktif formulas from A5:J -> A6:J!
  // Always append at lastRow + 1 with clean data formatting, then sort data range 5..end descending by Date.
  const isNewInsert = matchRow === -1;
  const targetRow = isNewInsert ? lastRow + 1 : matchRow;
  let preservedPdfUrl = '';
  if (!isNewInsert) {
    const rtv = sheet.getRange(matchRow, 9).getRichTextValue();
    preservedPdfUrl = rtv ? String(rtv.getLinkUrl() || '').trim() : '';
  }
  const finalPdfUrl = String(item.pdfUrl || '').trim() || preservedPdfUrl;
  const finalStatusRingkas =
    existingRow && existingRow[7] === 'Sudah Report / PDF'
      ? 'Sudah Report / PDF'
      : item.statusRingkas;
  const pdfText = finalPdfUrl || (finalStatusRingkas === 'Akan Datang' || finalStatusRingkas === 'Tidak Visit' ? '-' : 'Belum di Drive');
  const rowRange = sheet.getRange(targetRow, 1, 1, 10);
  if (isNewInsert) {
    rowRange.setBackground('#FFFFFF').setFontColor('#0F172A').setFontWeight('normal').setFontSize(9);
  }
  sheet.getRange(targetRow, 4).setNumberFormat('@');
  rowRange.setValues([
    [
      item.date, item.pic, item.kategori, item.storeCode, item.storeName,
      item.statusAktual, item.detailAktual, finalStatusRingkas,
      pdfText, item.keterangan,
    ],
  ]);
  applyRichLinkCell_(sheet.getRange(targetRow, 9), finalPdfUrl, pdfText);

  // Keep newest dates at top without shifting row 5 formula anchors
  const newLastRow = Math.max(5, sheet.getLastRow());
  if (isNewInsert && newLastRow > 5) {
    try {
      sheet.getRange(5, 1, newLastRow - 4, 10).sort([
        { column: 1, ascending: false },
        { column: 2, ascending: true },
      ]);
    } catch (sortErr) {
      Logger.log('upsertCombinedRow_ sort warn: ' + sortErr);
    }
  }
}

function findDashboardFilterUserCell_(dashSheet) {
  if (!dashSheet) return 'C3';
  const colA = dashSheet.getRange('A1:A10').getDisplayValues();
  for (let i = 0; i < colA.length; i++) {
    if (/filter\s+user/i.test(String(colA[i][0] || ''))) {
      return 'C' + (i + 1);
    }
  }
  return 'C3';
}

function healDashboardExplorerSpill_(dashSheet) {
  if (!dashSheet) return;
  const maxScan = Math.min(dashSheet.getMaxRows(), 60);
  const maxCols = Math.min(dashSheet.getMaxColumns(), 12);
  const allFormulas = dashSheet.getRange(1, 1, maxScan, maxCols).getFormulas();
  let filterRow = -1;

  // Self-heal any shifted 'Rekap Gabungan User' references (e.g. A6:J -> A5:J caused by legacy insertRowBefore(5))
  for (let r = 0; r < allFormulas.length; r++) {
    for (let c = 0; c < allFormulas[r].length; c++) {
      const f = String(allFormulas[r][c] || '');
      if (!f) continue;
      if (c === 0 && filterRow === -1 && /FILTER\s*\(/i.test(f)) {
        filterRow = r + 1;
      }
      if (f.indexOf('Rekap Gabungan User') !== -1 && /'Rekap Gabungan User'!\$?[A-J]\$?(?:[6-9]|[1-9]\d+):/i.test(f)) {
        const repaired = f.replace(
          /('Rekap Gabungan User'!\$?[A-J]\$?)(?:[6-9]|[1-9]\d+)(:)/gi,
          '$15$2'
        );
        if (repaired !== f) {
          dashSheet.getRange(r + 1, c + 1).setFormula(repaired);
        }
      }
    }
  }

  if (filterRow === -1) return;
  const displayVal = String(dashSheet.getRange(filterRow, 1).getDisplayValue() || '');
  if (displayVal === '#REF!') {
    dashSheet.getRange(filterRow, 2, 1, 9).clearContent();
    const clearRows = Math.max(1, dashSheet.getMaxRows() - filterRow);
    dashSheet.getRange(filterRow + 1, 1, clearRows, 10).clearContent();
  }
}

function syncDashboardUsersAndDropdown_(dashSheet, allUsers) {
  if (!dashSheet || !allUsers.length) return;
  const dropdownList = ['Semua User'].concat(allUsers);
  const rule = SpreadsheetApp.newDataValidation()
    .requireValueInList(dropdownList, true)
    .setAllowInvalid(false)
    .build();
  const cellA1 = findDashboardFilterUserCell_(dashSheet);
  dashSheet.getRange(cellA1).setDataValidation(rule);
  healDashboardExplorerSpill_(dashSheet);
}

function ensureUserInDashboard_(ss, userName) {
  if (!userName || userName === '-') return;
  const dash = ss.getSheetByName(CONFIG.TABS.DASHBOARD);
  if (!dash) return;
  const cellA1 = findDashboardFilterUserCell_(dash);
  const curRule = dash.getRange(cellA1).getDataValidation();
  if (!curRule) return;
  const vals = curRule.getCriteriaValues()[0] || [];
  if (vals.indexOf(userName) === -1) {
    const next = vals.concat([userName]);
    dash.getRange(cellA1).setDataValidation(
      SpreadsheetApp.newDataValidation().requireValueInList(next, true).setAllowInvalid(false).build()
    );
  }
}

function buildRichLink_(url, label) {
  const builder = SpreadsheetApp.newRichTextValue().setText(String(label || '-'));
  if (url) {
    builder.setLinkUrl(String(url));
  }
  return builder.build();
}

function applyRichLinkCell_(range, url, label) {
  range.setRichTextValue(buildRichLink_(url, label));
  if (url) {
    range.setBackground('#EFF6FF').setFontColor('#1155CC').setFontWeight('bold');
  }
}

function readExistingCheckboxes_(sheet, checkCol, keyColIndices) {
  const map = {};
  if (!sheet || sheet.getLastRow() < 5) return map;
  const numCols = Math.max(checkCol, Math.max.apply(null, keyColIndices) + 1);
  const vals = sheet.getRange(5, 1, sheet.getLastRow() - 4, numCols).getValues();
  vals.forEach(function (row) {
    const parts = keyColIndices.map(function (idx) {
      const v = row[idx];
      if (idx === 1) return toYmd_(v);
      if (idx === 2) return normPic_(v);
      return normStoreStrict_(v);
    });
    if (typeof row[checkCol - 1] === 'boolean') {
      map[parts.join('|')] = row[checkCol - 1];
    }
  });
  return map;
}

// ============================================================================
// 7. MATCHING & UTILITY HELPERS
// ============================================================================
function getTargetSpreadsheet_() {
  try {
    const active = SpreadsheetApp.getActiveSpreadsheet();
    if (active) return active;
  } catch (e) {}
  return SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
}

function todayYmd_() {
  return Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');
}

function toYmd_(raw) {
  if (!raw) return '';
  if (Object.prototype.toString.call(raw) === '[object Date]' && !isNaN(raw.getTime())) {
    return Utilities.formatDate(raw, 'Asia/Jakarta', 'yyyy-MM-dd');
  }
  const s = String(raw).trim();
  if (!s || s === '-' || /belum/i.test(s)) return '';
  // Full ISO timestamp with time/timezone (e.g. 2026-12-23T18:30:00Z) -> convert accurately to Asia/Jakarta WIB date!
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) {
    const parsedIso = new Date(s);
    if (!isNaN(parsedIso.getTime())) {
      return Utilities.formatDate(parsedIso, 'Asia/Jakarta', 'yyyy-MM-dd');
    }
  }
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) return m[1] + '-' + pad2_(m[2]) + '-' + pad2_(m[3]);
  const MON = { jan:'01', feb:'02', mar:'03', apr:'04', may:'05', mei:'05', jun:'06', jul:'07', aug:'08', agu:'08', agt:'08', sep:'09', oct:'10', okt:'10', nov:'11', dec:'12', des:'12' };
  m = s.match(/^(\d{1,2})[-/\s]([A-Za-z]{3,})[-/\s](\d{2,4})$/);
  if (m && MON[m[2].slice(0, 3).toLowerCase()]) {
    const yr = m[3].length === 2 ? '20' + m[3] : m[3];
    return yr + '-' + MON[m[2].slice(0, 3).toLowerCase()] + '-' + pad2_(m[1]);
  }
  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (m) return m[3] + '-' + pad2_(m[2]) + '-' + pad2_(m[1]);
  return '';
}

function pad2_(n) {
  return ('0' + String(n)).slice(-2);
}

function dateDiffDays_(aYmd, bYmd) {
  if (!aYmd || !bYmd || !/^\d{4}-\d{2}-\d{2}$/.test(aYmd) || !/^\d{4}-\d{2}-\d{2}$/.test(bYmd)) {
    return Infinity;
  }
  const ta = new Date(aYmd + 'T00:00:00Z').getTime();
  const tb = new Date(bYmd + 'T00:00:00Z').getTime();
  if (isNaN(ta) || isNaN(tb)) return Infinity;
  return (ta - tb) / 86400000;
}

function extractDateFromFilename_(name) {
  let m = String(name || '').match(/(\d{2})[-.](\d{2})[-.](\d{4})/);
  if (m) return m[3] + '-' + m[2] + '-' + m[1];
  m = String(name || '').match(/(\d{4})[-.](\d{2})[-.](\d{2})/);
  if (m) return m[1] + '-' + m[2] + '-' + m[3];
  return '';
}

function cleanStoreCode_(c) {
  const s = String(c || '').trim();
  return !s || /^STORE$|^NSO$/i.test(s) ? '-' : s;
}

function normPic_(s) {
  return String(s || '').toLowerCase().replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function picsMatch_(a, b) {
  const na = normPic_(a);
  const nb = normPic_(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (na.indexOf(nb) !== -1 || nb.indexOf(na) !== -1) return true;
  const tokA = na.split(' ').filter(Boolean);
  const tokB = nb.split(' ').filter(Boolean);
  // Single-word nickname (e.g. "Widia" vs "Widia Astuti") may match first name if unambiguous >= 4 chars
  if (tokA.length === 1 || tokB.length === 1) {
    return tokA[0] === tokB[0] && tokA[0].length >= 4;
  }
  // Multi-word full names (e.g. "Muhammad Fikri" vs "Muhammad Rizal"): require at least 2 matching tokens!
  let shared = 0;
  tokA.forEach(function (t) {
    if (t.length >= 3 && tokB.indexOf(t) !== -1) shared++;
  });
  return shared >= 2;
}

function normStoreStrict_(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/familymart|fmcu|fmi|fami\s*track|famitrack|visit\s*store|visit\s*toko|visit\s*report|simulasi\s*nso|nso\s*simulasi\s*reopening|reopening|hasil\s*kunjungan|kolase\s*lembar\s*qsc|lembar\s*qsc|regional\s*bestie\s*nso\s*report|regional\s*bestie\s*report\s*nso|laporan\s*nso\s*store|store/gi, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\bcrysant\b/g, 'chrysant')
    .replace(/\batlit\b/g, 'atlet')
    .replace(/\bkh\s*m\b/g, 'khm')
    .replace(/\s+/g, ' ')
    .trim();
}

function storeNamesMatch_(a, b) {
  const na = normStoreStrict_(a);
  const nb = normStoreStrict_(b);
  if (!na || !nb) return false;
  if (na === nb) return true;

  const ALIASES = [
    ['wisma atlet', 'rusun kemayoran'],
    ['wisma atlet', 'rusun kemayoran tower 3'],
    ['wisma atlet tower 3', 'rusun kemayoran tower 3'],
    ['alamanda', 'alamanda tower'],
    ['jagakarsa', 'jagakarsa raya'],
    ['jagakarsa 2', 'jagakarsa raya 2'],
    ['moh kahfi', 'moh kahfi 1'],
    ['bdg 23 paskal', '23 paskal'],
    ['bdg paskal', 'paskal'],
    ['bdg cihampelas', 'cihampelas'],
    ['bdg sukajadi', 'sukajadi'],
    ['bdg buah batu', 'buah batu'],
    ['bdg mekarwangi', 'mekarwangi'],
    ['bdg pasteur', 'pasteur'],
    ['bdg surya sumantri', 'surya sumantri'],
    ['bdg gatsu', 'gatsu'],
    ['bdg re martadinata', 're martadinata'],
    ['bdg antapani tengah', 'antapani tengah'],
    ['duri kosambi raya', 'kosambi raya'],
    ['wr supratman 2 ciputat', 'wr supratman 2'],
    ['t2f bandara soekarno', 't2f bandara soekarno hatta'],
    ['gading nias 2', 'gading nias'],
    ['bri ii', 'bri 2'],
    ['sudirman tower condominium', 'sudirman tower'],
    ['siaga raya pejaten', 'siaga raya'],
  ];
  for (let i = 0; i < ALIASES.length; i++) {
    if ((na === ALIASES[i][0] && nb === ALIASES[i][1]) || (na === ALIASES[i][1] && nb === ALIASES[i][0])) return true;
  }

  const numA = (na.match(/\b\d+\b/g) || []).filter(function (n) { return n.length <= 2; }).join(',');
  const numB = (nb.match(/\b\d+\b/g) || []).filter(function (n) { return n.length <= 2; }).join(',');
  if (numA !== numB && na.replace(/\b\d+\b/g, '').trim() === nb.replace(/\b\d+\b/g, '').trim()) return false;

  if (numA === numB && Math.min(na.length, nb.length) >= 6) {
    const ratio = Math.min(na.length, nb.length) / Math.max(na.length, nb.length);
    if (ratio >= 0.72 && (na.indexOf(nb) !== -1 || nb.indexOf(na) !== -1)) return true;
  }
  return false;
}

function reportRichness_(r) {
  if (!r) return 0;
  return (r.status === 'SUBMITTED' ? 1000 : 0) +
    ((r.observations && r.observations.length) || 0) * 30 +
    ((r.evidencePhotos && r.evidencePhotos.length) || 0) * 10 +
    (r.actualIn ? 15 : 0) + (r.actualOut ? 15 : 0);
}

function formatAppVisitStatus_(appRep, obsCount, phoCount, isFuture) {
  if (isFuture) return 'Akan Datang';
  if (!appRep) return 'Belum Isi di App';
  if (appRep.status === 'SUBMITTED') return 'SUBMITTED (' + obsCount + ' Obs, ' + phoCount + ' Foto)';
  if (reportRichness_(appRep) > 0) return 'DRAFT (' + obsCount + ' Obs, ' + phoCount + ' Foto)';
  return 'Belum Isi di App';
}

function findLiveVisitMatch_(liveVisits, date, pic, storeName) {
  return liveVisits.find(function (s) {
    return toYmd_(s.date) === date && picsMatch_(s.pic, pic) && (storeNamesMatch_(s.storeName || s.title, storeName) || storeNamesMatch_(s.location, storeName));
  }) || null;
}

function findBestVisitAppReport_(appReports, date, pic, storeCode, storeName, agendaId) {
  if (agendaId) {
    const exact = appReports.find(function (r) { return String(r.agendaId) === String(agendaId); });
    if (exact && reportRichness_(exact) > 0) return exact;
  }
  const cands = appReports.filter(function (r) {
    if (toYmd_(r.visitDate || r.date) !== date) return false;
    if (pic && r.visitorName && !picsMatch_(pic, r.visitorName)) return false;
    if (storeCode && storeCode !== '-' && r.storeCode && String(r.storeCode).trim() === storeCode) return true;
    return storeNamesMatch_(storeName, r.storeName);
  });
  cands.sort(function (a, b) { return reportRichness_(b) - reportRichness_(a); });
  return cands[0] || null;
}

function findBestDrivePdf_(list, date, pic, storeCode, storeName) {
  const scored = [];
  list.forEach(function (p) {
    const codeHit = storeCode && storeCode !== '-' && p.name.indexOf(storeCode) !== -1;
    const nameHit = storeNamesMatch_(storeName, p.storeName) || storeNamesMatch_(storeName, p.name);
    if (!codeHit && !nameHit) return;
    let score = (codeHit ? 50 : 0) + (nameHit ? 40 : 0);
    if (p.fileDate && date && p.fileDate === date) score += 200;
    else if (p.fileDate && date && Math.abs(dateDiffDays_(p.fileDate, date)) <= 2) score += 110;
    else if (!p.fileDate && p.modDate && date) {
      const diff = dateDiffDays_(p.modDate, date);
      if (diff >= -1 && diff <= 7) score += 70;
      else return;
    } else return;
    if (pic && p.personnelName && picsMatch_(pic, p.personnelName)) score += 30;
    scored.push({ p: p, score: score });
  });
  scored.sort(function (a, b) { return b.score - a.score || b.p.modDate.localeCompare(a.p.modDate); });
  return scored[0] ? scored[0].p : null;
}

function findBestNsoPdf_(list, storeName, storeCode, date) {
  const scored = [];
  list.forEach(function (p) {
    const codeHit = storeCode && p.name.indexOf(storeCode) !== -1;
    const nameHit = storeNamesMatch_(storeName, p.storeName) || storeNamesMatch_(storeName, p.name);
    if (!codeHit && !nameHit) return;
    if (date >= '2026-11-01' && p.modDate < '2026-11-01' && !codeHit) return;
    scored.push({ p: p, score: (codeHit ? 60 : 0) + (nameHit ? 50 : 0) + (p.modDate >= '2026-11-01' ? 100 : 0) });
  });
  scored.sort(function (a, b) { return b.score - a.score || b.p.modDate.localeCompare(a.p.modDate); });
  return scored[0] ? scored[0].p : null;
}

function findBestGmailHit_(gmailList, date, storeName, isNso, storeCode) {
  const normTarget = normStoreStrict_(storeName);
  const cleanCode = cleanStoreCode_(storeCode);
  const codeRegex = cleanCode !== '-' ? new RegExp('(?:^|\\D)' + cleanCode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:\\D|$)') : null;
  // Also build stripped-region alias (e.g. "bdg pasteur" -> "pasteur") for short email subjects
  const shortAlias = normTarget.replace(/^bdg\s+/, '').trim();

  const cands = gmailList.filter(function (g) {
    if (isNso && !g.isNso) return false;
    if (!isNso && g.isNso) return false;
    const diff = dateDiffDays_(g.date, date);
    if (!isFinite(diff) || diff < -1 || diff > 21) return false;

    const rawText = String(g.combinedText || '');
    if (codeRegex && codeRegex.test(rawText)) return true;
    if (storeNamesMatch_(storeName, g.subject) || storeNamesMatch_(storeName, rawText)) return true;

    const normMail = normStoreStrict_(rawText);
    const paddedMail = ' ' + normMail + ' ';
    if (normTarget.length >= 4 && paddedMail.indexOf(' ' + normTarget + ' ') !== -1) {
      // Guard branch numbers: if target has no trailing branch number (e.g. "jagakarsa raya"), don't falsely match "jagakarsa raya 2"
      const targetHasBranchNum = /\b\d{1,2}$/.test(normTarget);
      if (targetHasBranchNum) return true;
      const afterIdx = paddedMail.indexOf(' ' + normTarget + ' ') + normTarget.length + 2;
      const nextToken = paddedMail.slice(afterIdx).trim().split(' ')[0] || '';
      if (!/^\d{1,2}$/.test(nextToken)) return true;
    }
    if (shortAlias !== normTarget && shortAlias.length >= 5 && paddedMail.indexOf(' ' + shortAlias + ' ') !== -1) {
      return true;
    }
    return false;
  });
  cands.sort(function (a, b) { return a.date.localeCompare(b.date); });
  return cands[0] || null;
}

function collectAllUsers_(visitRows, nsoPerUser) {
  const set = {};
  visitRows.forEach(function (r) { if (r.pic && r.pic !== '-') set[r.pic] = true; });
  nsoPerUser.forEach(function (r) { if (r.pic && r.pic !== '-') set[r.pic] = true; });
  return Object.keys(set).sort();
}
