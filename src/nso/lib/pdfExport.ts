export interface PdfExportProgress {
  current: number;
  total: number;
  stage: string;
}

const IMAGE_PRELOAD_TIMEOUT_MS = 10_000;
const PAGE_CAPTURE_TIMEOUT_MS = 24_000;
const MAX_INLINE_IMAGE_PX = 2400;
const MAX_OVERLAY_PHOTO_PX = 1600;

async function waitForFrame() {
  await new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  );
}

function safeFileName(fileName: string) {
  const cleaned = String(fileName || 'Regional Bestie NSO Report')
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
  const base = cleaned || 'Regional Bestie NSO Report';
  return base.endsWith('.pdf') ? base : `${base}.pdf`;
}

function extractCssUrls(bgValue: string): string[] {
  if (!bgValue || bgValue === 'none') return [];
  const urls: string[] = [];
  const regex = /url\(["']?([^"')]+)["']?\)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(bgValue)) !== null) {
    const raw = match[1]?.trim();
    if (raw) urls.push(raw);
  }
  return urls;
}

function blobToRawDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => resolve('');
    reader.readAsDataURL(blob);
  });
}

/**
 * Preserve original full-resolution JPEG/PNG bytes with ZERO canvas re-compression loss.
 * Only transcode WebP/AVIF/GIF via high-quality canvas fallback for jsPDF/html2canvas compatibility.
 */
