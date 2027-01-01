import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Download,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  RefreshCw,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { AuthMediaImage } from '../components/AuthMediaImage';
import { SubscriptionGateCard } from '../components/SubscriptionGateCard';
import { useToast } from '../components/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import {
  deleteGeneratedImageMetadata,
  listGeneratedImages,
  saveGeneratedImageMetadata,
} from '../firebase/firestoreService';
import { AppLayout } from '../layouts/AppLayout';
import { apiFetch, fetchAuthenticatedMediaBlobUrl } from '../services/api';
import type { GeneratedImageRecord } from '../types';

interface ImagePreviewProps {
  image: GeneratedImageRecord;
  onClose: () => void;
  onDownload: (img: GeneratedImageRecord) => void;
  onDelete: (img: GeneratedImageRecord) => void;
  onReusePrompt: (prompt: string) => void;
}

export function ImagePreview({
  image,
  onClose,
  onDownload,
  onDelete,
  onReusePrompt,
}: ImagePreviewProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-950/80 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[90vh] glass-surface-strong rounded-2xl overflow-hidden shadow-2xl grid grid-cols-1 lg:grid-cols-12"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="lg:col-span-8 bg-slate-950/90 flex items-center justify-center p-4 min-h-[280px] max-h-[60vh] lg:max-h-[85vh]">
          <AuthMediaImage
            src={image.imageUrl}
            previewDataUrl={image.previewDataUrl}
            alt={image.prompt}
            className="max-w-full max-h-[55vh] lg:max-h-[80vh] object-contain rounded-lg"
          />
        </div>

        <div className="lg:col-span-4 p-5 sm:p-6 flex flex-col justify-between gap-5 overflow-y-auto bg-white/95 dark:bg-[#0B1221]">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Image Details
              </h3>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Prompt</p>
              <p className="text-sm text-slate-900 dark:text-slate-100 leading-relaxed">
                {image.prompt}
              </p>
            </div>

            {image.revisedPrompt && image.revisedPrompt !== image.prompt && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Revised Prompt
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {image.revisedPrompt}
                </p>
              </div>
            )}

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 space-y-1.5 tabular-nums">
              <div className="flex justify-between gap-2">
                <span>Dimensions</span>
                <span className="font-medium text-slate-900 dark:text-slate-200">{image.size}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Quality</span>
                <span className="font-medium text-slate-900 dark:text-slate-200 capitalize">
                  {image.quality}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Mode</span>
                <span className="font-medium text-slate-900 dark:text-slate-200 capitalize">
                  {image.mode}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => onDownload(image)}
              className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-4 h-4" />
              Download PNG
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  onReusePrompt(image.prompt);
                  onClose();
                }}
                className="py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Reuse Prompt
              </button>
              <button
                type="button"
                onClick={() => {
                  onDelete(image);
                  onClose();
                }}
                className="py-2 rounded-xl border border-rose-200 dark:border-rose-900/60 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ImagesPage() {
  const { firebaseUser, subscription, refreshUsage } = useAuth();
  const { showToast } = useToast();

  const [mode, setMode] = useState<'generate' | 'edit'>('generate');
  const [prompt, setPrompt] = useState('');
  const [size, setSize] = useState<'1024x1024' | '1536x1024' | '1024x1536'>('1024x1024');
  const [quality, setQuality] = useState<'low' | 'medium' | 'high' | 'auto'>('medium');
  const [refFile, setRefFile] = useState<File | null>(null);
  const [refPreview, setRefPreview] = useState<string>('');

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [gallery, setGallery] = useState<GeneratedImageRecord[]>([]);
  const [loadingGallery, setLoadingGallery] = useState(true);
  const [selectedImage, setSelectedImage] = useState<GeneratedImageRecord | null>(null);
  const [lightboxImage, setLightboxImage] = useState<GeneratedImageRecord | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadGallery = useCallback(async () => {
    if (!firebaseUser) return;
    setLoadingGallery(true);
    try {
      const items = await listGeneratedImages(firebaseUser.uid, 50);
      setGallery(items);
    } catch {
      showToast('Could not load image gallery.', 'error');
    } finally {
      setLoadingGallery(false);
    }
  }, [firebaseUser, showToast]);

  useEffect(() => {
    void loadGallery();
  }, [loadGallery]);

  const handleRefFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRefFile(file);
    const reader = new FileReader();
    reader.onload = () => setRefPreview(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!firebaseUser || !prompt.trim()) return;
    setError('');
    setGenerating(true);

    try {
      let result: GeneratedImageRecord & { previewDataUrl?: string };
      if (mode === 'edit') {
        if (!refFile) {
          throw new Error('Please upload a PNG, JPEG, or WebP reference image to edit.');
        }
        const fd = new FormData();
        fd.append('prompt', prompt.trim());
        fd.append('size', size);
        fd.append('image', refFile);
        result = await apiFetch('/api/images/edit', { method: 'POST', body: fd });
      } else {
        result = await apiFetch('/api/images/generate', {
          method: 'POST',
          body: JSON.stringify({ prompt: prompt.trim(), size, quality }),
        });
      }

      await saveGeneratedImageMetadata(firebaseUser.uid, {
        imageId: result.imageId,
        prompt: result.prompt,
        revisedPrompt: result.revisedPrompt,
        model: result.model,
        size: result.size,
        quality: result.quality,
        mode: result.mode,
        imageUrl: result.imageUrl,
      });

      const created: GeneratedImageRecord = {
        ...result,
        userId: firebaseUser.uid,
      };
      setGallery((prev) => [created, ...prev]);
      setSelectedImage(created);
      await refreshUsage();
      showToast(mode === 'edit' ? 'Image edited and saved.' : 'Image generated and saved.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Image generation failed.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleDownload = async (img: GeneratedImageRecord) => {
    try {
      const url = img.previewDataUrl || (await fetchAuthenticatedMediaBlobUrl(img.imageUrl));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${img.imageId}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      if (!img.previewDataUrl && url.startsWith('blob:')) {
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch {
      showToast('Download failed.', 'error');
    }
  };

  const handleDelete = async (img: GeneratedImageRecord) => {
    if (!firebaseUser) return;
    try {
      await deleteGeneratedImageMetadata(firebaseUser.uid, img.imageId);
      setGallery((prev) => prev.filter((item) => item.imageId !== img.imageId));
      if (selectedImage?.imageId === img.imageId) setSelectedImage(null);
      if (lightboxImage?.imageId === img.imageId) setLightboxImage(null);
      showToast('Removed image from history.', 'info');
    } catch {
      showToast('Could not remove image.', 'error');
    }
  };

  return (
    <AppLayout pageTitle="Images">
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="max-w-6xl mx-auto space-y-8">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white font-display">
              Create images with CARL GPT
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Generate original visuals or edit uploaded references in high detail.
            </p>
          </div>

          {!subscription?.active ? (
            <SubscriptionGateCard featureName="Image Studio" />
          ) : (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Prompt & Controls */}
                <form
                  onSubmit={handleSubmit}
                  className="lg:col-span-5 glass-surface-strong rounded-2xl p-5 sm:p-6 space-y-5"
                >
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100/90 dark:bg-slate-800/90">
                    <button
                      type="button"
                      onClick={() => setMode('generate')}
                      className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-colors ${
                        mode === 'generate'
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Generate New
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('edit')}
                      className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-colors ${
                        mode === 'edit'
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Edit Reference
                    </button>
                  </div>

                  {mode === 'edit' && (
                    <div className="space-y-2">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Reference image (PNG, JPEG, or WebP)
                      </label>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleRefFileChange}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="w-full rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-4 flex flex-col items-center justify-center gap-2 text-xs text-slate-600 dark:text-slate-400 hover:border-[#2563EB] transition-colors"
                      >
                        {refPreview ? (
                          <img
                            src={refPreview}
                            alt="Reference preview"
                            className="max-h-36 rounded-lg object-contain"
                          />
                        ) : (
                          <>
                            <Upload className="w-5 h-5 text-slate-400" />
                            <span>Click to upload a reference image</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Describe your image
                    </label>
                    <textarea
                      rows={4}
                      required
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                      placeholder={
                        mode === 'edit'
                          ? 'Describe the edits you want to make to the reference image…'
                          : 'A minimalist glass sculpture in soft morning studio lighting…'
                      }
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70 p-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Aspect Ratio
                      </label>
                      <select
                        value={size}
                        onChange={(e) =>
                          setSize(e.target.value as '1024x1024' | '1536x1024' | '1024x1536')
                        }
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70 px-3 py-2 text-xs text-slate-900 dark:text-white"
                      >
                        <option value="1024x1024">Square (1024×1024)</option>
                        <option value="1536x1024">Landscape (1536×1024)</option>
                        <option value="1024x1536">Portrait (1024×1536)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Quality
                      </label>
                      <select
                        value={quality}
                        disabled={mode === 'edit'}
                        onChange={(e) =>
                          setQuality(e.target.value as 'low' | 'medium' | 'high' | 'auto')
                        }
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70 px-3 py-2 text-xs text-slate-900 dark:text-white disabled:opacity-50"
                      >
                        <option value="low">Fast (Low)</option>
                        <option value="medium">Balanced (Medium)</option>
                        <option value="high">High Detail</option>
                        <option value="auto">Auto</option>
                      </select>
                    </div>
                  </div>

                  {error && (
                    <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-700 dark:text-rose-300 space-y-2">
                      <p>{error}</p>
                      <button
                        type="button"
                        onClick={() => void handleSubmit()}
                        className="inline-flex items-center gap-1 font-semibold underline"
                      >
                        <RefreshCw className="w-3 h-3" />
                        Retry
                      </button>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={generating || !prompt.trim()}
                    className="w-full py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                  >
                    {generating ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        {mode === 'edit' ? 'Editing image…' : 'Generating image…'}
                      </>
                    ) : (
                      <>
                        <Wand2 className="w-4 h-4" />
                        {mode === 'edit' ? 'Apply Edit' : 'Generate Image'}
                      </>
                    )}
                  </button>
                </form>

                {/* Preview Pane */}
                <div className="lg:col-span-7 glass-surface rounded-2xl p-5 sm:p-6 min-h-[400px] flex flex-col justify-between">
                  {selectedImage ? (
                    <div className="space-y-4">
                      <div className="relative group rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                        <AuthMediaImage
                          src={selectedImage.imageUrl}
                          previewDataUrl={selectedImage.previewDataUrl}
                          alt={selectedImage.prompt}
                          className="w-full max-h-[480px] object-contain mx-auto cursor-zoom-in"
                        />
                        <button
                          type="button"
                          onClick={() => setLightboxImage(selectedImage)}
                          className="absolute top-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-950/70 text-white text-xs font-medium backdrop-blur-sm opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                          Expand
                        </button>
                      </div>
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="space-y-1 flex-1 min-w-[200px]">
                          <p className="text-sm font-medium text-slate-900 dark:text-white">
                            {selectedImage.prompt}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums capitalize">
                            {selectedImage.size} · {selectedImage.mode}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleDownload(selectedImage)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Download
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(selectedImage)}
                            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-500"
                            aria-label="Delete image"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex-1 flex flex-col items-center justify-center text-center py-14 space-y-3 text-slate-500 dark:text-slate-400">
                      <ImageIcon className="w-10 h-10 opacity-50" />
                      <div>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">
                          Your canvas is ready
                        </p>
                        <p className="text-xs mt-1 max-w-xs mx-auto">
                          Describe a scene or upload a reference image to start generating.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* History Gallery */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white font-display">
                    Your Creations
                  </h2>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {gallery.length} saved
                  </span>
                </div>

                {loadingGallery ? (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {[1, 2, 3, 4].map((n) => (
                      <div
                        key={n}
                        className="aspect-square rounded-xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse"
                      />
                    ))}
                  </div>
                ) : gallery.length === 0 ? (
                  <div className="glass-surface rounded-2xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    No generated images yet. Your creations will be saved here automatically.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                    {gallery.map((img) => (
                      <div
                        key={img.imageId}
                        className={`group relative rounded-xl overflow-hidden glass-surface text-left transition-all ${
                          selectedImage?.imageId === img.imageId
                            ? 'ring-2 ring-[#2563EB]'
                            : 'hover:shadow-md'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedImage(img)}
                          className="w-full text-left block"
                        >
                          <div className="aspect-square w-full overflow-hidden bg-slate-100 dark:bg-slate-900">
                            <AuthMediaImage
                              src={img.imageUrl}
                              previewDataUrl={img.previewDataUrl}
                              alt={img.prompt}
                              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                            />
                          </div>
                          <div className="p-2.5">
                            <p className="text-xs text-slate-700 dark:text-slate-200 truncate">
                              {img.prompt}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                              {img.size} · {img.mode}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedImage(img);
                            setLightboxImage(img);
                          }}
                          aria-label="Open full-size preview"
                          className="absolute top-2 right-2 p-1.5 rounded-lg bg-slate-950/65 text-white opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {lightboxImage && (
        <ImagePreview
          image={lightboxImage}
          onClose={() => setLightboxImage(null)}
          onDownload={(img) => void handleDownload(img)}
          onDelete={(img) => void handleDelete(img)}
          onReusePrompt={(text) => {
            setPrompt(text);
            setMode('generate');
          }}
        />
      )}
    </AppLayout>
  );
}
