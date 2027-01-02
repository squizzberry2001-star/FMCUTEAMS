import type { PersonalEmailSenderProfile } from './visitEmailService';

/**
 * Kode Google Apps Script siap salin (1 klik dari modal UI) untuk akun regional.bestie@familymartindonesia.com
 */
export const VISIT_EMAIL_GAS_SCRIPT_SNIPPET = `/**
 * FMCU TEAMS — Visit Report Email Sender (Google Apps Script)
 * Deploy sebagai Web App menggunakan akun: regional.bestie@familymartindonesia.com
 * Execute as: Me | Who has access: Anyone
 */
var EMAIL_CONFIG = {
  TRIAL_RECIPIENT: 'regional.bestie@familymartindonesia.com',
  DEFAULT_SENDER_NAME: 'FMCU Regional Bestie',
  DEFAULT_REPLY_TO: 'regional.bestie@familymartindonesia.com',
  MAX_TOTAL_ATTACHMENT_BYTES: 24 * 1024 * 1024
};

function doGet() {
  var email = '';
  try { email = Session.getEffectiveUser().getEmail() || ''; } catch (e) {}
  var quota = null;
  try { quota = MailApp.getRemainingDailyQuota(); } catch (e) {}
  return jsonOut_({
    ok: true,
    status: 'ONLINE',
    emailSenderReady: true,
    service: 'FMCU Visit Report - Email Sender',
    accountExecuting: email || EMAIL_CONFIG.TRIAL_RECIPIENT,
    trialRecipient: EMAIL_CONFIG.TRIAL_RECIPIENT,
    remainingDailyQuota: quota,
    timestamp: new Date().toISOString()
  });
}

function doPost(e) {
  try {
    var payload = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (payload.action === 'ping' || payload.action === 'emailStatus') return doGet();
    if (payload.action !== 'sendVisitEmail') {
      return jsonOut_({ ok: false, status: 'IGNORED', error: 'Unsupported action' });
    }
    var trialMode = payload.trialMode !== false;
    var toList = trialMode
      ? [EMAIL_CONFIG.TRIAL_RECIPIENT]
      : cleanEmails_(payload.to);
    var ccList = trialMode
      ? cleanEmails_(payload.cc).filter(function(x){ return x.toLowerCase() === EMAIL_CONFIG.TRIAL_RECIPIENT; })
      : cleanEmails_(payload.cc);
    if (!toList.length) return jsonOut_({ ok: false, status: 'VALIDATION_ERROR', error: 'Penerima To kosong' });

    var subject = String(payload.subject || 'Laporan Hasil Kunjungan Store FamilyMart').trim();
    if (trialMode && !/\\[TRIAL\\]/i.test(subject)) subject = '[TRIAL] ' + subject;
    var plainBody = String(payload.plainBody || payload.body || '').trim();
    var htmlBody = String(payload.htmlBody || '').trim();

    var blobs = [], names = [], totalBytes = 0;
    var atts = Array.isArray(payload.attachments) ? payload.attachments : [];
    for (var i = 0; i < atts.length; i++) {
      var a = atts[i];
      if (!a || !a.base64) continue;
      var bytes = Utilities.base64Decode(String(a.base64).replace(/^data:[^;]+;base64,/, '').replace(/\\s+/g, ''));
      totalBytes += bytes.length;
      if (totalBytes > EMAIL_CONFIG.MAX_TOTAL_ATTACHMENT_BYTES) {
        return jsonOut_({ ok: false, status: 'ATTACHMENT_TOO_LARGE', error: 'Total lampiran melebihi 24 MB.' });
      }
      blobs.push(Utilities.newBlob(bytes, a.mimeType || 'application/octet-stream', a.fileName || ('file_' + i)));
      names.push(a.fileName || ('file_' + i));
    }

    var opts = {
      name: payload.senderName || EMAIL_CONFIG.DEFAULT_SENDER_NAME,
      replyTo: payload.replyTo || EMAIL_CONFIG.DEFAULT_REPLY_TO
    };
    if (ccList.length) opts.cc = ccList.join(', ');
    if (htmlBody) opts.htmlBody = htmlBody;
    if (blobs.length) opts.attachments = blobs;

    var engine = 'GmailApp';
    try {
      GmailApp.sendEmail(toList.join(', '), subject, plainBody, opts);
    } catch (err) {
      engine = 'MailApp';
      MailApp.sendEmail({
        to: toList.join(', '),
        cc: opts.cc || '',
        subject: subject,
        body: plainBody,
        htmlBody: opts.htmlBody || undefined,
        name: opts.name,
        replyTo: opts.replyTo,
        attachments: opts.attachments || []
      });
    }

    var sender = EMAIL_CONFIG.TRIAL_RECIPIENT;
    try { sender = Session.getEffectiveUser().getEmail() || sender; } catch (e) {}
    var quota = null;
    try { quota = MailApp.getRemainingDailyQuota(); } catch (e) {}

    return jsonOut_({
      ok: true,
      status: 'SENT',
      trialMode: trialMode,
      deliveryEngine: engine,
      sentFrom: sender,
      to: toList,
      cc: ccList,
      subject: subject,
      attachmentCount: blobs.length,
      attachmentNames: names,
      totalAttachmentBytes: totalBytes,
      remainingDailyQuota: quota,
      sentAtIso: new Date().toISOString()
    });
  } catch (err) {
    return jsonOut_({ ok: false, status: 'ERROR', error: String(err && err.message ? err.message : err) });
  }
}

function cleanEmails_(input) {
  var arr = Array.isArray(input) ? input : String(input || '').split(/[,;\\n]+/);
  var seen = {}, out = [];
  for (var i = 0; i < arr.length; i++) {
    var s = String(arr[i] || '').trim();
    if (s && /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(s) && !seen[s.toLowerCase()]) {
      seen[s.toLowerCase()] = true;
      out.push(s);
    }
  }
  return out;
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}`;

