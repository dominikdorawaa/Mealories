import { useRef, type ChangeEvent } from 'react';
import type { ImportContent } from './sharedRecipe';

function pickedFiles(event: ChangeEvent<HTMLInputElement>): File[] {
  const files = Array.from(event.target.files ?? []);
  event.target.value = '';
  return files;
}

export function useImportFilePicker(onImport: (contents: ImportContent[]) => void) {
  const cameraInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const pdfInput = useRef<HTMLInputElement>(null);

  const handlePhotos = (event: ChangeEvent<HTMLInputElement>) => {
    const photos = pickedFiles(event);
    if (photos.length > 0) onImport([{ kind: 'photos', photos }]);
  };

  const handlePdfs = (event: ChangeEvent<HTMLInputElement>) => {
    const pdfs = pickedFiles(event);
    if (pdfs.length > 0) onImport(pdfs.map(pdf => ({ kind: 'pdf', pdf })));
  };

  return {
    openCamera: () => cameraInput.current?.click(),
    openGallery: () => galleryInput.current?.click(),
    openPdf: () => pdfInput.current?.click(),
    inputs: (
      <>
        <input ref={cameraInput} type="file" accept="image/*" capture="environment" className="hidden" data-testid="recipe-import-camera" onChange={handlePhotos} />
        <input ref={galleryInput} type="file" accept="image/*" multiple className="hidden" data-testid="recipe-import-gallery" onChange={handlePhotos} />
        <input ref={pdfInput} type="file" accept="application/pdf,.pdf" multiple className="hidden" data-testid="recipe-import-pdf" onChange={handlePdfs} />
      </>
    ),
  };
}
