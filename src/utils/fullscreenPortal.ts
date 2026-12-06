import { useState, useEffect } from 'react';

const FULLSCREEN_CHANGE_EVENTS = [
  'fullscreenchange',
  'webkitfullscreenchange',
  'mozfullscreenchange',
  'MSFullscreenChange',
] as const;

/**
 * Returns the active fullscreen element across standard and vendor-prefixed APIs.
 */
export function getFullscreenElement(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  return (
    (document.fullscreenElement as HTMLElement | null) ||
    ((document as any).webkitFullscreenElement as HTMLElement | null) ||
    ((document as any).mozFullScreenElement as HTMLElement | null) ||
    ((document as any).msFullscreenElement as HTMLElement | null) ||
    null
  );
}

/**
 * Resolves the element that should host fixed popovers, dropdowns, and modals.
 * Inside browser fullscreen, elements mounted on document.body sit behind the
 * top-layer fullscreen element, so portals must mount inside fullscreenElement.
 */
export function getPortalContainer(fallback?: HTMLElement | null): HTMLElement {
  return getFullscreenElement() || fallback || document.body;
}

/**
 * Ensures an imperative DOM menu element is attached to the active portal host
 * (fullscreen root when active, otherwise its normal container / document.body).
 */
export function ensureMountedInPortalHost(
  element: HTMLElement | null | undefined,
  fallback?: HTMLElement | null
): void {
  if (!element) return;
  const host = getPortalContainer(fallback);
  if (element.parentElement !== host) {
    host.appendChild(element);
  }
}

/**
 * Resolves the workspace root container to fullscreen so the top toolbar,
 * drawing sidebar, overlays, position controls, and all chart panes stay visible.
 */
export function resolveFullscreenTarget(chartContainer?: HTMLElement | null): HTMLElement {
  if (chartContainer) {
    const wrapper = chartContainer.closest('.trading-chart-wrapper, .layout-container') as HTMLElement | null;
    if (wrapper) return wrapper;
    if (chartContainer.parentElement) return chartContainer.parentElement;
    return chartContainer;
  }
  return document.documentElement;
}

/**
 * Requests or exits browser fullscreen across standard and vendor-prefixed APIs.
 */
export function toggleElementFullscreen(target: HTMLElement | null | undefined): void {
  if (typeof document === 'undefined') return;
  const activeFs = getFullscreenElement();
  if (activeFs) {
    const exit =
      document.exitFullscreen ||
      (document as any).webkitExitFullscreen ||
      (document as any).mozCancelFullScreen ||
      (document as any).msExitFullscreen;
    if (typeof exit === 'function') {
      Promise.resolve(exit.call(document)).catch(() => {});
    }
    return;
  }

  const el = target || document.documentElement;
  const request =
    el.requestFullscreen ||
    (el as any).webkitRequestFullscreen ||
    (el as any).mozRequestFullScreen ||
    (el as any).msRequestFullscreen;
  if (typeof request === 'function') {
    Promise.resolve(request.call(el)).catch(() => {});
  }
}

/**
 * React hook returning the active portal container and re-rendering automatically
 * whenever the browser enters or exits fullscreen mode.
 */
export function usePortalContainer(fallback?: HTMLElement | null): HTMLElement | null {
  const [target, setTarget] = useState<HTMLElement | null>(() =>
    typeof document === 'undefined' ? null : getPortalContainer(fallback)
  );

  useEffect(() => {
    const syncTarget = () => {
      setTarget(getPortalContainer(fallback));
    };
    syncTarget();
    FULLSCREEN_CHANGE_EVENTS.forEach((evt) => document.addEventListener(evt, syncTarget));
    return () => {
      FULLSCREEN_CHANGE_EVENTS.forEach((evt) => document.removeEventListener(evt, syncTarget));
    };
  }, [fallback]);

  return target;
}
