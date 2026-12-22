interface AddFieldProps {
  label: string;
  onClick: () => void;
  isToday: boolean;
  isCopyMode: boolean;
  copyLabel: string;
  isSelected: boolean;
  disabled: boolean;
  compact: boolean;
}

export function AddField({ label, onClick, isToday, isCopyMode, copyLabel, isSelected, disabled, compact }: AddFieldProps) {
  if (compact) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={label}
        className={`relative flex-1 min-h-[30px] w-full rounded-2xl border border-dashed flex items-center justify-center transition-colors active:scale-[0.97] before:absolute before:-inset-y-2 before:inset-x-0 before:content-[''] ${disabled ? 'opacity-30 pointer-events-none' : ''} ${isToday ? 'border-today/30 text-primary hover:bg-today/[0.06]' : 'border-outline-variant/25 text-on-surface-variant hover:bg-surface-container-low'}`}
      >
        <span aria-hidden="true" className={`w-[22px] h-[22px] rounded-full flex items-center justify-center ${isToday ? 'bg-today/15' : 'bg-surface-container-highest'}`}>
          <span className="material-symbols-outlined text-[15px]">add</span>
        </span>
      </button>
    );
  }
  const tone = isSelected
    ? 'border-solid border-primary bg-primary/10 ring-2 ring-primary text-primary'
    : isToday
      ? 'border-today/30 bg-today/[0.05] text-primary hover:bg-today/10'
      : 'border-outline-variant/25 bg-surface-container-low text-on-surface-variant hover:bg-surface-container';
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={isCopyMode ? isSelected : undefined}
      className={`flex-1 min-h-[56px] w-full rounded-2xl border border-dashed flex flex-col items-center justify-center gap-1.5 px-1 py-2 transition-colors active:scale-[0.98] ${disabled ? 'opacity-30 pointer-events-none' : ''} ${tone}`}
    >
      <span className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${isToday || isSelected ? 'bg-today/15' : 'bg-surface-container-highest'}`}>
        <span className="material-symbols-outlined text-[17px]">{isCopyMode ? (isSelected ? 'check' : 'file_copy') : 'add'}</span>
      </span>
      <span className="text-[10.5px] font-semibold leading-tight text-center">{isCopyMode ? copyLabel : label}</span>
    </button>
  );
}
