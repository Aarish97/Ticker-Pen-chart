import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  AlarmClockPlus,
  Bell,
  BellOff,
  Clock,
  Copy,
  Download,
  Link2Off,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Volume2,
  VolumeX,
  Webhook,
  X,
} from 'lucide-react';
import { isLightChrome, subscribeChromeTheme } from '../utils/themeManager';
import { usePortalContainer } from '../utils/fullscreenPortal';
import { announcePanelOpen, subscribeCloseOtherPanels } from '../utils/panelCoordinator';
import CustomDropdown from './CustomDropdown';
import PanelCloseButton from './PanelCloseButton';
import {
  ALERT_SOUND_OPTIONS,
  type AlertTriggerLog,
  type PriceAlert,
  clearAlertLogs,
  clearTriggeredAlerts,
  clonePriceAlert,
  deleteAllAlerts,
  deletePriceAlert,
  downloadAlertExport,
  exportAlertLogsCsv,
  exportAlertLogsJson,
  formatAlertPrice,
  getConditionLabel,
  getFrequencyShortLabel,
  isAlertSoundRinging,
  isDrawingMissingOnChart,
  isPercentageCondition,
  isVolumeSpikeCondition,
  pauseAllAlerts,
  rearmPriceAlert,
  resolveDrawingAlertGeometry,
  resumeAllAlerts,
  setAlertMuteForMinutes,
  stopAlertSound,
  subscribeAlertAudioState,
  subscribeAlertLogs,
  subscribeAlertMuteState,
  subscribeAlerts,
  toggleAlertPause,
} from '../utils/alertManager';

export interface AlertsDrawerProps {
  isOpen: boolean;
  currentSymbol: string;
  onClose: () => void;
  onCreateAlert: () => void;
  onEditAlert: (alert: PriceAlert) => void;
  onSelectSymbol?: (symbol: string) => void;
}

