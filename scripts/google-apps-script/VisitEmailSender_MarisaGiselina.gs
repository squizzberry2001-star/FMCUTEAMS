/**
 * ============================================================================
 * FMCU TEAMS — PERSONAL VISIT REPORT AUTO-EMAIL SENDER (GOOGLE APPS SCRIPT)
 * ============================================================================
 * Khusus User               : Marisa Giselina
 * Akun Pengirim (Execute as): Email Gmail pribadi Marisa Giselina (@familymartindonesia.com)
 * Auto-CC Arsip Regional    : regional.bestie@familymartindonesia.com (Aktif)
 *
 * FITUR:
 * - Mengirim email laporan visit LANGSUNG dari Gmail pribadi Marisa Giselina
 *   (@familymartindonesia.com) sehingga pengirim (From) asli atas nama pribadi,
 *   lolos SPF/DKIM/DMARC, dan otomatis masuk ke folder Sent Gmail pribadi Marisa!
 * - Nama tampilan pengirim otomatis: "Marisa Giselina"
 * - Reply-To otomatis: alamat Gmail pribadi Marisa yang dipakai saat deploy
 * - Auto-CC otomatis ke regional.bestie@familymartindonesia.com agar arsip
 *   tim regional & Spreadsheet Monitoring tetap tercatat realtime!
 * - Auto-Attach multiple files dari base64:
 *   1. PDF Laporan Visit (Hasil Kunjungan-*.pdf)
 *   2. CA Store Assignment Excel (CA_Store_Assignment_*.xlsx)
 *   3. Opsional Lembar QSC PDF
 *
 * CARA DEPLOY (1 MENIT — DILAKUKAN OLEH MARISA GISELINA):
 * 1. Login Google Chrome menggunakan akun Gmail pribadi Marisa (@familymartindonesia.com)
 * 2. Buka https://script.google.com -> Klik "New project"
 *    Beri nama project: "FMCU Auto Email - Marisa Giselina"
 * 3. Hapus semua isi default Code.gs, tempel SELURUH kode ini -> Simpan (Ctrl+S)
 * 4. Klik "Deploy" (kanan atas) -> "New deployment" -> pilih tipe "Web app"
 *    - Description   : FMCU Visit Auto Email - Marisa Giselina v1
 *    - Execute as    : Me (email pribadi Marisa @familymartindonesia.com)
 *    - Who has access: Anyone
 * 5. Klik "Deploy" -> "Authorize access" -> pilih akun Marisa -> Allow izin Gmail
 * 6. Salin Web App URL (akhiran /exec), lalu hubungkan dengan salah satu cara:
 *    - CARA TERCEPAT (SEMUA DEVICE): Tambahkan di Vercel Environment Variables:
 *        VISIT_EMAIL_GAS_URL_MARISA_GISELINA = https://script.google.com/macros/s/.../exec
 *      lalu Redeploy Vercel (otomatis aktif di HP & Laptop Marisa tanpa setting ulang).
 *    - ATAU langsung tempel di ikon Pengaturan (⚙) pada pop-up "Kirim Email" di Web App
 *      saat login sebagai Marisa Giselina -> klik "Tes & Simpan".
 * ============================================================================
 */

var PERSONAL_EMAIL_CONFIG = {
  OWNER_KEY: 'marisa_giselina',
  OWNER_NAME: 'Marisa Giselina',
  DEFAULT_SENDER_NAME: 'Marisa Giselina',
  // Otomatis CC ke regional.bestie@familymartindonesia.com agar arsip regional & Monitoring Sheet tetap update
  AUTO_CC_REGIONAL: true,
  REGIONAL_ARCHIVE_CC: 'regional.bestie@familymartindonesia.com',
  // Opsional: jika diisi email spesifik, akan dipakai bila Session.getEffectiveUser() kosong
  FALLBACK_OWNER_EMAIL: '',
  MAX_TOTAL_ATTACHMENT_BYTES: 24 * 1024 * 1024, // 24 MB safety limit (batas Gmail = 25 MB)
};

