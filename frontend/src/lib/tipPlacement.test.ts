import { describe, expect, it } from 'vitest';
import { placeTip } from './tipPlacement';

const PHONE = { width: 360, height: 780 };
const BUBBLE = { width: 296, height: 160 };

describe('placeTip', () => {
  it('puts the bubble below the button with the arrow under its middle', () => {
    expect(placeTip({ left: 300, top: 100, width: 40, height: 40 }, BUBBLE, PHONE)).toEqual({ left: 52, top: 154, arrow: 268, above: false });
  });

  it('keeps the bubble and the arrow inside the screen next to the left edge', () => {
    expect(placeTip({ left: 0, top: 100, width: 20, height: 40 }, BUBBLE, PHONE)).toMatchObject({ left: 12, arrow: 24 });
  });

  it('moves the bubble above a button close to the bottom bar', () => {
    expect(placeTip({ left: 300, top: 600, width: 40, height: 40 }, BUBBLE, PHONE)).toMatchObject({ top: 426, above: true });
  });

  it('stays below when there is no room above either', () => {
    expect(placeTip({ left: 300, top: 120, width: 40, height: 40 }, { width: 296, height: 640 }, PHONE)).toMatchObject({ above: false });
  });

  it('points at the beginning of a wide row', () => {
    expect(placeTip({ left: 16, top: 100, width: 328, height: 50 }, BUBBLE, PHONE)).toMatchObject({ left: 12, arrow: 52 });
  });
});
