import React, { useEffect, useRef, useState, useImperativeHandle, forwardRef, useCallback } from 'react';
import TickerPenProWidget from './components/TickerPenProWidget';
import SideToolPanel from './components/SideToolPanel';
import ChartSettingsModal from './components/ChartSettingsModal';
import LayoutPickerPopover from './components/LayoutPickerPopover';
import type {
  TradingChartProps,
  TradingChartApi,
  CandleData,
  ChartPosition
} from './types/chart';
import { applyChromeTheme, getSavedChromeThemeMode } from './utils/themeManager';
import { announcePanelOpen, subscribeCloseOtherPanels } from './utils/panelCoordinator';
import { EXPANDED_LAYOUT_SYMBOLS, getLayoutSpec } from './utils/layoutPresets';
import {
  getLayoutSyncState,
  subscribeLayoutSync,
  type LayoutSyncKey,
  type LayoutSyncState,
} from './utils/layoutSyncManager';
import {
  getSavedChartType,
  getSavedHollowCandleType,
  getHollowCandleStorageKey,
  saveChartType,
  dispatchChartTypeChanged,
} from './utils/chartTypeStorage';

export const TradingChart = forwardRef<TradingChartApi, TradingChartProps>((props, ref) => {
  const {
    symbol = 'BTCUSDT',
    period = '15m',
    theme = 'dark',
    layout: initialLayout = '1',
    symbols: propSymbols,
    datafeed,
    staticData,
    orders,
    positions,
    executions,
    chartType,
    indicators,
    headerVisible = true,
    drawingBarVisible = true,
    settingsModalEnabled = true,
    onSymbolChange,
    onPeriodChange,
    onLayoutChange,
    onDataLoaded,
    onCandleTick,
    onOrderPlace,
    onOrderModify,
    onOrderCancel,
    onPositionClose,
    onPositionReverse,
    onModifyTP,
    onModifySL,
    styles: propStyles,
    containerStyle,
    className
  } = props;

  const [currentLayout, setCurrentLayout] = useState<string>(initialLayout);
  const [activeChartIdx, setActiveChartIdx] = useState<number>(0);
  const [drawingSidebarOpen, setDrawingSidebarOpen] = useState<boolean>(true);
  const [showSettingsModal, setShowSettingsModal] = useState<boolean>(false);

  // Sync external layout prop changes
  useEffect(() => {
    if (initialLayout && initialLayout !== currentLayout) {
      setCurrentLayout(initialLayout);
    }
  }, [initialLayout]);

  // Position and execution state
  const [positionsState, setPositionsState] = useState<ChartPosition[]>(positions || []);
  const [executionsState, setExecutionsState] = useState<any[]>(executions || []);

  useEffect(() => {
    if (positions) setPositionsState(positions);
  }, [positions]);

  useEffect(() => {
    if (executions) setExecutionsState(executions);
  }, [executions]);

  const activePositions = positions !== undefined ? positions : positionsState;
  const activeExecutions = executions !== undefined ? executions : executionsState;

  const handlePositionCloseInternal = (positionId: string, exitPriceParamOrPos?: any) => {
    const exitPriceParam = typeof exitPriceParamOrPos === 'number' ? exitPriceParamOrPos : undefined;
    const pos = activePositions.find(p => p.id === positionId);
    if (!pos) return;
    const chart = (window as any).__active_chart_instance__;
    const data = chart?.getDataList?.();
    const lastCandle = data?.[data.length - 1];
    const exitPrice = exitPriceParam !== undefined ? exitPriceParam : (lastCandle?.close || pos.entryPrice);
    const exitTimestamp = lastCandle?.timestamp || Date.now();
    const isShort = pos.side === 'short';
    const exitSide: 'buy' | 'sell' = isShort ? 'buy' : 'sell';
    const qty = Math.abs(typeof pos.amount === 'number' ? pos.amount : parseFloat(pos.amount as string) || 1);
    const pnlDiff = isShort ? (pos.entryPrice - exitPrice) : (exitPrice - pos.entryPrice);
    const realizedPnL = pnlDiff * qty;
    const pnlSign = realizedPnL >= 0 ? '+' : '';

    const exitExec: any = {
      id: `exec-exit-${Date.now()}`,
      timestamp: exitTimestamp,
      price: exitPrice,
      amount: qty,
      side: exitSide,
      type: 'exit',
      linkedTradeId: pos.id,
      pnl: realizedPnL,
      label: `${exitSide === 'buy' ? 'Buy to Close' : 'Sell to Close'} ${qty} @ ${exitPrice.toFixed(2)} (PnL: ${pnlSign}${realizedPnL.toFixed(2)} USD)`
    };

    setPositionsState(prev => prev.filter(p => p.id !== positionId));
    setExecutionsState(prev => [...prev, exitExec]);
    if (onPositionClose) onPositionClose(positionId, pos);
  };

  const handlePositionReverseInternal = (position: ChartPosition) => {
    const chart = (window as any).__active_chart_instance__;
    const data = chart?.getDataList?.();
    const lastCandle = data?.[data.length - 1];
    const newSide = position.side === 'short' ? 'long' : 'short';
    const rawAmt = typeof position.amount === 'number' ? position.amount : parseFloat(position.amount as string) || 1;
    const newAmount = newSide === 'short' ? -Math.abs(rawAmt) : Math.abs(rawAmt);
    const livePrice = lastCandle?.close || position.entryPrice;
    const liveTimestamp = lastCandle?.timestamp || Date.now();
    const newPosId = `pos-${Date.now()}`;

    const closeSide: 'buy' | 'sell' = position.side === 'short' ? 'buy' : 'sell';
    const diff = position.side === 'long' ? (livePrice - position.entryPrice) : (position.entryPrice - livePrice);
    const realizedPnL = diff * Math.abs(rawAmt);
    const pnlSign = realizedPnL >= 0 ? '+' : '';
    const exitExec: any = {
      id: `exec-exit-${Date.now()}`,
      timestamp: liveTimestamp,
      price: livePrice,
      amount: Math.abs(rawAmt),
      side: closeSide,
      type: 'exit',
      linkedTradeId: position.id,
      pnl: realizedPnL,
      label: `${closeSide === 'buy' ? 'Buy to Close' : 'Sell to Close'} ${Math.abs(rawAmt)} @ ${livePrice.toFixed(2)} (${pnlSign}${realizedPnL.toFixed(2)} USD)`
    };

    const newExec: any = {
      id: `exec-entry-${Date.now() + 1}`,
      timestamp: liveTimestamp,
      price: livePrice,
      amount: Math.abs(newAmount),
      side: newSide === 'long' ? 'buy' : 'sell',
      type: 'entry',
      linkedTradeId: newPosId,
      label: `${newSide === 'long' ? 'Buy to Open' : 'Sell to Open'} ${Math.abs(newAmount)} @ ${livePrice.toFixed(2)}`
    };

    setPositionsState(prev => prev.map(p => {
      if (p.id !== position.id) return p;
      return {
        ...p,
        id: newPosId,
        entryPrice: livePrice,
        side: newSide,
        amount: newAmount,
        pnl: 0,
        takeProfit: undefined,
        stopLoss: undefined
      };
    }));
    setExecutionsState(prev => [...prev, exitExec, newExec]);
    if (onPositionReverse) onPositionReverse(position);
  };

  const handleModifyTPInternal = (tpPrice: number | undefined, position: ChartPosition) => {
    setPositionsState(prev => prev.map(p => {
      if (p.id !== position.id) return p;
      return { ...p, takeProfit: tpPrice };
    }));
    if (onModifyTP) onModifyTP(tpPrice, position);
  };

  const handleModifySLInternal = (slPrice: number | undefined, position: ChartPosition) => {
    setPositionsState(prev => prev.map(p => {
      if (p.id !== position.id) return p;
      return { ...p, stopLoss: slPrice };
    }));
    if (onModifySL) onModifySL(slPrice, position);
  };

  // Expose window.tradingPositionApi
  useEffect(() => {
    (window as any).tradingPositionApi = {
      getPositions: () => activePositions,
      getExecutions: () => activeExecutions,
      setPositions: (newPos: any) => setPositionsState(newPos),
      setExecutions: (newExec: any) => setExecutionsState(newExec),
      openPosition: (params: any) => {
        const chart = (window as any).__active_chart_instance__;
        const data = chart?.getDataList?.();
        const lastCandle = data?.[data.length - 1];
        const price = params.entryPrice ?? lastCandle?.close ?? 65000;
        const timestamp = lastCandle?.timestamp ?? Date.now();
        const posId = params.id ?? `pos-${Date.now()}`;
        const isLong = params.side === 'long';
        const signedAmount = isLong ? Math.abs(params.amount) : -Math.abs(params.amount);
        const execSide: 'buy' | 'sell' = isLong ? 'buy' : 'sell';

        const newPosition: ChartPosition = {
          id: posId,
          entryPrice: price,
          amount: signedAmount,
          side: params.side,
          currency: params.currency ?? 'USD',
          takeProfit: params.takeProfit,
          stopLoss: params.stopLoss,
          color: params.color
        };

        const newExec: any = {
          id: `exec-entry-${Date.now()}`,
          timestamp,
          price,
          amount: Math.abs(params.amount),
          side: execSide,
          type: 'entry',
          linkedTradeId: posId,
          label: `${execSide === 'buy' ? 'Buy to Open' : 'Sell to Open'} ${Math.abs(params.amount)} @ ${price.toFixed(2)}`
        };

        setPositionsState(prev => [...prev.filter(p => p.id !== posId), newPosition]);
        setExecutionsState(prev => [...prev, newExec]);
        return newPosition;
      },
      closePosition: (posId: string, exitPrice?: number) => handlePositionCloseInternal(posId, exitPrice),
      reversePosition: (posId: string) => {
        const p = activePositions.find(pos => pos.id === posId);
        if (p) handlePositionReverseInternal(p);
      },
      modifyTP: (posId: string, tp: number | undefined) => {
        const p = activePositions.find(pos => pos.id === posId);
        if (p) handleModifyTPInternal(tp, p);
      },
      modifySL: (posId: string, sl: number | undefined) => {
        const p = activePositions.find(pos => pos.id === posId);
        if (p) handleModifySLInternal(sl, p);
      },
      clearAll: () => {
        setPositionsState([]);
        setExecutionsState([]);
      }
    };

    const handleOpenEvent = (e: any) => {
      if (e.detail) (window as any).tradingPositionApi.openPosition(e.detail);
    };
    const handleCloseEvent = (e: any) => {
      if (e.detail?.positionId) (window as any).tradingPositionApi.closePosition(e.detail.positionId, e.detail.price);
    };
    const handleSetPositionsEvent = (e: any) => {
      if (Array.isArray(e.detail)) setPositionsState(e.detail);
    };
    const handleSetExecutionsEvent = (e: any) => {
      if (Array.isArray(e.detail)) setExecutionsState(e.detail);
    };

    window.addEventListener('trading:open-position', handleOpenEvent);
    window.addEventListener('trading:close-position', handleCloseEvent);
    window.addEventListener('trading:set-positions', handleSetPositionsEvent);
    window.addEventListener('trading:set-executions', handleSetExecutionsEvent);

    return () => {
      window.removeEventListener('trading:open-position', handleOpenEvent);
      window.removeEventListener('trading:close-position', handleCloseEvent);
      window.removeEventListener('trading:set-positions', handleSetPositionsEvent);
      window.removeEventListener('trading:set-executions', handleSetExecutionsEvent);
    };
  }, [activePositions, activeExecutions]);

  const DEFAULT_LAYOUT_SYMBOLS = EXPANDED_LAYOUT_SYMBOLS;
  const PANE_STYLES_STORAGE_KEY = '__chart_pane_styles_v1__';

  // Layout sync toggles shared across all panes
  const [layoutSyncState, setLayoutSyncState] = useState<LayoutSyncState>(() => getLayoutSyncState());
  useEffect(() => {
    return subscribeLayoutSync(setLayoutSyncState);
  }, []);

  // Initialize symbols list for multi-chart layout (ensures at least 16 symbols available)
  const [symbolsList, setSymbolsList] = useState<string[]>(() => {
    const syncSymbol = getLayoutSyncState().symbol;
    if (syncSymbol) {
      return Array.from({ length: 16 }, () => symbol);
    }
    const list = propSymbols && propSymbols.length > 0 ? [...propSymbols] : [symbol];
    for (const sym of DEFAULT_LAYOUT_SYMBOLS) {
      if (list.length >= 16) break;
      if (!list.includes(sym)) {
        list.push(sym);
      }
    }
    while (list.length < 16) {
      list.push(`TICKER${list.length + 1}`);
    }
    if (symbol && list[0] !== symbol) {
      list[0] = symbol;
    }
    return list;
  });

  // Keep first symbol (or all symbols when Symbol sync is enabled) in sync with prop symbol
  useEffect(() => {
    if (symbol) {
      const syncSymbol = getLayoutSyncState().symbol;
      setSymbolsList(prev => {
        if (syncSymbol) {
          if (prev.length >= 16 && prev.every(s => s === symbol)) return prev;
          return Array.from({ length: Math.max(prev.length, 16) }, () => symbol);
        }
        if (prev[0] === symbol) return prev;
        const next = [...prev];
        next[0] = symbol;
        return next;
      });
    }
  }, [symbol]);

  // Keep symbols list in sync if propSymbols changes
  useEffect(() => {
    if (propSymbols && propSymbols.length > 0) {
      setSymbolsList(prev => {
        if (getLayoutSyncState().symbol) {
          return prev;
        }
        const next = [...propSymbols];
        for (const sym of DEFAULT_LAYOUT_SYMBOLS) {
          if (next.length >= 16) break;
          if (!next.includes(sym)) next.push(sym);
        }
        while (next.length < 16) {
          next.push(`TICKER${next.length + 1}`);
        }
        return next;
      });
    }
  }, [propSymbols]);

  // Load custom settings styles from localStorage or fallback
  const [chartStyles, setChartStyles] = useState<any>(() => {
    try {
      const saved = localStorage.getItem('__custom_settings_styles__');
      const base = saved ? JSON.parse(saved) : {};
      return { ...base, ...propStyles };
    } catch (e) {
      return { ...propStyles };
    }
  });

  // Per-pane styles override when "Sync across charts -> Settings" is disabled
  const [paneStylesMap, setPaneStylesMap] = useState<Record<number, any>>(() => {
    try {
      const saved = localStorage.getItem(PANE_STYLES_STORAGE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  // Listen for storage or custom events when styles change
  useEffect(() => {
    const handleStylesChange = (e: any) => {
      if (!e?.detail) return;
      if (e.detail.paneScoped) {
        const targetIdx = typeof e.detail.chartIdx === 'number' ? e.detail.chartIdx : 0;
        const nextStyles = e.detail.styles || {};
        setPaneStylesMap(prev => {
          const next = { ...prev, [targetIdx]: { ...chartStyles, ...nextStyles } };
          try {
            localStorage.setItem(PANE_STYLES_STORAGE_KEY, JSON.stringify(next));
          } catch {}
          return next;
        });
        return;
      }
      setChartStyles((prev: any) => ({ ...prev, ...e.detail }));
    };
    window.addEventListener('chart-styles-changed', handleStylesChange);
    return () => window.removeEventListener('chart-styles-changed', handleStylesChange);
  }, [chartStyles]);

  // Listen for open/toggle settings and drawing toolbar events from topbar / shortcuts
  useEffect(() => {
    const handleOpenSettings = () => {
      announcePanelOpen('chart-settings', 'modal');
      setShowSettingsModal(true);
    };
    const handleToggleSettings = () => {
      setShowSettingsModal(prev => {
        if (!prev) announcePanelOpen('chart-settings', 'modal');
        return !prev;
      });
    };
    const handleToggleDrawingToolbar = () => {
      setDrawingSidebarOpen(prev => !prev);
    };
    window.addEventListener('open-custom-settings', handleOpenSettings);
    window.addEventListener('toggle-custom-settings', handleToggleSettings);
    window.addEventListener('toggle-drawing-toolbar', handleToggleDrawingToolbar);
    const unsubPanels = subscribeCloseOtherPanels('chart-settings', 'modal', () => {
      setShowSettingsModal(false);
    });
    return () => {
      window.removeEventListener('open-custom-settings', handleOpenSettings);
      window.removeEventListener('toggle-custom-settings', handleToggleSettings);
      window.removeEventListener('toggle-drawing-toolbar', handleToggleDrawingToolbar);
      unsubPanels();
    };
  }, []);

  // Sync theme
  useEffect(() => {
    if (theme) {
      applyChromeTheme(theme);
    }
  }, [theme]);

  // Trigger resize event when layout changes or sidebar collapses / expands
  useEffect(() => {
    const triggerResize = () => {
      window.dispatchEvent(new Event('resize'));
    };
    triggerResize();
    const frame = requestAnimationFrame(triggerResize);
    const t1 = setTimeout(triggerResize, 60);
    const t2 = setTimeout(triggerResize, 220);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [currentLayout, drawingSidebarOpen]);

  // Helper to determine max charts supported by layout
  const getLayoutMaxCharts = (layKey: string): number => getLayoutSpec(layKey).count;

  const getEffectivePaneStyles = useCallback((idx: number) => {
    if (layoutSyncState.settings) {
      return chartStyles;
    }
    return paneStylesMap[idx] ? { ...chartStyles, ...paneStylesMap[idx] } : chartStyles;
  }, [layoutSyncState.settings, chartStyles, paneStylesMap]);

  const currentLayoutRef = useRef(currentLayout);
  currentLayoutRef.current = currentLayout;
  const activeChartIdxRef = useRef(activeChartIdx);
  activeChartIdxRef.current = activeChartIdx;

  // Layout switcher handler
  const handleLayoutChange = useCallback((newLayout: string | ((prev: string) => string)) => {
    const val = typeof newLayout === 'function' ? newLayout(currentLayoutRef.current) : newLayout;
    const maxCharts = getLayoutMaxCharts(val);
    const syncState = getLayoutSyncState();
    const prevIdx = activeChartIdxRef.current;

    setCurrentLayout(val);

    if (val === '1') {
      if (prevIdx > 0) {
        setSymbolsList(prevSymbols => {
          const next = [...prevSymbols];
          const sel = next[prevIdx];
          if (sel) next[0] = sel;
          return next;
        });
        try {
          const activePeriodStr = localStorage.getItem(`chart_selected_period_${prevIdx}`);
          if (activePeriodStr) {
            localStorage.setItem('chart_selected_period_0', activePeriodStr);
          }
          const activeHollow = getSavedHollowCandleType(prevIdx);
          localStorage.setItem(getHollowCandleStorageKey(0), activeHollow);
          localStorage.setItem('hollow_candle_type', activeHollow);
          const activeChartType = getSavedChartType(prevIdx);
          saveChartType(0, activeChartType);
          setTimeout(() => dispatchChartTypeChanged(0, activeChartType), 0);
        } catch (e) {}
      }
      setActiveChartIdx(0);
    } else {
      const nextIdx = prevIdx >= maxCharts ? 0 : prevIdx;
      setActiveChartIdx(nextIdx);
      if (syncState.symbol) {
        setSymbolsList(prevSymbols => {
          const anchorSym = prevSymbols[nextIdx] || prevSymbols[0] || symbol;
          if (prevSymbols.length >= 16 && prevSymbols.every(s => s === anchorSym)) {
            return prevSymbols;
          }
          return Array.from({ length: Math.max(prevSymbols.length, 16) }, () => anchorSym);
        });
      }
      if (syncState.timeInterval || syncState.indicators || syncState.scrollTime || syncState.dateRange) {
        setTimeout(() => {
          if (syncState.timeInterval) {
            window.dispatchEvent(new CustomEvent('layout-sync-request-initial', {
              detail: { key: 'timeInterval', sourceIdx: 0 },
            }));
          }
          if (syncState.indicators) {
            window.dispatchEvent(new CustomEvent('layout-sync-request-initial', {
              detail: { key: 'indicators', sourceIdx: 0 },
            }));
          }
        }, 120);
      }
    }
    if (onLayoutChange) {
      onLayoutChange(val);
    }
  }, [onLayoutChange, symbol]);

  // Symbol change per chart index (broadcasts to all panes when Sync -> Symbol is enabled)
  const handleSymbolChange = useCallback((idx: number, newSymbol: string) => {
    const syncSymbol = getLayoutSyncState().symbol;
    setSymbolsList(prev => {
      if (syncSymbol) {
        const len = Math.max(prev.length, EXPANDED_LAYOUT_SYMBOLS.length, 16);
        return Array.from({ length: len }, () => newSymbol);
      }
      const next = [...prev];
      next[idx] = newSymbol;
      return next;
    });
    if ((idx === 0 || syncSymbol) && onSymbolChange) {
      onSymbolChange(newSymbol);
    }
  }, [onSymbolChange]);

  // Trigger immediate initial alignment when user toggles any Sync Across Charts option ON
  const handleToggleSyncFlag = useCallback((key: LayoutSyncKey, enabled: boolean) => {
    if (!enabled) return;

    if (key === 'symbol') {
      setSymbolsList(prev => {
        const targetSym = prev[activeChartIdx] || prev[0] || symbol;
        if (!targetSym) return prev;
        const len = Math.max(prev.length, EXPANDED_LAYOUT_SYMBOLS.length, 16);
        return Array.from({ length: len }, () => targetSym);
      });
      return;
    }

    if (key === 'settings') {
      const sourceStyles = paneStylesMap[activeChartIdx];
      if (sourceStyles) {
        const merged = { ...chartStyles, ...sourceStyles };
        setChartStyles(merged);
        try {
          localStorage.setItem('__custom_settings_styles__', JSON.stringify(merged));
        } catch {}
      }
      return;
    }

    setTimeout(() => {
      window.dispatchEvent(new CustomEvent('layout-sync-request-initial', {
        detail: { key, sourceIdx: activeChartIdx },
      }));
    }, 0);
  }, [activeChartIdx, symbol, paneStylesMap, chartStyles]);

  // Sync orders to chart overlays
  useEffect(() => {
    const chart = (window as any).__active_chart_instance__;
    if (!chart || !orders) return;

    try {
      orders.forEach(order => {
        const overlayId = `order_${order.id}`;
        const isBuy = order.side === 'buy';
        const color = order.color || (isBuy ? '#089981' : '#f23645');
        const labelText = order.label || `${order.side.toUpperCase()} ${order.amount} @ ${order.price}`;

        const existing = chart.getOverlays ? chart.getOverlays({ id: overlayId }) : [];
        if (existing.length === 0) {
          if (typeof chart.createOverlay === 'function') {
            chart.createOverlay({
              id: overlayId,
              name: 'horizontal-ray',
              points: [{ timestamp: 0, value: order.price }],
              styles: {
                line: {
                  color: color,
                  size: 1.5,
                  style: 'dashed'
                }
              },
              extendData: {
                text: labelText,
                orderId: order.id,
                orderData: order
              }
            });
          }
        } else if (typeof chart.overrideOverlay === 'function') {
          chart.overrideOverlay({
            id: overlayId,
            points: [{ timestamp: 0, value: order.price }],
            styles: {
              line: {
                color: color,
                size: 1.5,
                style: 'dashed'
              }
            }
          });
        }
      });
    } catch (e) {
      console.warn('Failed to sync orders overlay:', e);
    }
  }, [orders]);

  // Layout container CSS calculations driven uniformly by layoutPresets specs
  const getLayoutContainerStyle = (lay: string, hasSidebar: boolean): React.CSSProperties => {
    const sidebarWidth = hasSidebar ? 52 : 0;
    const baseStyle: React.CSSProperties = {
      position: 'absolute',
      top: '42px',
      left: `${sidebarWidth}px`,
      width: `calc(100% - ${sidebarWidth}px)`,
      height: 'calc(100% - 42px)',
      boxSizing: 'border-box',
      overflow: 'hidden',
      gap: '1px',
      padding: '0px',
    };

    const spec = getLayoutSpec(lay);
    if (spec.count === 1) {
      return { ...baseStyle, display: 'flex' };
    }
    return {
      ...baseStyle,
      display: 'grid',
      gridTemplateColumns: `repeat(${spec.gridCols}, minmax(0, 1fr))`,
      gridTemplateRows: `repeat(${spec.gridRows}, minmax(0, 1fr))`,
    };
  };

  const handleSelectChart = (idx: number, e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target && (target.closest('.ticker-pen-pro-drawing-bar') || target.closest('.ticker-pen-pro-period-bar') || target.closest('.custom-tool-popover-menu') || target.closest('.custom-side-tool-panel'))) {
      return;
    }
    setActiveChartIdx(idx);
  };

  const wrapChart = (idx: number, content: React.ReactNode, isFlex = true, extraStyle?: React.CSSProperties) => {
    const isActive = activeChartIdx === idx;
    const hasMultipleCharts = currentLayout !== '1';
    const borderStyle = hasMultipleCharts
      ? (isActive ? '1.5px solid #2979ff' : '1.5px solid #2a2e39')
      : 'none';

    return (
      <div
        key={idx}
        onClick={(e) => handleSelectChart(idx, e)}
        onMouseDown={(e) => handleSelectChart(idx, e)}
        style={{
          position: 'relative',
          flex: isFlex ? 1 : undefined,
          width: '100%',
          height: '100%',
          minWidth: 0,
          minHeight: 0,
          boxSizing: 'border-box',
          border: borderStyle,
          borderRadius: '0px',
          overflow: 'hidden',
          transition: 'border-color 0.15s',
          ...extraStyle
        }}
      >
        {content}
      </div>
    );
  };

  const renderWidget = (i: number, isMain: boolean) => (
    <TickerPenProWidget
      key={`${i}-${symbolsList[i] || ''}`}
      idx={i}
      symbol={symbolsList[i] || DEFAULT_LAYOUT_SYMBOLS[i % DEFAULT_LAYOUT_SYMBOLS.length]}
      chartType={chartType}
      onSymbolChange={(newSym) => handleSymbolChange(i, newSym)}
      styles={getEffectivePaneStyles(i)}
      layout={currentLayout}
      onLayoutChange={handleLayoutChange}
      drawingBarVisible={isMain ? drawingBarVisible : false}
      customBarsEnabled
      headerVisible={isMain ? headerVisible : false}
      isActive={activeChartIdx === i}
      positions={i === 0 ? activePositions : []}
      executions={i === 0 ? activeExecutions : []}
      onPositionClose={handlePositionCloseInternal}
      onPositionReverse={handlePositionReverseInternal}
      onModifyTP={handleModifyTPInternal}
      onModifySL={handleModifySLInternal}
    />
  );

  const renderCharts = () => {
    const spec = getLayoutSpec(currentLayout);
    if (spec.count === 1) {
      return wrapChart(0, renderWidget(0, true));
    }
    return (
      <>
        {spec.cells.map((cell, i) =>
          wrapChart(i, renderWidget(i, i === 0), false, {
            gridColumn: `${cell.colStart} / span ${cell.colSpan}`,
            gridRow: `${cell.rowStart} / span ${cell.rowSpan}`,
          })
        )}
      </>
    );
  };

  // Expose Imperative API
  useImperativeHandle(ref, () => ({
    setSymbol: (newSymbol: string) => {
      const chart = (window as any).__active_chart_instance__;
      if (chart && typeof chart.setSymbol === 'function') {
        chart.setSymbol({ ticker: newSymbol });
      }
      handleSymbolChange(activeChartIdx, newSymbol);
    },
    setPeriod: (newPeriod: string | any) => {
      const chart = (window as any).__active_chart_instance__;
      if (chart && typeof chart.setPeriod === 'function') {
        const periodObj = typeof newPeriod === 'string'
          ? { text: newPeriod, multiplier: parseInt(newPeriod) || 1 }
          : newPeriod;
        chart.setPeriod(periodObj);
      }
      if (onPeriodChange) {
        onPeriodChange(newPeriod);
      }
    },
    setTheme: (newTheme: 'dark' | 'light') => {
      applyChromeTheme(newTheme);
    },
    updateCandle: (candle: CandleData) => {
      const chart = (window as any).__active_chart_instance__;
      if (chart && typeof chart.updateData === 'function') {
        chart.updateData(candle);
      }
    },
    setCandleData: (candles: CandleData[]) => {
      const chart = (window as any).__active_chart_instance__;
      if (chart && typeof chart.applyNewData === 'function') {
        chart.applyNewData(candles);
      }
    },
    addIndicator: (name: string, isStack: boolean = false, options?: any) => {
      const chart = (window as any).__active_chart_instance__;
      if (chart && typeof chart.createIndicator === 'function') {
        chart.createIndicator(name, isStack, options);
      }
    },
    removeIndicator: (nameOrId: string) => {
      const chart = (window as any).__active_chart_instance__;
      if (chart && typeof chart.removeIndicator === 'function') {
        chart.removeIndicator({ name: nameOrId });
      }
    },
    exportDrawings: () => {
      const chart = (window as any).__active_chart_instance__;
      if (chart && typeof chart.getOverlays === 'function') {
        return chart.getOverlays();
      }
      return [];
    },
    importDrawings: (drawings: any[]) => {
      const chart = (window as any).__active_chart_instance__;
      if (chart && Array.isArray(drawings) && typeof chart.createOverlay === 'function') {
        drawings.forEach(d => {
          try {
            chart.createOverlay(d);
          } catch (e) {}
        });
      }
    },
    clearDrawings: () => {
      const chart = (window as any).__active_chart_instance__;
      if (chart && typeof chart.removeOverlay === 'function') {
        try {
          chart.removeOverlay();
        } catch (e) {}
      }
    },
    takeScreenshot: async (): Promise<string> => {
      const chart = (window as any).__active_chart_instance__;
      if (chart && typeof chart.getConvertPictureUrl === 'function') {
        return chart.getConvertPictureUrl(true, 'jpeg', theme === 'dark' ? '#131722' : '#ffffff');
      }
      return '';
    },
    getCoreChart: () => {
      return (window as any).__active_chart_instance__;
    },
    openSettingsModal: () => {
      setShowSettingsModal(true);
    },
    toggleDrawingSidebar: (open?: boolean) => {
      setDrawingSidebarOpen(prev => open !== undefined ? open : !prev);
    },
    setLayout: (lay: string) => {
      handleLayoutChange(lay);
    }
  }), [handleSymbolChange, handleLayoutChange, activeChartIdx, onPeriodChange, theme]);

  const hasSidebar = Boolean(drawingBarVisible && drawingSidebarOpen);

  return (
    <div
      className={`trading-chart-wrapper layout-container ticker-pen-pro ${hasSidebar ? 'custom-sidebar-open' : 'custom-sidebar-collapsed'} ${className || ''}`}
      style={{
        width: '100%',
        height: '100%',
        position: 'relative',
        overflow: 'hidden',
        background: chartStyles.bgType === 'gradient'
          ? `linear-gradient(to bottom, ${chartStyles.bgColor || '#131722'}, ${chartStyles.bgColor2 || '#1e222d'})`
          : (chartStyles.bgColor || '#131722'),
        ...containerStyle
      }}
    >
      {/* SideToolPanel drawing toolbar */}
      {drawingBarVisible && (
        <SideToolPanel isOpen={drawingSidebarOpen} setIsOpen={setDrawingSidebarOpen} />
      )}

      {/* Border overlay - 4px divider under top bar and beside side panel */}
      {hasSidebar && (
        <div
          style={{
            position: 'absolute',
            top: '38px',
            left: 0,
            width: '48px',
            height: '4px',
            backgroundColor: '#363c4e',
            pointerEvents: 'none',
            zIndex: 100001,
          }}
        />
      )}
      <div
        style={{
          position: 'absolute',
          top: '38px',
          left: hasSidebar ? '48px' : '0px',
          width: hasSidebar ? 'calc(100% - 48px)' : '100%',
          height: 'calc(100% - 38px)',
          borderTop: '4px solid #363c4e',
          borderLeft: hasSidebar ? '4px solid #363c4e' : 'none',
          borderRadius: '0px',
          boxSizing: 'border-box',
          pointerEvents: 'none',
          zIndex: 100001,
        }}
      />

      {/* Grid Inner Container */}
      <div
        className="grid-inner-container"
        style={getLayoutContainerStyle(currentLayout, hasSidebar)}
      >
        {renderCharts()}
      </div>

      {/* Multi-chart Layout & Sync Popover */}
      <LayoutPickerPopover
        currentLayout={currentLayout}
        onSelectLayout={handleLayoutChange}
        onToggleSyncFlag={handleToggleSyncFlag}
      />

      {/* Chart Settings Dialog Modal */}
      {settingsModalEnabled !== false && (
        <ChartSettingsModal
          isOpen={showSettingsModal}
          onClose={() => setShowSettingsModal(false)}
          activeChartIdx={activeChartIdx}
          initialStyles={getEffectivePaneStyles(activeChartIdx)}
          syncSettings={layoutSyncState.settings}
          onApply={(updated) => {
            if (layoutSyncState.settings) {
              setChartStyles((prev: any) => ({ ...prev, ...updated }));
            } else {
              setPaneStylesMap(prev => {
                const next = { ...prev, [activeChartIdx]: { ...chartStyles, ...updated } };
                try {
                  localStorage.setItem(PANE_STYLES_STORAGE_KEY, JSON.stringify(next));
                } catch {}
                return next;
              });
            }
          }}
        />
      )}

    </div>
  );
});

TradingChart.displayName = 'TradingChart';
export default TradingChart;