function getExecutingEmail_() {
  var email = '';
  try {
    email = Session.getEffectiveUser().getEmail() || '';
  } catch (err) {
    email = '';
  }
  if (!email) {
    try {
      email = Session.getActiveUser().getEmail() || '';
    } catch (err2) {
      email = '';
    }
  }
  return String(email || PERSONAL_EMAIL_CONFIG.FALLBACK_OWNER_EMAIL || '').trim();
}

function doGet(e) {
  try {
    var executingEmail = getExecutingEmail_();
    var remainingQuota = null;
    try {
      remainingQuota = MailApp.getRemainingDailyQuota();
    } catch (qErr) {
      remainingQuota = null;
    }

    return jsonOutput_({
      ok: true,
      status: 'ONLINE',
      emailSenderReady: true,
      service: 'FMCU Visit Report - Email Sender',
      version: '2.1.0-personal-idempotent',
      isPersonalSender: true,
      ownerKey: PERSONAL_EMAIL_CONFIG.OWNER_KEY,
      ownerName: PERSONAL_EMAIL_CONFIG.OWNER_NAME,
      accountExecuting: executingEmail || PERSONAL_EMAIL_CONFIG.OWNER_NAME,
      autoCcRegional: PERSONAL_EMAIL_CONFIG.AUTO_CC_REGIONAL
        ? PERSONAL_EMAIL_CONFIG.REGIONAL_ARCHIVE_CC
        : '',
      remainingDailyQuota: remainingQuota,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return jsonOutput_({
      ok: false,
      status: 'ERROR',
      emailSenderReady: false,
      error: String(err && err.message ? err.message : err),
    });
  }
}

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var payload = JSON.parse(raw);
    var action = String(payload.action || 'sendVisitEmail').trim();

    if (action === 'ping' || action === 'emailStatus') {
      return doGet(e);
    }

    if (action !== 'sendVisitEmail') {
      return jsonOutput_({
        ok: false,
        status: 'IGNORED',
        error: 'Unsupported action: ' + action,
      });
    }

    // Optional shared-secret guard (set Script Property EMAIL_WEBHOOK_SECRET in GAS to enforce)
    var expectedSecret = String(
      PropertiesService.getScriptProperties().getProperty('EMAIL_WEBHOOK_SECRET') || ''
    ).trim();
    if (expectedSecret && String(payload.secret || '').trim() !== expectedSecret) {
      return jsonOutput_({
        ok: false,
        status: 'UNAUTHORIZED',
        error: 'Unauthorized personal email sender request.',
      });
    }

    return handleSendPersonalVisitEmail_(payload);
  } catch (err) {
    return jsonOutput_({
      ok: false,
      status: 'ERROR',
      error: String(err && err.message ? err.message : err),
    });
  }
}

