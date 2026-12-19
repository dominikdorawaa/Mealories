import { FEATURE_TIPS, type FeatureTipId } from './featureTips';
import { isTextEntry } from './textEntryFocus';
import { placeTip } from './tipPlacement';

const RING_PX = 4;
const SQUARE_TARGET_RADIUS_PX = 12;
const MISSING_TARGET_CHECK_MS = 250;
const PINNED_POSITIONS = new Set(['fixed', 'sticky']);

const findTarget = (id: FeatureTipId) => document.querySelector<HTMLElement>(`[data-feature-tip="${id}"]`);

function isCovered(target: HTMLElement, { left, top, width, height }: DOMRect): boolean {
  const hit = document.elementFromPoint?.(left + width / 2, top + height / 2) ?? null;
  return hit !== null && !target.contains(hit) && !hit.contains(target);
}

function isOnScreen(target: HTMLElement): boolean {
  const rect = target.getBoundingClientRect();
  const inside = rect.top >= 0 && rect.left >= 0 && rect.bottom <= window.innerHeight && rect.right <= window.innerWidth;
  return inside && !isCovered(target, rect);
}

export function canShowTip(id: FeatureTipId): boolean {
  const { whileTyping, isCard } = FEATURE_TIPS[id];
  const target = findTarget(id);
  if (!target || document.querySelector('[data-scroll-lock]')) return false;
  if (!whileTyping && isTextEntry(document.activeElement)) return false;
  return isCard || isOnScreen(target);
}

export function focusTipTarget(id: FeatureTipId) {
  const target = findTarget(id);
  (target?.closest('button') ?? target)?.focus({ preventScroll: true });
}

function isPinned(target: HTMLElement): boolean {
  for (let element: HTMLElement | null = target; element; element = element.parentElement) {
    if (PINNED_POSITIONS.has(getComputedStyle(element).position)) return true;
  }
  return false;
}

function layerStyle(target: HTMLElement) {
  const pinned = isPinned(target);
  return { pinned, radius: parseFloat(getComputedStyle(target).borderTopLeftRadius) || SQUARE_TARGET_RADIUS_PX };
}

export function followTipTarget(id: FeatureTipId, bubble: HTMLElement, ring: HTMLElement): () => void {
  let frame = 0;
  let timer = 0;
  let followed: HTMLElement | null = null;
  let style = { pinned: false, radius: 0 };

  const follow = () => {
    const target = findTarget(id);
    const rect = target?.getBoundingClientRect();
    const middle = rect ? rect.left + rect.width / 2 : -1;
    const shown = middle >= 0 && middle <= window.innerWidth;
    bubble.hidden = !shown;
    ring.hidden = !shown;
    if (!target || !rect || !shown) {
      timer = window.setTimeout(follow, MISSING_TARGET_CHECK_MS);
      return;
    }
    frame = requestAnimationFrame(follow);

    if (target !== followed) {
      followed = target;
      style = layerStyle(target);
      for (const layer of [bubble, ring]) {
        layer.style.position = style.pinned ? 'fixed' : 'absolute';
        layer.style.zIndex = style.pinned ? '60' : '30';
      }
    }
    const scrollX = style.pinned ? 0 : window.scrollX;
    const scrollY = style.pinned ? 0 : window.scrollY;
    const place = placeTip(
      rect,
      { width: bubble.offsetWidth, height: bubble.offsetHeight },
      { width: document.documentElement.clientWidth, height: window.innerHeight },
    );
    bubble.style.left = `${place.left + scrollX}px`;
    bubble.style.top = `${place.top + scrollY}px`;
    bubble.style.setProperty('--tip-arrow', `${place.arrow}px`);
    bubble.dataset.above = String(place.above);
    ring.style.left = `${rect.left - RING_PX + scrollX}px`;
    ring.style.top = `${rect.top - RING_PX + scrollY}px`;
    ring.style.width = `${rect.width + RING_PX * 2}px`;
    ring.style.height = `${rect.height + RING_PX * 2}px`;
    ring.style.borderRadius = `${Math.min(style.radius, rect.height / 2) + RING_PX}px`;
  };

  follow();
  return () => {
    cancelAnimationFrame(frame);
    window.clearTimeout(timer);
  };
}