async function blobToCrispDataUrl(blob: Blob): Promise<string> {
  const mime = (blob.type || '').toLowerCase();
  if (mime === 'image/jpeg' || mime === 'image/jpg' || mime === 'image/png') {
    const raw = await blobToRawDataUrl(blob);
    if (raw.startsWith('data:image/')) return raw;
  }

  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(blob);
    try {
      const srcW = bitmap.width || 1;
      const srcH = bitmap.height || 1;
      const scale = Math.min(1, MAX_INLINE_IMAGE_PX / Math.max(srcW, srcH));
      const targetW = Math.max(1, Math.round(srcW * scale));
      const targetH = Math.max(1, Math.round(srcH * scale));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return '';
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(bitmap, 0, 0, targetW, targetH);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
      canvas.width = 0;
      canvas.height = 0;
      return dataUrl;
    } finally {
      bitmap.close();
    }
  }

  return await new Promise<string>((resolve) => {
    const objUrl = URL.createObjectURL(blob);
    const img = new Image();
    const cleanup = () => URL.revokeObjectURL(objUrl);
    img.onload = () => {
      try {
        const srcW = img.naturalWidth || img.width || 1;
        const srcH = img.naturalHeight || img.height || 1;
        const scale = Math.min(1, MAX_INLINE_IMAGE_PX / Math.max(srcW, srcH));
        const targetW = Math.max(1, Math.round(srcW * scale));
        const targetH = Math.max(1, Math.round(srcH * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          cleanup();
          resolve('');
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
        canvas.width = 0;
        canvas.height = 0;
        cleanup();
        resolve(dataUrl);
      } catch {
        cleanup();
        resolve('');
      }
    };
    img.onerror = () => {
      cleanup();
      resolve('');
    };
    img.src = objUrl;
  });
}

async function fetchImageAsDataUrl(url: string): Promise<string> {
  if (!url || url.startsWith('data:')) return url;

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller
    ? window.setTimeout(() => controller.abort(), IMAGE_PRELOAD_TIMEOUT_MS)
    : null;

  try {
    const res = await fetch(url, {
      mode: 'cors',
      credentials: 'omit',
      signal: controller ? controller.signal : undefined,
    });
    if (!res.ok) return '';
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (contentType && !contentType.startsWith('image/') && !contentType.includes('octet-stream')) {
      return '';
    }
    const blob = await res.blob();
    if (!blob || blob.size === 0) return '';
    if (blob.type && !blob.type.startsWith('image/') && blob.type !== 'application/octet-stream') {
      return '';
    }
    return await blobToCrispDataUrl(blob);
  } catch {
    return '';
  } finally {
    if (timer !== null) window.clearTimeout(timer);
  }
}

async function preloadImagesAsDataUrls(
  pages: HTMLElement[],
  onProgress?: (info: PdfExportProgress) => void
): Promise<Map<string, string>> {
  const uniqueUrls = new Set<string>();

  for (const page of pages) {
    page.querySelectorAll<HTMLImageElement>('img').forEach((img) => {
      const src = img.getAttribute('src') || img.currentSrc || img.src || '';
      if (src && !src.startsWith('data:') && !src.startsWith('blob:')) {
        uniqueUrls.add(src);
      }
    });

    page.querySelectorAll<HTMLElement>('*').forEach((el) => {
      const inlineBg = el.style?.backgroundImage;
      if (inlineBg && inlineBg !== 'none') {
        extractCssUrls(inlineBg).forEach((u) => {
          if (u && !u.startsWith('data:') && !u.startsWith('blob:')) {
            uniqueUrls.add(u);
          }
        });
      }
    });
  }

  const cache = new Map<string, string>();
  const urlList = Array.from(uniqueUrls);
  const totalUrls = urlList.length;

  if (totalUrls > 0) {
    onProgress?.({
      current: 0,
      total: pages.length,
      stage: `Memuat foto HD (0/${totalUrls})...`,
    });

    let cursor = 0;
    let completed = 0;
    const workerCount = Math.min(4, totalUrls);

    await Promise.all(
      Array.from({ length: workerCount }, async () => {
        while (cursor < totalUrls) {
          const idx = cursor++;
          const url = urlList[idx];
          const dataUrl = await fetchImageAsDataUrl(url);
          cache.set(url, dataUrl);
          completed++;
          if (completed % 2 === 0 || completed === totalUrls) {
            onProgress?.({
              current: 0,
              total: pages.length,
              stage: `Memuat foto HD (${completed}/${totalUrls})...`,
            });
          }
        }
      })
    );
  }

  if ('fonts' in document) {
    await Promise.race([
      document.fonts.ready.catch(() => undefined),
      new Promise<void>((resolve) => setTimeout(resolve, 2500)),
    ]);
  }

  return cache;
}

function inlineCachedImagesInClone(
  targetSlide: HTMLElement,
  imageCache: Map<string, string>
): void {
  targetSlide.querySelectorAll<HTMLImageElement>('img').forEach((img) => {
    const rawSrc = img.getAttribute('src') || img.src || '';
    if (!rawSrc || rawSrc.startsWith('data:')) return;
    if (imageCache.has(rawSrc)) {
      const cached = imageCache.get(rawSrc) || '';
      if (cached) {
        img.setAttribute('src', cached);
      } else {
        img.removeAttribute('src');
        img.style.display = 'none';
      }
    }
  });

  targetSlide.querySelectorAll<HTMLElement>('*').forEach((el) => {
    const bg = el.style?.backgroundImage;
    if (!bg || bg === 'none') return;
    const urls = extractCssUrls(bg);
    if (!urls.length) return;

    let nextBg = bg;
    let replacedAllWithEmpty = true;
    for (const url of urls) {
      if (url.startsWith('data:')) {
        replacedAllWithEmpty = false;
        continue;
      }
      if (imageCache.has(url)) {
        const cached = imageCache.get(url) || '';
        if (cached) {
          replacedAllWithEmpty = false;
          nextBg = nextBg.split(url).join(cached);
        } else {
          nextBg = 'none';
        }
      } else {
        replacedAllWithEmpty = false;
      }
    }

    el.style.backgroundImage = replacedAllWithEmpty ? 'none' : nextBg;
  });
}

interface PhotoOverlaySlot {
  dataUrl: string;
  xPt: number;
  yPt: number;
  wPt: number;
  hPt: number;
  alignY: 'top' | 'center';
  radiusPt: number;
}

function collectPagePhotoSlots(
  page: HTMLElement,
  pageWidth: number,
  pageHeight: number,
  imageCache: Map<string, string>
): PhotoOverlaySlot[] {
  const pageRect = page.getBoundingClientRect();
  if (!pageRect.width || !pageRect.height) return [];

  const scaleX = pageWidth / pageRect.width;
  const scaleY = pageHeight / pageRect.height;
  const slots: PhotoOverlaySlot[] = [];

  const nodes = page.querySelectorAll<HTMLElement>(
    '.cover-photo, .crew-card-photo-cover, .photo-filled'
  );

  nodes.forEach((el) => {
    const inlineBg = el.style?.backgroundImage;
    if (!inlineBg || inlineBg === 'none') return;
    const urls = extractCssUrls(inlineBg);
    const firstUrl = urls[0];
    if (!firstUrl) return;
    const dataUrl = firstUrl.startsWith('data:image/')
      ? firstUrl
      : imageCache.get(firstUrl) || '';
    if (!dataUrl || !dataUrl.startsWith('data:image/')) return;

    const rect = el.getBoundingClientRect();
    if (rect.width < 8 || rect.height < 8) return;

    const cs = window.getComputedStyle(el);
    const bTop = parseFloat(cs.borderTopWidth) || 0;
    const bRight = parseFloat(cs.borderRightWidth) || 0;
    const bBottom = parseFloat(cs.borderBottomWidth) || 0;
    const bLeft = parseFloat(cs.borderLeftWidth) || 0;
    const radiusPx = parseFloat(cs.borderTopLeftRadius) || 0;

    const xPt = (rect.left - pageRect.left) * scaleX + bLeft;
    const yPt = (rect.top - pageRect.top) * scaleY + bTop;
    const wPt = rect.width * scaleX - bLeft - bRight;
    const hPt = rect.height * scaleY - bTop - bBottom;

    if (wPt <= 4 || hPt <= 4) return;
    if (xPt < -2 || yPt < -2 || xPt + wPt > pageWidth + 2 || yPt + hPt > pageHeight + 2) return;

    const isCrew = el.classList.contains('crew-card-photo-cover');
    slots.push({
      dataUrl,
      xPt,
      yPt,
      wPt,
      hPt,
      alignY: isCrew ? 'top' : 'center',
      radiusPt: Math.max(0, radiusPx - Math.max(bLeft, bTop)),
    });
  });

  return slots;
}

/**
 * Render an exact aspect-cover HD JPEG crop for a PDF photo box using high-quality resampling.
 * Stamping this directly into jsPDF keeps photos crystal sharp even at 400%+ zoom!
 */
async function renderCrispCoverCrop(slot: PhotoOverlaySlot, isMobile: boolean): Promise<string> {
  return await new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const srcW = img.naturalWidth || img.width;
        const srcH = img.naturalHeight || img.height;
        if (!srcW || !srcH) {
          resolve('');
          return;
        }

        const density = isMobile ? 3.5 : 4.2;
        const maxEdge = isMobile ? 1280 : MAX_OVERLAY_PHOTO_PX;
        let outW = Math.max(1, Math.round(slot.wPt * density));
        let outH = Math.max(1, Math.round(slot.hPt * density));

        // Never upscale beyond source resolution + respect maxEdge cap
        const boxAspect = slot.wPt / slot.hPt;
        const srcAspect = srcW / srcH;
        const usableSrcW = srcAspect > boxAspect ? srcH * boxAspect : srcW;
        const usableSrcH = srcAspect > boxAspect ? srcH : srcW / boxAspect;

        const capRatio = Math.min(
          1,
          maxEdge / Math.max(outW, outH),
          usableSrcW / outW,
          usableSrcH / outH
        );
        outW = Math.max(64, Math.round(outW * capRatio));
        outH = Math.max(64, Math.round(outH * capRatio));

        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve('');
          return;
        }

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, outW, outH);

        // Preserve rounded corners cleanly if the card has border-radius
        const r = Math.min(
          (slot.radiusPt / slot.wPt) * outW,
          outW / 2,
          outH / 2
        );
        if (r > 0.5) {
          ctx.beginPath();
          ctx.moveTo(r, 0);
          ctx.lineTo(outW - r, 0);
          ctx.quadraticCurveTo(outW, 0, outW, r);
          ctx.lineTo(outW, outH - r);
          ctx.quadraticCurveTo(outW, outH, outW - r, outH);
          ctx.lineTo(r, outH);
          ctx.quadraticCurveTo(0, outH, 0, outH - r);
          ctx.lineTo(0, r);
          ctx.quadraticCurveTo(0, 0, r, 0);
          ctx.closePath();
          ctx.clip();
        }

        // Exact CSS `background-size: cover` math
        let sx = 0;
        let sy = 0;
        let sw = srcW;
        let sh = srcH;
        if (srcAspect > boxAspect) {
          sw = srcH * boxAspect;
          sx = (srcW - sw) / 2;
        } else {
          sh = srcW / boxAspect;
          sy = slot.alignY === 'top' ? (srcH - sh) * 0.12 : (srcH - sh) / 2;
        }

        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);
        const crisp = canvas.toDataURL('image/jpeg', 0.93);
        canvas.width = 0;
        canvas.height = 0;
        resolve(crisp);
      } catch {
        resolve('');
      }
    };
    img.onerror = () => resolve('');
    img.src = slot.dataUrl;
  });
}