function handleSendPersonalVisitEmail_(payload) {
  var requestId = String(
    payload.requestId || (payload.metadata && payload.metadata.requestId) || ''
  ).trim();
  var cacheKey = requestId ? 'fmcu_pem_' + requestId.slice(0, 80) : '';
  var lock = LockService.getScriptLock();
  var lockAcquired = false;
  try {
    lockAcquired = lock.tryLock(15000);
  } catch (ignore) {}

  try {
    if (cacheKey) {
      var cachedRaw = CacheService.getScriptCache().get(cacheKey);
      if (cachedRaw) {
        try {
          var cachedObj = JSON.parse(cachedRaw);
          cachedObj.deduplicated = true;
          return jsonOutput_(cachedObj);
        } catch (ignore) {}
      }
    }

    var executingEmail = getExecutingEmail_();
  var trialMode = payload.trialMode === true;
  var rawTo = normalizeEmailList_(payload.to);
  var rawCc = normalizeEmailList_(payload.cc);

  var finalTo = [];
  var finalCc = [];

  if (trialMode) {
    // Mode Trial: kirim aman hanya ke email pribadi pemilik GAS (atau regional jika kosong)
    var safeTrialAddr = executingEmail || PERSONAL_EMAIL_CONFIG.REGIONAL_ARCHIVE_CC;
    finalTo = [safeTrialAddr];
    finalCc = [];
  } else {
    finalTo = rawTo;
    finalCc = rawCc.slice();

    // Auto-CC ke regional.bestie@familymartindonesia.com agar arsip & Monitoring Sheet tetap tercatat
    if (
      PERSONAL_EMAIL_CONFIG.AUTO_CC_REGIONAL &&
      PERSONAL_EMAIL_CONFIG.REGIONAL_ARCHIVE_CC &&
      payload.skipRegionalAutoCc !== true
    ) {
      var regLower = PERSONAL_EMAIL_CONFIG.REGIONAL_ARCHIVE_CC.toLowerCase();
      var alreadyInToOrCc = finalTo.concat(finalCc).some(function (addr) {
        return addr.toLowerCase() === regLower;
      });
      if (!alreadyInToOrCc && executingEmail.toLowerCase() !== regLower) {
        finalCc.push(PERSONAL_EMAIL_CONFIG.REGIONAL_ARCHIVE_CC);
      }
    }

    // Hindari self-CC ke alamat pengirim sendiri
    if (executingEmail) {
      var selfLower = executingEmail.toLowerCase();
      finalCc = finalCc.filter(function (addr) {
        return addr.toLowerCase() !== selfLower;
      });
    }
  }

  if (!finalTo.length) {
    return jsonOutput_({
      ok: false,
      status: 'VALIDATION_ERROR',
      error: 'Alamat penerima (To) wajib diisi.',
    });
  }

  var subject = String(payload.subject || '').trim();
  if (!subject) {
    subject = 'Laporan Hasil Kunjungan Store FamilyMart (FMCU)';
  }
  if (trialMode && !/\[TRIAL\]/i.test(subject)) {
    subject = '[TRIAL] ' + subject;
  }

  var plainBody = String(payload.plainBody || payload.body || '').trim();
  var htmlBody = String(payload.htmlBody || '').trim();
  if (!plainBody && !htmlBody) {
    plainBody = 'Terlampir Laporan Hasil Kunjungan Store FamilyMart beserta CA Store Assignment.';
  }

  // Decode base64 attachments (PDF Laporan, CA Assignment .xlsx, opsional QSC PDF)
  var rawAttachments = Array.isArray(payload.attachments) ? payload.attachments : [];
  var blobs = [];
  var attachmentNames = [];
  var totalBytes = 0;

  for (var i = 0; i < rawAttachments.length; i++) {
    var item = rawAttachments[i];
    if (!item || !item.base64) continue;
    var cleanB64 = String(item.base64).replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
    if (!cleanB64) continue;

    var decodedBytes = Utilities.base64Decode(cleanB64);
    totalBytes += decodedBytes.length;

    if (totalBytes > PERSONAL_EMAIL_CONFIG.MAX_TOTAL_ATTACHMENT_BYTES) {
      return jsonOutput_({
        ok: false,
        status: 'ATTACHMENT_TOO_LARGE',
        error:
          'Total ukuran lampiran melebihi batas 24 MB Gmail (' +
          (totalBytes / (1024 * 1024)).toFixed(2) +
          ' MB). Kurangi jumlah/ukuran lampiran lalu coba lagi.',
      });
    }

    var fileName = String(item.fileName || 'Lampiran_' + (i + 1)).trim();
    var mimeType = String(item.mimeType || 'application/octet-stream').trim();
    blobs.push(Utilities.newBlob(decodedBytes, mimeType, fileName));
    attachmentNames.push(fileName);
  }

  // Selalu gunakan identitas pribadi Marisa Giselina sebagai Nama Pengirim & Reply-To
  var resolvedSenderName = String(
    payload.senderName || PERSONAL_EMAIL_CONFIG.DEFAULT_SENDER_NAME
  ).trim();
  if (/^fmcu regional bestie$/i.test(resolvedSenderName)) {
    resolvedSenderName = PERSONAL_EMAIL_CONFIG.DEFAULT_SENDER_NAME;
  }

  var rawReplyTo = String(payload.replyTo || '').trim();
  // Never fall back personal Reply-To to regional.bestie@ when executingEmail is unavailable; omit replyTo so Gmail uses the personal account naturally
  var resolvedReplyTo =
    executingEmail ||
    (rawReplyTo &&
    rawReplyTo.toLowerCase() !== PERSONAL_EMAIL_CONFIG.REGIONAL_ARCHIVE_CC.toLowerCase()
      ? rawReplyTo
      : '');

  var sendOptions = {
    name: resolvedSenderName,
  };
  if (resolvedReplyTo) {
    sendOptions.replyTo = resolvedReplyTo;
  }
  if (finalCc.length > 0) {
    sendOptions.cc = finalCc.join(', ');
  }
  if (htmlBody) {
    sendOptions.htmlBody = htmlBody;
  }
  if (blobs.length > 0) {
    sendOptions.attachments = blobs;
  }

  var toStr = finalTo.join(', ');
  var deliveryEngine = 'GmailApp';

  try {
    // GmailApp mengirim langsung dari Gmail pribadi Marisa & otomatis tersimpan di folder Sent pribadi!
    GmailApp.sendEmail(toStr, subject, plainBody, sendOptions);
  } catch (gmailErr) {
    deliveryEngine = 'MailApp';
    var mailOpts = {
      to: toStr,
      cc: sendOptions.cc || '',
      subject: subject,
      body: plainBody,
      htmlBody: sendOptions.htmlBody || undefined,
      name: sendOptions.name,
      attachments: sendOptions.attachments || [],
    };
    if (sendOptions.replyTo) {
      mailOpts.replyTo = sendOptions.replyTo;
    }
    MailApp.sendEmail(mailOpts);
  }

  var remainingQuota = null;
  try {
    remainingQuota = MailApp.getRemainingDailyQuota();
  } catch (qErr) {}

  var responseObj = {
    ok: true,
    status: 'SENT',
    trialMode: trialMode,
    isPersonalSender: true,
    ownerKey: PERSONAL_EMAIL_CONFIG.OWNER_KEY,
    ownerName: PERSONAL_EMAIL_CONFIG.OWNER_NAME,
    deliveryEngine: deliveryEngine,
    sentFrom: executingEmail || PERSONAL_EMAIL_CONFIG.OWNER_NAME,
    to: finalTo,
    cc: finalCc,
    subject: subject,
    attachmentCount: blobs.length,
    attachmentNames: attachmentNames,
    totalAttachmentBytes: totalBytes,
    remainingDailyQuota: remainingQuota,
    sentAtIso: new Date().toISOString(),
  };

  if (cacheKey) {
    try {
      CacheService.getScriptCache().put(cacheKey, JSON.stringify(responseObj), 600);
    } catch (ignore) {}
  }

  return jsonOutput_(responseObj);
  } finally {
    if (lockAcquired) {
      try {
        lock.releaseLock();
      } catch (ignore) {}
    }
  }
}

function normalizeEmailList_(input) {
  var list = [];
  if (Array.isArray(input)) {
    list = input;
  } else if (typeof input === 'string') {
    list = input.split(/[,;\n]+/);
  }
  var seen = {};
  var result = [];
  for (var i = 0; i < list.length; i++) {
    var addr = String(list[i] || '').trim();
    if (!addr) continue;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr)) continue;
    var key = addr.toLowerCase();
    if (!seen[key]) {
      seen[key] = true;
      result.push(addr);
    }
  }
  return result;
}

function jsonOutput_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}
