const PAPER = '#f1ead8';
const INK = '#3c4a66';
const DISH = '#b8472f';
const TABLE = '#d98b5f';
const CREAM = '#f6e3c5';

const SHEET = { fill: PAPER, stroke: INK, strokeOpacity: 0.35 };

const ART = {
  notebook: (
    <g transform="rotate(-7 32 32)">
      <rect x="13" y="6" width="38" height="52" rx="5" {...SHEET} />
      <path d="M21 6v52" stroke="#e39a8a" strokeWidth="1.5" />
      <path d="M25 17c5-3 8 3 12 0s6 1 10 0M25 26c4-2 6 2 9 0s7 1 11 0M25 35c5-2 7 2 12 0s5 1 9 0M25 44c3-2 6 2 10 0" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" />
    </g>
  ),
  notes: (
    <>
      <rect x="15" y="4" width="34" height="56" rx="7" fill={INK} />
      <rect x="19" y="9" width="26" height="46" rx="4" fill="#f2cf63" />
      <path d="M24 19h10M24 28h16M24 36h16M24 44h11" stroke={INK} strokeWidth="2.5" strokeLinecap="round" />
    </>
  ),
  gallery: (
    <>
      <g transform="rotate(9 36 32)">
        <rect x="22" y="8" width="32" height="46" rx="6" fill="#7fae5e" />
      </g>
      <g transform="rotate(-5 28 32)">
        <rect x="11" y="8" width="34" height="48" rx="6" {...SHEET} />
        <rect x="15" y="12" width="26" height="24" rx="3" fill={TABLE} />
        <circle cx="28" cy="24" r="9" fill={CREAM} />
        <circle cx="28" cy="24" r="5.5" fill={DISH} />
        <path d="M16 42h22M16 49h15" stroke={INK} strokeWidth="2.5" strokeLinecap="round" />
      </g>
    </>
  ),
  link: (
    <>
      <rect x="4" y="11" width="56" height="43" rx="7" {...SHEET} />
      <rect x="9" y="16" width="46" height="9" rx="4.5" fill={INK} />
      <path d="M14 20.500h22" stroke="#9fd49a" strokeWidth="2.5" strokeLinecap="round" />
      <rect x="9" y="30" width="20" height="18" rx="3" fill={TABLE} />
      <circle cx="19" cy="39" r="6" fill={CREAM} />
      <path d="M35 33h19M35 40h14M35 47h17" stroke={INK} strokeWidth="2.5" strokeLinecap="round" />
    </>
  ),
  pdf: (
    <>
      <path d="M18 5h20l13 13v36a5 5 0 0 1-5 5H18a5 5 0 0 1-5-5V10a5 5 0 0 1 5-5z" {...SHEET} />
      <path d="M38 5l13 13h-9a4 4 0 0 1-4-4z" fill="#cfc5ab" />
      <path d="M20 25h24M20 32h24" stroke={INK} strokeWidth="2.5" strokeLinecap="round" />
      <rect x="20" y="39" width="24" height="13" rx="3" fill={DISH} />
      <path d="M25 45.500h14" stroke={PAPER} strokeWidth="2.5" strokeLinecap="round" />
    </>
  ),
};

export type ImportArt = keyof typeof ART;

export function ImportSourceArt({ name }: { name: ImportArt }) {
  return <svg aria-hidden="true" viewBox="0 0 64 64" className="w-14 h-14 shrink-0">{ART[name]}</svg>;
}
