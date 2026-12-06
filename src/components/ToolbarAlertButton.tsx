import React, { useEffect, useState } from 'react';
import { AlarmClockPlus } from 'lucide-react';
import {
  classifyDrawingAlertKind,
  formatDrawingAlertTitle,
  subscribeAlerts,
  type AlertDrawingPoint,
  type AlertDrawingRef,
} from '../utils/alertManager';

export interface ToolbarAlertButtonProps {
  overlayId: string;
  overlayName: string;
  points?: AlertDrawingPoint[];
  extendData?: Record<string, any>;
  isLight?: boolean;
  buttonSize?: number;
  iconSize?: number;
  onAfterClick?: () => void;
}

/**
 * Shared floating-toolbar "Add Alert" button across all drawing tools.
 */
export const ToolbarAlertButton: React.FC<ToolbarAlertButtonProps> = ({
  overlayId,
  overlayName,
  points,
  extendData,
  isLight = false,
  buttonSize = 32,
  iconSize = 19,
  onAfterClick,
}) => {
  const [activeAlertCount, setActiveAlertCount] = useState(0);

  useEffect(() => {
    return subscribeAlerts((alerts) => {
      const count = alerts.filter(
        (a) => a.status === 'active' && a.drawingRef?.overlayId === overlayId
      ).length;
      setActiveAlertCount(count);
    });
  }, [overlayId]);

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();

    let resolvedPoints: AlertDrawingPoint[] = Array.isArray(points) ? points : [];
    let resolvedExt: Record<string, any> = extendData ? { ...extendData } : {};

    try {
      const chart = typeof window !== 'undefined' ? (window as any).__active_chart_instance__ : null;
      const ov = chart && typeof chart.getOverlays === 'function'
        ? (chart.getOverlays() || []).find((o: any) => o?.id === overlayId)
        : null;
      if (ov) {
        if (Array.isArray(ov.points) && ov.points.length > 0) {
          resolvedPoints = ov.points.map((p: any) => ({
            timestamp: p?.timestamp,
            dataIndex: p?.dataIndex,
            value: p?.value,
          }));
        }
        if (ov.extendData) {
          resolvedExt = { ...resolvedExt, ...ov.extendData };
        }
      }
    } catch {
      // Use fallback props
    }

    const label = formatDrawingAlertTitle(overlayName);
    const drawingRef: AlertDrawingRef = {
      overlayId,
      overlayName,
      label,
      kind: classifyDrawingAlertKind(overlayName),
      points: resolvedPoints,
      extendData: resolvedExt,
    };

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('open-create-alert', { detail: { drawing: drawingRef } }));
    }
    onAfterClick?.();
  };

  const hasActive = activeAlertCount > 0;
  const idleColor = hasActive ? '#f59e0b' : (isLight ? '#434651' : '#868993');

  return (
    <button
      type="button"
      data-testid="tool-add-alert-btn"
      onClick={handleClick}
      title={hasActive ? `Add Alert (${activeAlertCount} active on ${formatDrawingAlertTitle(overlayName)})` : `Add Alert on ${formatDrawingAlertTitle(overlayName)}`}
      style={{
        position: 'relative',
        backgroundColor: hasActive ? 'rgba(245, 158, 11, 0.14)' : 'transparent',
        border: hasActive ? '1px solid rgba(245, 158, 11, 0.45)' : '1px solid transparent',
        color: idleColor,
        cursor: 'pointer',
        height: `${buttonSize}px`,
        width: `${buttonSize}px`,
        padding: 0,
        borderRadius: '4px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        outline: 'none',
        transition: 'all 0.15s ease',
        boxSizing: 'border-box',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.color = hasActive ? '#fbbf24' : (isLight ? '#000000' : '#ffffff');
        e.currentTarget.style.backgroundColor = hasActive
          ? 'rgba(245, 158, 11, 0.22)'
          : (isLight ? '#ebedf2' : 'rgba(255, 255, 255, 0.08)');
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.color = idleColor;
        e.currentTarget.style.backgroundColor = hasActive ? 'rgba(245, 158, 11, 0.14)' : 'transparent';
      }}
    >
      <AlarmClockPlus size={iconSize} strokeWidth={1.9} />
      {hasActive && (
        <span
          style={{
            position: 'absolute',
            top: '-3px',
            right: '-3px',
            minWidth: '13px',
            height: '13px',
            borderRadius: '7px',
            backgroundColor: '#f59e0b',
            color: '#131722',
            fontSize: '9px',
            fontWeight: 700,
            lineHeight: '13px',
            textAlign: 'center',
            padding: '0 3px',
            pointerEvents: 'none',
          }}
        >
          {activeAlertCount}
        </span>
      )}
    </button>
  );
};

export default ToolbarAlertButton;
