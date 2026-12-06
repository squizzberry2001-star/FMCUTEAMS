export interface PdfExportProgress {
  current: number;
  total: number;
  stage: string;
}

const IMAGE_PRELOAD_TIMEOUT_MS = 8000;
const PAGE_CAPTURE_TIMEOUT_MS = 20000;
const MAX_INLINE_IMAGE_PX = 1600;

async function waitForFrame() {
  await new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  );
}

function safeFileName(fileName: string) {
  return fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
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

async function blobToSizedJpegDataUrl(blob: Blob): Promise<string> {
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
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(bitmap, 0, 0, targetW, targetH);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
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
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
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
    return await blobToSizedJpegDataUrl(blob);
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
      stage: `Memuat foto (0/${totalUrls})...`,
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
              stage: `Memuat foto (${completed}/${totalUrls})...`,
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

function triggerPdfDownload(pdf: any, safeName: string): void {
  try {
    const blob = pdf.output('blob');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = safeName;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch {
    pdf.save(safeName);
  }
}

export async function exportReportToPdf(
  fileName: string,
  onProgress?: (info: PdfExportProgress) => void
): Promise<void> {
  if (typeof window === 'undefined') return;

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
  const exportScale = isMobile ? 1.8 : 2.2;
  const jpegQuality = 0.88;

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
        stage: `Merender halaman ${index + 1} / ${pages.length}...`,
      });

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

      // Yield 1 event-loop tick so UI progress stays responsive
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    }

    onProgress?.({
      current: pages.length,
      total: pages.length,
      stage: 'Menyimpan file PDF...',
    });

    triggerPdfDownload(pdf, safeFileName(fileName));
  } finally {
    document.body.classList.remove('exporting-pdf');
  }
}
