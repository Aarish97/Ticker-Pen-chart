export type PanelCategory = 'menu' | 'modal' | 'subdropdown';

interface ClosePanelsDetail {
  except: string;
  category: PanelCategory;
}

const CLOSE_OTHER_PANELS_EVENT = 'tickerpen-close-other-panels';

/**
 * Notify all open floating panels, menus, popovers, and modals to close
 * when another panel is opened.
 */
export function announcePanelOpen(panelId: string, category: PanelCategory = 'menu'): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<ClosePanelsDetail>(CLOSE_OTHER_PANELS_EVENT, {
      detail: { except: panelId, category },
    })
  );
}

/**
 * Close every registered floating panel/popover/modal (e.g., on Escape or programmatic reset).
 */
export function closeAllPanels(): void {
  announcePanelOpen('__none__', 'modal');
}

/**
 * Subscribe a panel/menu/modal to automatically close when another incompatible panel opens.
 * Nested `subdropdown` controls (like selects/color pickers inside a modal) do not dismiss parent modals.
 */
export function subscribeCloseOtherPanels(
  panelId: string,
  category: PanelCategory,
  onClose: () => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const handler = (event: Event) => {
    const detail = (event as CustomEvent<ClosePanelsDetail>).detail;
    if (!detail || detail.except === panelId) return;
    if (category !== 'subdropdown' && detail.category === 'subdropdown') return;
    onClose();
  };

  window.addEventListener(CLOSE_OTHER_PANELS_EVENT, handler);
  return () => window.removeEventListener(CLOSE_OTHER_PANELS_EVENT, handler);
}
