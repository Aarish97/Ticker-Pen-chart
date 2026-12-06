export interface AxisPillSpan {
  top: number;
  bottom: number;
}

/**
 * Computes occlusion style (visibility/clipPath) for non-priority Y-axis price tags
 * so the Live Price Label always renders cleanly in front without overlap flicker.
 */
export function getAxisTagOcclusionStyle(
  tagY: number,
  livePillSpan: AxisPillSpan | null
): { opacity: number; zIndex: number; clipPath?: string } {
  if (!livePillSpan) {
    return { opacity: 1, zIndex: 35 };
  }
  const TAG_HALF_H = 9.5;
  const tagTop = tagY - TAG_HALF_H;
  const tagBottom = tagY + TAG_HALF_H;

  if (livePillSpan.bottom <= tagTop || livePillSpan.top >= tagBottom) {
    return { opacity: 1, zIndex: 35 };
  }
  if (livePillSpan.top <= tagTop + 1 && livePillSpan.bottom >= tagBottom - 1) {
    return { opacity: 0, zIndex: 35 };
  }
  if (livePillSpan.top > tagTop + 1 && livePillSpan.bottom >= tagBottom - 1) {
    const clipBottom = Math.max(0, Math.ceil(tagBottom - livePillSpan.top));
    return { opacity: 1, zIndex: 35, clipPath: `inset(0 0 ${clipBottom}px 0)` };
  }
  if (livePillSpan.top <= tagTop + 1 && livePillSpan.bottom < tagBottom - 1) {
    const clipTop = Math.max(0, Math.ceil(livePillSpan.bottom - tagTop));
    return { opacity: 1, zIndex: 35, clipPath: `inset(${clipTop}px 0 0 0)` };
  }
  return { opacity: 0, zIndex: 35 };
}

/**
 * Estimates the vertical pixel span of the canvas Live Price Label (including extendTexts)
 * on `candle_pane` so DOM Y-axis price tags yield cleanly behind it.
 */
export function computeLivePricePillSpan(
  chartInstance: any,
  livePrice: number | null,
  liveCandle: any,
  priceToY: (price: number) => number | null
): AxisPillSpan | null {
  if (!chartInstance || livePrice === null) return null;
  const liveY = priceToY(livePrice);
  if (liveY === null) return null;
  try {
    const chartStore = chartInstance.getChartStore?.() || chartInstance._chartStore;
    const styles = chartStore?.getStyles?.() || chartInstance.getStyles?.();
    const priceMarkStyles = styles?.candle?.priceMark;
    const lastStyles = priceMarkStyles?.last;
    if (priceMarkStyles?.show === false || lastStyles?.show === false || lastStyles?.text?.show === false) {
      return null;
    }
    const fontSize = lastStyles?.text?.size || 11;
    const pillHeight = Math.round(fontSize + 8);
    let top = Math.round(liveY - pillHeight / 2);
    let bottom = top + pillHeight;

    const formatExtendText = chartStore?.getInnerFormatter?.()?.formatExtendText;
    if (liveCandle && Array.isArray(lastStyles?.extendTexts) && typeof formatExtendText === 'function') {
      lastStyles.extendTexts.forEach((item: any, index: number) => {
        if (!item?.show) return;
        const text = formatExtendText({ type: 'last_price', data: liveCandle, index });
        if (text && text.length > 0) {
          const extH = Math.round((item.size || 10) + 4);
          if (item.position === 'above_price') {
            top -= extH + 2;
          } else {
            bottom += extH + 2;
          }
        }
      });
    }

    return { top, bottom };
  } catch {
    return null;
  }
}
