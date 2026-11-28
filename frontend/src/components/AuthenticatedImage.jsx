import { useEffect, useState } from 'react';
import { apiClient } from '../api/client';

export function AuthenticatedImage({ src, alt, className = '' }) {
  const [objectUrl, setObjectUrl] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let revoked = false;
    let localUrl = null;
    setFailed(false);
    setObjectUrl(null);

    if (!src) return undefined;

    apiClient
      .get(src, { responseType: 'blob' })
      .then((res) => {
        if (revoked) return;
        localUrl = URL.createObjectURL(res.data);
        setObjectUrl(localUrl);
      })
      .catch(() => {
        if (!revoked) setFailed(true);
      });

    return () => {
      revoked = true;
      if (localUrl) {
        URL.revokeObjectURL(localUrl);
      }
    };
  }, [src]);

  if (failed) {
    return (
      <div className={`flex items-center justify-center rounded-lg border border-slate-200 bg-slate-100 p-6 text-sm text-slate-500 ${className}`}>
        Impossible de charger la radiographie
      </div>
    );
  }

  if (!objectUrl) {
    return (
      <div className={`flex items-center justify-center rounded-lg border border-slate-200 bg-slate-100 p-6 text-sm text-slate-400 animate-pulse ${className}`}>
        Chargement de la radiographie...
      </div>
    );
  }

  return <img src={objectUrl} alt={alt} className={className} />;
}
