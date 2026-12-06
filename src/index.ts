// Main Unified Component
export { TradingChart, default } from './TradingChart';

// Modular Components (Can be used separately or as one)
export { default as SideToolPanel } from './components/SideToolPanel';
export { default as ChartSettingsModal } from './components/ChartSettingsModal';
export { default as TickerPenProWidget } from './components/TickerPenProWidget';
export { DrawingDragToolbar } from './components/DrawingDragToolbar';
export { EmojiStickerPicker } from './components/EmojiStickerPicker';
export { TableToolbarAndModal } from './components/TableToolbarAndModal';
export { AlertModal } from './components/AlertModal';
export { AlertsDrawer } from './components/AlertsDrawer';
export { ChartAlertsOverlay } from './components/ChartAlertsOverlay';
export * from './utils/alertManager';
export { default as App } from './App';

// Vanilla / Non-React Embedder
export { createTradingChart, type VanillaChartOptions, type VanillaChartInstance } from './vanilla';

// Type Definitions
export * from './types/chart';

// Theme Manager
export { applyChromeTheme, getSavedChromeThemeMode, setChromeThemeMode } from './utils/themeManager';
