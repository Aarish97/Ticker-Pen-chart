import React, { useEffect, useRef, useState } from 'react';
import {
  formatSignedVolume,
  formatVolume,
  hitTestOrderFlowScene,
  type OrderFlowHoveredLevel,
  type OrderFlowLegendHitBox,
  type OrderFlowLegendToggleKey,
} from '../core';

interface OrderFlowInteractiveOverlayProps {
  coreChart: any;
  container: HTMLDivElement | null;
  active: boolean;
  onToggleLegendOption: (key: OrderFlowLegendToggleKey) => void;
}

interface OverlayHoverState {
  offsetLeft: number;
  offsetTop: number;
  plotWidth: number;
  chartAreaHeight: number;
  level: OrderFlowHoveredLevel | null;
  legend: OrderFlowLegendHitBox | null;
  cursorX: number;
  cursorY: number;
}

function formatImbalanceLabel(imbalance: number): string {
  const pct = Math.round(imbalance * 100);
  if (Math.abs(pct) < 1) return '0% Balanced';
  return `${pct > 0 ? '+' : ''}${pct}% ${pct > 0 ? 'Ask' : 'Bid'}`;
}

/**
 * Interactive overlay for Order Flow charts providing per-level hover inspection tooltips
 * and clickable legend pills without triggering canvas redraws on pointer movement.
 */
