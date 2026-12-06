import { useEffect, useRef, type RefObject } from 'react';

/**
 * Attach a non-passive wheel listener so scrolling over a numeric input increments/decrements
 * cleanly without bubbling scroll/zoom events to the modal body or chart canvas.
 */
export function useWheelNumberStep(
  targetRef: RefObject<HTMLElement | null>,
  onWheelStep: (direction: 1 | -1, shiftKey: boolean) => void
): void {
  const callbackRef = useRef(onWheelStep);
  callbackRef.current = onWheelStep;
  const attachedElRef = useRef<HTMLElement | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const nextEl = targetRef.current;
    if (nextEl === attachedElRef.current) return;
    if (cleanupRef.current) {
      cleanupRef.current();
      cleanupRef.current = null;
    }
    attachedElRef.current = nextEl;
    if (!nextEl) return;

    const handleWheel = (e: WheelEvent) => {
      if (e.deltaY === 0) return;
      e.preventDefault();
      e.stopPropagation();
      callbackRef.current(e.deltaY < 0 ? 1 : -1, e.shiftKey);
    };
    nextEl.addEventListener('wheel', handleWheel, { passive: false });
    cleanupRef.current = () => {
      nextEl.removeEventListener('wheel', handleWheel);
    };
  });

  useEffect(() => {
    return () => {
      if (cleanupRef.current) {
        cleanupRef.current();
        cleanupRef.current = null;
      }
      attachedElRef.current = null;
    };
  }, []);
}
