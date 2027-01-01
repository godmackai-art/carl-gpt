import React, { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { fetchAuthenticatedMediaBlobUrl } from '../services/api';

interface AuthMediaImageProps {
  src: string;
  previewDataUrl?: string;
  alt: string;
  className?: string;
}

export function AuthMediaImage({ src, previewDataUrl, alt, className = '' }: AuthMediaImageProps) {
  const [resolvedUrl, setResolvedUrl] = useState<string>(previewDataUrl || (!src.startsWith('/api/media/') ? src : ''));
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (previewDataUrl) {
      setResolvedUrl(previewDataUrl);
      setFailed(false);
      return;
    }
    if (!src.startsWith('/api/media/')) {
      setResolvedUrl(src);
      setFailed(false);
      return;
    }

    let cancelled = false;
    let objectUrl = '';
    fetchAuthenticatedMediaBlobUrl(src)
      .then((url) => {
        if (cancelled) {
          if (url.startsWith('blob:')) URL.revokeObjectURL(url);
          return;
        }
        objectUrl = url;
        setResolvedUrl(url);
        setFailed(false);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
      if (objectUrl && objectUrl.startsWith('blob:')) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [src, previewDataUrl]);

  if (failed || !resolvedUrl) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-slate-100 dark:bg-slate-800/80 text-slate-400 p-4 text-center ${className}`}
      >
        <ImageOff className="w-6 h-6 mb-2" />
        <span className="text-xs">{failed ? 'Image unavailable' : 'Loading image…'}</span>
      </div>
    );
  }

  return (
    <img
      src={resolvedUrl}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
