import { t } from '../i18n';
import type { Product } from '../lib/apiTypes';
import { findProductByBarCode, missingProductMessage } from '../lib/barcodeLookup';
import type { ScanOutcome } from './BarcodeScanner';
import { LazyBarcodeScanner } from './LazyBarcodeScanner';
import type { NewProductDraft } from './NewProductSheet';

interface ProductBarcodeScannerProps {
  onFound: (product: Product) => void;
  onCreate: (draft: NewProductDraft) => void;
  onClose: () => void;
}

export function ProductBarcodeScanner({ onFound, onCreate, onClose }: ProductBarcodeScannerProps) {
  const detect = async (barCode: string): Promise<ScanOutcome> => {
    const { product, prefill } = await findProductByBarCode(barCode);
    if (product) return { open: () => { onClose(); onFound(product); } };
    if (prefill) return { open: () => { onClose(); onCreate({ barCode, prefill, message: t(missingProductMessage(prefill), { code: barCode }) }); } };
    return 'unknown';
  };

  return (
    <LazyBarcodeScanner
      onDetected={detect}
      onAddProduct={barCode => {
        onClose();
        onCreate({ barCode, prefill: null });
      }}
      onClose={onClose}
    />
  );
}
