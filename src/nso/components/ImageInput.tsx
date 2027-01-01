'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Camera,
  Check,
  Crop,
  Image as ImageIcon,
  Layers,
  Loader2,
  RotateCcw,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { uploadMedia, pingUploadServer } from '@nso/lib/remoteStore';
import { showToast } from '../../components/common/ToastHost';
import { triggerHaptic } from '../../utils/haptics';

interface ImageInputProps {
  label: string;
  storeId: string;
  multiple?: boolean;
  aspect?: 'portrait' | 'square' | 'original';
  onUploaded: (urls: string[]) => void;
  existingImageUrl?: string;
  editOnly?: boolean;
  highRes?: boolean;
  minimal?: boolean;
}

interface CropState {
  file: File;
  url: string;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

async function autoFitFileToJpeg(
  file: File,
  aspect: 'portrait' | 'square' | 'original',
  highRes: boolean
): Promise<File> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gambar gagal dimuat (gunakan format JPG/PNG/WebP).'));
      el.src = objectUrl;
    });

    if (!img.naturalWidth || !img.naturalHeight) {
      throw new Error('Dimensi gambar tidak valid.');
    }

    let width: number;
    let height: number;
    if (aspect === 'original') {
      const maxEdge = highRes ? 2400 : 1800;
      const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
      width = Math.max(1, Math.round(img.naturalWidth * scale));
      height = Math.max(1, Math.round(img.naturalHeight * scale));
    } else {
      const baseWidth = 1080;
      const baseHeight = aspect === 'square' ? 1080 : 1440;
      width = highRes ? Math.round(baseWidth * 1.33) : baseWidth;
      height = highRes ? Math.round(baseHeight * 1.33) : baseHeight;
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas API tidak tersedia.');

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);

    const coverScale = Math.max(width / img.naturalWidth, height / img.naturalHeight);
    const drawW = img.naturalWidth * coverScale;
    const drawH = img.naturalHeight * coverScale;
    ctx.drawImage(img, (width - drawW) / 2, (height - drawH) / 2, drawW, drawH);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', highRes ? 0.94 : 0.92)
    );
    canvas.width = 0;
    canvas.height = 0;
    if (!blob) throw new Error('Memori perangkat penuh saat memproses foto.');
    return new File([blob], file.name.replace(/\.[^.]+$/, '.jpg'), { type: 'image/jpeg' });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function ImageInput({
  label,
  storeId,
  multiple,
  aspect = 'portrait',
  onUploaded,
  existingImageUrl,
  editOnly = false,
  highRes = false,
  minimal = false,
}: ImageInputProps) {
  const [queue, setQueue] = useState<File[]>([]);
  const [batchTotal, setBatchTotal] = useState(0);
  const [crop, setCrop] = useState<CropState | null>(null);
  const [zoom, setZoom] = useState(1.08);
  const [rotation, setRotation] = useState(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0, ox: 0, oy: 0 });
  const [uploading, setUploading] = useState(false);
  const [uploadStatusText, setUploadStatusText] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [preparingEdit, setPreparingEdit] = useState(false);
  const cameraRef = useRef<HTMLInputElement | null>(null);
  const galleryRef = useRef<HTMLInputElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const [naturalRatio, setNaturalRatio] = useState<number | null>(null);

  function resetCropViewport() {
    setZoom(aspect === 'original' ? 1 : 1.08);
    setRotation(0);
    setOffset({ x: 0, y: 0 });
    setNaturalRatio(null);
    setUploadError('');
  }

  function openCrop(files: File[]) {
    const images = files.filter(
      (file) =>
        file.type.startsWith('image/') ||
        !file.type ||
        Boolean(file.name.match(/\.(jpg|jpeg|png|heic|heif|webp)$/i))
    );
    if (!images.length) {
      showToast(`Format file tidak dikenali. Pilih foto JPG/PNG/WebP.`, 'warning', 3200);
      return;
    }
    const [first, ...rest] = images;
    setBatchTotal(images.length);
    setQueue(rest);
    setCrop({ file: first, url: URL.createObjectURL(first) });
    resetCropViewport();
  }

  function handleFiles(files: FileList | null) {
    if (!files?.length) return;
    openCrop(Array.from(files));
  }

  async function editExistingPhoto() {
    if (!existingImageUrl || uploading || preparingEdit) return;
    setPreparingEdit(true);
    try {
      const proxyUrl = '/api/proxy?url=' + encodeURIComponent(existingImageUrl);
      const response = await fetch(proxyUrl);
      if (!response.ok) throw new Error('Foto tidak bisa dibuka untuk diedit.');
      const blob = await response.blob();
      if (!blob.type.startsWith('image/')) throw new Error('File bukan gambar.');
      const extension = blob.type.includes('png') ? 'png' : 'jpg';
      const file = new File([blob], `edit-photo-${Date.now()}.${extension}`, {
        type: blob.type || 'image/jpeg',
      });
      setBatchTotal(1);
      setQueue([]);
      setCrop({ file, url: URL.createObjectURL(file) });
      resetCropViewport();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Foto gagal dibuka untuk crop.', 'error', 3600);
    } finally {
      setPreparingEdit(false);
    }
  }

  function closeCrop() {
    if (crop) URL.revokeObjectURL(crop.url);
    setCrop(null);
    setQueue([]);
    setBatchTotal(0);
    setUploading(false);
    setUploadStatusText('');
    setUploadError('');
    setPreparingEdit(false);
  }

  useEffect(
    () => () => {
      if (crop) URL.revokeObjectURL(crop.url);
    },
    [crop]
  );

  useEffect(() => {
    if (!crop) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !uploading) closeCrop();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [crop, uploading]);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || !crop) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const step = 0.12;
      const delta = e.deltaY < 0 ? step : -step;
      setZoom((prev) => clamp(Number((prev + delta).toFixed(2)), 1, 3.5));
    };

    frame.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      frame.removeEventListener('wheel', handleWheel);
    };
  }, [crop]);

  function nextInQueue() {
    if (crop) URL.revokeObjectURL(crop.url);
    const [next, ...rest] = queue;
    if (!next) {
      setCrop(null);
      setQueue([]);
      setBatchTotal(0);
      setUploading(false);
      setUploadStatusText('');
      setUploadError('');
      return;
    }
    setQueue(rest);
    setCrop({ file: next, url: URL.createObjectURL(next) });
    resetCropViewport();
    setUploading(false);
    setUploadStatusText('');
  }

  function startDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (!crop || uploading) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
    setDragStart({ x: event.clientX, y: event.clientY, ox: offset.x, oy: offset.y });
  }

  function moveDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    const maxOffset = Math.round(220 * Math.max(1, zoom * 0.9));
    setOffset({
      x: clamp(dragStart.ox + event.clientX - dragStart.x, -maxOffset, maxOffset),
      y: clamp(dragStart.oy + event.clientY - dragStart.y, -maxOffset, maxOffset),
    });
  }

  function stopDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (dragging) event.currentTarget.releasePointerCapture(event.pointerId);
    setDragging(false);
  }

  async function cropToBlob() {
    if (!crop) throw new Error('Foto belum dipilih.');
    const currentCrop = crop;
    const image = imageRef.current;
    const frame = frameRef.current;
    if (!image || !frame) throw new Error('Komponen gambar belum siap.');
    if (image.naturalWidth === 0) {
      throw new Error('Gambar gagal dimuat browser. Gunakan format JPG/PNG/WebP.');
    }

    const rotatedQuarter = Math.abs(rotation) % 180 === 90;
    const effW = rotatedQuarter ? image.naturalHeight : image.naturalWidth;
    const effH = rotatedQuarter ? image.naturalWidth : image.naturalHeight;

    let width: number;
    let height: number;
    if (aspect === 'original') {
      const maxEdge = highRes ? 2400 : 1800;
      const scale = Math.min(1, maxEdge / Math.max(effW, effH));
      width = Math.max(1, Math.round(effW * scale));
      height = Math.max(1, Math.round(effH * scale));
    } else {
      const baseWidth = 1080;
      const baseHeight = aspect === 'square' ? 1080 : 1440;
      width = highRes ? Math.round(baseWidth * 1.33) : baseWidth;
      height = highRes ? Math.round(baseHeight * 1.33) : baseHeight;
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Gagal memproses gambar (Canvas API tidak didukung).');

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);

    const baseScale = Math.max(width / effW, height / effH);
    const imgDrawW = image.naturalWidth * baseScale * zoom;
    const imgDrawH = image.naturalHeight * baseScale * zoom;
    const rect = frame.getBoundingClientRect();
    const shiftX = rect.width ? offset.x * (width / rect.width) : 0;
    const shiftY = rect.height ? offset.y * (height / rect.height) : 0;

    ctx.save();
    ctx.translate(width / 2 + shiftX, height / 2 + shiftY);
    if (rotation !== 0) {
      ctx.rotate((rotation * Math.PI) / 180);
    }
    ctx.drawImage(image, -imgDrawW / 2, -imgDrawH / 2, imgDrawW, imgDrawH);
    ctx.restore();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', highRes ? 0.94 : 0.92)
    );
    canvas.width = 0;
    canvas.height = 0;
    if (!blob) {
      throw new Error('Memori perangkat penuh saat memproses foto. Coba pilih foto lebih kecil.');
    }
    return new File([blob], currentCrop.file.name.replace(/\.[^.]+$/, '.jpg'), {
      type: 'image/jpeg',
    });
  }

  async function saveCrop() {
    if (!crop || uploading) return;
    setUploading(true);
    setUploadError('');
    setUploadStatusText('Mengupload foto HD...');
    try {
      const croppedFile = await cropToBlob();
      const url = await uploadMedia(croppedFile, storeId, {
        maxRetries: 3,
        onRetry: (attempt, max) => setUploadStatusText(`Sinyal lemah, mencoba ulang (${attempt}/${max})...`),
      });
      if (!url || url.length < 10) throw new Error('Data gambar kosong dari server.');
      onUploaded([url]);
      triggerHaptic('success');
      nextInQueue();
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Upload foto gagal.';
      setUploadError(msg);
      showToast(msg, 'error', 4000);
      setUploading(false);
      setUploadStatusText('');
    }
  }

  async function uploadAllRemaining() {
    if (!crop || uploading) return;
    const allFiles = [crop.file, ...queue];
    const total = allFiles.length;
    setUploading(true);
    setUploadError('');
    let uploadedCount = 0;

    try {
      for (let idx = 0; idx < allFiles.length; idx++) {
        const file = allFiles[idx];
        setUploadStatusText(`Upload cepat ${idx + 1}/${total}...`);
        const processed =
          idx === 0
            ? await cropToBlob()
            : await autoFitFileToJpeg(file, aspect, highRes);

        const url = await uploadMedia(processed, storeId, {
          maxRetries: 3,
          onRetry: (attempt, max) =>
            setUploadStatusText(`Foto ${idx + 1}/${total}: mencoba ulang (${attempt}/${max})...`),
        });
        if (!url || url.length < 10) throw new Error(`URL kosong untuk foto ke-${idx + 1}.`);
        onUploaded([url]);
        uploadedCount++;

        // Advance visible queue safely so already-uploaded photos are never duplicated on retry
        if (idx < allFiles.length - 1) {
          const remaining = allFiles.slice(idx + 1);
          setQueue(remaining.slice(1));
          setCrop((prev) => {
            if (prev) URL.revokeObjectURL(prev.url);
            return { file: remaining[0], url: URL.createObjectURL(remaining[0]) };
          });
          setZoom(aspect === 'original' ? 1 : 1.08);
          setRotation(0);
          setOffset({ x: 0, y: 0 });
        }
      }

      triggerHaptic('success');
      showToast(`${uploadedCount} foto HD berhasil diupload`, 'success', 2600);
      closeCrop();
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Sebagian foto gagal diupload.';
      setUploadError(
        uploadedCount > 0
          ? `${uploadedCount} foto tersimpan. Gagal pada foto berikutnya: ${msg}`
          : msg
      );
      showToast(msg, 'error', 4200);
      setUploading(false);
      setUploadStatusText('');
    }
  }

  const busy = uploading || preparingEdit;
  const remainingCount = crop ? 1 + queue.length : 0;
  const currentIndex = batchTotal > 0 ? Math.max(1, batchTotal - remainingCount + 1) : 1;
  const effectiveRatio =
    naturalRatio && Math.abs(rotation) % 180 === 90 ? 1 / naturalRatio : naturalRatio;

  return (
    <div
      className={`image-input-modern nso-v3-img-icons ${editOnly ? 'image-input-edit-only' : ''} ${minimal ? 'nso-v3-img-minimal' : ''}`}
    >
      {editOnly ? (
        existingImageUrl ? (
          <button
            className="nso-v3-photo-icon-btn"
            type="button"
            title="Edit Crop Foto"
            aria-label="Edit Crop Foto"
            onClick={editExistingPhoto}
            disabled={busy}
          >
            {preparingEdit ? <Loader2 size={17} className="ct-spin" /> : <Crop size={17} />}
          </button>
        ) : null
      ) : (
        <>
          <div className="nso-v3-photo-icon-row">
            <button
              className="nso-v3-photo-icon-btn camera"
              type="button"
              title={`Ambil foto lewat kamera (${label})`}
              aria-label={`Ambil foto lewat kamera (${label})`}
              onClick={() => {
                triggerHaptic('light');
                pingUploadServer();
                cameraRef.current?.click();
              }}
              disabled={busy}
            >
              <Camera size={18} strokeWidth={2.1} />
            </button>
            <button
              className="nso-v3-photo-icon-btn gallery"
              type="button"
              title={`Pilih foto dari galeri (${label})`}
              aria-label={`Pilih foto dari galeri (${label})`}
              onClick={() => {
                triggerHaptic('light');
                pingUploadServer();
                galleryRef.current?.click();
              }}
              disabled={busy}
            >
              <ImageIcon size={18} strokeWidth={2.1} />
            </button>
            {existingImageUrl ? (
              <button
                className="nso-v3-photo-icon-btn"
                type="button"
                title="Edit Crop Foto"
                aria-label="Edit Crop Foto"
                onClick={editExistingPhoto}
                disabled={busy}
              >
                {preparingEdit ? <Loader2 size={17} className="ct-spin" /> : <Crop size={17} />}
              </button>
            ) : null}
          </div>
          <input
            ref={cameraRef}
            hidden
            type="file"
            accept="image/jpeg, image/png, image/webp"
            capture="environment"
            onChange={(event) => {
              handleFiles(event.target.files);
              event.target.value = '';
            }}
          />
          <input
            ref={galleryRef}
            hidden
            type="file"
            accept="image/jpeg, image/png, image/webp"
            multiple={multiple}
            onChange={(event) => {
              handleFiles(event.target.files);
              event.target.value = '';
            }}
          />
        </>
      )}

      {busy && !crop ? (
        <span className="mini-upload-loading">
          <Loader2 size={13} className="ct-spin" /> {uploading ? 'Mengupload...' : 'Menyiapkan foto...'}
        </span>
      ) : null}

      {crop && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="crop-modal-backdrop nso-v3-crop-backdrop"
              role="dialog"
              aria-modal="true"
              aria-label={`Crop Foto — ${label}`}
              onClick={() => {
                if (!uploading) closeCrop();
              }}
            >
              <div className="nso-v3-crop-card" onClick={(e) => e.stopPropagation()}>
                <div className="nso-v3-crop-stripe" aria-hidden="true" />
                <div className="nso-v3-crop-handle" aria-hidden="true">
                  <span />
                </div>

                <div className="nso-v3-crop-body">
                  <div className="nso-v3-crop-head">
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="nso-v3-crop-eyebrow-row">
                        <span className="nso-v3-crop-eyebrow">Sesuaikan Foto</span>
                        {batchTotal > 1 ? (
                          <span className="nso-v3-crop-batch-pill">
                            <Layers size={10} />
                            <span>
                              {currentIndex} / {batchTotal}
                            </span>
                          </span>
                        ) : null}
                      </div>
                      <h2 className="nso-v3-crop-title">{label}</h2>
                    </div>
                    <button
                      className="nso-v3-icon-btn square"
                      type="button"
                      disabled={uploading}
                      title="Tutup"
                      aria-label="Tutup crop foto"
                      onClick={closeCrop}
                    >
                      <X size={16} />
                    </button>
                  </div>

                  <div className="nso-v3-crop-stage">
                    <div
                      ref={frameRef}
                      className={`crop-frame nso-v3-crop-frame ${aspect}`}
                      style={
                        aspect === 'original' && effectiveRatio
                          ? { aspectRatio: String(effectiveRatio) }
                          : undefined
                      }
                      onPointerDown={startDrag}
                      onPointerMove={moveDrag}
                      onPointerUp={stopDrag}
                      onPointerCancel={stopDrag}
                      onDoubleClick={(e) => {
                        e.preventDefault();
                        setZoom((prev) => (prev > 1.8 ? 1.08 : Number((prev + 0.6).toFixed(2))));
                      }}
                    >
                      <img
                        ref={imageRef}
                        src={crop.url}
                        alt="Crop preview"
                        draggable={false}
                        onLoad={(event) => {
                          const img = event.currentTarget;
                          if (img.naturalWidth && img.naturalHeight) {
                            setNaturalRatio(img.naturalWidth / img.naturalHeight);
                          }
                        }}
                        style={{
                          transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom}) rotate(${rotation}deg)`,
                        }}
                      />
                      <div className="crop-guide">
                        {aspect === 'portrait' ? (
                          <svg
                            className="crop-silhouette"
                            viewBox="0 0 100 133"
                            preserveAspectRatio="none"
                            style={{
                              position: 'absolute',
                              inset: 0,
                              width: '100%',
                              height: '100%',
                              pointerEvents: 'none',
                              stroke: 'rgba(255,255,255,0.6)',
                              strokeWidth: '1.5',
                              fill: 'none',
                              strokeDasharray: '4 4',
                            }}
                          >
                            <ellipse cx="50" cy="40" rx="20" ry="26" />
                            <path d="M 20 133 C 20 90, 80 90, 80 133" />
                          </svg>
                        ) : (
                          <div
                            className="crop-grid"
                            style={{
                              position: 'absolute',
                              inset: 0,
                              width: '100%',
                              height: '100%',
                              pointerEvents: 'none',
                              border: 'none',
                              backgroundImage:
                                'linear-gradient(to right, transparent 33.33%, rgba(255,255,255,0.32) 33.33%, rgba(255,255,255,0.32) 33.53%, transparent 33.53%, transparent 66.66%, rgba(255,255,255,0.32) 66.66%, rgba(255,255,255,0.32) 66.86%, transparent 66.86%), linear-gradient(to bottom, transparent 33.33%, rgba(255,255,255,0.32) 33.33%, rgba(255,255,255,0.32) 33.53%, transparent 33.53%, transparent 66.66%, rgba(255,255,255,0.32) 66.66%, rgba(255,255,255,0.32) 66.86%, transparent 66.86%)',
                            }}
                          />
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Compact Minimalist Control Bar: Zoom + Rotate 90° + Reset */}
                  <div className="nso-v3-crop-toolbar">
                    <button
                      type="button"
                      className="nso-v3-crop-tool-btn"
                      disabled={uploading}
                      title="Perkecil"
                      aria-label="Perkecil zoom"
                      onClick={() => setZoom((z) => clamp(Number((z - 0.2).toFixed(2)), 1, 3.5))}
                    >
                      <ZoomOut size={15} />
                    </button>
                    <input
                      className="nso-v3-crop-slider"
                      type="range"
                      min="1"
                      max="3.5"
                      step="0.02"
                      value={zoom}
                      disabled={uploading}
                      aria-label="Zoom foto"
                      onChange={(event) => setZoom(Number(event.target.value))}
                    />
                    <button
                      type="button"
                      className="nso-v3-crop-tool-btn"
                      disabled={uploading}
                      title="Perbesar"
                      aria-label="Perbesar zoom"
                      onClick={() => setZoom((z) => clamp(Number((z + 0.2).toFixed(2)), 1, 3.5))}
                    >
                      <ZoomIn size={15} />
                    </button>
                    <button
                      type="button"
                      className="nso-v3-crop-tool-btn"
                      disabled={uploading}
                      title="Putar 90°"
                      aria-label="Putar foto 90 derajat"
                      onClick={() => {
                        triggerHaptic('light');
                        setRotation((r) => (r + 90) % 360);
                        setOffset({ x: 0, y: 0 });
                      }}
                    >
                      <RotateCw size={15} />
                    </button>
                    <button
                      type="button"
                      className="nso-v3-crop-tool-btn"
                      disabled={uploading}
                      title="Reset posisi"
                      aria-label="Reset zoom dan rotasi"
                      onClick={() => {
                        setZoom(aspect === 'original' ? 1 : 1.08);
                        setRotation(0);
                        setOffset({ x: 0, y: 0 });
                      }}
                    >
                      <RotateCcw size={14} />
                    </button>
                  </div>

                  {uploading && uploadStatusText ? (
                    <div className="nso-v3-crop-status" role="status" aria-live="polite">
                      <Loader2 size={14} className="ct-spin" style={{ flexShrink: 0 }} />
                      <span>{uploadStatusText}</span>
                    </div>
                  ) : null}

                  {uploadError ? (
                    <div className="nso-v3-crop-error" role="alert">
                      <AlertCircle size={15} style={{ flexShrink: 0 }} />
                      <span>{uploadError}</span>
                    </div>
                  ) : null}

                  <div className="nso-v3-crop-footer">
                    {remainingCount > 1 ? (
                      <button
                        className="nso-v3-icon-btn blue"
                        type="button"
                        disabled={uploading}
                        onClick={uploadAllRemaining}
                        title="Upload langsung semua foto tersisa dengan auto-fit HD"
                      >
                        {uploading ? <Loader2 size={14} className="ct-spin" /> : <Layers size={14} />}
                        <span>{uploading ? 'Memproses...' : `Upload Semua (${remainingCount})`}</span>
                      </button>
                    ) : (
                      <button
                        className="nso-v3-icon-btn"
                        type="button"
                        disabled={uploading}
                        onClick={closeCrop}
                      >
                        <X size={14} />
                        <span>Batal</span>
                      </button>
                    )}

                    <button
                      className="nso-v3-icon-btn primary"
                      type="button"
                      disabled={uploading}
                      onClick={saveCrop}
                    >
                      {uploading ? <Loader2 size={14} className="ct-spin" /> : <Check size={15} />}
                      <span>
                        {uploading
                          ? 'Mengupload...'
                          : uploadError
                            ? 'Coba Lagi'
                            : remainingCount > 1
                              ? 'Simpan 1 Foto'
                              : 'Simpan Foto'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
