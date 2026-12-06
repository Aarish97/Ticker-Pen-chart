import { useEffect, useRef } from 'react';

/**
 * Attach a non-passive mouse-wheel listener to an element so scrolling up/down
 * increments or decrements numeric controls cleanly without scrolling the parent modal.
 */
export function useWheelStep(
  onStep: (direction: 1 | -1, shiftKey: boolean) => void
): React.RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement | null>(null);
  const onStepRef = useRef(onStep);
  onStepRef.current = onStep;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      if (e.deltaY === 0) return;
      e.preventDefault();
      e.stopPropagation();
      const direction: 1 | -1 = e.deltaY < 0 ? 1 : -1;
      onStepRef.current(direction, e.shiftKey);
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);

  return ref;
}

/**
 * Step a numeric string/value with clean floating-point rounding.
 */
export function stepNumericValue(
  current: number,
  direction: 1 | -1,
  step: number,
  options?: { min?: number; max?: number; decimals?: number; shiftKey?: boolean }
): number {
  const safeBase = Number.isFinite(current) ? current : 0;
  const mult = options?.shiftKey ? 5 : 1;
  let next = safeBase + direction * step * mult;
  if (typeof options?.min === 'number') next = Math.max(options.min, next);
  if (typeof options?.max === 'number') next = Math.min(options.max, next);
  const inferredDecimals =
    options?.decimals !== undefined
      ? options.decimals
      : (step.toString().split('.')[1] || '').length;
  if (inferredDecimals > 0) {
    const factor = Math.pow(10, inferredDecimals);
    return Math.round(next * factor) / factor;
  }
  return Math.round(next);
}
