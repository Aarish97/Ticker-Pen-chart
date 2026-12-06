import React, { useEffect, useRef, useState } from 'react';
import { GripVertical, Scissors, Play, Pause, SkipBack, SkipForward, ChevronsRight, ChevronDown, X } from 'lucide-react';
import { isLightChrome, subscribeChromeTheme } from '../utils/themeManager';
import { announcePanelOpen, subscribeCloseOtherPanels } from '../utils/panelCoordinator';
import {
  REPLAY_SPEED_OPTIONS,
  type ReplayStatus,
  formatReplayTimestamp,
} from '../utils/replayHelpers';

export interface ReplayControlsBarProps {
  status: ReplayStatus;
  isPlaying: boolean;
  speed: number;
  currentIndex: number;
  totalBars: number;
  currentTimestamp: number | null;
  periodText?: string;
  canStepBack: boolean;
  canStepForward: boolean;
  onJumpToBar: () => void;
  onTogglePlay: () => void;
  onStepForward: () => void;
  onStepBackward: () => void;
  onSpeedChange: (speed: number) => void;
  onExitReplay: () => void;
  onCancelSelect: () => void;
}

export const ReplayControlsBar: React.FC<ReplayControlsBarProps> = ({
  status,
  isPlaying,
  speed,
  currentIndex,
  totalBars,
  currentTimestamp,
  periodText,
  canStepBack,
  canStepForward,
  onJumpToBar,
  onTogglePlay,
  onStepForward,
  onStepBackward,
  onSpeedChange,
  onExitReplay,
  onCancelSelect,
}) => {
  const [isLight, setIsLight] = useState<boolean>(() => isLightChrome());
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragStateRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setIsLight(isLightChrome());
    return subscribeChromeTheme((effective) => {
      setIsLight(effective === 'light');
    });
  }, []);

  useEffect(() => {
    if (status !== 'active') {
      setShowSpeedMenu(false);
    }
    if (status === 'idle') {
      setDragOffset({ x: 0, y: 0 });
    }
  }, [status]);

  useEffect(() => {
    const unsub = subscribeCloseOtherPanels('replay-speed', 'subdropdown', () => {
      setShowSpeedMenu(false);
    });
    const handleOutside = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setShowSpeedMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => {
      unsub();
      document.removeEventListener('mousedown', handleOutside);
    };
  }, []);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!dragStateRef.current) return;
      const dx = e.clientX - dragStateRef.current.startX;
      const dy = e.clientY - dragStateRef.current.startY;
      setDragOffset({
        x: dragStateRef.current.origX + dx,
        y: dragStateRef.current.origY + dy,
      });
    };
    const handleMouseUp = () => {
      dragStateRef.current = null;
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  if (status === 'idle') return null;

  const surfaceBg = isLight ? 'rgba(255, 255, 255, 0.96)' : 'rgba(24, 28, 39, 0.96)';
  const borderCol = isLight ? '#d1d4dc' : '#363c4e';
  const textPrimary = isLight ? '#131722' : '#d1d4dc';
  const textMuted = isLight ? '#6a6d78' : '#868993';
  const hoverBg = isLight ? 'rgba(0, 0, 0, 0.06)' : 'rgba(255, 255, 255, 0.08)';
  const dividerCol = isLight ? '#e0e3eb' : 'rgba(255, 255, 255, 0.1)';
  const menuBg = isLight ? '#ffffff' : '#1e222d';

  const stopAll = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  if (status === 'selecting') {
    return (
      <div
        className="custom-replay-selecting-banner"
        onMouseDown={stopAll}
        onClick={stopAll}
        style={{
          position: 'absolute',
          top: '48px',
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 130,
          display: 'inline-flex',
          alignItems: 'center',
          gap: '10px',
          padding: '6px 12px',
          borderRadius: '8px',
          backgroundColor: surfaceBg,
          border: `1px solid ${borderCol}`,
          boxShadow: isLight
            ? '0 6px 20px rgba(0, 0, 0, 0.14)'
            : '0 8px 24px rgba(0, 0, 0, 0.65)',
          color: textPrimary,
          fontFamily: 'var(--font-sans, Rubik, sans-serif)',
          fontSize: '12px',
          fontWeight: 500,
          backdropFilter: 'blur(8px)',
          userSelect: 'none',
          whiteSpace: 'nowrap',
        }}
      >
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            color: '#2962ff',
            fontWeight: 600,
          }}
        >
          <Scissors size={14} />
          <span>Bar Replay</span>
        </span>
        <span style={{ color: textMuted }}>Click any bar to cut chart & start replay</span>
        <button
          type="button"
          className="custom-replay-cancel-btn"
          onClick={onCancelSelect}
          title="Cancel Bar Replay (Esc)"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '3px 8px',
            borderRadius: '5px',
            border: `1px solid ${borderCol}`,
            backgroundColor: 'transparent',
            color: textPrimary,
            cursor: 'pointer',
            fontSize: '11px',
            fontWeight: 500,
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = hoverBg;
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = 'transparent';
          }}
        >
          <X size={12} />
          <span>Cancel</span>
        </button>
      </div>
    );
  }

  const remainingBars = Math.max(0, totalBars - 1 - currentIndex);
  const currentBarNum = totalBars > 0 ? currentIndex + 1 : 0;

  const iconBtnStyle = (disabled = false, highlighted = false): React.CSSProperties => ({
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '5px',
    height: '30px',
    minWidth: '30px',
    padding: '0 7px',
    border: 'none',
    borderRadius: '6px',
    backgroundColor: highlighted
      ? '#2962ff'
      : 'transparent',
    color: highlighted
      ? '#ffffff'
      : disabled
        ? textMuted
        : textPrimary,
    opacity: disabled ? 0.4 : 1,
    cursor: disabled ? 'default' : 'pointer',
    fontSize: '12px',
    fontWeight: 500,
    fontFamily: 'inherit',
    transition: 'background-color 0.15s, color 0.15s',
  });

  return (
    <div
      ref={barRef}
      className="custom-replay-controls-bar"
      onMouseDown={stopAll}
      onPointerDown={stopAll}
      onClick={stopAll}
      style={{
        position: 'absolute',
        bottom: '48px',
        left: '50%',
        transform: `translate(calc(-50% + ${dragOffset.x}px), ${dragOffset.y}px)`,
        zIndex: 130,
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        padding: '4px 8px',
        borderRadius: '10px',
        backgroundColor: surfaceBg,
        border: `1px solid ${borderCol}`,
        boxShadow: isLight
          ? '0 8px 26px rgba(0, 0, 0, 0.15)'
          : '0 10px 30px rgba(0, 0, 0, 0.72)',
        color: textPrimary,
        fontFamily: 'var(--font-sans, Rubik, sans-serif)',
        backdropFilter: 'blur(10px)',
        userSelect: 'none',
        whiteSpace: 'nowrap',
      }}
    >
      {/* Drag Handle */}
      <div
        title="Drag Replay Toolbar"
        onMouseDown={(e) => {
          e.stopPropagation();
          dragStateRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            origX: dragOffset.x,
            origY: dragOffset.y,
          };
        }}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '18px',
          height: '28px',
          color: textMuted,
          cursor: 'grab',
        }}
      >
        <GripVertical size={14} />
      </div>

      {/* Jump to Bar */}
      <button
        type="button"
        className="custom-replay-jump-btn"
        title="Jump to Bar..."
        onClick={onJumpToBar}
        style={iconBtnStyle(false)}
        onMouseEnter={(e) => {
          e.currentTarget.style.backgroundColor = hoverBg;
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.backgroundColor = 'transparent';
        }}
      >
        <Scissors size={14} />
        <span>Jump to</span>
      </button>

      <div style={{ width: '1px', height: '18px', backgroundColor: dividerCol, margin: '0 2px' }} />

      {/* Step Back (-1) */}
      <button
        type="button"
        className="custom-replay-step-back-btn"
        title="Step Back (-1 bar)"
        disabled={!canStepBack}
        onClick={() => canStepBack && onStepBackward()}
        style={iconBtnStyle(!canStepBack)}
        onMouseEnter={(e) => {
          if (canStepBack) e.currentTarget.style.backgroundColor = hoverBg;
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.backgroundColor = 'transparent';
        }}
      >
        <SkipBack size={15} />
      </button>

      {/* Play / Pause */}
      <button
        type="button"
        className="custom-replay-play-btn"
        title={isPlaying ? 'Pause Replay (Space)' : 'Play Replay (Space)'}
        disabled={!canStepForward && !isPlaying}
        onClick={onTogglePlay}
        style={iconBtnStyle(!canStepForward && !isPlaying, true)}
      >
        {isPlaying ? <Pause size={15} /> : <Play size={15} />}
      </button>

      {/* Step Forward (+1) */}
      <button
        type="button"
        className="custom-replay-step-forward-btn"
        title="Step Forward (+1 bar)"
        disabled={!canStepForward}
        onClick={() => canStepForward && onStepForward()}
        style={iconBtnStyle(!canStepForward)}
        onMouseEnter={(e) => {
          if (canStepForward) e.currentTarget.style.backgroundColor = hoverBg;
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.backgroundColor = 'transparent';
        }}
      >
        <SkipForward size={15} />
      </button>

      {/* Speed Selector */}
      <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
        <button
          type="button"
          className="custom-replay-speed-btn"
          title="Replay Playback Speed"
          onClick={() => {
            const next = !showSpeedMenu;
            if (next) announcePanelOpen('replay-speed', 'subdropdown');
            setShowSpeedMenu(next);
          }}
          style={{
            ...iconBtnStyle(false),
            padding: '0 8px',
            minWidth: '50px',
            backgroundColor: showSpeedMenu ? hoverBg : 'transparent',
          }}
          onMouseEnter={(e) => {
            if (!showSpeedMenu) e.currentTarget.style.backgroundColor = hoverBg;
          }}
          onMouseLeave={(e) => {
            if (!showSpeedMenu) e.currentTarget.style.backgroundColor = 'transparent';
          }}
        >
          <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>{speed}x</span>
          <ChevronDown size={13} />
        </button>

        {showSpeedMenu && (
          <div
            className="custom-replay-speed-menu"
            style={{
              position: 'absolute',
              bottom: '38px',
              left: '50%',
              transform: 'translateX(-50%)',
              minWidth: '88px',
              padding: '4px',
              borderRadius: '8px',
              backgroundColor: menuBg,
              border: `1px solid ${borderCol}`,
              boxShadow: isLight
                ? '0 8px 22px rgba(0, 0, 0, 0.14)'
                : '0 8px 24px rgba(0, 0, 0, 0.72)',
              display: 'flex',
              flexDirection: 'column',
              gap: '2px',
              zIndex: 140,
            }}
          >
            {REPLAY_SPEED_OPTIONS.map((opt) => {
              const active = opt.value === speed;
              return (
                <button
                  key={opt.value}
                  type="button"
                  data-speed-value={opt.value}
                  onClick={() => {
                    onSpeedChange(opt.value);
                    setShowSpeedMenu(false);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    width: '100%',
                    padding: '6px 10px',
                    border: 'none',
                    borderRadius: '5px',
                    backgroundColor: active
                      ? isLight
                        ? 'rgba(41, 98, 255, 0.14)'
                        : 'rgba(41, 98, 255, 0.22)'
                      : 'transparent',
                    color: active ? '#2962ff' : textPrimary,
                    fontWeight: active ? 600 : 500,
                    fontSize: '12px',
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                  onMouseEnter={(e) => {
                    if (!active) e.currentTarget.style.backgroundColor = hoverBg;
                  }}
                  onMouseLeave={(e) => {
                    if (!active) e.currentTarget.style.backgroundColor = 'transparent';
                  }}
                >
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div style={{ width: '1px', height: '18px', backgroundColor: dividerCol, margin: '0 2px' }} />

      {/* Current Replay Bar Readout */}
      <div
        className="custom-replay-status-readout"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          padding: '0 6px',
          fontSize: '11px',
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        <span style={{ color: textPrimary, fontWeight: 500 }}>
          {formatReplayTimestamp(currentTimestamp, periodText)}
        </span>
        <span style={{ color: textMuted }}>
          {currentBarNum}/{totalBars} ({remainingBars > 0 ? `+${remainingBars}` : 'Live end'})
        </span>
      </div>

      <div style={{ width: '1px', height: '18px', backgroundColor: dividerCol, margin: '0 2px' }} />

      {/* Exit Replay / Jump to Real-time */}
      <button
        type="button"
        className="custom-replay-exit-btn"
        title="Exit Bar Replay & Return to Real-time"
        onClick={onExitReplay}
        style={{
          ...iconBtnStyle(false),
          padding: '0 8px',
          color: '#f23645',
          fontWeight: 600,
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.backgroundColor = 'rgba(242, 54, 69, 0.12)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.backgroundColor = 'transparent';
        }}
      >
        <ChevronsRight size={15} />
        <span>Real-time</span>
      </button>
    </div>
  );
};

export default ReplayControlsBar;
