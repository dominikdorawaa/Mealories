const EDGE_PX = 12;
const GAP_PX = 14;
const BOTTOM_BAR_PX = 76;
const ARROW_MARGIN_PX = 24;
const WIDE_TARGET_PX = 160;
const WIDE_TARGET_ARROW_PX = 48;

interface Size {
  width: number;
  height: number;
}

interface TargetRect extends Size {
  left: number;
  top: number;
}

interface TipPlacement {
  left: number;
  top: number;
  arrow: number;
  above: boolean;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

export function placeTip(target: TargetRect, bubble: Size, viewport: Size): TipPlacement {
  const pointed = target.left + (target.width > WIDE_TARGET_PX ? WIDE_TARGET_ARROW_PX : target.width / 2);
  const left = clamp(pointed - bubble.width / 2, EDGE_PX, viewport.width - bubble.width - EDGE_PX);
  const below = target.top + target.height + GAP_PX;
  const over = target.top - GAP_PX - bubble.height;
  const above = below + bubble.height > viewport.height - BOTTOM_BAR_PX && over >= EDGE_PX;
  return {
    left,
    top: above ? over : below,
    arrow: clamp(pointed - left, ARROW_MARGIN_PX, bubble.width - ARROW_MARGIN_PX),
    above,
  };
}
