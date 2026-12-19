import { useState } from 'react';
import { webUrl } from '../lib/text';

/** Hides itself if there is no picture or it fails to load. */
export function RecipeImage({ url, className = '' }: { url: string | null; className?: string }) {
  const [failed, setFailed] = useState<string>();
  const src = webUrl(url);
  if (!src || failed === src) return null;
  return (
    <img
      src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(src)}
      className={`object-cover ${className}`}
    />
  );
}