export const AlertsDrawer: React.FC<AlertsDrawerProps> = ({
  isOpen,
  currentSymbol,
  onClose,
  onCreateAlert,
  onEditAlert,
  onSelectSymbol,
}) => {
  const portalContainer = usePortalContainer();
  const [isLight, setIsLight] = useState<boolean>(() => isLightChrome());
  const [alerts, setAlerts] = useState<PriceAlert[]>([]);
  const [logs, setLogs] = useState<AlertTriggerLog[]>([]);
  const [activeTab, setActiveTab] = useState<'alerts' | 'logs'>('alerts');
  const [symbolScope, setSymbolScope] = useState<'all' | 'current'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'triggered' | 'paused'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isRinging, setIsRinging] = useState<boolean>(() => isAlertSoundRinging());
  const [muteUntil, setMuteUntil] = useState<number | null>(null);
  const [showMuteMenu, setShowMuteMenu] = useState<boolean>(false);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState<boolean>(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    setIsLight(isLightChrome());
    return subscribeChromeTheme((effective) => setIsLight(effective === 'light'));
  }, []);

  useEffect(() => subscribeAlertAudioState(setIsRinging), []);
  useEffect(() => subscribeAlertMuteState(setMuteUntil), []);

  useEffect(() => {
    const unsubAlerts = subscribeAlerts(setAlerts);
    const unsubLogs = subscribeAlertLogs(setLogs);
    return () => {
      unsubAlerts();
      unsubLogs();
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setShowMuteMenu(false);
      setConfirmDeleteAll(false);
      return;
    }
    announcePanelOpen('alerts-drawer', 'menu');
  }, [isOpen]);

  useEffect(() => {
    return subscribeCloseOtherPanels('alerts-drawer', 'menu', () => {
      onCloseRef.current();
    });
  }, []);

  const normCurrentSym = currentSymbol.toUpperCase();
  const isMutedNow = muteUntil !== null && (muteUntil === Number.MAX_SAFE_INTEGER || Date.now() < muteUntil);

  const filteredAlerts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return alerts.filter((a) => {
      if (symbolScope === 'current' && a.symbol !== normCurrentSym) return false;
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (q) {
        const hay = `${a.symbol} ${a.name} ${a.message} ${a.drawingRef?.label || ''} ${a.indicatorRef?.label || ''} ${formatAlertPrice(a.price)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [alerts, symbolScope, normCurrentSym, statusFilter, searchQuery]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((l) => {
      if (symbolScope === 'current' && l.symbol !== normCurrentSym) return false;
      if (q) {
        const hay = `${l.symbol} ${l.name} ${l.message} ${l.drawingLabel || ''} ${l.indicatorLabel || ''} ${formatAlertPrice(l.triggeredPrice)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [logs, symbolScope, normCurrentSym, searchQuery]);

  if (!isOpen || !portalContainer) return null;

  const surfaceBg = isLight ? '#ffffff' : '#161720';
  const cardBg = isLight ? '#f8f9fd' : '#1e222d';
  const headerFooterBg = isLight ? '#f8f9fd' : '#191d26';
  const borderCol = isLight ? '#e0e3eb' : '#2a2e39';
  const textCol = isLight ? '#131722' : '#d1d4dc';
  const titleCol = isLight ? '#0f172a' : '#f0f3fa';
  const mutedCol = '#787b86';

  const activeCount = alerts.filter((a) => a.status === 'active').length;
  const pausedCount = alerts.filter((a) => a.status === 'paused').length;
  const triggeredCount = alerts.filter((a) => a.status === 'triggered').length;

  const formatTime = (ts: number) =>
    new Date(ts).toLocaleString([], {
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

  const emitHoverHighlight = (alert: PriceAlert | null) => {
    window.dispatchEvent(
      new CustomEvent('alert-hover-highlight', {
        detail: alert
          ? { alertId: alert.id, overlayId: alert.drawingRef?.overlayId || null }
          : { alertId: null, overlayId: null },
      })
    );
  };

  const renderConditionTargetText = (alert: PriceAlert) => {
    if (isPercentageCondition(alert.condition)) {
      return `${alert.paramValue ?? 1}% (${alert.lookbackBars ?? 1}b)`;
    }
    if (isVolumeSpikeCondition(alert.condition)) {
      return `${alert.paramValue ?? 2}× avg vol`;
    }
    if (alert.indicatorRef) {
      if (alert.indicatorRef.compareTo === 'price') return 'Close Price';
      if (alert.indicatorRef.compareTo === 'figure') return alert.indicatorRef.secondaryFigureTitle || 'Plot';
      return formatAlertPrice(alert.price);
    }
    if (alert.drawingRef) {
      return resolveDrawingAlertGeometry(alert.drawingRef, alert.price).summary;
    }
    return formatAlertPrice(alert.price);
  };

  return createPortal(
    <div
      className="custom-alerts-drawer"
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      style={{
        position: 'fixed',
        top: '48px',
        right: '14px',
        bottom: '38px',
        width: '390px',
        maxWidth: 'calc(100vw - 24px)',
        backgroundColor: surfaceBg,
        border: `1px solid ${borderCol}`,
        borderRadius: '10px',
        boxShadow: isLight ? '0 16px 40px rgba(0, 0, 0, 0.12)' : '0 20px 50px rgba(0, 0, 0, 0.72)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        zIndex: 100020,
        color: textCol,
        fontFamily: 'var(--font-sans, Rubik, sans-serif)',
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '12px 14px',
          backgroundColor: headerFooterBg,
          borderBottom: `1px solid ${borderCol}`,
          position: 'relative',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
          <Bell size={16} color="#f59e0b" />
          <span style={{ fontSize: '14px', fontWeight: 600, color: titleCol }}>Alerts</span>
          <span
            style={{
              fontSize: '11px',
              fontWeight: 600,
              padding: '1px 6px',
              borderRadius: '999px',
              backgroundColor: 'rgba(8, 153, 129, 0.14)',
              color: '#089981',
            }}
          >
            {activeCount} active
          </span>
          {isMutedNow && (
            <button
              type="button"
              data-testid="alerts-muted-pill"
              onClick={() => setAlertMuteForMinutes(null)}
              title="Click to unmute alerts"
              style={{
                fontSize: '10px',
                fontWeight: 600,
                padding: '1px 6px',
                borderRadius: '999px',
                border: '1px solid rgba(245, 158, 11, 0.45)',
                backgroundColor: 'rgba(245, 158, 11, 0.14)',
                color: '#f59e0b',
                cursor: 'pointer',
              }}
            >
              Muted
            </button>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
          {isRinging && (
            <button
              type="button"
              data-testid="alerts-drawer-silence-btn"
              onClick={() => stopAlertSound()}
              title="Stop ringing alert sound"
              style={{
                height: '28px',
                padding: '0 8px',
                borderRadius: '6px',
                border: '1px solid rgba(242, 54, 69, 0.45)',
                backgroundColor: 'rgba(242, 54, 69, 0.14)',
                color: '#f23645',
                fontSize: '11.5px',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                cursor: 'pointer',
              }}
            >
              <VolumeX size={13} />
              <span>Silence</span>
            </button>
          )}

          <button
            type="button"
            data-testid="alerts-snooze-btn"
            title={isMutedNow ? 'Manage / Unmute snooze' : 'Mute / Snooze notifications'}
            onClick={() => setShowMuteMenu((p) => !p)}
            style={{
              height: '28px',
              width: '28px',
              padding: 0,
              borderRadius: '6px',
              border: `1px solid ${isMutedNow ? '#f59e0b' : borderCol}`,
              backgroundColor: isMutedNow ? 'rgba(245, 158, 11, 0.14)' : 'transparent',
              color: isMutedNow ? '#f59e0b' : mutedCol,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <BellOff size={13} />
          </button>

          <button
            type="button"
            className="custom-alerts-new-btn"
            onClick={onCreateAlert}
            style={{
              height: '28px',
              padding: '0 10px',
              borderRadius: '6px',
              border: 'none',
              backgroundColor: '#2962ff',
              color: '#ffffff',
              fontSize: '11.5px',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              cursor: 'pointer',
            }}
          >
            <Plus size={13} />
            <span>New</span>
          </button>

          <PanelCloseButton
            onClick={() => onCloseRef.current()}
            ariaLabel="Close Alerts Panel"
            title="Close"
            isLight={isLight}
          />
        </div>

        {/* Snooze / Mute Popover */}
        {showMuteMenu && (
          <div
            data-testid="alerts-snooze-menu"
            style={{
              position: 'absolute',
              top: '46px',
              right: '44px',
              minWidth: '150px',
              backgroundColor: surfaceBg,
              border: `1px solid ${borderCol}`,
              borderRadius: '8px',
              boxShadow: '0 10px 26px rgba(0, 0, 0, 0.45)',
              padding: '5px',
              display: 'flex',
              flexDirection: 'column',
              gap: '2px',
              zIndex: 40,
            }}
          >
            {[
              { label: 'Snooze 15 min', mins: 15 },
              { label: 'Snooze 1 hour', mins: 60 },
              { label: 'Mute Indefinitely', mins: Infinity },
              ...(isMutedNow ? [{ label: 'Unmute Alerts', mins: null }] : []),
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  setAlertMuteForMinutes(item.mins);
                  setShowMuteMenu(false);
                }}
                style={{
                  textAlign: 'left',
                  padding: '6px 9px',
                  borderRadius: '5px',
                  border: 'none',
                  backgroundColor: 'transparent',
                  color: item.mins === null ? '#089981' : textCol,
                  fontSize: '12px',
                  fontWeight: item.mins === null ? 600 : 500,
                  cursor: 'pointer',
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Sub-tabs */}
      <div
        style={{
          display: 'flex',
          padding: '0 14px',
          gap: '8px',
          borderBottom: `1px solid ${borderCol}`,
          backgroundColor: cardBg,
        }}
      >
        <button
          type="button"
          onClick={() => setActiveTab('alerts')}
          style={{
            padding: '8px 6px',
            background: 'transparent',
            border: 'none',
            borderBottom: activeTab === 'alerts' ? '2px solid #2962ff' : '2px solid transparent',
            color: activeTab === 'alerts' ? '#2962ff' : mutedCol,
            fontSize: '12px',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Alerts ({alerts.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('logs')}
          style={{
            padding: '8px 6px',
            background: 'transparent',
            border: 'none',
            borderBottom: activeTab === 'logs' ? '2px solid #2962ff' : '2px solid transparent',
            color: activeTab === 'logs' ? '#2962ff' : mutedCol,
            fontSize: '12px',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Trigger Log ({logs.length})
        </button>
      </div>

      {/* Filters */}
      <div style={{ padding: '10px 12px', borderBottom: `1px solid ${borderCol}`, display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <Search size={13} style={{ position: 'absolute', left: '9px', color: mutedCol, pointerEvents: 'none' }} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter alerts by ticker, tool, indicator, price..."
            style={{
              width: '100%',
              height: '30px',
              padding: '0 24px 0 28px',
              borderRadius: '6px',
              border: `1px solid ${isLight ? '#d1d4dc' : '#434651'}`,
              backgroundColor: cardBg,
              color: textCol,
              fontSize: '12px',
              outline: 'none',
              boxSizing: 'border-box',
            }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              style={{
                position: 'absolute',
                right: '7px',
                background: 'transparent',
                border: 'none',
                color: mutedCol,
                cursor: 'pointer',
                display: 'flex',
              }}
            >
              <X size={12} />
            </button>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
          <div style={{ display: 'flex', gap: '4px' }}>
            {(['all', 'current'] as const).map((scope) => (
              <button
                key={scope}
                type="button"
                onClick={() => setSymbolScope(scope)}
                style={{
                  padding: '3px 8px',
                  borderRadius: '4px',
                  border: `1px solid ${symbolScope === scope ? '#2962ff' : borderCol}`,
                  backgroundColor: symbolScope === scope ? 'rgba(41, 98, 255, 0.14)' : 'transparent',
                  color: symbolScope === scope ? '#2962ff' : mutedCol,
                  fontSize: '11px',
                  fontWeight: 500,
                  cursor: 'pointer',
                }}
              >
                {scope === 'all' ? 'All Symbols' : normCurrentSym}
              </button>
            ))}
          </div>

          {activeTab === 'alerts' && (
            <CustomDropdown
              className="custom-alerts-status-dropdown"
              value={statusFilter}
              options={[
                { value: 'all', label: 'All Status' },
                { value: 'active', label: 'Active' },
                { value: 'triggered', label: 'Triggered' },
                { value: 'paused', label: 'Paused' },
              ]}
              onChange={(val) => setStatusFilter(val)}
              width={108}
              height={26}
              align="right"
            />
          )}
        </div>
      </div>

      {/* List Content */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {activeTab === 'alerts' ? (
          filteredAlerts.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '36px 14px', color: mutedCol, fontSize: '12.5px' }}>
              No alerts match the current filter.
            </div>
          ) : (
            filteredAlerts.map((alert) => {
              const statusColor =
                alert.status === 'active'
                  ? '#089981'
                  : alert.status === 'triggered'
                  ? '#f59e0b'
                  : mutedCol;
              const statusBg =
                alert.status === 'active'
                  ? 'rgba(8, 153, 129, 0.14)'
                  : alert.status === 'triggered'
                  ? 'rgba(245, 158, 11, 0.14)'
                  : isLight
                  ? '#edf0f5'
                  : 'rgba(134, 137, 147, 0.14)';
              const drawingMissing = isDrawingMissingOnChart(alert);

              return (
                <div
                  key={alert.id}
                  data-testid={`alert-card-${alert.id}`}
                  onMouseEnter={() => emitHoverHighlight(alert)}
                  onMouseLeave={() => emitHoverHighlight(null)}
                  onClick={() => {
                    if (alert.symbol !== normCurrentSym && onSelectSymbol) {
                      onSelectSymbol(alert.symbol);
                    }
                  }}
                  style={{
                    padding: '10px 11px',
                    borderRadius: '8px',
                    border: `1px solid ${borderCol}`,
                    backgroundColor: cardBg,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                    cursor: alert.symbol !== normCurrentSym && onSelectSymbol ? 'pointer' : 'default',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', minWidth: 0, flexWrap: 'wrap' }}>
                      <span
                        style={{
                          width: '8px',
                          height: '8px',
                          borderRadius: '50%',
                          backgroundColor: alert.color,
                          flexShrink: 0,
                        }}
                      />
                      <span style={{ fontSize: '12.5px', fontWeight: 600, color: titleCol }}>
                        {alert.symbol}
                      </span>
                      <span
                        style={{
                          fontSize: '10px',
                          fontWeight: 600,
                          padding: '1px 6px',
                          borderRadius: '4px',
                          backgroundColor: statusBg,
                          color: statusColor,
                          textTransform: 'uppercase',
                        }}
                      >
                        {alert.status}
                      </span>
                      {alert.drawingRef && (
                        <span
                          data-testid="alert-card-drawing-badge"
                          title={`Synced with ${alert.drawingRef.label} drawing`}
                          style={{
                            fontSize: '10px',
                            fontWeight: 600,
                            padding: '1px 6px',
                            borderRadius: '4px',
                            backgroundColor: isLight ? '#eef2ff' : 'rgba(41, 98, 255, 0.18)',
                            color: '#2962ff',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px',
                            maxWidth: '100px',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          <AlarmClockPlus size={10} style={{ flexShrink: 0 }} />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {alert.drawingRef.label}
                          </span>
                        </span>
                      )}
                      {drawingMissing && (
                        <span
                          data-testid="alert-card-unlinked-badge"
                          title="Drawing overlay was deleted from the chart; alert uses its last cached level"
                          style={{
                            fontSize: '9.5px',
                            fontWeight: 600,
                            padding: '1px 5px',
                            borderRadius: '4px',
                            backgroundColor: 'rgba(245, 158, 11, 0.16)',
                            color: '#f59e0b',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px',
                          }}
                        >
                          <Link2Off size={9} />
                          <span>Unlinked</span>
                        </span>
                      )}
                      {alert.indicatorRef && (
                        <span
                          data-testid="alert-card-indicator-badge"
                          title={`Tracking ${alert.indicatorRef.label} (${alert.indicatorRef.figureTitle})`}
                          style={{
                            fontSize: '10px',
                            fontWeight: 600,
                            padding: '1px 6px',
                            borderRadius: '4px',
                            backgroundColor: 'rgba(8, 153, 129, 0.16)',
                            color: '#089981',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px',
                            maxWidth: '115px',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          <Activity size={10} style={{ flexShrink: 0 }} />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {alert.indicatorRef.label}
                          </span>
                        </span>
                      )}
                      {alert.notifyWebhook && alert.webhookUrl && (
                        <span title={`Webhook: ${alert.webhookUrl}`} style={{ color: '#2962ff', display: 'inline-flex' }}>
                          <Webhook size={11} />
                        </span>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '2px', flexShrink: 0 }}>
                      {alert.status === 'triggered' ? (
                        <button
                          type="button"
                          data-testid="alert-card-rearm-btn"
                          title="Reactivate / Rearm alert"
                          onClick={(e) => {
                            e.stopPropagation();
                            rearmPriceAlert(alert.id);
                          }}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: '#089981',
                            cursor: 'pointer',
                            padding: '4px',
                            borderRadius: '4px',
                            display: 'flex',
                          }}
                        >
                          <RotateCcw size={13} />
                        </button>
                      ) : (
                        <button
                          type="button"
                          title={alert.status === 'active' ? 'Pause alert' : 'Activate / Resume alert'}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleAlertPause(alert.id);
                          }}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: mutedCol,
                            cursor: 'pointer',
                            padding: '4px',
                            borderRadius: '4px',
                            display: 'flex',
                          }}
                        >
                          {alert.status === 'active' ? <Pause size={13} /> : <Play size={13} />}
                        </button>
                      )}
                      <button
                        type="button"
                        data-testid="alert-card-clone-btn"
                        title="Clone / Duplicate alert"
                        onClick={(e) => {
                          e.stopPropagation();
                          clonePriceAlert(alert.id);
                        }}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: mutedCol,
                          cursor: 'pointer',
                          padding: '4px',
                          borderRadius: '4px',
                          display: 'flex',
                        }}
                      >
                        <Copy size={13} />
                      </button>
                      <button
                        type="button"
                        title="Edit alert"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEditAlert(alert);
                        }}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: mutedCol,
                          cursor: 'pointer',
                          padding: '4px',
                          borderRadius: '4px',
                          display: 'flex',
                        }}
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        title="Delete alert"
                        onClick={(e) => {
                          e.stopPropagation();
                          deletePriceAlert(alert.id);
                        }}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: '#f23645',
                          cursor: 'pointer',
                          padding: '4px',
                          borderRadius: '4px',
                          display: 'flex',
                        }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12px', gap: '8px' }}>
                    <span style={{ color: textCol, minWidth: 0 }}>
                      {getConditionLabel(alert.condition)}{' '}
                      <strong style={{ fontVariantNumeric: 'tabular-nums', color: titleCol }}>
                        {renderConditionTargetText(alert)}
                      </strong>
                    </span>
                    <span style={{ fontSize: '10.5px', color: mutedCol, display: 'inline-flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                      <span>{getFrequencyShortLabel(alert.frequency)}</span>
                      {alert.notifySound && (
                        <span
                          title={`Sound: ${alert.soundType === 'custom' ? 'Custom Audio' : ALERT_SOUND_OPTIONS.find((s) => s.value === alert.soundType)?.label ?? alert.soundType}`}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '2px' }}
                        >
                          <Volume2 size={10} />
                          <span>
                            {alert.soundType === 'custom' ? 'Custom · ' : ''}
                            {(alert.soundDurationSec ?? 1) <= 1 ? '1×' : `${alert.soundDurationSec}s`}
                          </span>
                        </span>
                      )}
                    </span>
                  </div>

                  <div style={{ fontSize: '11px', color: mutedCol, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {alert.message}
                  </div>
                </div>
              );
            })
          )
        ) : filteredLogs.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '36px 14px', color: mutedCol, fontSize: '12.5px' }}>
            No triggered alert events recorded yet.
          </div>
        ) : (
          filteredLogs.map((log) => (
            <div
              key={log.id}
              style={{
                padding: '9px 11px',
                borderRadius: '8px',
                border: `1px solid ${borderCol}`,
                backgroundColor: cardBg,
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: log.color }} />
                  <span style={{ fontSize: '12px', fontWeight: 600, color: titleCol }}>{log.symbol}</span>
                  {(log.drawingLabel || log.indicatorLabel) && (
                    <span style={{ fontSize: '10px', color: '#2962ff', fontWeight: 600 }}>
                      {log.drawingLabel || log.indicatorLabel}
                    </span>
                  )}
                  {log.muted && (
                    <span style={{ fontSize: '9.5px', color: '#f59e0b', fontWeight: 600 }}>Muted</span>
                  )}
                  {log.webhookStatus && (
                    <span style={{ fontSize: '9.5px', color: log.webhookStatus === 'sent' ? '#089981' : '#f23645', fontWeight: 600 }}>
                      Hook: {log.webhookStatus}
                    </span>
                  )}
                </div>
                <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#f59e0b', fontVariantNumeric: 'tabular-nums' }}>
                  {formatAlertPrice(log.triggeredPrice)}
                </span>
              </div>
              <div style={{ fontSize: '11.5px', color: textCol }}>{log.message}</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '10.5px', color: mutedCol }}>
                <Clock size={11} />
                <span>{formatTime(log.triggeredAt)}</span>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Bulk Footer Actions & Log Export */}
      {((activeTab === 'alerts' && alerts.length > 0) || (activeTab === 'logs' && logs.length > 0)) && (
        <div
          style={{
            padding: '8px 12px',
            borderTop: `1px solid ${borderCol}`,
            backgroundColor: headerFooterBg,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '6px',
            flexWrap: 'wrap',
          }}
        >
          {activeTab === 'alerts' ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {activeCount > 0 && (
                  <button
                    type="button"
                    data-testid="alerts-pause-all-btn"
                    onClick={pauseAllAlerts}
                    style={{ background: 'transparent', border: 'none', color: mutedCol, fontSize: '11px', cursor: 'pointer', padding: 0 }}
                  >
                    Pause All
                  </button>
                )}
                {pausedCount > 0 && (
                  <button
                    type="button"
                    data-testid="alerts-resume-all-btn"
                    onClick={resumeAllAlerts}
                    style={{ background: 'transparent', border: 'none', color: '#089981', fontSize: '11px', fontWeight: 600, cursor: 'pointer', padding: 0 }}
                  >
                    Resume All
                  </button>
                )}
                {triggeredCount > 0 && (
                  <button
                    type="button"
                    onClick={clearTriggeredAlerts}
                    style={{ background: 'transparent', border: 'none', color: mutedCol, fontSize: '11px', cursor: 'pointer', padding: 0 }}
                  >
                    Clear Triggered ({triggeredCount})
                  </button>
                )}
              </div>

              {confirmDeleteAll ? (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <button
                    type="button"
                    data-testid="alerts-confirm-delete-all-btn"
                    onClick={() => {
                      deleteAllAlerts();
                      setConfirmDeleteAll(false);
                    }}
                    style={{ background: 'rgba(242, 54, 69, 0.14)', border: '1px solid #f23645', borderRadius: '4px', color: '#f23645', fontSize: '10.5px', fontWeight: 600, cursor: 'pointer', padding: '2px 6px' }}
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteAll(false)}
                    style={{ background: 'transparent', border: 'none', color: mutedCol, fontSize: '10.5px', cursor: 'pointer', padding: 0 }}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  data-testid="alerts-delete-all-btn"
                  onClick={() => setConfirmDeleteAll(true)}
                  style={{ background: 'transparent', border: 'none', color: '#f23645', fontSize: '11px', cursor: 'pointer', padding: 0 }}
                >
                  Delete All
                </button>
              )}
            </>
          ) : (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  data-testid="alerts-export-csv-btn"
                  onClick={() =>
                    downloadAlertExport(exportAlertLogsCsv(filteredLogs), 'alert-logs.csv', 'text/csv;charset=utf-8')
                  }
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#2962ff',
                    fontSize: '11px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '3px',
                    padding: 0,
                  }}
                >
                  <Download size={11} />
                  <span>CSV</span>
                </button>
                <button
                  type="button"
                  data-testid="alerts-export-json-btn"
                  onClick={() =>
                    downloadAlertExport(exportAlertLogsJson(filteredLogs), 'alert-logs.json', 'application/json')
                  }
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#2962ff',
                    fontSize: '11px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '3px',
                    padding: 0,
                  }}
                >
                  <Download size={11} />
                  <span>JSON</span>
                </button>
              </div>
              <button
                type="button"
                onClick={clearAlertLogs}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: mutedCol,
                  fontSize: '11.5px',
                  cursor: 'pointer',
                }}
              >
                Clear Log
              </button>
            </>
          )}
        </div>
      )}
    </div>,
    portalContainer
  );
};

export default AlertsDrawer;
