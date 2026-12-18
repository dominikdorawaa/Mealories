import { useId, useRef, useState } from 'react';
import { t } from '../i18n';
import type { ShoppingDepartment } from '../lib/shoppingCategories';
import { ShoppingSheet } from './ShoppingSheet';

const MAX_DEPARTMENT_NAME_LENGTH = 40;
const MAX_PRODUCT_NAME_LENGTH = 255;
const LABEL = 'block mb-1.5 px-1 text-[13px] font-semibold text-on-surface-variant';

interface ShoppingDepartmentSheetProps {
  productName: string;
  current: string;
  departments: ShoppingDepartment[];
  onRename: (name: string) => void;
  onPick: (departmentId: string, productName: string) => void;
  onCreate: (departmentName: string, productName: string) => void;
  onDelete: (departmentId: string) => void;
  onRemove: () => void;
  onClose: () => void;
}

export function ShoppingDepartmentSheet({ productName, current, departments, onRename, onPick, onCreate, onDelete, onRemove, onClose }: ShoppingDepartmentSheetProps) {
  const inputId = useId();
  const productInputId = useId();
  const productErrorId = useId();
  const productInputRef = useRef<HTMLInputElement | null>(null);
  const [editedName, setEditedName] = useState(productName);
  const [nameMissing, setNameMissing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [departmentName, setDepartmentName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const newName = editedName.trim();

  const withNewName = (save: (name: string) => void) => {
    if (newName) {
      save(newName);
      return;
    }
    setNameMissing(true);
    productInputRef.current?.focus();
  };

  const submit = () => {
    const trimmed = departmentName.trim();
    if (!trimmed) {
      setError(t('shopping.departmentNameRequired'));
      return;
    }
    if (trimmed.length > MAX_DEPARTMENT_NAME_LENGTH) {
      setError(t('shopping.departmentNameTooLong'));
      return;
    }
    withNewName(product => onCreate(trimmed, product));
  };

  return (
    <ShoppingSheet title={productName} onClose={onClose}>
      <form
        className="pb-4"
        onSubmit={event => {
          event.preventDefault();
          withNewName(onRename);
        }}
      >
        <label htmlFor={productInputId} className={LABEL}>{t('shopping.name')}</label>
        <div className="flex gap-2">
          <input
            ref={productInputRef}
            id={productInputId}
            autoComplete="off"
            type="text"
            enterKeyHint="done"
            value={editedName}
            maxLength={MAX_PRODUCT_NAME_LENGTH}
            aria-invalid={nameMissing}
            aria-describedby={nameMissing ? productErrorId : undefined}
            onChange={event => {
              setEditedName(event.target.value);
              setNameMissing(false);
            }}
            className="flex-1 min-w-0 h-12 bg-surface-container rounded-2xl px-4 text-on-surface font-medium text-base outline-hidden focus:ring-2 focus:ring-primary/40"
          />
          <button
            type="submit"
            disabled={newName === productName}
            className="h-12 px-4 shrink-0 rounded-2xl bg-primary text-on-primary font-bold text-[15px] active:scale-[0.98] transition-transform disabled:bg-surface-container-highest disabled:text-on-surface-variant/60 disabled:active:scale-100"
          >
            {t('shopping.saveName')}
          </button>
        </div>
        {nameMissing && <p id={productErrorId} role="alert" className="px-1 pt-2 text-error text-[13px] font-medium">{t('shopping.nameRequired')}</p>}
      </form>
      <p className={LABEL}>{t('shopping.moveHint')}</p>
      <div className="border-t border-outline-variant/10 py-1.5 flex flex-col">
        {departments.map(department => (
          <div key={department.id} className="-mx-2 flex items-center">
            <button
              type="button"
              aria-pressed={department.id === current}
              onClick={() => withNewName(product => onPick(department.id, product))}
              className="flex-1 min-w-0 h-[50px] px-2 rounded-2xl flex items-center gap-4 text-left text-[15px] font-medium text-on-surface hover:bg-surface-container active:bg-surface-container-high transition-colors"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[22px] text-on-surface-variant">{department.icon}</span>
              <span className="flex-1 min-w-0 truncate">{department.label}</span>
              {department.id === current && <span aria-hidden="true" className="material-symbols-outlined text-[22px] text-primary">check</span>}
            </button>
            {department.custom && (
              <button
                type="button"
                onClick={() => onDelete(department.id)}
                aria-label={t('shopping.deleteDepartment', { name: department.label })}
                className="w-11 h-11 shrink-0 rounded-full flex items-center justify-center text-on-surface-variant/70 hover:text-error hover:bg-surface-container-high active:scale-95 transition-colors"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[20px]">delete</span>
              </button>
            )}
          </div>
        ))}
      </div>
      <div className="border-t border-outline-variant/10 py-1.5">
        {adding ? (
          <form
            className="pt-1.5"
            onSubmit={event => {
              event.preventDefault();
              submit();
            }}
          >
            <label htmlFor={inputId} className="sr-only">{t('shopping.newDepartmentName')}</label>
            <div className="flex gap-2">
              <input
                id={inputId}
                autoFocus
                autoComplete="off"
                type="text"
                value={departmentName}
                maxLength={MAX_DEPARTMENT_NAME_LENGTH}
                onChange={event => {
                  setDepartmentName(event.target.value);
                  setError(null);
                }}
                placeholder={t('shopping.newDepartmentPlaceholder')}
                className="flex-1 min-w-0 h-12 bg-surface-container rounded-2xl px-4 text-on-surface font-medium text-base outline-hidden focus:ring-2 focus:ring-primary/40"
              />
              <button type="submit" className="h-12 px-4 shrink-0 rounded-2xl bg-primary text-on-primary font-bold text-[15px] active:scale-[0.98] transition-transform">
                {t('shopping.newDepartmentAdd')}
              </button>
            </div>
            {error && <p role="alert" className="px-1 pt-2 text-error text-[13px] font-medium">{error}</p>}
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="-mx-2 w-[calc(100%+1rem)] h-[50px] px-2 rounded-2xl flex items-center gap-4 text-left text-[15px] font-medium text-on-surface hover:bg-surface-container active:bg-surface-container-high transition-colors"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[22px] text-on-surface-variant">add</span>
            {t('shopping.newDepartment')}
          </button>
        )}
      </div>
      <p className="pt-1 pb-3 text-[12.5px] text-on-surface-variant">{t('shopping.moveNote')}</p>
      <div className="border-t border-outline-variant/10 pt-1.5 pb-3">
        <button
          type="button"
          onClick={onRemove}
          className="-mx-2 w-[calc(100%+1rem)] h-[50px] px-2 rounded-2xl flex items-center gap-4 text-left text-[15px] font-medium text-error hover:bg-surface-container active:bg-surface-container-high transition-colors"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-[22px]">delete</span>
          {t('shopping.removeFromList')}
        </button>
      </div>
    </ShoppingSheet>
  );
}
