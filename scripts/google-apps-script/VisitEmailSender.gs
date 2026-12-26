/**
 * ============================================================================
 * FMCU TEAMS — VISIT REPORT EMAIL SENDER BACKEND (GOOGLE APPS SCRIPT)
 * ============================================================================
 * Akun Pengirim (Execute as): regional.bestie@familymartindonesia.com
 * Mode Default              : TRIAL (Pengiriman aman dari & ke regional.bestie@familymartindonesia.com)
 *
 * FITUR:
 * - Mengirim email langsung dari Gmail corporate regional.bestie@familymartindonesia.com
 *   sehingga lolos SPF/DKIM/DMARC & otomatis tersimpan di folder Sent Gmail!
 * - Mendukung field kustom: To, CC, Subject, Plain Body, Corporate HTML Body
 * - Auto-Attach multiple files dari base64:
 *   1. PDF Laporan Visit (Hasil Kunjungan-*.pdf)
 *   2. CA Store Assignment Excel (CA_Store_Assignment_*.xlsx)
 *   3. Opsional Lembar QSC PDF
 * - Server-side Trial Mode Guard: jika trialMode = true, alamat penerima dipastikan
 *   hanya ke regional.bestie@familymartindonesia.com agar tidak salah kirim ke toko.
 *
 * CARA DEPLOY (1 MENIT):
 * 1. Login Google Chrome menggunakan akun regional.bestie@familymartindonesia.com
 * 2. Buka https://script.google.com -> Klik "New project" -> beri nama "FMCU Visit Email Sender"
 * 3. Hapus isi default Code.gs, tempel SELURUH kode ini -> Simpan (Ctrl+S)
 * 4. Klik "Deploy" (kanan atas) -> "New deployment" -> pilih tipe "Web app"
 *    - Description   : FMCU Visit Report Email Sender v1
 *    - Execute as    : Me (regional.bestie@familymartindonesia.com)
 *    - Who has access: Anyone
 * 5. Klik "Deploy" -> "Authorize access" -> izinkan akses Gmail/MailApp
 * 6. Salin Web App URL (akhiran /exec), lalu:
 *    - Tempel langsung di menu "Konfigurasi Backend Email" pada pop-up Kirim Email Web App, ATAU
 *    - Simpan di Vercel Environment Variables:
 *      VISIT_EMAIL_GAS_URL = https://script.google.com/macros/s/.../exec
 * ============================================================================
 */

var EMAIL_CONFIG = {
  TRIAL_RECIPIENT: 'regional.bestie@familymartindonesia.com',
  DEFAULT_SENDER_NAME: 'FMCU Regional Bestie',
  DEFAULT_REPLY_TO: 'regional.bestie@familymartindonesia.com',
  MAX_TOTAL_ATTACHMENT_BYTES: 24 * 1024 * 1024, // 24 MB safety limit (Gmail limit = 25 MB)
};

function doGet(e) {
  try {
    var executingEmail = '';
    try {
      executingEmail = Session.getEffectiveUser().getEmail() || Session.getActiveUser().getEmail() || '';
    } catch (err) {
      executingEmail = '';
    }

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
      version: '1.1.0-idempotent',
      accountExecuting: executingEmail || EMAIL_CONFIG.TRIAL_RECIPIENT,
      trialRecipient: EMAIL_CONFIG.TRIAL_RECIPIENT,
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

    // Optional shared-secret protection (set Script Property EMAIL_WEBHOOK_SECRET in GAS to enforce)
    var expectedSecret = String(
      PropertiesService.getScriptProperties().getProperty('EMAIL_WEBHOOK_SECRET') || ''
    ).trim();
    if (expectedSecret && String(payload.secret || '').trim() !== expectedSecret) {
      return jsonOutput_({
        ok: false,
        status: 'UNAUTHORIZED',
        error: 'Unauthorized email sender request.',
      });
    }

    return handleSendVisitEmail_(payload);
  } catch (err) {
    return jsonOutput_({
      ok: false,
      status: 'ERROR',
      error: String(err && err.message ? err.message : err),
    });
  }
}

function handleSendVisitEmail_(payload) {
  var requestId = String(
    payload.requestId || (payload.metadata && payload.metadata.requestId) || ''
  ).trim();
  var cacheKey = requestId ? 'fmcu_em_' + requestId.slice(0, 80) : '';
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

    var trialMode = payload.trialMode !== false; // Default true for safety
  var rawTo = normalizeEmailList_(payload.to);
  var rawCc = normalizeEmailList_(payload.cc);

  var finalTo = [];
  var finalCc = [];

  if (trialMode) {
    // SERVER-SIDE TRIAL GUARD:
    // Pastikan saat Mode Trial aktif, email HANYA terkirim ke regional.bestie@familymartindonesia.com
    finalTo = [EMAIL_CONFIG.TRIAL_RECIPIENT];
    finalCc = rawCc.filter(function (addr) {
      return addr.toLowerCase() === EMAIL_CONFIG.TRIAL_RECIPIENT.toLowerCase();
    });
  } else {
    finalTo = rawTo;
    finalCc = rawCc;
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

    if (totalBytes > EMAIL_CONFIG.MAX_TOTAL_ATTACHMENT_BYTES) {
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

  var sendOptions = {
    name: String(payload.senderName || EMAIL_CONFIG.DEFAULT_SENDER_NAME).trim(),
    replyTo: String(payload.replyTo || EMAIL_CONFIG.DEFAULT_REPLY_TO).trim(),
  };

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
    // GmailApp menyimpan email ke folder Sent regional.bestie@familymartindonesia.com secara native
    GmailApp.sendEmail(toStr, subject, plainBody, sendOptions);
  } catch (gmailErr) {
    // Fallback ke MailApp jika scope GmailApp belum diotorisasi
    deliveryEngine = 'MailApp';
    MailApp.sendEmail({
      to: toStr,
      cc: sendOptions.cc || '',
      subject: subject,
      body: plainBody,
      htmlBody: sendOptions.htmlBody || undefined,
      name: sendOptions.name,
      replyTo: sendOptions.replyTo,
      attachments: sendOptions.attachments || [],
    });
  }

  var executingEmail = EMAIL_CONFIG.TRIAL_RECIPIENT;
  try {
    executingEmail = Session.getEffectiveUser().getEmail() || executingEmail;
  } catch (e) {}

  var remainingQuota = null;
  try {
    remainingQuota = MailApp.getRemainingDailyQuota();
  } catch (qErr) {}

  var responseObj = {
    ok: true,
    status: 'SENT',
    trialMode: trialMode,
    deliveryEngine: deliveryEngine,
    sentFrom: executingEmail,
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
