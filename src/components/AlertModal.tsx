import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Activity, AlarmClockPlus, Bell, Trash2, Upload, Volume2, VolumeX, Webhook } from 'lucide-react';
import { isLightChrome, subscribeChromeTheme } from '../utils/themeManager';
import { usePortalContainer } from '../utils/fullscreenPortal';
import { announcePanelOpen, subscribeCloseOtherPanels } from '../utils/panelCoordinator';
import CustomDropdown from './CustomDropdown';
import ColorPicker from './ColorPicker';
import PanelCloseButton from './PanelCloseButton';
import { useWheelNumberStep } from '../utils/useWheelNumberStep';
import {
  ALERT_COLORS,
  ALERT_FREQUENCY_OPTIONS,
  ALERT_SOUND_DURATION_PRESETS,
  ALERT_SOUND_OPTIONS,
  type AlertCondition,
  type AlertDrawingRef,
  type AlertFrequency,
  type AlertIndicatorRef,
  type AlertSoundType,
  type ChartIndicatorOption,
  type CustomAlertSoundData,
  type PriceAlert,
  clearCustomAlertSound,
  createPriceAlert,
  deletePriceAlert,
  formatAlertPrice,
  getConditionLabel,
  getConditionOptionsForDrawingKind,
  getCustomAlertSound,
  isAlertSoundRinging,
  isPercentageCondition,
  isVolumeSpikeCondition,
  listChartIndicatorsForAlert,
  playAlertSound,
  resolveDrawingAlertGeometry,
  resolveIndicatorAlertSnapshot,
  saveCustomAlertSound,
  stopAlertSound,
  subscribeAlertAudioState,
  subscribeCustomAlertSound,
  syncHorizontalDrawingOverlayPrice,
  testAlertWebhook,
  updatePriceAlert,
} from '../utils/alertManager';

export interface AlertModalProps {
  isOpen: boolean;
  symbol: string;
  interval?: string;
  livePrice: number | null;
  initialPrice?: number | null;
  initialDrawing?: AlertDrawingRef | null;
  initialIndicator?: AlertIndicatorRef | null;
  editingAlert?: PriceAlert | null;
  onClose: () => void;
  onSaved?: (alert: PriceAlert) => void;
}

function toDatetimeLocalValue(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const MiniCheckbox: React.FC<{ checked: boolean; isLight: boolean; size?: number }> = ({
  checked,
  isLight,
  size = 16,
}) => (
  <div
    style={{
      width: `${size}px`,
      height: `${size}px`,
      borderRadius: '4px',
      flexShrink: 0,
      border: checked ? '1px solid #2962ff' : isLight ? '2px solid #b2b5be' : '2px solid #868993',
      backgroundColor: checked ? '#2962ff' : 'transparent',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      transition: 'all 0.15s',
      boxSizing: 'border-box',
    }}
  >
    {checked && (
      <svg width={Math.max(8, size - 6)} height={Math.max(6, size - 8)} viewBox="0 0 10 8" fill="none" style={{ display: 'block' }}>
        <path d="M1.5 4L4 6.5L8.5 1.5" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )}
  </div>
);

interface AlertCheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  isLight: boolean;
  label: string;
  description?: string;
  testId?: string;
}

const AlertCheckboxRow: React.FC<AlertCheckboxProps> = ({
  checked,
  onChange,
  isLight,
  label,
  description,
  testId,
}) => (
  <div
    role="checkbox"
    aria-checked={checked}
    data-testid={testId}
    tabIndex={0}
    onClick={() => onChange(!checked)}
    onKeyDown={(e) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        onChange(!checked);
      }
    }}
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: '12px',
      padding: '10px 12px',
      borderRadius: '6px',
      border: isLight ? '1px solid #e0e3eb' : '1px solid #2a2e39',
      backgroundColor: isLight ? '#f8f9fd' : '#131722',
      cursor: 'pointer',
      userSelect: 'none',
    }}
  >
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: '13px', fontWeight: 500, color: isLight ? '#131722' : '#d1d4dc' }}>{label}</div>
      {description && (
        <div style={{ fontSize: '11px', color: '#787b86', marginTop: '2px' }}>{description}</div>
      )}
    </div>
    <MiniCheckbox checked={checked} isLight={isLight} />
  </div>
);

