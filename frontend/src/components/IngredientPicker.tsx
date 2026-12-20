import { useState } from 'react';
import type { Product } from '../lib/apiTypes';
import { useCloseOnBack } from '../lib/backNavigation';
import { missingProductMessage } from '../lib/barcodeLookup';
import type { IngredientQuantity } from '../lib/recipeIngredient';
import { useBarcodeLookup } from '../lib/useBarcodeLookup';
import { t } from '../i18n';
import { BarcodeLookupPending } from './BarcodeLookupPending';
import { IngredientAmountScreen } from './IngredientAmountScreen';
import { IngredientSearch } from './IngredientSearch';
import { LazyBarcodeScanner } from './LazyBarcodeScanner';
import { NewProductSheet, type NewProductDraft } from './NewProductSheet';

interface IngredientPickerProps {
  onPick: (product: Product, quantity: IngredientQuantity) => void;
  onClose: () => void;
}

export function IngredientPicker({ onPick, onClose }: IngredientPickerProps) {
  const [product, setProduct] = useState<Product | null>(null);
  const [newProduct, setNewProduct] = useState<NewProductDraft | null>(null);
  const [showScanner, setShowScanner] = useState(false);
  const barcodeLookup = useBarcodeLookup();
  useCloseOnBack(true, onClose);
  useCloseOnBack(product !== null, () => setProduct(null));

  const choose = (chosen: Product) => {
    setNewProduct(null);
    setProduct(chosen);
  };

  const handleBarCode = (barCode: string) => {
    setShowScanner(false);
    barcodeLookup.lookUp(barCode, {
      onFound: choose,
      onMissing: prefill => setNewProduct({ barCode, prefill, message: t(missingProductMessage(prefill), { code: barCode }) }),
      onError: () => alert(t('scanner.lookupFailed')),
    });
  };

  return (
    <>
      <IngredientSearch onClose={onClose} onSelect={choose} onAddProduct={name => setNewProduct({ name })} onScan={() => setShowScanner(true)} />
      {product && (
        <IngredientAmountScreen
          key={product.id}
          product={product}
          submitLabel={t('recipeDetails.addToMeal')}
          onSubmit={quantity => onPick(product, quantity)}
          onBack={() => setProduct(null)}
        />
      )}
      {newProduct && (
        <NewProductSheet
          key={newProduct.barCode ?? newProduct.name ?? 'manual'}
          draft={newProduct}
          onClose={() => setNewProduct(null)}
          onCreated={choose}
          existingProductAction={{ onOpen: choose }}
        />
      )}
      {showScanner && <LazyBarcodeScanner onDetected={handleBarCode} onClose={() => setShowScanner(false)} />}
      {barcodeLookup.pending && <BarcodeLookupPending onCancel={barcodeLookup.cancel} />}
    </>
  );
}
