import { useState } from 'react';
import type { Product } from '../lib/apiTypes';
import { useCloseOnBack } from '../lib/backNavigation';
import type { IngredientQuantity } from '../lib/recipeIngredient';
import { t } from '../i18n';
import { IngredientAmountScreen } from './IngredientAmountScreen';
import { IngredientSearch } from './IngredientSearch';
import { NewProductSheet, type NewProductDraft } from './NewProductSheet';
import { ProductBarcodeScanner } from './ProductBarcodeScanner';

interface IngredientPickerProps {
  onPick: (product: Product, quantity: IngredientQuantity) => void;
  onClose: () => void;
}

export function IngredientPicker({ onPick, onClose }: IngredientPickerProps) {
  const [product, setProduct] = useState<Product | null>(null);
  const [newProduct, setNewProduct] = useState<NewProductDraft | null>(null);
  const [showScanner, setShowScanner] = useState(false);
  useCloseOnBack(true, onClose);
  useCloseOnBack(product !== null, () => setProduct(null));

  const choose = (chosen: Product) => {
    setNewProduct(null);
    setProduct(chosen);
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
      {showScanner && <ProductBarcodeScanner onFound={choose} onCreate={setNewProduct} onClose={() => setShowScanner(false)} />}
    </>
  );
}