export const OrderFlowInteractiveOverlay: React.FC<OrderFlowInteractiveOverlayProps> = ({
  coreChart,
  container,
  active,
  onToggleLegendOption,
}) => {
  const [hover, setHover] = useState<OverlayHoverState | null>(null);
  const toggleCallbackRef = useRef(onToggleLegendOption);
  toggleCallbackRef.current = onToggleLegendOption;
  const pointerDownRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!active || !coreChart || !container) {
      setHover(null);
      return;
    }

    const mainDom: HTMLElement | null =
      (typeof coreChart.getDom === 'function' ? coreChart.getDom('candle_pane', 'main') : null) ||
      container;
    if (!mainDom) return;

    let rafId = 0;
    let lastClientX = 0;
    let lastClientY = 0;
    let prevCursor = mainDom.style.cursor;

    const evaluateHover = (clientX: number, clientY: number) => {
      const mainRect = mainDom.getBoundingClientRect();
      const cRect = container.getBoundingClientRect();
      const relX = clientX - mainRect.left;
      const relY = clientY - mainRect.top;
      if (relX < 0 || relY < 0 || relX > mainRect.width || relY > mainRect.height) {
        mainDom.style.cursor = prevCursor;
        setHover(null);
        return;
      }

      const hit = hitTestOrderFlowScene(coreChart, relX, relY);
      if (!hit) {
        mainDom.style.cursor = prevCursor;
        setHover(null);
        return;
      }

      const offsetLeft = mainRect.left - cRect.left;
      const offsetTop = mainRect.top - cRect.top;

      if (hit.kind === 'legend') {
        mainDom.style.cursor = 'pointer';
        setHover({
          offsetLeft,
          offsetTop,
          plotWidth: mainRect.width,
          chartAreaHeight: hit.chartAreaHeight,
          level: null,
          legend: hit.hit,
          cursorX: relX,
          cursorY: relY,
        });
        return;
      }

      mainDom.style.cursor = prevCursor;
      setHover({
        offsetLeft,
        offsetTop,
        plotWidth: hit.plotWidth,
        chartAreaHeight: hit.chartAreaHeight,
        level: hit.level,
        legend: null,
        cursorX: relX,
        cursorY: relY,
      });
    };

    const handleMouseMove = (e: MouseEvent) => {
      lastClientX = e.clientX;
      lastClientY = e.clientY;
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        evaluateHover(lastClientX, lastClientY);
      });
    };

    const handleMouseDown = (e: MouseEvent) => {
      pointerDownRef.current = { x: e.clientX, y: e.clientY };
    };

    const handleClick = (e: MouseEvent) => {
      const down = pointerDownRef.current;
      pointerDownRef.current = null;
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) return;
      const mainRect = mainDom.getBoundingClientRect();
      const hit = hitTestOrderFlowScene(coreChart, e.clientX - mainRect.left, e.clientY - mainRect.top);
      if (hit?.kind === 'legend') {
        e.stopPropagation();
        toggleCallbackRef.current(hit.hit.key);
        window.requestAnimationFrame(() => evaluateHover(e.clientX, e.clientY));
      }
    };

    const handleLeave = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      mainDom.style.cursor = prevCursor;
      setHover(null);
    };

    mainDom.addEventListener('mousemove', handleMouseMove, { passive: true });
    mainDom.addEventListener('mousedown', handleMouseDown, { passive: true });
    mainDom.addEventListener('click', handleClick);
    mainDom.addEventListener('mouseleave', handleLeave);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      mainDom.style.cursor = prevCursor;
      mainDom.removeEventListener('mousemove', handleMouseMove);
      mainDom.removeEventListener('mousedown', handleMouseDown);
      mainDom.removeEventListener('click', handleClick);
      mainDom.removeEventListener('mouseleave', handleLeave);
    };
  }, [active, coreChart, container]);

  if (!active || !hover) return null;

  const isLight =
    typeof document !== 'undefined' &&
    (document.body.getAttribute('data-chrome-theme') === 'light' ||
      document.documentElement.getAttribute('data-chrome-theme') === 'light');

  if (hover.legend) {
    const leg = hover.legend;
    return (
      <div
        className="orderflow-legend-hover-ring"
        style={{
          position: 'absolute',
          left: `${hover.offsetLeft + leg.x}px`,
          top: `${hover.offsetTop + leg.y}px`,
          width: `${leg.width}px`,
          height: `${leg.height}px`,
          borderRadius: '4px',
          border: `1px solid ${isLight ? 'rgba(19, 23, 34, 0.25)' : 'rgba(209, 212, 220, 0.35)'}`,
          background: isLight ? 'rgba(19, 23, 34, 0.05)' : 'rgba(255, 255, 255, 0.06)',
          pointerEvents: 'none',
          zIndex: 18,
        }}
      />
    );
  }

  const level = hover.level;
  if (!level) return null;

  const rowH = Math.max(4, level.rowBottomY - level.rowTopY);
  const tooltipW = 194;
  const preferRight = level.barLeft + level.barWidth + 10 + tooltipW <= hover.plotWidth - 6;
  const tipLeft = hover.offsetLeft + (preferRight ? level.barLeft + level.barWidth + 10 : Math.max(6, level.barLeft - tooltipW - 10));
  const tipTop = hover.offsetTop + Math.max(8, Math.min(hover.chartAreaHeight - 118, level.rowTopY - 26));
  const decimals = Math.min(8, Math.max(0, level.precision));

  return (
    <>
      <div
        className="orderflow-hovered-row-outline"
        style={{
          position: 'absolute',
          left: `${hover.offsetLeft + level.heatmapLeft}px`,
          top: `${hover.offsetTop + level.rowTopY}px`,
          width: `${level.heatmapWidth}px`,
          height: `${rowH}px`,
          border: `1px solid ${level.isPoc ? '#dfb452' : (isLight ? '#131722' : 'rgba(243, 246, 252, 0.85)')}`,
          boxSizing: 'border-box',
          pointerEvents: 'none',
          zIndex: 18,
        }}
      />
      <div
        className="orderflow-level-tooltip"
        style={{
          position: 'absolute',
          left: `${tipLeft}px`,
          top: `${tipTop}px`,
          width: `${tooltipW}px`,
          padding: '8px 10px',
          borderRadius: '6px',
          background: isLight ? 'rgba(255, 255, 255, 0.96)' : 'rgba(19, 23, 34, 0.94)',
          border: `1px solid ${isLight ? '#d6dae4' : '#2a2e39'}`,
          boxShadow: isLight ? '0 4px 16px rgba(15, 23, 42, 0.14)' : '0 6px 20px rgba(0, 0, 0, 0.45)',
          color: isLight ? '#131722' : '#d1d4dc',
          fontSize: '11px',
          lineHeight: '1.45',
          pointerEvents: 'none',
          zIndex: 25,
          backdropFilter: 'blur(6px)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
          <span style={{ fontWeight: 700, fontSize: '12px' }}>{level.price.toFixed(decimals)}</span>
          {level.isPoc && (
            <span style={{
              fontSize: '9px',
              fontWeight: 700,
              padding: '1px 5px',
              borderRadius: '3px',
              background: 'rgba(223, 180, 82, 0.22)',
              color: isLight ? '#9c6e00' : '#dfb452',
            }}>
              POC
            </span>
          )}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '4px', marginBottom: '4px' }}>
          <div>
            <div style={{ fontSize: '9px', color: '#868993' }}>Bid</div>
            <div style={{ fontWeight: 600, color: isLight ? '#c62828' : '#ff7b86' }}>{formatVolume(level.bid)}</div>
          </div>
          <div>
            <div style={{ fontSize: '9px', color: '#868993' }}>Ask</div>
            <div style={{ fontWeight: 600, color: isLight ? '#00695c' : '#26d9a8' }}>{formatVolume(level.ask)}</div>
          </div>
          <div>
            <div style={{ fontSize: '9px', color: '#868993' }}>Vol</div>
            <div style={{ fontWeight: 600 }}>{formatVolume(level.volume)}</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '10px', borderTop: `1px solid ${isLight ? '#e8ecf2' : '#252936'}`, paddingTop: '4px' }}>
          <span style={{ color: '#868993' }}>
            Imb ({level.imbalanceMode === 'diagonal' ? 'Diag' : 'Horiz'})
          </span>
          <span style={{
            fontWeight: 600,
            color: level.imbalance > 0 ? (isLight ? '#00695c' : '#00e676') : level.imbalance < 0 ? (isLight ? '#c62828' : '#ff5252') : '#868993',
          }}>
            {formatImbalanceLabel(level.imbalance)}
          </span>
        </div>
        {(level.stackedSide || level.unfinishedSide || level.deltaDivergence) && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '5px' }}>
            {level.stackedSide && (
              <span style={{
                fontSize: '9px',
                fontWeight: 600,
                padding: '1px 5px',
                borderRadius: '3px',
                background: level.stackedSide === 'buy' ? 'rgba(0, 230, 118, 0.16)' : 'rgba(255, 82, 82, 0.16)',
                color: level.stackedSide === 'buy' ? (isLight ? '#00695c' : '#00e676') : (isLight ? '#c62828' : '#ff5252'),
              }}>
                Stacked {level.stackedSide === 'buy' ? 'Buy' : 'Sell'}
              </span>
            )}
            {level.unfinishedSide && (
              <span style={{
                fontSize: '9px',
                fontWeight: 600,
                padding: '1px 5px',
                borderRadius: '3px',
                background: 'rgba(255, 171, 64, 0.18)',
                color: isLight ? '#b45309' : '#ffab40',
              }}>
                Unfinished {level.unfinishedSide === 'high' ? 'High' : 'Low'}
              </span>
            )}
            {level.deltaDivergence && (
              <span style={{
                fontSize: '9px',
                fontWeight: 600,
                padding: '1px 5px',
                borderRadius: '3px',
                background: level.deltaDivergence === 'bull' ? 'rgba(0, 230, 118, 0.16)' : 'rgba(255, 82, 82, 0.16)',
                color: level.deltaDivergence === 'bull' ? (isLight ? '#00695c' : '#00e676') : (isLight ? '#c62828' : '#ff5252'),
              }}>
                {level.deltaDivergence === 'bull' ? 'Bull' : 'Bear'} Delta Div ({formatSignedVolume(level.barDelta)})
              </span>
            )}
          </div>
        )}
      </div>
    </>
  );
};
