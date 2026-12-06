import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  buildLayoutIconSvg,
  getArrangePresetsForCount,
  getDefaultLayoutForCount,
  getLayoutKeyForMatrix,
  getLayoutSpec,
  type LayoutSpec,
} from '../utils/layoutPresets';
import {
  getLayoutSyncState,
  LAYOUT_SYNC_OPTIONS,
  setLayoutSyncFlag,
  subscribeLayoutSync,
  type LayoutSyncKey,
  type LayoutSyncState,
} from '../utils/layoutSyncManager';
import { announcePanelOpen, subscribeCloseOtherPanels } from '../utils/panelCoordinator';
import { isLightChrome, subscribeChromeTheme } from '../utils/themeManager';
import { usePortalContainer } from '../utils/fullscreenPortal';
import { isShortcutRecording } from '../utils/shortcutManager';

export interface LayoutPickerPopoverProps {
  currentLayout: string;
  onSelectLayout: (layoutKey: string) => void;
  onToggleSyncFlag?: (key: LayoutSyncKey, enabled: boolean) => void;
}

interface AnchorRect {
  top: number;
  left: number;
  right: number;
  bottom: number;
}

const InfoCircleIcon: React.FC<{ color: string }> = ({ color }) => (
  <svg
    width="13"
    height="13"
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{ display: 'block', pointerEvents: 'none', flexShrink: 0 }}
  >
    <circle cx="12" cy="12" r="10" />
    <line x1="12" y1="16" x2="12" y2="12" />
    <line x1="12" y1="8" x2="12.01" y2="8" />
  </svg>
);

interface MatrixPreviewBox {
  num: number;
  left: number;
  top: number;
  width: number;
  height: number;
}

const MATRIX_CELL_SIZE = 38;
const MATRIX_CELL_GAP = 8;
const MATRIX_CELL_PITCH = MATRIX_CELL_SIZE + MATRIX_CELL_GAP;

function computeMatrixPreviewBoxes(spec: LayoutSpec): MatrixPreviewBox[] {
  const targetCols = spec.gridCols <= 4 ? spec.gridCols : Math.max(1, Math.min(4, spec.cols));
  const targetRows = spec.gridRows <= 4 ? spec.gridRows : Math.max(1, Math.min(4, spec.rows));
  const trackW = targetCols * MATRIX_CELL_PITCH;
  const trackH = targetRows * MATRIX_CELL_PITCH;

  const rawBoxes: MatrixPreviewBox[] = spec.cells.map((cell, idx) => {
    const num = spec.isMatrixRect
      ? (cell.colStart - 1) * spec.rows + cell.rowStart
      : idx + 1;
    const x0 = ((cell.colStart - 1) / spec.gridCols) * trackW;
    const x1 = ((cell.colStart - 1 + cell.colSpan) / spec.gridCols) * trackW - MATRIX_CELL_GAP;
    const y0 = ((cell.rowStart - 1) / spec.gridRows) * trackH;
    const y1 = ((cell.rowStart - 1 + cell.rowSpan) / spec.gridRows) * trackH - MATRIX_CELL_GAP;
    return {
      num,
      left: Number(x0.toFixed(2)),
      top: Number(y0.toFixed(2)),
      width: Number(Math.max(10, x1 - x0).toFixed(2)),
      height: Number(Math.max(10, y1 - y0).toFixed(2)),
    };
  });

  rawBoxes.sort((a, b) => a.num - b.num);
  return rawBoxes;
}

