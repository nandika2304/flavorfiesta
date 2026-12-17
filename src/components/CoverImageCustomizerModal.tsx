import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Crop,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Move,
  RotateCcw,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { api } from '../lib/api.ts';

export interface CoverImageCustomizerModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  currentImageUrl: string;
  defaultImageUrl?: string;
  entityType?: 'food_place' | 'area';
  entityId?: number;
  hasCustomOverride?: boolean;
  onSaved: (newImageUrl: string, scope: 'global' | 'personal' | 'form') => void;
  onRemoved?: () => void;
}

type AspectPreset = '16:9' | '4:3';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);
const MAX_FILE_BYTES = 5 * 1024 * 1024;

export function CoverImageCustomizerModal({
  isOpen,
  onClose,
  title,
  subtitle,
  currentImageUrl,
  defaultImageUrl,
  entityType,
  entityId,
  hasCustomOverride = false,
  onSaved,
  onRemoved,
}: CoverImageCustomizerModalProps) {
  const { appUser, getToken, signInWithGoogle, refreshCustomCovers } = useAuth();
  const isAdmin = appUser?.role === 'admin';

  const cameraRollInputRef = useRef<HTMLInputElement | null>(null);
  const filePickerInputRef = useRef<HTMLInputElement | null>(null);
  const nativeCameraFallbackRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);

  const [sourceDataUrl, setSourceDataUrl] = useState<string | null>(null);
  const [imageDims, setImageDims] = useState<{ w: number; h: number } | null>(null);
  const [aspect, setAspect] = useState<AspectPreset>('16:9');
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; origX: number; origY: number } | null>(
    null
  );

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [applyGlobally, setApplyGlobally] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fileNameLabel, setFileNameLabel] = useState<string | null>(null);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopCameraStream();
      setSourceDataUrl(null);
      setImageDims(null);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setError(null);
      setCameraError(null);
      setUploadProgress(0);
      setFileNameLabel(null);
    }
  }, [isOpen, stopCameraStream]);

  useEffect(() => {
    return () => stopCameraStream();
  }, [stopCameraStream]);

  useEffect(() => {
    if (cameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      void videoRef.current.play().catch(() => {});
    }
  }, [cameraActive]);

  const loadSelectedImage = useCallback((file: File, allowAnyImage = false) => {
    setError(null);
    setCameraError(null);

    if (file.size > MAX_FILE_BYTES) {
      setError('Image is larger than 5 MB. Please choose a smaller photo.');
      return;
    }

    const lowerName = file.name.toLowerCase();
    const extOk =
      lowerName.endsWith('.jpg') ||
      lowerName.endsWith('.jpeg') ||
      lowerName.endsWith('.png') ||
      lowerName.endsWith('.webp');
    const mimeOk =
      ALLOWED_MIME_TYPES.has(file.type.toLowerCase()) ||
      (allowAnyImage && file.type.startsWith('image/'));

    if (!mimeOk && !extOk) {
      setError('Please select a JPG, JPEG, PNG, or WEBP image.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : null;
      if (!result) {
        setError('Could not read the selected image.');
        return;
      }
      const img = new Image();
      img.onload = () => {
        setSourceDataUrl(result);
        setImageDims({ w: img.naturalWidth, h: img.naturalHeight });
        setZoom(1);
        setOffset({ x: 0, y: 0 });
        setFileNameLabel(file.name);
      };
      img.onerror = () => {
        setError('This image format could not be decoded. Please choose JPG, PNG, or WEBP.');
      };
      img.src = result;
    };
    reader.onerror = () => setError('Unable to read image file. Please try again.');
    reader.readAsDataURL(file);
  }, []);

  const handleFileInputChange = (
    e: React.ChangeEvent<HTMLInputElement>,
    allowAnyImage: boolean
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      stopCameraStream();
      loadSelectedImage(file, allowAnyImage);
    }
  };

  // Request camera permission ONLY when user clicks "Take a Photo"
  const handleStartCamera = async () => {
    setError(null);
    setCameraError(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      nativeCameraFallbackRef.current?.click();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1600 },
          height: { ideal: 900 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
    } catch (err) {
      const message =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Camera permission was denied. You can allow access in your browser settings or pick a photo from your device.'
          : 'Live camera unavailable on this device. Opening native photo capture instead.';
      setCameraError(message);
      if (!(err instanceof Error && err.name === 'NotAllowedError')) {
        nativeCameraFallbackRef.current?.click();
      }
    }
  };

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setCameraError('Camera preview is still loading. Please wait a moment and try again.');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const capturedDataUrl = canvas.toDataURL('image/jpeg', 0.92);
    stopCameraStream();
    setSourceDataUrl(capturedDataUrl);
    setImageDims({ w: canvas.width, h: canvas.height });
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setFileNameLabel('Camera Capture');
  };

  const clampOffset = useCallback(
    (nextX: number, nextY: number, currentZoom: number) => {
      const box = viewportRef.current?.getBoundingClientRect();
      if (!box || !imageDims) return { x: nextX, y: nextY };
      const boxRatio = box.width / box.height;
      const imgRatio = imageDims.w / imageDims.h;

      let baseW = box.width;
      let baseH = box.height;
      if (imgRatio > boxRatio) {
        baseH = box.height;
        baseW = baseH * imgRatio;
      } else {
        baseW = box.width;
        baseH = baseW / imgRatio;
      }
      const renderedW = baseW * currentZoom;
      const renderedH = baseH * currentZoom;
      const maxX = Math.max(0, (renderedW - box.width) / 2);
      const maxY = Math.max(0, (renderedH - box.height) / 2);

      return {
        x: Math.max(-maxX, Math.min(maxX, nextX)),
        y: Math.max(-maxY, Math.min(maxY, nextY)),
      };
    },
    [imageDims]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!sourceDataUrl) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setOffset(
      clampOffset(dragStartRef.current.origX + dx, dragStartRef.current.origY + dy, zoom)
    );
  };

  const handlePointerUp = () => {
    setDragging(false);
    dragStartRef.current = null;
  };

  const handleZoomChange = (nextZoom: number) => {
    const clamped = Math.max(1, Math.min(3, Number(nextZoom.toFixed(2))));
    setZoom(clamped);
    setOffset((prev) => clampOffset(prev.x, prev.y, clamped));
  };

  // Render the exact cropped & zoomed framing onto an optimized canvas (max 1440px wide)
  const renderCroppedDataUrl = async (): Promise<string> => {
    if (!sourceDataUrl || !imageDims) {
      throw new Error('Please select or capture an image first.');
    }

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Failed to process image.'));
      i.src = sourceDataUrl;
    });

    const outW = aspect === '16:9' ? 1440 : 1200;
    const outH = aspect === '16:9' ? 810 : 900;

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing unavailable in this browser.');

    const box = viewportRef.current?.getBoundingClientRect();
    const viewW = box?.width || outW;
    const viewH = box?.height || outH;
    const boxRatio = viewW / viewH;
    const imgRatio = img.naturalWidth / img.naturalHeight;

    let baseW = viewW;
    let baseH = viewH;
    if (imgRatio > boxRatio) {
      baseH = viewH;
      baseW = baseH * imgRatio;
    } else {
      baseW = viewW;
      baseH = baseW / imgRatio;
    }

    const renderedW = baseW * zoom;
    const renderedH = baseH * zoom;

    const scaleX = outW / viewW;
    const scaleY = outH / viewH;

    const drawW = renderedW * scaleX;
    const drawH = renderedH * scaleY;
    const drawX = (outW - drawW) / 2 + offset.x * scaleX;
    const drawY = (outH - drawH) / 2 + offset.y * scaleY;

    ctx.fillStyle = '#1C1917';
    ctx.fillRect(0, 0, outW, outH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, drawX, drawY, drawW, drawH);

    // Export optimized JPEG (fallback quality 0.86 keeps crisp food texture under ~350KB)
    return canvas.toDataURL('image/jpeg', 0.86);
  };

  const handleSaveCover = async () => {
    setError(null);
    if (!appUser) {
      setError('Please sign in with Google to upload and save a custom cover image.');
      return;
    }

    setUploading(true);
    setUploadProgress(10);
    try {
      const token = await getToken();
      if (!token) {
        throw new Error('Authentication required. Please sign in and try again.');
      }

      const optimizedDataUrl = await renderCroppedDataUrl();
      setUploadProgress(25);

      const uploaded = await api.uploadImageWithProgress(
        token,
        optimizedDataUrl,
        (pct) => {
          setUploadProgress(Math.max(25, Math.min(92, Math.round(25 + pct * 0.67))));
        }
      );

      if (entityType && entityId) {
        const res = await api.saveCoverImage(token, {
          entityType,
          entityId,
          imageUrl: uploaded.url,
          applyGlobally: isAdmin ? applyGlobally : false,
        });
        await refreshCustomCovers();
        setUploadProgress(100);
        onSaved(res.imageUrl, res.scope);
      } else {
        setUploadProgress(100);
        onSaved(uploaded.url, 'form');
      }

      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not save cover image. Please try again.'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveCustom = async () => {
    if (!entityType || !entityId || !appUser) return;
    setRemoving(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Please sign in first.');
      await api.removeCoverImage(token, {
        entityType,
        entityId,
        defaultImageUrl,
        applyGlobally: isAdmin && !hasCustomOverride && Boolean(defaultImageUrl),
      });
      await refreshCustomCovers();
      onRemoved?.();
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Unable to remove custom cover image.'
      );
    } finally {
      setRemoving(false);
    }
  };

  if (!isOpen) return null;

  const canRemoveCustom =
    Boolean(entityType && entityId && appUser) &&
    (hasCustomOverride ||
      (isAdmin && Boolean(defaultImageUrl && currentImageUrl !== defaultImageUrl)));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#292524]/70 backdrop-blur-sm p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Customize Cover Image"
    >
      <div className="bg-white rounded-3xl w-full max-w-2xl shadow-2xl border border-[#7C2D12]/15 overflow-hidden my-auto">
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#7C2D12]/10 flex items-start justify-between gap-4 bg-[#FFF7ED]/70">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#EA580C]">
              Customize Cover Image
            </p>
            <h2 className="font-serif text-2xl font-semibold text-[#292524] mt-0.5">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-[#292524]/65 mt-1">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full border border-[#7C2D12]/15 bg-white flex items-center justify-center text-[#292524]/70 hover:text-[#292524] hover:border-[#7C2D12]/35 transition cursor-pointer"
            aria-label="Close customize cover modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {!appUser && (
            <div className="rounded-2xl border border-[#F97316]/30 bg-[#FFF7ED] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[#7C2D12]">
                  Sign in to save your custom cover image
                </p>
                <p className="text-xs text-[#292524]/70 mt-0.5">
                  Your uploaded cover photo is stored securely in your Flavor Fiesta account and persists across refreshes.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="px-4 py-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                Sign in with Google
              </button>
            </div>
          )}

          {/* Hidden native inputs */}
          <input
            ref={cameraRollInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleFileInputChange(e, true)}
          />
          <input
            ref={filePickerInputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => handleFileInputChange(e, false)}
          />
          <input
            ref={nativeCameraFallbackRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => handleFileInputChange(e, true)}
          />

          {/* Three required upload sources */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => cameraRollInputRef.current?.click()}
              className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#7C2D12]/15 bg-[#FFF7ED]/60 hover:bg-[#FFF7ED] hover:border-[#F97316] px-4 py-3.5 text-center transition cursor-pointer"
            >
              <ImageIcon className="w-5 h-5 text-[#F97316]" />
              <span className="text-sm font-semibold text-[#292524]">
                Choose from Camera Roll
              </span>
              <span className="text-[11px] text-[#292524]/60">
                Photo Library / Gallery
              </span>
            </button>

            <button
              type="button"
              onClick={() => filePickerInputRef.current?.click()}
              className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#7C2D12]/15 bg-[#FFF7ED]/60 hover:bg-[#FFF7ED] hover:border-[#F97316] px-4 py-3.5 text-center transition cursor-pointer"
            >
              <FolderOpen className="w-5 h-5 text-[#F97316]" />
              <span className="text-sm font-semibold text-[#292524]">
                Choose a File
              </span>
              <span className="text-[11px] text-[#292524]/60">
                JPG, PNG, WEBP · Max 5 MB
              </span>
            </button>

            <button
              type="button"
              onClick={() => void handleStartCamera()}
              className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#7C2D12]/15 bg-[#FFF7ED]/60 hover:bg-[#FFF7ED] hover:border-[#F97316] px-4 py-3.5 text-center transition cursor-pointer"
            >
              <Camera className="w-5 h-5 text-[#F97316]" />
              <span className="text-sm font-semibold text-[#292524]">
                Take a Photo
              </span>
              <span className="text-[11px] text-[#292524]/60">
                Use Device Camera
              </span>
            </button>
          </div>

          {cameraError && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900">
              {cameraError}
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700 font-medium">
              {error}
            </div>
          )}

          {/* Live Camera Viewfinder (only opened after user clicks "Take a Photo") */}
          {cameraActive && (
            <div className="rounded-2xl overflow-hidden bg-[#1C1917] border border-[#7C2D12]/20">
              <div className="relative aspect-[16/9] w-full bg-black">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="px-4 py-3 bg-[#292524] flex items-center justify-between gap-3">
                <span className="text-xs text-white/80">
                  Frame your food or location photo
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={stopCameraStream}
                    className="px-3.5 py-2 rounded-xl border border-white/25 text-white text-xs font-medium hover:bg-white/10 cursor-pointer"
                  >
                    Cancel Camera
                  </button>
                  <button
                    type="button"
                    onClick={handleCapturePhoto}
                    className="px-4 py-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    Capture Photo
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Interactive Crop, Zoom & Reposition Canvas */}
          {!cameraActive && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-[#292524]/70">
                  <Crop className="w-3.5 h-3.5 text-[#EA580C]" />
                  <span className="font-medium text-[#292524]">
                    {sourceDataUrl
                      ? `Editing: ${fileNameLabel || 'Selected Photo'}`
                      : 'Current Cover Preview'}
                  </span>
                </div>

                {sourceDataUrl && (
                  <div className="flex items-center gap-1.5">
                    {(['16:9', '4:3'] as const).map((ratio) => (
                      <button
                        key={ratio}
                        type="button"
                        onClick={() => {
                          setAspect(ratio);
                          setOffset({ x: 0, y: 0 });
                        }}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                          aspect === ratio
                            ? 'bg-[#7C2D12] text-white border-[#7C2D12]'
                            : 'bg-white text-[#292524]/75 border-[#7C2D12]/20 hover:border-[#F97316]'
                        }`}
                      >
                        {ratio}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div
                ref={viewportRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className={`relative w-full overflow-hidden rounded-2xl border border-[#7C2D12]/15 bg-[#1C1917] select-none touch-none ${
                  aspect === '16:9' ? 'aspect-[16/9]' : 'aspect-[4/3]'
                } ${sourceDataUrl ? (dragging ? 'cursor-grabbing' : 'cursor-grab') : ''}`}
              >
                {sourceDataUrl ? (
                  <>
                    <img
                      src={sourceDataUrl}
                      alt="Cover crop preview"
                      draggable={false}
                      className="w-full h-full object-cover pointer-events-none"
                      style={{
                        transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`,
                        transformOrigin: 'center center',
                      }}
                    />
                    {/* Rule-of-thirds subtle framing guides */}
                    <div className="pointer-events-none absolute inset-0 border-2 border-white/35 rounded-2xl">
                      <div className="absolute inset-x-0 top-1/3 border-t border-white/20" />
                      <div className="absolute inset-x-0 top-2/3 border-t border-white/20" />
                      <div className="absolute inset-y-0 left-1/3 border-l border-white/20" />
                      <div className="absolute inset-y-0 left-2/3 border-l border-white/20" />
                    </div>
                    <div className="pointer-events-none absolute bottom-3 left-3 bg-[#292524]/75 text-white text-[11px] font-medium px-2.5 py-1 rounded-lg inline-flex items-center gap-1.5">
                      <Move className="w-3 h-3" />
                      Drag image to adjust position
                    </div>
                  </>
                ) : (
                  <img
                    src={currentImageUrl}
                    alt={title}
                    className="w-full h-full object-cover"
                  />
                )}
              </div>

              {/* Zoom & Reposition Controls */}
              {sourceDataUrl && (
                <div className="rounded-2xl bg-[#FFF7ED] border border-[#7C2D12]/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 flex-1 min-w-[200px]">
                    <button
                      type="button"
                      onClick={() => handleZoomChange(zoom - 0.15)}
                      className="w-8 h-8 rounded-lg bg-white border border-[#7C2D12]/15 flex items-center justify-center text-[#292524] hover:border-[#F97316] cursor-pointer"
                      aria-label="Zoom out"
                    >
                      <ZoomOut className="w-4 h-4" />
                    </button>
                    <input
                      type="range"
                      min={1}
                      max={3}
                      step={0.05}
                      value={zoom}
                      onChange={(e) => handleZoomChange(Number(e.target.value))}
                      className="flex-1 accent-[#F97316]"
                      aria-label="Zoom level"
                    />
                    <button
                      type="button"
                      onClick={() => handleZoomChange(zoom + 0.15)}
                      className="w-8 h-8 rounded-lg bg-white border border-[#7C2D12]/15 flex items-center justify-center text-[#292524] hover:border-[#F97316] cursor-pointer"
                      aria-label="Zoom in"
                    >
                      <ZoomIn className="w-4 h-4" />
                    </button>
                    <span className="text-xs font-semibold text-[#7C2D12] tabular-nums w-11 text-right">
                      {zoom.toFixed(1)}x
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setZoom(1);
                        setOffset({ x: 0, y: 0 });
                      }}
                      className="px-3 py-1.5 rounded-lg bg-white border border-[#7C2D12]/15 text-xs font-medium text-[#292524] hover:border-[#F97316] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => filePickerInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-lg bg-white border border-[#7C2D12]/15 text-xs font-medium text-[#7C2D12] hover:border-[#F97316] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Replace Image
                    </button>
                  </div>
                </div>
              )}

              {/* Admin Global vs Personal scope toggle */}
              {isAdmin && entityType && entityId && (
                <label className="flex items-center gap-2.5 text-xs text-[#292524]/80 bg-[#FFF7ED]/70 border border-[#7C2D12]/10 rounded-xl px-3.5 py-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={applyGlobally}
                    onChange={(e) => setApplyGlobally(e.target.checked)}
                    className="accent-[#F97316] rounded"
                  />
                  <span>
                    <strong className="text-[#7C2D12]">Admin:</strong> Apply this cover image publicly for all Flavor Fiesta visitors
                  </span>
                </label>
              )}

              {/* Upload Progress Bar */}
              {uploading && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-medium text-[#7C2D12]">
                    <span className="inline-flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Optimizing and saving cover image...
                    </span>
                    <span className="tabular-nums">{uploadProgress}%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#7C2D12]/10 overflow-hidden">
                    <div
                      className="h-full bg-[#F97316] transition-all duration-200"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-[#7C2D12]/10 bg-[#FFF7ED]/40 flex flex-wrap items-center justify-between gap-3">
          <div>
            {canRemoveCustom && (
              <button
                type="button"
                disabled={removing || uploading}
                onClick={() => void handleRemoveCustom()}
                className="px-3.5 py-2 rounded-xl border border-red-200 bg-white text-red-700 hover:bg-red-50 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {removing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                Remove Custom Image
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={uploading}
              className="px-4 py-2.5 rounded-xl border border-[#7C2D12]/20 bg-white text-[#292524] hover:bg-[#FFF7ED] text-sm font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!sourceDataUrl || uploading || !appUser}
              onClick={() => void handleSaveCover()}
              className="px-5 py-2.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-45 text-white text-sm font-semibold inline-flex items-center gap-2 shadow-sm transition cursor-pointer"
            >
              {uploading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Check className="w-4 h-4" />
              )}
              Save Cover Image
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
