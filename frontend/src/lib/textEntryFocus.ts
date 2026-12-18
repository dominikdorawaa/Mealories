import { useSyncExternalStore } from 'react';

const NON_TEXT_INPUT_TYPES = new Set(['button', 'checkbox', 'color', 'file', 'hidden', 'image', 'radio', 'range', 'reset', 'submit']);
const KEYBOARD_MIN_HEIGHT_PX = 120;

let lowestViewport = { width: 0, height: 0 };

export function isTextEntry(element: Element | null): boolean {
  if (!(element instanceof HTMLElement)) return false;
  if (element instanceof HTMLTextAreaElement) return !element.readOnly;
  if (element instanceof HTMLInputElement) return !element.readOnly && !NON_TEXT_INPUT_TYPES.has(element.type);
  return element.isContentEditable === true;
}

function viewportSize() {
  const viewport = window.visualViewport;
  if (!viewport) return { width: window.innerWidth, height: window.innerHeight };
  return { width: Math.round(viewport.width * viewport.scale), height: viewport.height * viewport.scale };
}

function isTyping(): boolean {
  const keyboardClosed = viewportSize().height - lowestViewport.height >= KEYBOARD_MIN_HEIGHT_PX;
  return isTextEntry(document.activeElement) && !keyboardClosed;
}

function subscribe(onChange: () => void): () => void {
  const restart = () => {
    lowestViewport = viewportSize();
    onChange();
  };
  const onResize = () => {
    const size = viewportSize();
    if (size.width !== lowestViewport.width || size.height < lowestViewport.height) lowestViewport = size;
    onChange();
  };
  const observer = new MutationObserver(onChange);
  const viewport = window.visualViewport ?? window;

  restart();
  document.addEventListener('focusin', restart);
  document.addEventListener('focusout', onChange);
  viewport.addEventListener('resize', onResize);
  observer.observe(document.body, { childList: true, subtree: true });
  return () => {
    document.removeEventListener('focusin', restart);
    document.removeEventListener('focusout', onChange);
    viewport.removeEventListener('resize', onResize);
    observer.disconnect();
  };
}

export function useTyping(): boolean {
  return useSyncExternalStore(subscribe, isTyping);
}