export const LayoutPickerPopover: React.FC<LayoutPickerPopoverProps> = ({
  currentLayout,
  onSelectLayout,
  onToggleSyncFlag,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [anchorRect, setAnchorRect] = useState<AnchorRect | null>(null);
  const [hoverCell, setHoverCell] = useState<{ row: number; col: number } | null>(null);
  const [hoveredArrangeKey, setHoveredArrangeKey] = useState<string | null>(null);
  const [hoveredInfoKey, setHoveredInfoKey] = useState<string | null>(null);
  const [syncState, setSyncState] = useState<LayoutSyncState>(() => getLayoutSyncState());
  const [isLight, setIsLight] = useState<boolean>(() => isLightChrome());
  const popoverRef = useRef<HTMLDivElement>(null);
  const anchorElRef = useRef<HTMLElement | null>(null);
  const lastBoxRectsRef = useRef<Array<{ left: number; top: number; width: number; height: number }>>([]);
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;
  const portalContainer = usePortalContainer();

  const closePopover = () => {
    setIsOpen(false);
    setHoverCell(null);
    setHoveredArrangeKey(null);
    setHoveredInfoKey(null);
    window.dispatchEvent(new CustomEvent('layout-picker-visibility', { detail: { open: false } }));
  };

  useEffect(() => {
    const unsubSync = subscribeLayoutSync((next) => setSyncState(next));
    const unsubTheme = subscribeChromeTheme((eff) => setIsLight(eff === 'light'));
    const unsubPanel = subscribeCloseOtherPanels('layout', 'menu', closePopover);

    const handleToggle = (ev: Event) => {
      const detail = (ev as CustomEvent<{ anchorEl?: HTMLElement }>).detail;
      const anchorEl =
        detail?.anchorEl ||
        (document.querySelector('.custom-layout-main-btn') as HTMLElement | null);
      anchorElRef.current = anchorEl;
      const nextOpen = !isOpenRef.current;
      if (nextOpen) {
        announcePanelOpen('layout', 'menu');
        if (anchorEl) {
          const r = anchorEl.getBoundingClientRect();
          setAnchorRect({ top: r.top, left: r.left, right: r.right, bottom: r.bottom });
        } else {
          setAnchorRect({ top: 42, left: window.innerWidth - 480, right: window.innerWidth - 40, bottom: 42 });
        }
        setIsOpen(true);
        window.dispatchEvent(new CustomEvent('layout-picker-visibility', { detail: { open: true } }));
      } else {
        closePopover();
      }
    };

    window.addEventListener('toggle-layout-picker', handleToggle);
    return () => {
      unsubSync();
      unsubTheme();
      unsubPanel();
      window.removeEventListener('toggle-layout-picker', handleToggle);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const updatePosition = () => {
      if (anchorElRef.current) {
        const r = anchorElRef.current.getBoundingClientRect();
        setAnchorRect({ top: r.top, left: r.left, right: r.right, bottom: r.bottom });
      }
    };

    const handleDocClick = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (popoverRef.current?.contains(target)) return;
      if (anchorElRef.current?.contains(target)) return;
      closePopover();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isShortcutRecording()) return;
      if (e.key === 'Escape') {
        closePopover();
      }
    };

    window.addEventListener('resize', updatePosition);
    document.addEventListener('mousedown', handleDocClick, true);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', updatePosition);
      document.removeEventListener('mousedown', handleDocClick, true);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const activeSpec = getLayoutSpec(currentLayout);
  const arrangePresets = getArrangePresetsForCount(activeSpec.count);

  const hoveredMatrixSpec = hoverCell
    ? getLayoutSpec(getLayoutKeyForMatrix(hoverCell.row + 1, hoverCell.col + 1))
    : null;
  const hoveredPresetSpec = hoveredArrangeKey ? getLayoutSpec(hoveredArrangeKey) : null;
  const displaySpec = hoveredMatrixSpec || hoveredPresetSpec || activeSpec;
  const previewBoxes = computeMatrixPreviewBoxes(displaySpec);

  const prevBoxesKeyRef = useRef<string>('');
  useEffect(() => {
    if (!isOpen) return;
    if (prevBoxesKeyRef.current !== displaySpec.key) {
      prevBoxesKeyRef.current = displaySpec.key;
      previewBoxes.forEach((box, i) => {
        lastBoxRectsRef.current[i] = {
          left: box.left,
          top: box.top,
          width: box.width,
          height: box.height,
        };
      });
    }
  });

  if (!isOpen) return null;

  const dimensionLabel = displaySpec.isMatrixRect
    ? `${displaySpec.rows} × ${displaySpec.cols}`
    : '\u00A0';

  const panelWidth = 472;
  const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const rawLeft = anchorRect ? anchorRect.right - panelWidth : viewportWidth - panelWidth - 20;
  const clampedLeft = Math.max(8, Math.min(viewportWidth - panelWidth - 8, rawLeft));
  const topPos = anchorRect ? Math.min((typeof window !== 'undefined' ? window.innerHeight : 900) - 445, anchorRect.bottom + 6) : 44;

  const bg = isLight ? '#ffffff' : '#1e2026';
  const borderColor = isLight ? '#e0e3eb' : '#2f333d';
  const textPrimary = isLight ? '#131722' : '#d1d4dc';
  const textMuted = isLight ? '#787b86' : '#868993';
  const dividerColor = isLight ? '#e6e8ef' : '#2c303a';
  const inactiveCellBg = isLight ? '#e9ecf2' : '#40434e';
  const activeCellBg = isLight ? '#2962ff' : '#f4f6fa';
  const activeCellText = isLight ? '#ffffff' : '#131722';
  const stepperBtnBorder = isLight ? '#cfd4e0' : '#464a56';
  const toggleOffBg = isLight ? '#d1d4dc' : '#4f5461';

  const applyLayoutAndClose = (nextKey: string) => {
    onSelectLayout(nextKey);
    closePopover();
  };

  const handleStepCount = (delta: number) => {
    const nextCount = Math.max(1, Math.min(16, activeSpec.count + delta));
    if (nextCount === activeSpec.count) return;
    onSelectLayout(getDefaultLayoutForCount(nextCount));
  };

  const handleToggleSync = (key: LayoutSyncKey) => {
    const nextEnabled = !syncState[key];
    const next = setLayoutSyncFlag(key, nextEnabled);
    setSyncState(next);
    onToggleSyncFlag?.(key, nextEnabled);
  };

  const popoverNode = (
    <div
      ref={popoverRef}
      className="custom-layout-picker-popover"
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      style={{
        position: 'fixed',
        top: `${Math.max(8, topPos)}px`,
        left: `${clampedLeft}px`,
        width: `${panelWidth}px`,
        maxWidth: 'calc(100vw - 16px)',
        backgroundColor: bg,
        border: `1px solid ${borderColor}`,
        borderRadius: '10px',
        boxShadow: isLight ? '0 12px 32px rgba(0, 0, 0, 0.14)' : '0 14px 36px rgba(0, 0, 0, 0.72)',
        padding: '18px 20px',
        boxSizing: 'border-box',
        zIndex: 1000020,
        display: 'flex',
        flexDirection: 'row',
        gap: '20px',
        color: textPrimary,
        fontFamily: "'Rubik', sans-serif",
        userSelect: 'none',
      }}
    >
      {/* Left Column: Layout Matrix, Stepper, and Arrange Presets */}
      <div style={{ width: '194px', flexShrink: 0, display: 'flex', flexDirection: 'column' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            marginBottom: '12px',
            position: 'relative',
          }}
        >
          <span
            style={{
              fontSize: '11px',
              fontWeight: 600,
              letterSpacing: '0.06em',
              color: textMuted,
              textTransform: 'uppercase',
            }}
          >
            LAYOUT
          </span>
          <span
            title="Select grid dimensions up to 4 × 4 (16 charts) or adjust chart count below"
            onMouseEnter={() => setHoveredInfoKey('layout_header')}
            onMouseLeave={() => setHoveredInfoKey(null)}
            style={{ display: 'inline-flex', alignItems: 'center', cursor: 'help', opacity: 0.85 }}
          >
            <InfoCircleIcon color={textMuted} />
          </span>
          {hoveredInfoKey === 'layout_header' && (
            <div
              style={{
                position: 'absolute',
                top: '20px',
                left: 0,
                background: isLight ? '#1e222d' : '#131722',
                color: '#f0f3fa',
                fontSize: '11px',
                lineHeight: 1.35,
                padding: '6px 8px',
                borderRadius: '5px',
                border: `1px solid ${borderColor}`,
                boxShadow: '0 4px 12px rgba(0,0,0,0.45)',
                width: '190px',
                zIndex: 10,
                pointerEvents: 'none',
              }}
            >
              Hover and click to pick any grid up to 4 × 4 (16 charts).
            </div>
          )}
        </div>

        {/* 4x4 Interactive Grid Selector with Animated Floating Boxes Overlay */}
        <div
          className="layout-matrix-wrapper"
          onMouseLeave={() => setHoverCell(null)}
          style={{
            position: 'relative',
            width: `${4 * MATRIX_CELL_SIZE + 3 * MATRIX_CELL_GAP}px`,
            height: `${4 * MATRIX_CELL_SIZE + 3 * MATRIX_CELL_GAP}px`,
          }}
        >
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(4, ${MATRIX_CELL_SIZE}px)`,
              gridTemplateRows: `repeat(4, ${MATRIX_CELL_SIZE}px)`,
              gap: `${MATRIX_CELL_GAP}px`,
            }}
          >
            {Array.from({ length: 16 }, (_, idx) => {
              const row = Math.floor(idx / 4);
              const col = idx % 4;
              return (
                <button
                  key={idx}
                  type="button"
                  aria-label={`Grid ${row + 1} x ${col + 1}`}
                  data-matrix-row={row + 1}
                  data-matrix-col={col + 1}
                  onMouseEnter={() => setHoverCell({ row, col })}
                  onClick={() => applyLayoutAndClose(getLayoutKeyForMatrix(row + 1, col + 1))}
                  style={{
                    width: `${MATRIX_CELL_SIZE}px`,
                    height: `${MATRIX_CELL_SIZE}px`,
                    borderRadius: '6px',
                    border: 'none',
                    backgroundColor: inactiveCellBg,
                    color: 'transparent',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    padding: 0,
                    outline: 'none',
                  }}
                />
              );
            })}
          </div>

          <div
            className="layout-preview-boxes-overlay"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%',
              height: '100%',
              pointerEvents: 'none',
            }}
          >
            {Array.from({ length: 16 }, (_, slotIdx) => {
              const box = previewBoxes[slotIdx];
              const isVisible = Boolean(box);
              const fallbackCol = slotIdx % 4;
              const fallbackRow = Math.floor(slotIdx / 4);
              const fallbackRect = lastBoxRectsRef.current[slotIdx] || {
                left: fallbackCol * MATRIX_CELL_PITCH,
                top: fallbackRow * MATRIX_CELL_PITCH,
                width: MATRIX_CELL_SIZE,
                height: MATRIX_CELL_SIZE,
              };
              const left = box ? box.left : fallbackRect.left;
              const top = box ? box.top : fallbackRect.top;
              const width = box ? box.width : fallbackRect.width;
              const height = box ? box.height : fallbackRect.height;
              const minDim = Math.min(width, height);

              return (
                <div
                  key={slotIdx}
                  className="layout-preview-box"
                  data-preview-num={box ? box.num : undefined}
                  aria-hidden={!isVisible}
                  style={{
                    position: 'absolute',
                    left: `${left}px`,
                    top: `${top}px`,
                    width: `${width}px`,
                    height: `${height}px`,
                    borderRadius: '6px',
                    backgroundColor: activeCellBg,
                    color: activeCellText,
                    fontSize: minDim < 28 ? '10px' : '12px',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    opacity: isVisible ? 1 : 0,
                    transform: isVisible ? 'scale(1)' : 'scale(0.65)',
                    boxShadow: isLight
                      ? '0 1px 4px rgba(41, 98, 255, 0.25)'
                      : '0 1px 4px rgba(0, 0, 0, 0.35)',
                    transition:
                      'left 0.24s cubic-bezier(0.22, 1, 0.36, 1), ' +
                      'top 0.24s cubic-bezier(0.22, 1, 0.36, 1), ' +
                      'width 0.24s cubic-bezier(0.22, 1, 0.36, 1), ' +
                      'height 0.24s cubic-bezier(0.22, 1, 0.36, 1), ' +
                      'transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), ' +
                      'opacity 0.16s ease, ' +
                      'background-color 0.15s ease',
                    willChange: 'left, top, width, height, opacity, transform',
                  }}
                >
                  {box ? box.num : ''}
                </div>
              );
            })}
          </div>
        </div>

        <div
          className="layout-matrix-dimension-label"
          style={{
            marginTop: '10px',
            minHeight: '19px',
            lineHeight: '19px',
            fontSize: '12.5px',
            color: textMuted,
            fontWeight: 500,
          }}
        >
          {dimensionLabel}
        </div>

        <div style={{ height: '1px', backgroundColor: dividerColor, margin: '12px 0' }} />

        {/* Chart Count Stepper: - N Charts + */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
          }}
        >
          <button
            type="button"
            aria-label="Decrease charts"
            disabled={activeSpec.count <= 1}
            onClick={() => handleStepCount(-1)}
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '6px',
              border: `1px solid ${stepperBtnBorder}`,
              backgroundColor: 'transparent',
              color: activeSpec.count <= 1 ? (isLight ? '#b2b5be' : '#555966') : textPrimary,
              fontSize: '16px',
              lineHeight: 1,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: activeSpec.count <= 1 ? 'not-allowed' : 'pointer',
              padding: 0,
            }}
          >
            −
          </button>

          <span className="layout-chart-count-label" style={{ fontSize: '13px', color: textPrimary }}>
            <strong style={{ fontWeight: 700 }}>{activeSpec.count}</strong>{' '}
            <span style={{ color: textMuted, fontWeight: 500 }}>
              {activeSpec.count === 1 ? 'Chart' : 'Charts'}
            </span>
          </span>

          <button
            type="button"
            aria-label="Increase charts"
            disabled={activeSpec.count >= 16}
            onClick={() => handleStepCount(1)}
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '6px',
              border: `1px solid ${stepperBtnBorder}`,
              backgroundColor: 'transparent',
              color: activeSpec.count >= 16 ? (isLight ? '#b2b5be' : '#555966') : textPrimary,
              fontSize: '16px',
              lineHeight: 1,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: activeSpec.count >= 16 ? 'not-allowed' : 'pointer',
              padding: 0,
            }}
          >
            +
          </button>
        </div>

        {/* Arrange as Section */}
        <div style={{ marginTop: '14px' }}>
          <div style={{ fontSize: '12.5px', color: textMuted, marginBottom: '8px', fontWeight: 500 }}>
            Arrange as
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(5, 34px)',
              gap: '6px',
            }}
          >
            {arrangePresets.map((preset) => {
              const isSelected = activeSpec.key === preset.key;
              return (
                <button
                  key={preset.key}
                  type="button"
                  data-arrange-key={preset.key}
                  title={preset.label}
                  onClick={() => onSelectLayout(preset.key)}
                  style={{
                    width: '34px',
                    height: '28px',
                    borderRadius: '5px',
                    border: isSelected ? '1.5px solid #2962ff' : '1.5px solid transparent',
                    backgroundColor: isSelected
                      ? (isLight ? 'rgba(41, 98, 255, 0.1)' : 'rgba(41, 98, 255, 0.14)')
                      : 'transparent',
                    color: isSelected ? (isLight ? '#2962ff' : '#ffffff') : (isLight ? '#434651' : '#c4c7d0'),
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    padding: 0,
                    transition: 'background-color 0.12s, border-color 0.12s, color 0.12s',
                  }}
                  onMouseEnter={(e) => {
                    setHoveredArrangeKey(preset.key);
                    if (!isSelected) {
                      e.currentTarget.style.backgroundColor = isLight ? '#f0f3fa' : 'rgba(255, 255, 255, 0.08)';
                      e.currentTarget.style.color = isLight ? '#131722' : '#ffffff';
                    }
                  }}
                  onMouseLeave={(e) => {
                    setHoveredArrangeKey((cur) => (cur === preset.key ? null : cur));
                    if (!isSelected) {
                      e.currentTarget.style.backgroundColor = 'transparent';
                      e.currentTarget.style.color = isLight ? '#434651' : '#c4c7d0';
                    }
                  }}
                  dangerouslySetInnerHTML={{
                    __html: buildLayoutIconSvg(preset.key, 24, 24, 1.55),
                  }}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* Vertical Separator */}
      <div style={{ width: '1px', backgroundColor: dividerColor, flexShrink: 0 }} />

      {/* Right Column: SYNC ACROSS CHARTS */}
      <div style={{ flex: 1, minWidth: 0, paddingRight: '10px', display: 'flex', flexDirection: 'column' }}>
        <div
          style={{
            fontSize: '11px',
            fontWeight: 600,
            letterSpacing: '0.06em',
            color: textMuted,
            textTransform: 'uppercase',
            marginBottom: '16px',
          }}
        >
          SYNC ACROSS CHARTS
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {LAYOUT_SYNC_OPTIONS.map((opt, optIdx) => {
            const enabled = syncState[opt.key];
            const showTooltipAbove = optIdx >= LAYOUT_SYNC_OPTIONS.length - 2;
            return (
              <div
                key={opt.key}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '16px',
                  position: 'relative',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontSize: '13.5px', fontWeight: 400, color: textPrimary }}>
                    {opt.label}
                  </span>
                  <span
                    title={opt.description}
                    onMouseEnter={() => setHoveredInfoKey(opt.key)}
                    onMouseLeave={() => setHoveredInfoKey(null)}
                    style={{ display: 'inline-flex', alignItems: 'center', cursor: 'help', opacity: 0.8 }}
                  >
                    <InfoCircleIcon color={textMuted} />
                  </span>
                  {hoveredInfoKey === opt.key && (
                    <div
                      style={{
                        position: 'absolute',
                        left: 0,
                        ...(showTooltipAbove ? { bottom: '22px' } : { top: '22px' }),
                        background: isLight ? '#1e222d' : '#131722',
                        color: '#f0f3fa',
                        fontSize: '11px',
                        lineHeight: 1.35,
                        padding: '6px 8px',
                        borderRadius: '5px',
                        border: `1px solid ${borderColor}`,
                        boxShadow: '0 4px 12px rgba(0,0,0,0.45)',
                        width: '205px',
                        zIndex: 12,
                        pointerEvents: 'none',
                      }}
                    >
                      {opt.description}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-label={opt.label}
                  data-sync-key={opt.key}
                  onClick={() => handleToggleSync(opt.key)}
                  style={{
                    position: 'relative',
                    width: '36px',
                    height: '20px',
                    borderRadius: '999px',
                    border: 'none',
                    padding: '2px',
                    backgroundColor: enabled ? '#2962ff' : toggleOffBg,
                    cursor: 'pointer',
                    transition: 'background-color 0.16s ease',
                    flexShrink: 0,
                    display: 'inline-flex',
                    alignItems: 'center',
                  }}
                >
                  <span
                    style={{
                      width: '16px',
                      height: '16px',
                      borderRadius: '50%',
                      backgroundColor: '#ffffff',
                      boxShadow: '0 1px 3px rgba(0, 0, 0, 0.35)',
                      transform: enabled ? 'translateX(16px)' : 'translateX(0px)',
                      transition: 'transform 0.16s ease',
                      display: 'block',
                    }}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );

  return portalContainer ? createPortal(popoverNode, portalContainer) : popoverNode;
};

export default LayoutPickerPopover;