export function triggerPdfBlobDownload(blob: Blob, fileName: string) {
  const safeName = safeFileName(fileName);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = safeName;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function exportReportToPdfBlob(
  fileName: string,
  onProgress?: (info: PdfExportProgress) => void
): Promise<{ blob: Blob; fileName: string }> {
  if (typeof window === 'undefined') {
    throw new Error('Export PDF hanya tersedia di browser.');
  }

  onProgress?.({ current: 0, total: 1, stage: 'Menyiapkan modul PDF...' });

  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import('html2canvas'),
    import('jspdf'),
  ]);

  const pages = Array.from(document.querySelectorAll<HTMLElement>('#report-preview .pdf-page'));
  if (!pages.length) throw new Error('Halaman preview PDF tidak ditemukan.');

  const pageWidth = 960;
  const pageHeight = 540;
  const isMobile =
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '') || window.innerWidth <= 920;
  // Crisp high-DPI page capture (2.4x mobile = 2304x1296 = 2.98 MP safe for iOS; 3.0x desktop = 2880x1620)
  const exportScale = isMobile ? 2.4 : 3.0;
  const jpegQuality = 0.94;

  document.body.classList.add('exporting-pdf');
  await waitForFrame();

  try {
    const imageCache = await preloadImagesAsDataUrls(pages, onProgress);

    await waitForFrame();

    const pdf = new jsPDF({
      orientation: 'landscape',
      unit: 'pt',
      format: [pageWidth, pageHeight],
      compress: true,
      hotfixes: ['px_scaling'],
    });

    for (let index = 0; index < pages.length; index += 1) {
      const page = pages[index];
      onProgress?.({
        current: index + 1,
        total: pages.length,
        stage: `Merender halaman HD ${index + 1} / ${pages.length}...`,
      });

      // Measure exact photo box coordinates BEFORE capture while .exporting-pdf is unscaled 960x540
      const photoSlots = collectPagePhotoSlots(page, pageWidth, pageHeight, imageCache);

      page.setAttribute('data-pdf-capture-target', '1');
      let canvas: HTMLCanvasElement;
      try {
        canvas = await Promise.race([
          html2canvas(page, {
            scale: exportScale,
            useCORS: true,
            allowTaint: false,
            backgroundColor: '#ffffff',
            logging: false,
            imageTimeout: 4000,
            removeContainer: true,
            width: pageWidth,
            height: pageHeight,
            windowWidth: pageWidth,
            windowHeight: pageHeight,
            scrollX: 0,
            scrollY: 0,
            ignoreElements: (el) => {
              if (!el || !(el instanceof Element)) return false;
              if (
                el.classList.contains('no-print') ||
                el.classList.contains('pdf-loading') ||
                el.classList.contains('pdf-measure-stage') ||
                el.classList.contains('coffee-popup')
              ) {
                return true;
              }
              if (
                el.classList.contains('pdf-page-frame') &&
                !el.querySelector('[data-pdf-capture-target="1"]')
              ) {
                return true;
              }
              return false;
            },
            onclone: (clonedDoc) => {
              clonedDoc.body.classList.add('exporting-pdf', 'pdf-hd-export');

              const overrideStyle = clonedDoc.createElement('style');
              overrideStyle.textContent = `
                html.fmcu-nso-active,
                html.fmcu-nso-active body,
                html.fmcu-nso-active #root,
                .nso-module-host {
                  height: auto !important;
                  max-height: none !important;
                  overflow: visible !important;
                }
                #report-preview {
                  padding: 0 !important;
                  margin: 0 !important;
                  gap: 0 !important;
                  display: block !important;
                }
              `;
              clonedDoc.head.appendChild(overrideStyle);

              clonedDoc.querySelectorAll('.pdf-page-frame').forEach((frame) => {
                const frameEl = frame as HTMLElement;
                if (!frameEl.querySelector('[data-pdf-capture-target="1"]')) {
                  frameEl.remove();
                } else {
                  frameEl.style.width = `${pageWidth}px`;
                  frameEl.style.height = `${pageHeight}px`;
                  frameEl.style.margin = '0';
                }
              });

              const clonedTarget = clonedDoc.querySelector<HTMLElement>(
                '[data-pdf-capture-target="1"]'
              );
              if (clonedTarget) {
                clonedTarget.style.transform = 'none';
                clonedTarget.style.boxShadow = 'none';
                clonedTarget.style.margin = '0';
                inlineCachedImagesInClone(clonedTarget, imageCache);
              }
            },
          }),
          new Promise<never>((_, reject) =>
            window.setTimeout(
              () => reject(new Error(`Timeout saat merender halaman ${index + 1}.`)),
              PAGE_CAPTURE_TIMEOUT_MS
            )
          ),
        ]);
      } finally {
        page.removeAttribute('data-pdf-capture-target');
      }

      const image = canvas.toDataURL('image/jpeg', jpegQuality);
      if (index > 0) pdf.addPage([pageWidth, pageHeight], 'landscape');
      pdf.addImage(image, 'JPEG', 0, 0, pageWidth, pageHeight, undefined, 'FAST');

      canvas.width = 0;
      canvas.height = 0;

      // Overlay each individual photo directly into jsPDF at native HD resolution so zoomed-in photos stay razor-sharp!
      for (const slot of photoSlots) {
        try {
          const crispPhoto = await renderCrispCoverCrop(slot, isMobile);
          if (crispPhoto) {
            pdf.addImage(
              crispPhoto,
              'JPEG',
              slot.xPt,
              slot.yPt,
              slot.wPt,
              slot.hPt,
              undefined,
              'FAST'
            );
          }
        } catch {
          // Non-fatal: html2canvas base slide already contains the photo
        }
      }

      // Yield 1 event-loop tick so UI progress stays responsive
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    }

    onProgress?.({
      current: pages.length,
      total: pages.length,
      stage: 'Menyelesaikan dokumen PDF...',
    });

    const resolvedName = safeFileName(fileName);
    const blob = pdf.output('blob');
    return { blob, fileName: resolvedName };
  } finally {
    document.body.classList.remove('exporting-pdf');
  }
}

export async function exportReportToPdf(
  fileName: string,
  onProgress?: (info: PdfExportProgress) => void
): Promise<void> {
  if (typeof window === 'undefined') return;
  const { blob, fileName: resolvedName } = await exportReportToPdfBlob(fileName, onProgress);
  triggerPdfBlobDownload(blob, resolvedName);
}
