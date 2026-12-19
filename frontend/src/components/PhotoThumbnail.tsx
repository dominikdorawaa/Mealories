import { useEffect, useRef } from 'react';

export function PhotoThumbnail({ photo, className }: { photo: Blob; className: string }) {
  const image = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const url = URL.createObjectURL(photo);
    if (image.current) image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  return <img ref={image} alt="" className={`object-cover bg-surface-container ${className}`} />;
}