export const AlertModal: React.FC<AlertModalProps> = ({
  isOpen,
  symbol,
  interval = '15m',
  livePrice,
  initialPrice,
  initialDrawing,
  initialIndicator,
  editingAlert,
  onClose,
  onSaved,
}) => {
  const portalContainer = usePortalContainer();
  const [isLight, setIsLight] = useState<boolean>(() => isLightChrome());
  const [activeTab, setActiveTab] = useState<'settings' | 'notifications'>('settings');

  const [condition, setCondition] = useState<AlertCondition>('crossing');
  const [priceStr, setPriceStr] = useState<string>('');
  const [paramValueStr, setParamValueStr] = useState<string>('1.5');
  const [lookbackBars, setLookbackBars] = useState<number>(1);
  const [frequency, setFrequency] = useState<AlertFrequency>('once');
  const [openEnded, setOpenEnded] = useState<boolean>(true);
  const [expirationInput, setExpirationInput] = useState<string>('');
  const [name, setName] = useState<string>('');
  const [message, setMessage] = useState<string>('');
  const [color, setColor] = useState<string>(ALERT_COLORS[0]);

  const [notifyToast, setNotifyToast] = useState<boolean>(true);
  const [notifySound, setNotifySound] = useState<boolean>(true);
  const [soundType, setSoundType] = useState<AlertSoundType>('chime');
  const [soundDurationSec, setSoundDurationSec] = useState<number>(1);
  const [isRinging, setIsRinging] = useState<boolean>(() => isAlertSoundRinging());
  const [customSound, setCustomSound] = useState<CustomAlertSoundData | null>(() => getCustomAlertSound());
  const [customSoundError, setCustomSoundError] = useState<string>('');

  const [notifyBrowser, setNotifyBrowser] = useState<boolean>(false);
  const [notifyWebhook, setNotifyWebhook] = useState<boolean>(false);
  const [webhookUrl, setWebhookUrl] = useState<string>('');
  const [webhookStatus, setWebhookStatus] = useState<{ text: string; ok: boolean } | null>(null);
  const [showOnChart, setShowOnChart] = useState<boolean>(true);
  const [deleteWithDrawing, setDeleteWithDrawing] = useState<boolean>(false);

  const [chartIndicators, setChartIndicators] = useState<ChartIndicatorOption[]>([]);
  const [selectedIndicator, setSelectedIndicator] = useState<AlertIndicatorRef | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const symbolRef = useRef<string>(symbol);
  symbolRef.current = symbol;
  const intervalRef = useRef<string>(interval);
  intervalRef.current = interval;
  const livePriceRef = useRef<number | null>(livePrice);
  livePriceRef.current = livePrice;
  const initialPriceRef = useRef<number | null | undefined>(initialPrice);
  initialPriceRef.current = initialPrice;
  const initialDrawingRef = useRef<AlertDrawingRef | null | undefined>(initialDrawing);
  initialDrawingRef.current = initialDrawing;
  const initialIndicatorRef = useRef<AlertIndicatorRef | null | undefined>(initialIndicator);
  initialIndicatorRef.current = initialIndicator;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const initializedSessionRef = useRef<string | null>(null);

  const priceInputRef = useRef<HTMLInputElement>(null);
  const durationInputRef = useRef<HTMLDivElement>(null);
  const paramInputRef = useRef<HTMLInputElement>(null);
  const lookbackInputRef = useRef<HTMLDivElement>(null);
  const audioFileInputRef = useRef<HTMLInputElement>(null);

  useWheelNumberStep(priceInputRef, (dir, shiftKey) => {
    const cur = parseFloat(priceStr);
    const base = Number.isFinite(cur) ? cur : (livePriceRef.current ?? 0);
    const abs = Math.abs(base);
    const decimals = abs >= 100 ? 2 : abs >= 1 ? 3 : 4;
    const baseStep = Math.pow(10, -decimals) * (abs >= 100 ? 10 : 1);
    const next = Math.max(0, base + dir * baseStep * (shiftKey ? 10 : 1));
    setPriceStr(next.toFixed(decimals));
  });

  useWheelNumberStep(durationInputRef, (dir, shiftKey) => {
    setSoundDurationSec((prev) => Math.max(1, Math.min(120, Math.round(prev + dir * (shiftKey ? 10 : 1)))));
  });

  useWheelNumberStep(paramInputRef, (dir, shiftKey) => {
    const cur = parseFloat(paramValueStr);
    const base = Number.isFinite(cur) ? cur : isVolumeSpikeCondition(condition) ? 2 : 1.5;
    const step = shiftKey ? 1 : 0.5;
    const next = Math.max(0.1, Math.round((base + dir * step) * 100) / 100);
    setParamValueStr(String(next));
  });

  useWheelNumberStep(lookbackInputRef, (dir, shiftKey) => {
    setLookbackBars((prev) => Math.max(1, Math.min(500, Math.round(prev + dir * (shiftKey ? 5 : 1)))));
  });

  useEffect(() => {
    setIsLight(isLightChrome());
    return subscribeChromeTheme((effective) => setIsLight(effective === 'light'));
  }, []);

  useEffect(() => subscribeAlertAudioState(setIsRinging), []);
  useEffect(() => subscribeCustomAlertSound(setCustomSound), []);

  useEffect(() => {
    return subscribeCloseOtherPanels('alert-modal', 'modal', () => {
      onCloseRef.current();
    });
  }, []);

  const activeDrawingRef = editingAlert ? editingAlert.drawingRef ?? null : initialDrawing ?? null;
  const activeIndicatorRef = activeDrawingRef ? null : selectedIndicator;

  const activeDrawingGeometry = useMemo(
    () => (activeDrawingRef ? resolveDrawingAlertGeometry(activeDrawingRef, livePrice) : null),
    [activeDrawingRef, livePrice]
  );

  const activeIndicatorSnapshot = useMemo(() => {
    if (!activeIndicatorRef) return null;
    const numPrice = parseFloat(priceStr);
    return resolveIndicatorAlertSnapshot(
      activeIndicatorRef,
      Number.isFinite(numPrice) ? numPrice : livePrice ?? 0
    );
  }, [activeIndicatorRef, priceStr, livePrice]);

  const availableConditionOptions = useMemo(
    () =>
      getConditionOptionsForDrawingKind(activeDrawingRef?.kind, {
        isIndicator: Boolean(activeIndicatorRef),
      }),
    [activeDrawingRef?.kind, activeIndicatorRef]
  );

  // Initialize form state strictly once per open session / editing target
  useEffect(() => {
    if (!isOpen) {
      initializedSessionRef.current = null;
      return;
    }

    const sessionKey = editingAlert
      ? `edit:${editingAlert.id}`
      : initialDrawing
      ? `create:drawing:${initialDrawing.overlayId}:${initialDrawing.label}`
      : initialIndicator
      ? `create:indicator:${initialIndicator.indicatorId || initialIndicator.indicatorName}:${initialIndicator.figureKey}`
      : 'create';
    if (initializedSessionRef.current === sessionKey) {
      return;
    }
    initializedSessionRef.current = sessionKey;

    announcePanelOpen('alert-modal', 'modal');
    setActiveTab('settings');
    setErrorMsg('');
    setCustomSoundError('');
    setWebhookStatus(null);
    setChartIndicators(listChartIndicatorsForAlert());

    const defaultExp = toDatetimeLocalValue(Date.now() + 30 * 24 * 60 * 60 * 1000);

    if (editingAlert) {
      setCondition(editingAlert.condition);
      setPriceStr(formatAlertPrice(editingAlert.price));
      setParamValueStr(
        String(
          editingAlert.paramValue ??
            (isVolumeSpikeCondition(editingAlert.condition) ? 2 : 1.5)
        )
      );
      setLookbackBars(editingAlert.lookbackBars ?? 1);
      setFrequency(editingAlert.frequency);
      setOpenEnded(editingAlert.expirationTs === null);
      setExpirationInput(
        editingAlert.expirationTs !== null ? toDatetimeLocalValue(editingAlert.expirationTs) : defaultExp
      );
      setName(editingAlert.name);
      setMessage(editingAlert.message);
      setColor(editingAlert.color || ALERT_COLORS[0]);
      setNotifyToast(editingAlert.notifyToast);
      setNotifySound(editingAlert.notifySound);
      setSoundType(editingAlert.soundType);
      setSoundDurationSec(editingAlert.soundDurationSec ?? 1);
      setNotifyBrowser(editingAlert.notifyBrowser);
      setNotifyWebhook(Boolean(editingAlert.notifyWebhook));
      setWebhookUrl(editingAlert.webhookUrl ?? '');
      setShowOnChart(editingAlert.showOnChart);
      setDeleteWithDrawing(Boolean(editingAlert.deleteWithDrawing));
      setSelectedIndicator(editingAlert.indicatorRef ?? null);
      return;
    }

    const curLive = livePriceRef.current;
    const initP = initialPriceRef.current;
    const seedDrawing = initialDrawingRef.current;
    const seedIndicator = initialIndicatorRef.current;
    const symUpper = (symbolRef.current || 'BTCUSDT').toUpperCase();

    if (seedDrawing) {
      const geom = resolveDrawingAlertGeometry(seedDrawing, curLive);
      const seedPrice =
        geom.price > 0 && Number.isFinite(geom.price)
          ? geom.price
          : initP !== undefined && initP !== null && Number.isFinite(initP)
          ? initP
          : curLive ?? 0;

      let autoCondition: AlertCondition = 'crossing';
      if (geom.mode === 'zone' && geom.lowPrice !== undefined && geom.highPrice !== undefined) {
        const isInside = curLive !== null && curLive >= geom.lowPrice && curLive <= geom.highPrice;
        autoCondition = isInside ? 'exiting' : 'entering';
      } else if (curLive !== null && seedPrice > curLive * 1.0001) {
        autoCondition = 'crossing_up';
      } else if (curLive !== null && seedPrice < curLive * 0.9999) {
        autoCondition = 'crossing_down';
      }

      const actionWord =
        autoCondition === 'entering'
          ? 'entered'
          : autoCondition === 'exiting'
          ? 'exited'
          : 'crossed';

      setSelectedIndicator(null);
      setCondition(autoCondition);
      setPriceStr(seedPrice > 0 ? formatAlertPrice(seedPrice) : '');
      setParamValueStr('1.5');
      setLookbackBars(1);
      setFrequency('once');
      setOpenEnded(true);
      setExpirationInput(defaultExp);
      setName(`${symUpper} · ${seedDrawing.label}`);
      setMessage(`{{ticker}} ${actionWord} ${seedDrawing.label} ({{price}})`);
      setColor(ALERT_COLORS[1]);
      setNotifyToast(true);
      setNotifySound(true);
      setSoundType('chime');
      setSoundDurationSec(1);
      setNotifyBrowser(false);
      setNotifyWebhook(false);
      setWebhookUrl('');
      setShowOnChart(true);
      setDeleteWithDrawing(false);
      return;
    }

    if (seedIndicator) {
      const snap = resolveIndicatorAlertSnapshot(seedIndicator, curLive ?? 0);
      const indSeedVal = snap?.currVal ?? curLive ?? 0;
      setSelectedIndicator(seedIndicator);
      setCondition('crossing');
      setPriceStr(Number.isFinite(indSeedVal) ? formatAlertPrice(indSeedVal) : '0');
      setParamValueStr('1.5');
      setLookbackBars(1);
      setFrequency('once_per_bar_close');
      setOpenEnded(true);
      setExpirationInput(defaultExp);
      setName(`${symUpper} · ${seedIndicator.label} (${seedIndicator.figureTitle})`);
      setMessage(`{{ticker}} {{drawing}} crossed {{price}} on {{interval}}`);
      setColor(ALERT_COLORS[2]);
      setNotifyToast(true);
      setNotifySound(true);
      setSoundType('chime');
      setSoundDurationSec(1);
      setNotifyBrowser(false);
      setNotifyWebhook(false);
      setWebhookUrl('');
      setShowOnChart(false);
      setDeleteWithDrawing(false);
      return;
    }

    const seedPrice =
      initP !== undefined && initP !== null && Number.isFinite(initP) ? initP : curLive ?? 0;

    const autoCondition: AlertCondition =
      curLive !== null && seedPrice > curLive * 1.0001
        ? 'crossing_up'
        : curLive !== null && seedPrice < curLive * 0.9999
        ? 'crossing_down'
        : 'crossing';

    setSelectedIndicator(null);
    setCondition(autoCondition);
    setPriceStr(seedPrice > 0 ? formatAlertPrice(seedPrice) : '');
    setParamValueStr('1.5');
    setLookbackBars(1);
    setFrequency('once');
    setOpenEnded(true);
    setExpirationInput(defaultExp);
    setName('');
    setMessage('{{ticker}} crossed {{price}}');
    setColor(ALERT_COLORS[0]);
    setNotifyToast(true);
    setNotifySound(true);
    setSoundType('chime');
    setSoundDurationSec(1);
    setNotifyBrowser(false);
    setNotifyWebhook(false);
    setWebhookUrl('');
    setShowOnChart(true);
    setDeleteWithDrawing(false);
  }, [isOpen, editingAlert, initialDrawing, initialIndicator]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [isOpen]);

  // Keep paramValueStr sensible when toggling between % move and volume spike
  const handleConditionChange = (nextCond: AlertCondition) => {
    setCondition(nextCond);
    if (isVolumeSpikeCondition(nextCond)) {
      const cur = parseFloat(paramValueStr);
      if (!Number.isFinite(cur) || cur < 1.1) setParamValueStr('2');
    } else if (isPercentageCondition(nextCond)) {
      const cur = parseFloat(paramValueStr);
      if (!Number.isFinite(cur) || cur <= 0) setParamValueStr('1.5');
    }
  };

  const parsedPrice = Number(priceStr);
  const diffPctText = useMemo(() => {
    if (
      activeIndicatorRef ||
      isPercentageCondition(condition) ||
      isVolumeSpikeCondition(condition) ||
      livePrice === null ||
      livePrice <= 0 ||
      !Number.isFinite(parsedPrice) ||
      parsedPrice <= 0
    ) {
      return null;
    }
    const pct = ((parsedPrice - livePrice) / livePrice) * 100;
    const sign = pct >= 0 ? '+' : '';
    return `${sign}${pct.toFixed(2)}%`;
  }, [activeIndicatorRef, condition, livePrice, parsedPrice]);

  if (!isOpen || !portalContainer) return null;

  const surfaceBg = isLight ? '#ffffff' : '#1e222d';
  const subSurfaceBg = isLight ? '#f8f9fd' : '#131722';
  const chromeStripBg = isLight ? '#f8f9fd' : '#191d26';
  const borderCol = isLight ? '#e0e3eb' : '#2a2e39';
  const inputBorderCol = isLight ? '#d1d4dc' : '#434651';
  const textCol = isLight ? '#131722' : '#d1d4dc';
  const titleCol = isLight ? '#0f172a' : '#f0f3fa';
  const mutedCol = '#787b86';

  const handleBrowserToggle = async (checked: boolean) => {
    if (!checked) {
      setNotifyBrowser(false);
      return;
    }
    if (typeof Notification === 'undefined') {
      setErrorMsg('Desktop notifications are not supported in this browser.');
      return;
    }
    if (Notification.permission === 'granted') {
      setNotifyBrowser(true);
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      setNotifyBrowser(perm === 'granted');
      if (perm !== 'granted') {
        setErrorMsg('Browser notification permission was denied.');
      }
    } catch {
      setNotifyBrowser(false);
    }
  };

  const handleUploadCustomSound = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCustomSoundError('');
    try {
      await saveCustomAlertSound(file);
      setSoundType('custom');
      setNotifySound(true);
    } catch (err) {
      setCustomSoundError(err instanceof Error ? err.message : 'Unable to load audio file.');
    }
  };

  const handleTestWebhook = async () => {
    setWebhookStatus(null);
    const res = await testAlertWebhook(webhookUrl, editingAlert?.symbol || symbol);
    if (res.ok) {
      setWebhookStatus({ text: `Sent (${res.status})`, ok: true });
    } else {
      setWebhookStatus({ text: res.error || `HTTP ${res.status}`, ok: false });
    }
  };

  const soundDropdownOptions: Array<{ value: AlertSoundType; label: string }> = [
    ...ALERT_SOUND_OPTIONS.map((opt) => ({ value: opt.value as AlertSoundType, label: opt.label })),
    ...(customSound
      ? [{ value: 'custom' as AlertSoundType, label: `Custom: ${customSound.name}` }]
      : []),
  ];

  const handleSelectIndicatorSource = (sourceValue: string) => {
    if (sourceValue === '__price__') {
      setSelectedIndicator(null);
      if (livePriceRef.current) setPriceStr(formatAlertPrice(livePriceRef.current));
      setShowOnChart(true);
      return;
    }
    const found = chartIndicators.find((i) => (i.id || `${i.paneId}::${i.name}`) === sourceValue);
    if (!found || found.figures.length === 0) return;
    const primaryFig = found.figures[0];
    const nextIndRef: AlertIndicatorRef = {
      indicatorId: found.id,
      indicatorName: found.name,
      paneId: found.paneId,
      label: found.label,
      figureKey: primaryFig.key,
      figureTitle: primaryFig.title,
      compareTo: 'value',
      secondaryFigureKey: found.figures[1]?.key,
      secondaryFigureTitle: found.figures[1]?.title,
    };
    setSelectedIndicator(nextIndRef);
    const snap = resolveIndicatorAlertSnapshot(nextIndRef, livePriceRef.current ?? 0);
    if (snap) setPriceStr(formatAlertPrice(snap.currVal ?? 0));
    setShowOnChart(false);
    if (!availableConditionOptions.some((c) => c.value === condition)) {
      setCondition('crossing');
    }
  };

  const handleSubmit = () => {
    const isPct = isPercentageCondition(condition);
    const isVol = isVolumeSpikeCondition(condition);
    const usesNumericTarget =
      !isPct && !isVol && (!activeIndicatorRef || activeIndicatorRef.compareTo === 'value');

    let numericPrice = parseFloat(priceStr);
    let paramValue: number | undefined;

    if (isPct || isVol) {
      const parsedParam = parseFloat(paramValueStr);
      if (!Number.isFinite(parsedParam) || (isVol ? parsedParam < 1.1 : parsedParam <= 0)) {
        setErrorMsg(
          isVol
            ? 'Volume multiplier must be at least 1.1× average.'
            : 'Move percentage threshold must be greater than 0.'
        );
        setActiveTab('settings');
        return;
      }
      paramValue = parsedParam;
      numericPrice = Number.isFinite(livePriceRef.current ?? NaN) ? (livePriceRef.current as number) : 1;
    } else if (!usesNumericTarget && activeIndicatorRef) {
      numericPrice = activeIndicatorSnapshot?.currTarget ?? livePriceRef.current ?? 1;
    } else if (!Number.isFinite(numericPrice) || (!activeIndicatorRef && numericPrice <= 0)) {
      setErrorMsg('Please enter a valid target value.');
      setActiveTab('settings');
      return;
    }

    if (notifyWebhook) {
      const cleanUrl = webhookUrl.trim();
      if (!cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://')) {
        setErrorMsg('Please enter a valid http:// or https:// webhook URL.');
        setActiveTab('notifications');
        return;
      }
    }

    let expirationTs: number | null = null;
    if (!openEnded && expirationInput) {
      const ts = new Date(expirationInput).getTime();
      if (!Number.isFinite(ts) || ts <= Date.now()) {
        setErrorMsg('Expiration date must be in the future.');
        setActiveTab('settings');
        return;
      }
      expirationTs = ts;
    }

    const symUpper = (editingAlert?.symbol || symbol || 'BTCUSDT').toUpperCase();
    const targetDisplay = isPct
      ? `${paramValue}%`
      : isVol
      ? `${paramValue}x Vol`
      : formatAlertPrice(numericPrice);
    const sourceSuffix = activeDrawingRef
      ? activeDrawingRef.label
      : activeIndicatorRef
      ? `${activeIndicatorRef.label} ${activeIndicatorRef.figureTitle}`
      : '';
    const fallbackName = sourceSuffix
      ? `${symUpper} · ${sourceSuffix}`
      : `${symUpper} ${getConditionLabel(condition)} ${targetDisplay}`;
    const resolvedName = name.trim() || fallbackName;
    const resolvedMessage =
      message.trim() || `${symUpper} ${getConditionLabel(condition).toLowerCase()} ${sourceSuffix || targetDisplay}`;

    const clampedDuration = Math.max(1, Math.min(120, Math.round(soundDurationSec || 1)));
    const syncedDrawingRef = activeDrawingRef
      ? syncHorizontalDrawingOverlayPrice(activeDrawingRef, numericPrice)
      : undefined;

    if (editingAlert) {
      const updated = updatePriceAlert(editingAlert.id, {
        condition,
        price: numericPrice,
        paramValue,
        lookbackBars: isPct ? Math.max(1, Math.round(lookbackBars)) : undefined,
        interval: intervalRef.current,
        frequency,
        expirationTs,
        name: resolvedName,
        message: resolvedMessage,
        color,
        notifyToast,
        notifySound,
        soundType,
        soundDurationSec: clampedDuration,
        notifyBrowser,
        notifyWebhook,
        webhookUrl: webhookUrl.trim() || undefined,
        showOnChart: activeIndicatorRef ? false : showOnChart,
        status: 'active',
        deleteWithDrawing: Boolean(syncedDrawingRef && deleteWithDrawing),
        indicatorRef: activeIndicatorRef ?? undefined,
        ...(syncedDrawingRef ? { drawingRef: syncedDrawingRef } : {}),
      });
      if (updated && onSaved) onSaved(updated);
    } else {
      const created = createPriceAlert({
        symbol: symUpper,
        price: numericPrice,
        paramValue,
        lookbackBars: isPct ? Math.max(1, Math.round(lookbackBars)) : undefined,
        interval: intervalRef.current,
        condition,
        frequency,
        expirationTs,
        name: resolvedName,
        message: resolvedMessage,
        color,
        notifyToast,
        notifySound,
        soundType,
        soundDurationSec: clampedDuration,
        notifyBrowser,
        notifyWebhook,
        webhookUrl: webhookUrl.trim() || undefined,
        showOnChart: activeIndicatorRef ? false : showOnChart,
        drawingRef: syncedDrawingRef,
        deleteWithDrawing: Boolean(syncedDrawingRef && deleteWithDrawing),
        indicatorRef: activeIndicatorRef ?? undefined,
      });
      if (onSaved) onSaved(created);
    }
    onCloseRef.current();
  };

  const selectedIndicatorInfo = activeIndicatorRef
    ? chartIndicators.find(
        (i) =>
          (activeIndicatorRef.indicatorId && i.id === activeIndicatorRef.indicatorId) ||
          (i.paneId === activeIndicatorRef.paneId && i.name === activeIndicatorRef.indicatorName)
      )
    : null;

  const isPctCond = isPercentageCondition(condition);
  const isVolCond = isVolumeSpikeCondition(condition);

  return createPortal(
    <div
      className="custom-alert-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCloseRef.current();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.55)',
        backdropFilter: 'blur(2px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 200000,
        fontFamily: 'var(--font-sans, Rubik, sans-serif)',
      }}
    >
      <div
        className="custom-alert-modal-box"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '460px',
          maxWidth: 'calc(100vw - 28px)',
          maxHeight: 'calc(100vh - 36px)',
          backgroundColor: surfaceBg,
          border: `1px solid ${borderCol}`,
          borderRadius: '10px',
          boxShadow: isLight ? '0 18px 44px rgba(15, 23, 42, 0.16)' : '0 22px 54px rgba(0, 0, 0, 0.72)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          color: textCol,
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '14px 18px',
            borderBottom: `1px solid ${borderCol}`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Bell size={17} style={{ color }} />
            <span style={{ fontSize: '15px', fontWeight: 600, color: titleCol }}>
              {editingAlert ? 'Edit Alert' : 'Create Alert'}
            </span>
            <span
              style={{
                fontSize: '11px',
                fontWeight: 600,
                padding: '2px 7px',
                borderRadius: '4px',
                backgroundColor: isLight ? '#eef2ff' : 'rgba(41, 98, 255, 0.16)',
                color: '#2962ff',
              }}
            >
              {(editingAlert?.symbol || symbol).toUpperCase()}
            </span>
          </div>
          <PanelCloseButton
            onClick={() => onCloseRef.current()}
            ariaLabel="Close Alert Modal"
            title="Close"
            isLight={isLight}
          />
        </div>

        {/* Navigation Tabs */}
        <div
          style={{
            display: 'flex',
            gap: '4px',
            padding: '0 18px',
            borderBottom: `1px solid ${borderCol}`,
            backgroundColor: chromeStripBg,
          }}
        >
          {[
            { id: 'settings' as const, label: 'Settings' },
            { id: 'notifications' as const, label: 'Notifications' },
          ].map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                style={{
                  padding: '10px 12px',
                  background: 'transparent',
                  border: 'none',
                  borderBottom: active ? '2px solid #2962ff' : '2px solid transparent',
                  color: active ? '#2962ff' : mutedCol,
                  fontSize: '12.5px',
                  fontWeight: active ? 600 : 500,
                  cursor: 'pointer',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div style={{ padding: '16px 18px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {errorMsg && (
            <div
              style={{
                padding: '8px 10px',
                borderRadius: '6px',
                backgroundColor: 'rgba(242, 54, 69, 0.12)',
                border: '1px solid rgba(242, 54, 69, 0.35)',
                color: '#f23645',
                fontSize: '12px',
              }}
            >
              {errorMsg}
            </div>
          )}

          {activeTab === 'settings' ? (
            <>
              {/* Linked Drawing Banner + Auto-Delete Option */}
              {activeDrawingRef && (
                <div
                  data-testid="alert-linked-drawing-banner"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                    padding: '9px 11px',
                    borderRadius: '6px',
                    backgroundColor: isLight ? '#eef2ff' : 'rgba(41, 98, 255, 0.12)',
                    border: `1px solid ${isLight ? 'rgba(41, 98, 255, 0.25)' : 'rgba(41, 98, 255, 0.32)'}`,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                      <AlarmClockPlus size={15} style={{ color: '#2962ff', flexShrink: 0 }} />
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '1px', minWidth: 0 }}>
                        <span
                          style={{
                            fontSize: '12px',
                            fontWeight: 600,
                            color: titleCol,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          Linked to {activeDrawingRef.label}
                        </span>
                        <span style={{ fontSize: '11px', color: mutedCol }}>
                          {activeDrawingGeometry
                            ? activeDrawingGeometry.summary
                            : 'Tracks drawing coordinates dynamically'}
                        </span>
                      </div>
                    </div>
                    <span
                      style={{
                        fontSize: '10px',
                        fontWeight: 600,
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                        padding: '2px 6px',
                        borderRadius: '4px',
                        backgroundColor: isLight ? '#dbeafe' : 'rgba(41, 98, 255, 0.24)',
                        color: '#2962ff',
                        flexShrink: 0,
                      }}
                    >
                      {activeDrawingRef.kind === 'horizontal' || activeDrawingRef.kind === 'point'
                        ? 'Synced'
                        : 'Dynamic'}
                    </span>
                  </div>
                  <div
                    data-testid="alert-delete-with-drawing-toggle"
                    onClick={() => setDeleteWithDrawing((p) => !p)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '7px',
                      cursor: 'pointer',
                      userSelect: 'none',
                      paddingTop: '6px',
                      borderTop: `1px solid ${isLight ? 'rgba(41, 98, 255, 0.14)' : 'rgba(41, 98, 255, 0.2)'}`,
                    }}
                  >
                    <MiniCheckbox checked={deleteWithDrawing} isLight={isLight} size={14} />
                    <span style={{ fontSize: '11px', color: textCol }}>
                      Remove alert automatically if drawing is deleted
                    </span>
                  </div>
                </div>
              )}

              {/* Source Switcher when Indicators are on chart */}
              {!activeDrawingRef && chartIndicators.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ fontSize: '12px', color: mutedCol, fontWeight: 500 }}>Source</div>
                  <CustomDropdown
                    className="custom-alert-source-dropdown"
                    value={
                      activeIndicatorRef
                        ? activeIndicatorRef.indicatorId || `${activeIndicatorRef.paneId}::${activeIndicatorRef.indicatorName}`
                        : '__price__'
                    }
                    options={[
                      { value: '__price__', label: `${(editingAlert?.symbol || symbol).toUpperCase()} Price` },
                      ...chartIndicators.map((ind) => ({
                        value: ind.id || `${ind.paneId}::${ind.name}`,
                        label: `Indicator: ${ind.label}`,
                      })),
                    ]}
                    onChange={handleSelectIndicatorSource}
                    width="100%"
                    height={34}
                  />
                </div>
              )}

              {/* Indicator Figure & Comparison Controls */}
              {activeIndicatorRef && (
                <div
                  data-testid="alert-linked-indicator-banner"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                    padding: '9px 11px',
                    borderRadius: '6px',
                    backgroundColor: isLight ? '#ecfdf5' : 'rgba(8, 153, 129, 0.12)',
                    border: `1px solid ${isLight ? 'rgba(8, 153, 129, 0.25)' : 'rgba(8, 153, 129, 0.32)'}`,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                      <Activity size={14} style={{ color: '#089981' }} />
                      <span style={{ fontSize: '12px', fontWeight: 600, color: titleCol }}>
                        {activeIndicatorRef.label} · {activeIndicatorRef.figureTitle}
                      </span>
                    </div>
                    {activeIndicatorSnapshot?.currVal !== null && activeIndicatorSnapshot?.currVal !== undefined && (
                      <span style={{ fontSize: '11px', fontWeight: 600, color: '#089981', fontVariantNumeric: 'tabular-nums' }}>
                        Now: {formatAlertPrice(activeIndicatorSnapshot.currVal)}
                      </span>
                    )}
                  </div>

                  {selectedIndicatorInfo && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                      <CustomDropdown
                        className="custom-alert-ind-figure-dropdown"
                        value={activeIndicatorRef.figureKey}
                        options={selectedIndicatorInfo.figures.map((f) => ({ value: f.key, label: f.title }))}
                        onChange={(figKey) => {
                          const fObj = selectedIndicatorInfo.figures.find((x) => x.key === figKey);
                          setSelectedIndicator((prev) =>
                            prev ? { ...prev, figureKey: figKey, figureTitle: fObj?.title || figKey } : prev
                          );
                        }}
                        width="100%"
                        height={28}
                      />
                      <CustomDropdown
                        className="custom-alert-ind-compare-dropdown"
                        value={
                          activeIndicatorRef.compareTo === 'figure' && activeIndicatorRef.secondaryFigureKey
                            ? `fig:${activeIndicatorRef.secondaryFigureKey}`
                            : activeIndicatorRef.compareTo
                        }
                        options={[
                          { value: 'value', label: 'Vs Numeric Value' },
                          { value: 'price', label: 'Vs Close Price' },
                          ...selectedIndicatorInfo.figures
                            .filter((f) => f.key !== activeIndicatorRef.figureKey)
                            .map((f) => ({ value: `fig:${f.key}`, label: `Vs ${f.title}` })),
                        ]}
                        onChange={(val) => {
                          if (val.startsWith('fig:')) {
                            const secKey = val.slice(4);
                            const secObj = selectedIndicatorInfo.figures.find((x) => x.key === secKey);
                            setSelectedIndicator((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    compareTo: 'figure',
                                    secondaryFigureKey: secKey,
                                    secondaryFigureTitle: secObj?.title || secKey,
                                  }
                                : prev
                            );
                          } else {
                            setSelectedIndicator((prev) =>
                              prev ? { ...prev, compareTo: val as 'value' | 'price' } : prev
                            );
                          }
                        }}
                        width="100%"
                        height={28}
                      />
                    </div>
                  )}
                </div>
              )}

              <div style={{ fontSize: '11px', fontWeight: 600, color: mutedCol, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                Trigger Condition
              </div>

              {/* Condition + Target Value / % / Vol Multiplier */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', alignItems: 'end' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px', color: mutedCol, fontWeight: 500 }}>
                  <span>Condition</span>
                  <CustomDropdown
                    className="custom-alert-condition-dropdown"
                    value={condition}
                    options={availableConditionOptions.map((opt) => ({ value: opt.value, label: opt.label }))}
                    onChange={(val) => handleConditionChange(val as AlertCondition)}
                    width="100%"
                    height={34}
                  />
                </div>

                {isPctCond || isVolCond ? (
                  <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px', color: mutedCol, fontWeight: 500 }}>
                    <span>{isVolCond ? 'Spike Multiplier (×)' : 'Move Threshold (%)'}</span>
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                      <input
                        ref={paramInputRef}
                        data-testid="alert-param-value-input"
                        type="number"
                        step="0.5"
                        value={paramValueStr}
                        onChange={(e) => setParamValueStr(e.target.value)}
                        style={{
                          width: '100%',
                          height: '34px',
                          padding: '0 26px 0 10px',
                          borderRadius: '6px',
                          border: `1px solid ${inputBorderCol}`,
                          backgroundColor: subSurfaceBg,
                          color: textCol,
                          fontSize: '13px',
                          fontVariantNumeric: 'tabular-nums',
                          outline: 'none',
                          boxSizing: 'border-box',
                        }}
                      />
                      <span style={{ position: 'absolute', right: '9px', fontSize: '11.5px', color: mutedCol, pointerEvents: 'none' }}>
                        {isVolCond ? '×' : '%'}
                      </span>
                    </div>
                  </label>
                ) : activeIndicatorRef && activeIndicatorRef.compareTo !== 'value' ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px', color: mutedCol, fontWeight: 500 }}>
                    <span>Target Comparison</span>
                    <div
                      style={{
                        height: '34px',
                        padding: '0 10px',
                        borderRadius: '6px',
                        border: `1px solid ${borderCol}`,
                        backgroundColor: subSurfaceBg,
                        color: titleCol,
                        fontSize: '12.5px',
                        fontWeight: 500,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <span>
                        {activeIndicatorRef.compareTo === 'price'
                          ? 'Close Price'
                          : activeIndicatorRef.secondaryFigureTitle || 'Plot'}
                      </span>
                      {activeIndicatorSnapshot && (
                        <span style={{ fontSize: '11px', color: mutedCol, fontVariantNumeric: 'tabular-nums' }}>
                          {formatAlertPrice(activeIndicatorSnapshot.currTarget)}
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px', color: mutedCol, fontWeight: 500 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span>{activeIndicatorRef ? 'Threshold Value' : 'Target Price'}</span>
                      {diffPctText && (
                        <span style={{ fontSize: '11px', color: diffPctText.startsWith('-') ? '#f23645' : '#089981', fontWeight: 600 }}>
                          {diffPctText}
                        </span>
                      )}
                    </div>
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                      <input
                        ref={priceInputRef}
                        className="custom-alert-price-input"
                        type="number"
                        step="any"
                        value={priceStr}
                        onChange={(e) => setPriceStr(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSubmit();
                          }
                        }}
                        placeholder="0.00"
                        style={{
                          width: '100%',
                          height: '34px',
                          padding: '0 52px 0 10px',
                          borderRadius: '6px',
                          border: `1px solid ${inputBorderCol}`,
                          backgroundColor: subSurfaceBg,
                          color: textCol,
                          fontSize: '13px',
                          fontVariantNumeric: 'tabular-nums',
                          outline: 'none',
                          boxSizing: 'border-box',
                        }}
                      />
                      {!activeIndicatorRef && livePrice !== null && (
                        <button
                          type="button"
                          onClick={() => setPriceStr(formatAlertPrice(livePrice))}
                          title="Use live price"
                          style={{
                            position: 'absolute',
                            right: '5px',
                            padding: '2px 7px',
                            borderRadius: '4px',
                            border: `1px solid ${borderCol}`,
                            backgroundColor: surfaceBg,
                            color: '#2962ff',
                            fontSize: '10.5px',
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          Last
                        </button>
                      )}
                    </div>
                  </label>
                )}
              </div>

              {/* Lookback Bars input for % Move conditions */}
              {isPctCond && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '6px 10px', borderRadius: '6px', border: `1px solid ${borderCol}`, backgroundColor: subSurfaceBg }}>
                  <span style={{ fontSize: '12px', color: textCol }}>Compare against N bars ago</span>
                  <div ref={lookbackInputRef} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <button
                      type="button"
                      onClick={() => setLookbackBars((p) => Math.max(1, p - 1))}
                      style={{ width: '24px', height: '26px', borderRadius: '4px', border: `1px solid ${inputBorderCol}`, backgroundColor: surfaceBg, color: textCol, cursor: 'pointer' }}
                    >
                      -
                    </button>
                    <input
                      data-testid="alert-lookback-bars-input"
                      type="number"
                      min={1}
                      max={500}
                      value={lookbackBars}
                      onChange={(e) => {
                        const v = parseInt(e.target.value, 10);
                        if (Number.isFinite(v)) setLookbackBars(Math.max(1, Math.min(500, v)));
                      }}
                      style={{ width: '52px', height: '26px', padding: '0 6px', borderRadius: '4px', border: `1px solid ${inputBorderCol}`, backgroundColor: surfaceBg, color: textCol, fontSize: '12px', textAlign: 'center', outline: 'none' }}
                    />
                    <button
                      type="button"
                      onClick={() => setLookbackBars((p) => Math.min(500, p + 1))}
                      style={{ width: '24px', height: '26px', borderRadius: '4px', border: `1px solid ${inputBorderCol}`, backgroundColor: surfaceBg, color: textCol, cursor: 'pointer' }}
                    >
                      +
                    </button>
                  </div>
                </div>
              )}

              {/* Frequency (4 options cleanly in 2x2 grid) */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <span style={{ fontSize: '12px', color: mutedCol, fontWeight: 500 }}>Trigger Frequency</span>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  {ALERT_FREQUENCY_OPTIONS.map((opt) => {
                    const selected = frequency === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        data-testid={`alert-freq-${opt.value}`}
                        className={`custom-alert-freq-btn ${selected ? 'is-selected' : ''}`}
                        onClick={() => setFrequency(opt.value)}
                        style={{
                          textAlign: 'left',
                          padding: '8px 10px',
                          borderRadius: '6px',
                          border: selected ? '1px solid #2962ff' : `1px solid ${borderCol}`,
                          backgroundColor: selected
                            ? isLight
                              ? 'rgba(41, 98, 255, 0.08)'
                              : 'rgba(41, 98, 255, 0.14)'
                            : subSurfaceBg,
                          cursor: 'pointer',
                          color: textCol,
                          transition: 'border-color 0.12s ease, background-color 0.12s ease',
                        }}
                      >
                        <div style={{ fontSize: '12px', fontWeight: 600, color: selected ? '#2962ff' : titleCol }}>
                          {opt.label}
                        </div>
                        <div style={{ fontSize: '10.5px', color: mutedCol, marginTop: '2px', lineHeight: 1.25 }}>
                          {opt.description}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Expiration */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '12px', color: mutedCol, fontWeight: 500 }}>Expiration time</span>
                  <div
                    onClick={() => setOpenEnded((prev) => !prev)}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', userSelect: 'none' }}
                  >
                    <MiniCheckbox checked={openEnded} isLight={isLight} size={15} />
                    <span style={{ fontSize: '12px', color: textCol }}>Open-ended</span>
                  </div>
                </div>
                {!openEnded && (
                  <input
                    type="datetime-local"
                    value={expirationInput}
                    onChange={(e) => setExpirationInput(e.target.value)}
                    style={{
                      height: '34px',
                      padding: '0 10px',
                      borderRadius: '6px',
                      border: `1px solid ${inputBorderCol}`,
                      backgroundColor: subSurfaceBg,
                      color: textCol,
                      fontSize: '12.5px',
                      outline: 'none',
                    }}
                  />
                )}
              </div>

              {/* Alert Name + Line Color Picker */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '12px', alignItems: 'end' }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px', color: mutedCol, fontWeight: 500 }}>
                  <span>Alert Name</span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={`${(editingAlert?.symbol || symbol).toUpperCase()} ${getConditionLabel(condition)} ${priceStr || '...'}`}
                    style={{
                      height: '34px',
                      padding: '0 10px',
                      borderRadius: '6px',
                      border: `1px solid ${inputBorderCol}`,
                      backgroundColor: subSurfaceBg,
                      color: textCol,
                      fontSize: '12.5px',
                      outline: 'none',
                    }}
                  />
                </label>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <span style={{ fontSize: '12px', color: mutedCol, fontWeight: 500 }}>Color</span>
                  <div style={{ height: '34px', display: 'flex', alignItems: 'center' }}>
                    <ColorPicker
                      color={color}
                      onChange={(nextCol) => {
                        if (nextCol && nextCol !== 'transparent') {
                          setColor(nextCol);
                        }
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Message + Rich Placeholders */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '12px', color: mutedCol, fontWeight: 500 }}>Message</span>
                  <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                    {['{{ticker}}', '{{price}}', '{{close}}', '{{volume}}', '{{interval}}', '{{time}}', '{{drawing}}'].map((token) => (
                      <button
                        key={token}
                        type="button"
                        onClick={() => setMessage((prev) => (prev ? `${prev} ${token}` : token))}
                        style={{
                          padding: '2px 5px',
                          borderRadius: '4px',
                          border: `1px solid ${borderCol}`,
                          backgroundColor: subSurfaceBg,
                          color: mutedCol,
                          fontSize: '10px',
                          cursor: 'pointer',
                        }}
                      >
                        {token}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  style={{
                    padding: '8px 10px',
                    borderRadius: '6px',
                    border: `1px solid ${inputBorderCol}`,
                    backgroundColor: subSurfaceBg,
                    color: textCol,
                    fontSize: '12.5px',
                    resize: 'vertical',
                    outline: 'none',
                    fontFamily: 'inherit',
                  }}
                />
              </div>
            </>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ fontSize: '11px', fontWeight: 600, color: mutedCol, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                Alert Actions
              </div>

              <AlertCheckboxRow
                checked={notifyToast}
                onChange={setNotifyToast}
                isLight={isLight}
                label="Show toast popup"
                description="Display notification card inside chart when triggered"
              />

              {/* Play Sound Card (No volume adjuster per user preference) */}
              <div
                style={{
                  borderRadius: '6px',
                  border: `1px solid ${borderCol}`,
                  backgroundColor: subSurfaceBg,
                  padding: '10px 12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div
                  onClick={() => setNotifySound((prev) => !prev)}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', userSelect: 'none' }}
                >
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 500, color: titleCol }}>Play sound</div>
                    <div style={{ fontSize: '11px', color: mutedCol, marginTop: '2px' }}>
                      Built-in or custom audio tone plays on trigger
                    </div>
                  </div>
                  <MiniCheckbox checked={notifySound} isLight={isLight} />
                </div>

                {notifySound && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <CustomDropdown
                        className="custom-alert-sound-dropdown"
                        value={soundType === 'custom' && !customSound ? 'chime' : soundType}
                        options={soundDropdownOptions}
                        onChange={(val) => setSoundType(val as AlertSoundType)}
                        width="100%"
                        height={30}
                      />
                      <button
                        type="button"
                        data-testid="alert-sound-test-btn"
                        onClick={() => {
                          if (isRinging) {
                            stopAlertSound();
                          } else {
                            playAlertSound(soundType, soundDurationSec);
                          }
                        }}
                        style={{
                          height: '30px',
                          padding: '0 10px',
                          borderRadius: '4px',
                          border: `1px solid ${isRinging ? '#f23645' : inputBorderCol}`,
                          backgroundColor: isRinging ? 'rgba(242, 54, 69, 0.14)' : surfaceBg,
                          color: isRinging ? '#f23645' : textCol,
                          fontSize: '12px',
                          fontWeight: isRinging ? 600 : 500,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          cursor: 'pointer',
                          flexShrink: 0,
                        }}
                      >
                        {isRinging ? <VolumeX size={13} /> : <Volume2 size={13} />}
                        <span>{isRinging ? 'Stop' : 'Test'}</span>
                      </button>
                    </div>

                    {/* Custom Sound Upload */}
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        paddingTop: '8px',
                        borderTop: `1px solid ${borderCol}`,
                      }}
                    >
                      <input
                        ref={audioFileInputRef}
                        data-testid="alert-custom-sound-upload"
                        type="file"
                        accept="audio/*"
                        onChange={handleUploadCustomSound}
                        style={{ display: 'none' }}
                      />
                      <button
                        type="button"
                        onClick={() => audioFileInputRef.current?.click()}
                        style={{
                          height: '26px',
                          padding: '0 9px',
                          borderRadius: '4px',
                          border: `1px solid ${inputBorderCol}`,
                          backgroundColor: surfaceBg,
                          color: textCol,
                          fontSize: '11px',
                          fontWeight: 500,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          cursor: 'pointer',
                        }}
                      >
                        <Upload size={11} />
                        <span>Upload Custom Sound (MP3/WAV)</span>
                      </button>
                      {customSound && (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', minWidth: 0 }}>
                          <span
                            style={{
                              fontSize: '10.5px',
                              color: '#089981',
                              maxWidth: '120px',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {customSound.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              clearCustomAlertSound();
                              if (soundType === 'custom') setSoundType('chime');
                            }}
                            style={{
                              background: 'transparent',
                              border: 'none',
                              color: '#f23645',
                              fontSize: '10.5px',
                              cursor: 'pointer',
                              padding: 0,
                            }}
                          >
                            Clear
                          </button>
                        </div>
                      )}
                    </div>
                    {customSoundError && (
                      <div style={{ fontSize: '11px', color: '#f23645' }}>{customSoundError}</div>
                    )}

                    {/* Ring Duration Controls */}
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '6px',
                        paddingTop: '8px',
                        borderTop: `1px solid ${borderCol}`,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                        <span style={{ fontSize: '12px', fontWeight: 500, color: textCol }}>
                          Ring duration
                        </span>
                        <span style={{ fontSize: '10.5px', color: mutedCol }}>
                          {soundDurationSec <= 1 ? 'Play once' : `Repeat for ${soundDurationSec}s`}
                        </span>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                          {ALERT_SOUND_DURATION_PRESETS.map((preset) => {
                            const selected = soundDurationSec === preset.value;
                            return (
                              <button
                                key={preset.value}
                                type="button"
                                data-testid={`alert-duration-preset-${preset.value}`}
                                onClick={() => setSoundDurationSec(preset.value)}
                                style={{
                                  height: '26px',
                                  padding: '0 8px',
                                  borderRadius: '4px',
                                  border: `1px solid ${selected ? '#2962ff' : inputBorderCol}`,
                                  backgroundColor: selected
                                    ? isLight
                                      ? '#eef2ff'
                                      : 'rgba(41, 98, 255, 0.2)'
                                    : surfaceBg,
                                  color: selected ? '#2962ff' : textCol,
                                  fontSize: '11px',
                                  fontWeight: selected ? 600 : 500,
                                  cursor: 'pointer',
                                }}
                              >
                                {preset.label}
                              </button>
                            );
                          })}
                        </div>

                        <div ref={durationInputRef} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <button
                            type="button"
                            aria-label="Decrease ring duration"
                            onClick={() => setSoundDurationSec((prev) => Math.max(1, prev - 1))}
                            style={{
                              width: '24px',
                              height: '26px',
                              borderRadius: '4px',
                              border: `1px solid ${inputBorderCol}`,
                              backgroundColor: surfaceBg,
                              color: textCol,
                              fontSize: '13px',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            -
                          </button>
                          <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                            <input
                              data-testid="alert-sound-duration-input"
                              type="number"
                              min={1}
                              max={120}
                              step={1}
                              value={soundDurationSec}
                              onChange={(e) => {
                                const v = parseInt(e.target.value, 10);
                                if (Number.isFinite(v)) {
                                  setSoundDurationSec(Math.max(1, Math.min(120, v)));
                                }
                              }}
                              title="Scroll wheel or type duration in seconds (1–120)"
                              style={{
                                width: '58px',
                                height: '26px',
                                padding: '0 18px 0 6px',
                                borderRadius: '4px',
                                border: `1px solid ${inputBorderCol}`,
                                backgroundColor: surfaceBg,
                                color: textCol,
                                fontSize: '12px',
                                fontVariantNumeric: 'tabular-nums',
                                outline: 'none',
                                boxSizing: 'border-box',
                                textAlign: 'right',
                              }}
                            />
                            <span
                              style={{
                                position: 'absolute',
                                right: '5px',
                                fontSize: '10.5px',
                                color: mutedCol,
                                pointerEvents: 'none',
                              }}
                            >
                              s
                            </span>
                          </div>
                          <button
                            type="button"
                            aria-label="Increase ring duration"
                            onClick={() => setSoundDurationSec((prev) => Math.min(120, prev + 1))}
                            style={{
                              width: '24px',
                              height: '26px',
                              borderRadius: '4px',
                              border: `1px solid ${inputBorderCol}`,
                              backgroundColor: surfaceBg,
                              color: textCol,
                              fontSize: '13px',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Webhook URL Card */}
              <div
                style={{
                  borderRadius: '6px',
                  border: `1px solid ${borderCol}`,
                  backgroundColor: subSurfaceBg,
                  padding: '10px 12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div
                  data-testid="alert-webhook-checkbox"
                  onClick={() => setNotifyWebhook((prev) => !prev)}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', userSelect: 'none' }}
                >
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 500, color: titleCol, display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <Webhook size={13} style={{ color: '#2962ff' }} />
                      <span>Webhook URL</span>
                    </div>
                    <div style={{ fontSize: '11px', color: mutedCol, marginTop: '2px' }}>
                      Send JSON POST request to an external endpoint when triggered
                    </div>
                  </div>
                  <MiniCheckbox checked={notifyWebhook} isLight={isLight} />
                </div>

                {notifyWebhook && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <input
                        data-testid="alert-webhook-url-input"
                        type="url"
                        value={webhookUrl}
                        onChange={(e) => setWebhookUrl(e.target.value)}
                        placeholder="https://example.com/webhook"
                        style={{
                          flex: 1,
                          height: '30px',
                          padding: '0 9px',
                          borderRadius: '4px',
                          border: `1px solid ${inputBorderCol}`,
                          backgroundColor: surfaceBg,
                          color: textCol,
                          fontSize: '12px',
                          outline: 'none',
                        }}
                      />
                      <button
                        type="button"
                        data-testid="alert-webhook-test-btn"
                        onClick={handleTestWebhook}
                        style={{
                          height: '30px',
                          padding: '0 10px',
                          borderRadius: '4px',
                          border: `1px solid ${inputBorderCol}`,
                          backgroundColor: surfaceBg,
                          color: textCol,
                          fontSize: '11.5px',
                          fontWeight: 500,
                          cursor: 'pointer',
                          flexShrink: 0,
                        }}
                      >
                        Test
                      </button>
                    </div>
                    {webhookStatus && (
                      <span style={{ fontSize: '11px', color: webhookStatus.ok ? '#089981' : '#f23645' }}>
                        {webhookStatus.text}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <AlertCheckboxRow
                checked={notifyBrowser}
                onChange={handleBrowserToggle}
                isLight={isLight}
                label="Browser notification"
                description="OS desktop notification even in background tab"
              />

              {!activeIndicatorRef && (
                <AlertCheckboxRow
                  checked={showOnChart}
                  onChange={setShowOnChart}
                  isLight={isLight}
                  label="Show line on chart"
                  description="Render alert line/zone pill on chart price scale"
                />
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: editingAlert ? 'space-between' : 'flex-end',
            padding: '12px 18px',
            borderTop: `1px solid ${borderCol}`,
            backgroundColor: chromeStripBg,
          }}
        >
          {editingAlert && (
            <button
              type="button"
              onClick={() => {
                deletePriceAlert(editingAlert.id);
                onCloseRef.current();
              }}
              style={{
                height: '32px',
                padding: '0 10px',
                borderRadius: '6px',
                border: '1px solid rgba(242, 54, 69, 0.35)',
                backgroundColor: 'rgba(242, 54, 69, 0.1)',
                color: '#f23645',
                fontSize: '12.5px',
                fontWeight: 500,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                cursor: 'pointer',
              }}
            >
              <Trash2 size={14} />
              <span>Delete</span>
            </button>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              onClick={() => onCloseRef.current()}
              style={{
                height: '34px',
                padding: '0 14px',
                borderRadius: '6px',
                border: `1px solid ${borderCol}`,
                backgroundColor: 'transparent',
                color: textCol,
                fontSize: '12.5px',
                fontWeight: 500,
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              className="custom-alert-submit-btn"
              onClick={handleSubmit}
              style={{
                height: '34px',
                padding: '0 16px',
                borderRadius: '6px',
                border: 'none',
                backgroundColor: '#2962ff',
                color: '#ffffff',
                fontSize: '12.5px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {editingAlert ? 'Save Alert' : 'Create'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    portalContainer
  );
};

export default AlertModal;