/**
 * Menghasilkan kode Google Apps Script khusus siap salin (1 klik) untuk user pribadi
 * (Widia Astuti / Marisa Giselina) atau default regional.bestie@familymartindonesia.com
 */
export function getVisitEmailGasScriptSnippet(
  profile?: PersonalEmailSenderProfile | null
): string {
  if (!profile) {
    return VISIT_EMAIL_GAS_SCRIPT_SNIPPET;
  }

  return `/**
 * FMCU TEAMS — Personal Visit Report Auto-Email Sender (Google Apps Script)
 * Khusus User : ${profile.displayName}
 * Deploy sebagai Web App menggunakan akun Gmail pribadi ${profile.displayName} (@familymartindonesia.com)
 * Execute as: Me | Who has access: Anyone
 */
var PERSONAL_EMAIL_CONFIG = {
  OWNER_KEY: '${profile.key}',
  OWNER_NAME: '${profile.displayName}',
  DEFAULT_SENDER_NAME: '${profile.displayName}',
  AUTO_CC_REGIONAL: true,
  REGIONAL_ARCHIVE_CC: 'regional.bestie@familymartindonesia.com',
  FALLBACK_OWNER_EMAIL: '',
  MAX_TOTAL_ATTACHMENT_BYTES: 24 * 1024 * 1024
};

function getExecutingEmail_() {
  var email = '';
  try { email = Session.getEffectiveUser().getEmail() || ''; } catch (e) {}
  if (!email) {
    try { email = Session.getActiveUser().getEmail() || ''; } catch (e2) {}
  }
  return String(email || PERSONAL_EMAIL_CONFIG.FALLBACK_OWNER_EMAIL || '').trim();
}

function doGet() {
  var email = getExecutingEmail_();
  var quota = null;
  try { quota = MailApp.getRemainingDailyQuota(); } catch (e) {}
  return jsonOut_({
    ok: true,
    status: 'ONLINE',
    emailSenderReady: true,
    service: 'FMCU Visit Report - Email Sender',
    version: '2.0.0-personal',
    isPersonalSender: true,
    ownerKey: PERSONAL_EMAIL_CONFIG.OWNER_KEY,
    ownerName: PERSONAL_EMAIL_CONFIG.OWNER_NAME,
    accountExecuting: email || PERSONAL_EMAIL_CONFIG.OWNER_NAME,
    autoCcRegional: PERSONAL_EMAIL_CONFIG.AUTO_CC_REGIONAL ? PERSONAL_EMAIL_CONFIG.REGIONAL_ARCHIVE_CC : '',
    remainingDailyQuota: quota,
    timestamp: new Date().toISOString()
  });
}

function doPost(e) {
  try {
    var payload = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (payload.action === 'ping' || payload.action === 'emailStatus') return doGet();
    if (payload.action !== 'sendVisitEmail') {
      return jsonOut_({ ok: false, status: 'IGNORED', error: 'Unsupported action' });
    }
    var executingEmail = getExecutingEmail_();
    var trialMode = payload.trialMode === true;
    var toList = trialMode
      ? [executingEmail || PERSONAL_EMAIL_CONFIG.REGIONAL_ARCHIVE_CC]
      : cleanEmails_(payload.to);
    var ccList = trialMode ? [] : cleanEmails_(payload.cc);

    if (!trialMode && PERSONAL_EMAIL_CONFIG.AUTO_CC_REGIONAL && payload.skipRegionalAutoCc !== true) {
      var regLower = PERSONAL_EMAIL_CONFIG.REGIONAL_ARCHIVE_CC.toLowerCase();
      var exists = toList.concat(ccList).some(function(x){ return x.toLowerCase() === regLower; });
      if (!exists && executingEmail.toLowerCase() !== regLower) {
        ccList.push(PERSONAL_EMAIL_CONFIG.REGIONAL_ARCHIVE_CC);
      }
    }
    if (executingEmail) {
      var selfLower = executingEmail.toLowerCase();
      ccList = ccList.filter(function(x){ return x.toLowerCase() !== selfLower; });
    }
    if (!toList.length) return jsonOut_({ ok: false, status: 'VALIDATION_ERROR', error: 'Penerima To kosong' });

    var subject = String(payload.subject || 'Laporan Hasil Kunjungan Store FamilyMart').trim();
    if (trialMode && !/\\[TRIAL\\]/i.test(subject)) subject = '[TRIAL] ' + subject;
    var plainBody = String(payload.plainBody || payload.body || '').trim();
    var htmlBody = String(payload.htmlBody || '').trim();

    var blobs = [], names = [], totalBytes = 0;
    var atts = Array.isArray(payload.attachments) ? payload.attachments : [];
    for (var i = 0; i < atts.length; i++) {
      var a = atts[i];
      if (!a || !a.base64) continue;
      var bytes = Utilities.base64Decode(String(a.base64).replace(/^data:[^;]+;base64,/, '').replace(/\\s+/g, ''));
      totalBytes += bytes.length;
      if (totalBytes > PERSONAL_EMAIL_CONFIG.MAX_TOTAL_ATTACHMENT_BYTES) {
        return jsonOut_({ ok: false, status: 'ATTACHMENT_TOO_LARGE', error: 'Total lampiran melebihi 24 MB.' });
      }
      blobs.push(Utilities.newBlob(bytes, a.mimeType || 'application/octet-stream', a.fileName || ('file_' + i)));
      names.push(a.fileName || ('file_' + i));
    }

    var senderName = String(payload.senderName || PERSONAL_EMAIL_CONFIG.DEFAULT_SENDER_NAME).trim();
    if (/^fmcu regional bestie$/i.test(senderName)) senderName = PERSONAL_EMAIL_CONFIG.DEFAULT_SENDER_NAME;
    var opts = { name: senderName };
    if (executingEmail || payload.replyTo) opts.replyTo = executingEmail || payload.replyTo;
    if (ccList.length) opts.cc = ccList.join(', ');
    if (htmlBody) opts.htmlBody = htmlBody;
    if (blobs.length) opts.attachments = blobs;

    var engine = 'GmailApp';
    try {
      GmailApp.sendEmail(toList.join(', '), subject, plainBody, opts);
    } catch (err) {
      engine = 'MailApp';
      MailApp.sendEmail({
        to: toList.join(', '),
        cc: opts.cc || '',
        subject: subject,
        body: plainBody,
        htmlBody: opts.htmlBody || undefined,
        name: opts.name,
        replyTo: opts.replyTo || undefined,
        attachments: opts.attachments || []
      });
    }

    var quota = null;
    try { quota = MailApp.getRemainingDailyQuota(); } catch (e) {}

    return jsonOut_({
      ok: true,
      status: 'SENT',
      trialMode: trialMode,
      isPersonalSender: true,
      ownerKey: PERSONAL_EMAIL_CONFIG.OWNER_KEY,
      ownerName: PERSONAL_EMAIL_CONFIG.OWNER_NAME,
      deliveryEngine: engine,
      sentFrom: executingEmail || PERSONAL_EMAIL_CONFIG.OWNER_NAME,
      to: toList,
      cc: ccList,
      subject: subject,
      attachmentCount: blobs.length,
      attachmentNames: names,
      totalAttachmentBytes: totalBytes,
      remainingDailyQuota: quota,
      sentAtIso: new Date().toISOString()
    });
  } catch (err) {
    return jsonOut_({ ok: false, status: 'ERROR', error: String(err && err.message ? err.message : err) });
  }
}

function cleanEmails_(input) {
  var arr = Array.isArray(input) ? input : String(input || '').split(/[,;\\n]+/);
  var seen = {}, out = [];
  for (var i = 0; i < arr.length; i++) {
    var s = String(arr[i] || '').trim();
    if (s && /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(s) && !seen[s.toLowerCase()]) {
      seen[s.toLowerCase()] = true;
      out.push(s);
    }
  }
  return out;
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}`;
}
