const CREAM = '#f3ead6';

const ART = {
  notebook: {
    background: CREAM,
    shapes: (
      <>
        <path d="M22 0v84" stroke="#dc8f7f" strokeWidth="2" />
        <path d="M34 28h34M34 42h26M34 56h31" stroke="#5a6b8c" strokeWidth="4" strokeLinecap="round" />
      </>
    ),
  },
  gallery: {
    background: '#cf8058',
    shapes: (
      <>
        <circle cx="42" cy="42" r="25" fill={CREAM} />
        <circle cx="42" cy="42" r="15" fill="#7c9b62" />
      </>
    ),
  },
  link: {
    background: '#4f7f86',
    shapes: <path d="M34 27l25 15-25 15z" fill={CREAM} stroke={CREAM} strokeWidth="5" strokeLinejoin="round" />,
  },
  pdf: {
    background: '#a9483a',
    shapes: (
      <>
        <path d="M22 20h26l16 16v48H22z" fill={CREAM} />
        <path d="M48 20v16h16z" fill="#d9c9a8" />
        <path d="M32 50h22M32 62h22" stroke="#a9483a" strokeWidth="4" strokeLinecap="round" />
      </>
    ),
  },
};

export type ImportArt = keyof typeof ART;

export function ImportSourceArt({ name }: { name: ImportArt }) {
  const { background, shapes } = ART[name];
  return (
    <svg aria-hidden="true" viewBox="0 0 84 84" preserveAspectRatio="xMidYMid slice" className="w-[84px] self-stretch shrink-0" style={{ background }}>
      {shapes}
    </svg>
  );
}
