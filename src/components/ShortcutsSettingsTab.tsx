import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ALL_SHORTCUT_DEFINITIONS,
  SHORTCUT_CATEGORIES,
  formatModifierHoldPreview,
  formatShortcutTokens,
  getCustomShortcuts,
  normalizeShortcutString,
  parseKeyEventToShortcutString,
  resetCustomShortcuts,
  saveCustomShortcuts,
  setShortcutRecording,
  type ShortcutCategoryId,
  type ShortcutDefinition,
} from '../utils/shortcutManager';
import { AlertTriangle, Check, Keyboard, RotateCcw, Search, Undo2, X } from 'lucide-react';

interface ShortcutsSettingsTabProps {
  onShortcutChange?: () => void;
}

interface ConflictBannerState {
  message: string;
  previousMap: Record<string, string>;
}

const KEYCAP_SYMBOL_MAP: Record<string, string> = {
  Up: '↑',
  Down: '↓',
  Left: '←',
  Right: '→',
  Space: 'Space',
  Escape: 'Esc',
  Delete: 'Del',
  Backspace: '⌫ Backspace',
};

function formatKeycapLabel(token: string): string {
  return KEYCAP_SYMBOL_MAP[token] || token;
}

export const ShortcutsSettingsTab: React.FC<ShortcutsSettingsTabProps> = ({ onShortcutChange }) => {
  const [shortcuts, setShortcuts] = useState<Record<string, string>>(() => getCustomShortcuts());
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<'all' | 'modified' | ShortcutCategoryId>('all');
  const [recordingId, setRecordingId] = useState<string | null>(null);
  const [livePreview, setLivePreview] = useState('');
  const [conflictBanner, setConflictBanner] = useState<ConflictBannerState | null>(null);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [statusPill, setStatusPill] = useState<string | null>(null);
  const [hoveredRowId, setHoveredRowId] = useState<string | null>(null);

  const [chromeTheme, setChromeTheme] = useState<'light' | 'dark'>(() => {
    if (typeof document !== 'undefined') {
      return (
        document.body.getAttribute('data-chrome-theme') === 'light' ||
        document.documentElement.getAttribute('data-chrome-theme') === 'light'
      )
        ? 'light'
        : 'dark';
    }
    return 'dark';
  });

  const shortcutsRef = useRef(shortcuts);
  shortcutsRef.current = shortcuts;
  const statusTimerRef = useRef<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const syncTheme = () => {
      const isLightMode =
        document.body.getAttribute('data-chrome-theme') === 'light' ||
        document.documentElement.getAttribute('data-chrome-theme') === 'light';
      setChromeTheme(isLightMode ? 'light' : 'dark');
    };
    const handleThemeEvent = (e: Event) => {
      const eff = (e as CustomEvent<{ effective?: string }>).detail?.effective;
      if (eff) setChromeTheme(eff === 'light' ? 'light' : 'dark');
      else syncTheme();
    };
    window.addEventListener('chrome-theme-changed', handleThemeEvent);
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.body, { attributes: true, attributeFilter: ['data-chrome-theme'] });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-chrome-theme'] });
    return () => {
      window.removeEventListener('chrome-theme-changed', handleThemeEvent);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    const handleExternalUpdate = () => {
      setShortcuts(getCustomShortcuts());
    };
    window.addEventListener('custom-shortcuts-updated', handleExternalUpdate);
    return () => {
      window.removeEventListener('custom-shortcuts-updated', handleExternalUpdate);
      setShortcutRecording(false);
      if (statusTimerRef.current) window.clearTimeout(statusTimerRef.current);
    };
  }, []);

  const flashStatus = (label: string) => {
    setStatusPill(label);
    if (statusTimerRef.current) window.clearTimeout(statusTimerRef.current);
    statusTimerRef.current = window.setTimeout(() => {
      setStatusPill(null);
    }, 2200);
  };

  const applyNewShortcutMapRef = useRef<(next: Record<string, string>, feedbackLabel?: string) => void>(() => {});
  const applyNewShortcutMap = (next: Record<string, string>, feedbackLabel = 'Saved') => {
    setShortcuts(next);
    saveCustomShortcuts(next);
    flashStatus(feedbackLabel);
    onShortcutChange?.();
  };
  applyNewShortcutMapRef.current = applyNewShortcutMap;

  // Capture keyboard events in capture phase while recording so chart/modal handlers cannot interfere
  useEffect(() => {
    setShortcutRecording(Boolean(recordingId));
    if (!recordingId) {
      setLivePreview('');
      return;
    }

    const handleCaptureKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (typeof e.stopImmediatePropagation === 'function') {
        e.stopImmediatePropagation();
      }

      if (e.key === 'Escape' && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey) {
        setRecordingId(null);
        setLivePreview('');
        return;
      }

      const modPreview = formatModifierHoldPreview(e);
      if (modPreview && ['Control', 'Alt', 'Shift', 'Meta', 'AltGraph'].includes(e.key)) {
        setLivePreview(modPreview);
        return;
      }

      const parsed = parseKeyEventToShortcutString(e);
      if (!parsed) return;

      const currentMap = shortcutsRef.current;
      const previousSnapshot = { ...currentMap };
      const normalizedParsed = normalizeShortcutString(parsed);
      const targetDef = ALL_SHORTCUT_DEFINITIONS.find((d) => d.id === recordingId);

      const conflictingDef = ALL_SHORTCUT_DEFINITIONS.find(
        (d) => d.id !== recordingId && normalizeShortcutString(currentMap[d.id] || '').toUpperCase() === normalizedParsed.toUpperCase()
      );

      const next = { ...currentMap };
      if (conflictingDef) {
        next[conflictingDef.id] = '';
        setConflictBanner({
          message: `"${normalizedParsed}" moved from "${conflictingDef.name}" to "${targetDef?.name || 'shortcut'}".`,
          previousMap: previousSnapshot,
        });
      } else {
        setConflictBanner(null);
      }

      next[recordingId] = normalizedParsed;
      applyNewShortcutMapRef.current(next, 'Saved');
      setRecordingId(null);
      setLivePreview('');
    };

    const handleCaptureKeyUp = (e: KeyboardEvent) => {
      const modPreview = formatModifierHoldPreview(e);
      setLivePreview(modPreview);
    };

    const handlePointerDownOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest(`[data-shortcut-recorder-id="${recordingId}"]`)) {
        return;
      }
      setRecordingId(null);
      setLivePreview('');
    };

    window.addEventListener('keydown', handleCaptureKeyDown, true);
    window.addEventListener('keyup', handleCaptureKeyUp, true);
    window.addEventListener('mousedown', handlePointerDownOutside, true);

    return () => {
      window.removeEventListener('keydown', handleCaptureKeyDown, true);
      window.removeEventListener('keyup', handleCaptureKeyUp, true);
      window.removeEventListener('mousedown', handlePointerDownOutside, true);
      setShortcutRecording(false);
    };
  }, [recordingId]);

  const modifiedIds = useMemo(() => {
    const set = new Set<string>();
    for (const def of ALL_SHORTCUT_DEFINITIONS) {
      const cur = normalizeShortcutString(shortcuts[def.id] || '');
      const orig = normalizeShortcutString(def.defaultShortcut || '');
      if (cur !== orig) set.add(def.id);
    }
    return set;
  }, [shortcuts]);

  const activeCount = useMemo(
    () => ALL_SHORTCUT_DEFINITIONS.filter((d) => Boolean((shortcuts[d.id] || '').trim())).length,
    [shortcuts]
  );

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const groups: { id: ShortcutCategoryId; label: string; items: ShortcutDefinition[] }[] = [];

    for (const cat of SHORTCUT_CATEGORIES) {
      if (selectedFilter !== 'all' && selectedFilter !== 'modified' && selectedFilter !== cat.id) {
        continue;
      }
      const items = ALL_SHORTCUT_DEFINITIONS.filter((def) => {
        if (def.category !== cat.id) return false;
        if (selectedFilter === 'modified' && !modifiedIds.has(def.id)) return false;
        if (!q) return true;
        const bound = (shortcuts[def.id] || '').toLowerCase();
        return (
          def.name.toLowerCase().includes(q) ||
          def.categoryLabel.toLowerCase().includes(q) ||
          (def.description || '').toLowerCase().includes(q) ||
          bound.includes(q) ||
          bound.replace(/\s+/g, '').includes(q.replace(/\s+/g, ''))
        );
      });
      if (items.length > 0) {
        groups.push({ id: cat.id, label: cat.label, items });
      }
    }
    return groups;
  }, [searchQuery, selectedFilter, shortcuts, modifiedIds]);

  const clearSingleShortcut = (defId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const next = { ...shortcuts, [defId]: '' };
    setConflictBanner(null);
    if (recordingId === defId) setRecordingId(null);
    applyNewShortcutMap(next, 'Cleared');
  };

  const restoreSingleDefault = (def: ShortcutDefinition, e: React.MouseEvent) => {
    e.stopPropagation();
    const targetDefault = normalizeShortcutString(def.defaultShortcut || '');
    const previousSnapshot = { ...shortcuts };
    const conflictingDef = targetDefault
      ? ALL_SHORTCUT_DEFINITIONS.find(
          (d) => d.id !== def.id && normalizeShortcutString(shortcuts[d.id] || '').toUpperCase() === targetDefault.toUpperCase()
        )
      : undefined;

    const next = { ...shortcuts, [def.id]: targetDefault };
    if (conflictingDef) {
      next[conflictingDef.id] = '';
      setConflictBanner({
        message: `"${targetDefault}" restored to "${def.name}" (cleared from "${conflictingDef.name}").`,
        previousMap: previousSnapshot,
      });
    } else {
      setConflictBanner(null);
    }
    applyNewShortcutMap(next, 'Restored');
  };

  const handleConfirmResetAll = () => {
    const defaults = resetCustomShortcuts();
    setShortcuts(defaults);
    setRecordingId(null);
    setConflictBanner(null);
    setConfirmingReset(false);
    if (selectedFilter === 'modified') setSelectedFilter('all');
    flashStatus('Defaults restored');
    onShortcutChange?.();
  };

  const handleUndoConflict = () => {
    if (!conflictBanner) return;
    applyNewShortcutMap(conflictBanner.previousMap, 'Reverted');
    setConflictBanner(null);
  };

  const isLight = chromeTheme === 'light';
  const surfaceBg = isLight ? '#f7f9fc' : '#1b1e29';
  const surfaceBorder = isLight ? '#e0e3eb' : 'rgba(255, 255, 255, 0.08)';
  const rowHoverBg = isLight ? '#f2f5fb' : 'rgba(255, 255, 255, 0.04)';
  const textPrimary = isLight ? '#131722' : '#eef0f6';
  const textSecondary = isLight ? '#5d606b' : '#8e93a4';
  const keycapBg = isLight ? '#ffffff' : '#252936';
  const keycapBorder = isLight ? '#d1d6e3' : 'rgba(255, 255, 255, 0.14)';

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        height: '100%',
        minHeight: 0,
        color: textPrimary,
        fontFamily: 'var(--font-sans)',
      }}
    >
      {/* Header Row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0 }}>
          <div
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '7px',
              backgroundColor: 'rgba(41, 98, 255, 0.14)',
              border: '1px solid rgba(41, 98, 255, 0.28)',
              color: '#2962ff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Keyboard size={15} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1px', minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
              <span style={{ fontSize: '13.5px', fontWeight: 600, color: textPrimary }}>
                Keyboard Shortcuts
              </span>
              <span
                style={{
                  fontSize: '10.5px',
                  fontWeight: 600,
                  padding: '1px 6px',
                  borderRadius: '999px',
                  backgroundColor: isLight ? '#eef2fb' : 'rgba(255, 255, 255, 0.06)',
                  color: textSecondary,
                }}
              >
                {activeCount} / {ALL_SHORTCUT_DEFINITIONS.length} active
              </span>
              {statusPill && (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '3px',
                    fontSize: '10.5px',
                    fontWeight: 600,
                    color: '#089981',
                    backgroundColor: 'rgba(8, 153, 129, 0.12)',
                    padding: '1px 7px',
                    borderRadius: '999px',
                  }}
                >
                  <Check size={11} />
                  {statusPill}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Inline Two-Step Reset Control */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
          {confirmingReset ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <button
                type="button"
                data-shortcut-action="confirm-reset"
                onClick={handleConfirmResetAll}
                style={{
                  padding: '5px 9px',
                  fontSize: '11.5px',
                  fontWeight: 600,
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: '#2962ff',
                  color: '#ffffff',
                  cursor: 'pointer',
                }}
              >
                Confirm Reset
              </button>
              <button
                type="button"
                data-shortcut-action="cancel-reset"
                onClick={() => setConfirmingReset(false)}
                title="Cancel reset"
                style={{
                  width: '24px',
                  height: '24px',
                  borderRadius: '6px',
                  border: `1px solid ${surfaceBorder}`,
                  backgroundColor: surfaceBg,
                  color: textSecondary,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <X size={12} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              data-shortcut-action="reset-all"
              onClick={() => setConfirmingReset(true)}
              disabled={modifiedIds.size === 0}
              title={modifiedIds.size > 0 ? 'Restore all default shortcuts' : 'All shortcuts match defaults'}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '5px 9px',
                fontSize: '11.5px',
                fontWeight: 600,
                borderRadius: '6px',
                border: `1px solid ${surfaceBorder}`,
                backgroundColor: surfaceBg,
                color: modifiedIds.size > 0 ? textPrimary : textSecondary,
                opacity: modifiedIds.size > 0 ? 1 : 0.55,
                cursor: modifiedIds.size > 0 ? 'pointer' : 'default',
                transition: 'all 0.14s ease',
              }}
            >
              <RotateCcw size={12} />
              Reset All
            </button>
          )}
        </div>
      </div>

      {/* Search + Category Filter Strip */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flexShrink: 0 }}>
        <div
          style={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
          }}
        >
          <Search
            size={14}
            style={{
              position: 'absolute',
              left: '10px',
              color: textSecondary,
              pointerEvents: 'none',
            }}
          />
          <input
            ref={searchInputRef}
            type="text"
            aria-label="Search shortcuts"
            placeholder="Search by tool, action, or shortcut (e.g. Alert, Alt + T)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              width: '100%',
              height: '32px',
              paddingLeft: '31px',
              paddingRight: searchQuery ? '28px' : '10px',
              borderRadius: '7px',
              border: `1px solid ${surfaceBorder}`,
              backgroundColor: surfaceBg,
              color: textPrimary,
              fontSize: '12px',
              outline: 'none',
              boxSizing: 'border-box',
              transition: 'border-color 0.15s ease',
            }}
            onFocus={(e) => {
              e.currentTarget.style.borderColor = '#2962ff';
            }}
            onBlur={(e) => {
              e.currentTarget.style.borderColor = surfaceBorder;
            }}
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearchQuery('')}
              style={{
                position: 'absolute',
                right: '7px',
                width: '18px',
                height: '18px',
                borderRadius: '4px',
                border: 'none',
                backgroundColor: 'transparent',
                color: textSecondary,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 0,
              }}
            >
              <X size={13} />
            </button>
          )}
        </div>

        {/* Category Filter Pills */}
        <div
          className="shortcuts-category-bar"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '5px',
          }}
        >
          <button
            type="button"
            data-shortcut-filter="all"
            onClick={() => setSelectedFilter('all')}
            style={{
              padding: '4px 9px',
              borderRadius: '6px',
              fontSize: '11px',
              fontWeight: 600,
              whiteSpace: 'nowrap',
              border: selectedFilter === 'all' ? '1px solid #2962ff' : `1px solid ${surfaceBorder}`,
              backgroundColor: selectedFilter === 'all' ? 'rgba(41, 98, 255, 0.14)' : surfaceBg,
              color: selectedFilter === 'all' ? '#2962ff' : textSecondary,
              cursor: 'pointer',
            }}
          >
            All
          </button>

          {modifiedIds.size > 0 && (
            <button
              type="button"
              data-shortcut-filter="modified"
              onClick={() => setSelectedFilter('modified')}
              style={{
                padding: '4px 9px',
                borderRadius: '6px',
                fontSize: '11px',
                fontWeight: 600,
                whiteSpace: 'nowrap',
                border: selectedFilter === 'modified' ? '1px solid #2962ff' : `1px solid ${surfaceBorder}`,
                backgroundColor: selectedFilter === 'modified' ? 'rgba(41, 98, 255, 0.14)' : surfaceBg,
                color: selectedFilter === 'modified' ? '#2962ff' : '#4c80ff',
                cursor: 'pointer',
              }}
            >
              Modified ({modifiedIds.size})
            </button>
          )}

          {SHORTCUT_CATEGORIES.map((cat) => {
            const active = selectedFilter === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                data-shortcut-filter={cat.id}
                onClick={() => setSelectedFilter(cat.id)}
                style={{
                  padding: '4px 9px',
                  borderRadius: '6px',
                  fontSize: '11px',
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                  border: active ? '1px solid #2962ff' : `1px solid ${surfaceBorder}`,
                  backgroundColor: active ? 'rgba(41, 98, 255, 0.14)' : surfaceBg,
                  color: active ? '#2962ff' : textSecondary,
                  cursor: 'pointer',
                  transition: 'all 0.12s ease',
                }}
              >
                {cat.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Conflict Notice Banner with 1-Click Undo */}
      {conflictBanner && (
        <div
          role="status"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            padding: '7px 10px',
            borderRadius: '7px',
            backgroundColor: isLight ? 'rgba(245, 158, 11, 0.1)' : 'rgba(245, 158, 11, 0.12)',
            border: '1px solid rgba(245, 158, 11, 0.3)',
            color: isLight ? '#92400e' : '#fbbf24',
            fontSize: '11.5px',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
            <AlertTriangle size={14} style={{ flexShrink: 0 }} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {conflictBanner.message}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
            <button
              type="button"
              data-shortcut-action="undo-conflict"
              onClick={handleUndoConflict}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '2px 7px',
                borderRadius: '4px',
                border: '1px solid currentColor',
                backgroundColor: 'transparent',
                color: 'inherit',
                fontSize: '11px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <Undo2 size={11} />
              Undo
            </button>
            <button
              type="button"
              onClick={() => setConflictBanner(null)}
              aria-label="Dismiss conflict notice"
              style={{
                border: 'none',
                background: 'transparent',
                color: 'inherit',
                cursor: 'pointer',
                display: 'flex',
                padding: '2px',
              }}
            >
              <X size={13} />
            </button>
          </div>
        </div>
      )}

      {/* Scrollable Shortcuts List */}
      <div
        className="shortcuts-list-scroll"
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          paddingRight: '4px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        {filteredGroups.length === 0 ? (
          <div
            style={{
              padding: '32px 16px',
              textAlign: 'center',
              color: textSecondary,
              fontSize: '12.5px',
              backgroundColor: surfaceBg,
              borderRadius: '8px',
              border: `1px dashed ${surfaceBorder}`,
            }}
          >
            No shortcuts match your filter.
          </div>
        ) : (
          filteredGroups.map((group) => (
            <div key={group.id} style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
              {/* Category Header */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '2px 6px 4px',
                  fontSize: '10.5px',
                  fontWeight: 700,
                  letterSpacing: '0.07em',
                  textTransform: 'uppercase',
                  color: textSecondary,
                }}
              >
                <span>{group.label}</span>
                <span style={{ fontWeight: 600, opacity: 0.75 }}>{group.items.length}</span>
              </div>

              {/* Group Card Rows */}
              <div
                style={{
                  borderRadius: '8px',
                  border: `1px solid ${surfaceBorder}`,
                  backgroundColor: surfaceBg,
                  overflow: 'hidden',
                }}
              >
                {group.items.map((def, idx) => {
                  const isRecording = recordingId === def.id;
                  const currentShortcut = shortcuts[def.id] || '';
                  const isModified = modifiedIds.has(def.id);
                  const isHovered = hoveredRowId === def.id;
                  const tokens = formatShortcutTokens(currentShortcut);

                  return (
                    <div
                      key={def.id}
                      data-shortcut-row={def.id}
                      onMouseEnter={() => setHoveredRowId(def.id)}
                      onMouseLeave={() => setHoveredRowId(null)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px',
                        padding: '7px 11px',
                        minHeight: '36px',
                        boxSizing: 'border-box',
                        borderTop: idx > 0 ? `1px solid ${surfaceBorder}` : 'none',
                        backgroundColor: isRecording
                          ? 'rgba(41, 98, 255, 0.08)'
                          : isHovered
                          ? rowHoverBg
                          : 'transparent',
                        transition: 'background-color 0.12s ease',
                      }}
                    >
                      {/* Left Label */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0, flex: 1 }}>
                        <span
                          title={def.description || def.name}
                          style={{
                            fontSize: '12.5px',
                            fontWeight: 500,
                            color: textPrimary,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {def.name}
                        </span>
                        {isModified && (
                          <span
                            title={def.defaultShortcut ? `Default: ${def.defaultShortcut}` : 'Custom binding'}
                            style={{
                              fontSize: '9.5px',
                              fontWeight: 700,
                              letterSpacing: '0.03em',
                              padding: '1px 5px',
                              borderRadius: '4px',
                              backgroundColor: 'rgba(41, 98, 255, 0.14)',
                              color: '#4c80ff',
                              flexShrink: 0,
                            }}
                          >
                            MOD
                          </span>
                        )}
                      </div>

                      {/* Right Controls + Keycaps */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
                        {isModified && !isRecording && (
                          <button
                            type="button"
                            data-shortcut-restore={def.id}
                            title={def.defaultShortcut ? `Restore default (${def.defaultShortcut})` : 'Restore unassigned default'}
                            onClick={(e) => restoreSingleDefault(def, e)}
                            style={{
                              width: '22px',
                              height: '22px',
                              borderRadius: '5px',
                              border: 'none',
                              backgroundColor: 'transparent',
                              color: textSecondary,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              opacity: isHovered ? 1 : 0.6,
                              padding: 0,
                            }}
                          >
                            <RotateCcw size={12} />
                          </button>
                        )}

                        {currentShortcut && !isRecording && (
                          <button
                            type="button"
                            data-shortcut-clear={def.id}
                            title="Clear shortcut"
                            onClick={(e) => clearSingleShortcut(def.id, e)}
                            style={{
                              width: '22px',
                              height: '22px',
                              borderRadius: '5px',
                              border: 'none',
                              backgroundColor: 'transparent',
                              color: textSecondary,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              opacity: isHovered ? 1 : 0.5,
                              padding: 0,
                            }}
                          >
                            <X size={12} />
                          </button>
                        )}

                        <button
                          type="button"
                          data-shortcut-recorder-id={def.id}
                          className={isRecording ? 'custom-shortcut-recorder' : undefined}
                          onClick={() => {
                            setConfirmingReset(false);
                            setRecordingId(isRecording ? null : def.id);
                          }}
                          title={isRecording ? 'Press desired key combo (Esc to cancel)' : 'Click to record new shortcut'}
                          style={{
                            minWidth: '108px',
                            height: '26px',
                            padding: '0 8px',
                            borderRadius: '6px',
                            border: isRecording
                              ? '1px solid #2962ff'
                              : tokens.length > 0
                              ? `1px solid ${surfaceBorder}`
                              : `1px dashed ${surfaceBorder}`,
                            backgroundColor: isRecording
                              ? 'rgba(41, 98, 255, 0.16)'
                              : tokens.length > 0
                              ? (isLight ? '#eef2f9' : 'rgba(255, 255, 255, 0.04)')
                              : 'transparent',
                            color: isRecording ? '#6c99ff' : textSecondary,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '4px',
                            outline: 'none',
                            boxShadow: isRecording ? '0 0 0 2px rgba(41, 98, 255, 0.22)' : 'none',
                            transition: 'all 0.12s ease',
                          }}
                        >
                          {isRecording ? (
                            <span style={{ fontSize: '11px', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '5px', whiteSpace: 'nowrap' }}>
                              <span
                                style={{
                                  width: '6px',
                                  height: '6px',
                                  borderRadius: '50%',
                                  backgroundColor: '#2962ff',
                                }}
                              />
                              {livePreview || 'Press keys...'}
                            </span>
                          ) : tokens.length > 0 ? (
                            tokens.map((tok, tokenIdx) => (
                              <React.Fragment key={`${def.id}-${tok}-${tokenIdx}`}>
                                {tokenIdx > 0 && (
                                  <span style={{ fontSize: '10px', opacity: 0.55, userSelect: 'none' }}>+</span>
                                )}
                                <kbd
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    minWidth: '20px',
                                    height: '18px',
                                    padding: '0 5px',
                                    borderRadius: '4px',
                                    borderStyle: 'solid',
                                    borderColor: keycapBorder,
                                    borderWidth: '1px 1px 2px 1px',
                                    backgroundColor: keycapBg,
                                    color: textPrimary,
                                    fontSize: '10.5px',
                                    fontWeight: 600,
                                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                                    lineHeight: 1,
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  {formatKeycapLabel(tok)}
                                </kbd>
                              </React.Fragment>
                            ))
                          ) : (
                            <span style={{ fontSize: '11px', opacity: isHovered ? 0.9 : 0.6 }}>Set key</span>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Compact Footer Hint */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          paddingTop: '5px',
          borderTop: `1px solid ${surfaceBorder}`,
          fontSize: '11px',
          color: textSecondary,
          flexShrink: 0,
        }}
      >
        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          Click badge to record · Backspace/Delete binds directly · Clear (×) unbinds
        </span>
        <span style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
          {recordingId ? 'Esc to cancel' : 'Auto-saved'}
        </span>
      </div>
    </div>
  );
};

export default ShortcutsSettingsTab;
