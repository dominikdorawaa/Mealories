export function QuietButton({ label, disabled, onClick }: { label: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className="w-full h-12 rounded-full text-[15px] font-bold text-primary active:opacity-60 transition-opacity disabled:opacity-50">
      {label}
    </button>
  );
}
