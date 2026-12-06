/**
 * Custom Keyboard Shortcuts Manager
 * Handles user-configurable shortcut bindings for all drawing tools and chart actions.
 */

export type ShortcutCategoryId =
  | 'actions'
  | 'lines'
  | 'fib'
  | 'waves'
  | 'forecasting'
  | 'shapes'
  | 'annotations';

export interface ShortcutCategoryMeta {
  id: ShortcutCategoryId;
  label: string;
  shortLabel: string;
}

export interface ShortcutDefinition {
  id: string;
  name: string;
  category: ShortcutCategoryId;
  categoryLabel: string;
  defaultShortcut: string;
  type: 'tool' | 'action';
  toolKey?: string;
  actionKey?: string;
  description?: string;
}

export const SHORTCUT_CATEGORIES: ShortcutCategoryMeta[] = [
  { id: 'actions', label: 'Chart & Platform', shortLabel: 'Chart' },
  { id: 'lines', label: 'Lines & Channels', shortLabel: 'Lines' },
  { id: 'fib', label: 'Fibonacci & Gann', shortLabel: 'Fib & Gann' },
  { id: 'waves', label: 'Waves & Patterns', shortLabel: 'Waves' },
  { id: 'forecasting', label: 'Forecasting & Measure', shortLabel: 'Forecasting' },
  { id: 'shapes', label: 'Shapes & Brushes', shortLabel: 'Shapes' },
  { id: 'annotations', label: 'Text & Annotations', shortLabel: 'Annotations' },
];

export const ALL_SHORTCUT_DEFINITIONS: ShortcutDefinition[] = [
  // ─── Chart & Platform Actions ───
  { id: 'act_undo', name: 'Undo Drawing Action', category: 'actions', categoryLabel: 'Chart & Platform', defaultShortcut: 'Ctrl + Z', type: 'action', actionKey: 'undo' },
  { id: 'act_redo', name: 'Redo Drawing Action', category: 'actions', categoryLabel: 'Chart & Platform', defaultShortcut: 'Ctrl + Y', type: 'action', actionKey: 'redo' },
  { id: 'act_deleteSelected', name: 'Delete Selected Drawing', category: 'actions', categoryLabel: 'Chart & Platform', defaultShortcut: 'Delete', type: 'action', actionKey: 'deleteSelected' },
  { id: 'act_createAlert', name: 'Create Price Alert', category: 'actions', categoryLabel: 'Chart & Platform', defaultShortcut: 'Alt + A', type: 'action', actionKey: 'createAlert' },
  { id: 'act_openSymbolSearch', name: 'Symbol Search', category: 'actions', categoryLabel: 'Chart & Platform', defaultShortcut: '/', type: 'action', actionKey: 'openSymbolSearch', description: 'Open symbol lookup on the active chart' },
  { id: 'act_cursorCross', name: 'Crosshair / Exit Tool', category: 'actions', categoryLabel: 'Chart & Platform', defaultShortcut: 'Escape', type: 'tool', toolKey: 'cross', description: 'Return to default crosshair cursor and cancel active drawing' },
  { id: 'act_toggleMagnet', name: 'Toggle Magnet Mode', category: 'actions', categoryLabel: 'Chart & Platform', defaultShortcut: 'Alt + M', type: 'action', actionKey: 'toggleMagnet' },
  { id: 'act_toggleStayInDrawingMode', name: 'Stay in Drawing Mode', category: 'actions', categoryLabel: 'Chart & Platform', defaultShortcut: 'Alt + D', type: 'action', actionKey: 'toggleStayInDrawingMode' },
  { id: 'act_toggleLockAll', name: 'Lock / Unlock All Drawings', category: 'actions', categoryLabel: 'Chart & Platform', defaultShortcut: 'Alt + Q', type: 'action', actionKey: 'toggleLockAll' },
  { id: 'act_toggleHideDrawings', name: 'Hide / Show All Drawings', category: 'actions', categoryLabel: 'Chart & Platform', defaultShortcut: 'Alt + W', type: 'action', actionKey: 'toggleHideDrawings' },
  { id: 'act_resetZoom', name: 'Reset Chart Scale / Zoom Out', category: 'actions', categoryLabel: 'Chart & Platform', defaultShortcut: 'Alt + Z', type: 'action', actionKey: 'resetZoom' },
  { id: 'act_deleteAllDrawings', name: 'Remove All Drawings', category: 'actions', categoryLabel: 'Chart & Platform', defaultShortcut: 'Alt + K', type: 'action', actionKey: 'deleteAllDrawings' },
  { id: 'tool_dot', name: 'Dot Cursor', category: 'actions', categoryLabel: 'Chart & Platform', defaultShortcut: '', type: 'tool', toolKey: 'dot' },
  { id: 'tool_arrowCursor', name: 'Arrow Cursor', category: 'actions', categoryLabel: 'Chart & Platform', defaultShortcut: '', type: 'tool', toolKey: 'arrowCursor' },
  { id: 'tool_demonstration', name: 'Laser Pointer / Demonstration', category: 'actions', categoryLabel: 'Chart & Platform', defaultShortcut: '', type: 'tool', toolKey: 'demonstration' },
  { id: 'act_zoomInBox', name: 'Box Zoom In', category: 'actions', categoryLabel: 'Chart & Platform', defaultShortcut: '', type: 'tool', toolKey: 'zoomInBox' },
  { id: 'act_openIndicators', name: 'Open Indicators Menu', category: 'actions', categoryLabel: 'Chart & Platform', defaultShortcut: '', type: 'action', actionKey: 'openIndicators' },
  { id: 'act_toggleAlertsDrawer', name: 'Toggle Alerts Panel', category: 'actions', categoryLabel: 'Chart & Platform', defaultShortcut: '', type: 'action', actionKey: 'toggleAlertsDrawer' },
  { id: 'act_toggleReplay', name: 'Toggle Bar Replay Mode', category: 'actions', categoryLabel: 'Chart & Platform', defaultShortcut: '', type: 'action', actionKey: 'toggleReplay' },
  { id: 'act_takeScreenshot', name: 'Take Chart Screenshot', category: 'actions', categoryLabel: 'Chart & Platform', defaultShortcut: '', type: 'action', actionKey: 'takeScreenshot' },
  { id: 'act_toggleFullscreen', name: 'Toggle Fullscreen', category: 'actions', categoryLabel: 'Chart & Platform', defaultShortcut: '', type: 'action', actionKey: 'toggleFullscreen' },
  { id: 'act_openLayoutPicker', name: 'Toggle Multi-Chart Layout Picker', category: 'actions', categoryLabel: 'Chart & Platform', defaultShortcut: '', type: 'action', actionKey: 'openLayoutPicker' },
  { id: 'act_openSettings', name: 'Open Chart Settings', category: 'actions', categoryLabel: 'Chart & Platform', defaultShortcut: '', type: 'action', actionKey: 'openSettings' },
  { id: 'act_toggleTheme', name: 'Cycle Dark / Light Theme', category: 'actions', categoryLabel: 'Chart & Platform', defaultShortcut: '', type: 'action', actionKey: 'toggleTheme' },
  { id: 'act_toggleDrawingToolbar', name: 'Show / Hide Drawing Toolbar', category: 'actions', categoryLabel: 'Chart & Platform', defaultShortcut: '', type: 'action', actionKey: 'toggleDrawingToolbar' },
  { id: 'act_quickBuy', name: 'Quick Market Buy Order', category: 'actions', categoryLabel: 'Chart & Platform', defaultShortcut: '', type: 'action', actionKey: 'quickBuy' },
  { id: 'act_quickSell', name: 'Quick Market Sell Order', category: 'actions', categoryLabel: 'Chart & Platform', defaultShortcut: '', type: 'action', actionKey: 'quickSell' },

  // ─── Lines & Channels ───
  { id: 'tool_trendLine', name: 'Trend Line', category: 'lines', categoryLabel: 'Lines & Channels', defaultShortcut: 'Alt + T', type: 'tool', toolKey: 'trendLine' },
  { id: 'tool_ray', name: 'Ray', category: 'lines', categoryLabel: 'Lines & Channels', defaultShortcut: 'Alt + Y', type: 'tool', toolKey: 'ray' },
  { id: 'tool_infoLine', name: 'Info Line', category: 'lines', categoryLabel: 'Lines & Channels', defaultShortcut: 'Alt + I', type: 'tool', toolKey: 'infoLine' },
  { id: 'tool_extendedLine', name: 'Extended Line', category: 'lines', categoryLabel: 'Lines & Channels', defaultShortcut: 'Alt + E', type: 'tool', toolKey: 'extendedLine' },
  { id: 'tool_trendAngle', name: 'Trend Angle', category: 'lines', categoryLabel: 'Lines & Channels', defaultShortcut: '', type: 'tool', toolKey: 'trendAngle' },
  { id: 'tool_horizontalLine', name: 'Horizontal Line', category: 'lines', categoryLabel: 'Lines & Channels', defaultShortcut: 'Alt + H', type: 'tool', toolKey: 'horizontalLine' },
  { id: 'tool_horizontalRay', name: 'Horizontal Ray', category: 'lines', categoryLabel: 'Lines & Channels', defaultShortcut: 'Alt + J', type: 'tool', toolKey: 'horizontalRay' },
  { id: 'tool_verticalLine', name: 'Vertical Line', category: 'lines', categoryLabel: 'Lines & Channels', defaultShortcut: 'Alt + V', type: 'tool', toolKey: 'verticalLine' },
  { id: 'tool_crossLine', name: 'Cross Line', category: 'lines', categoryLabel: 'Lines & Channels', defaultShortcut: 'Alt + C', type: 'tool', toolKey: 'crossLine' },
  { id: 'tool_parallelChannel', name: 'Parallel Channel', category: 'lines', categoryLabel: 'Lines & Channels', defaultShortcut: 'Alt + P', type: 'tool', toolKey: 'parallelChannel' },
  { id: 'tool_regressionTrend', name: 'Regression Trend', category: 'lines', categoryLabel: 'Lines & Channels', defaultShortcut: '', type: 'tool', toolKey: 'regressionTrend' },
  { id: 'tool_flatTopBottom', name: 'Flat Top / Bottom', category: 'lines', categoryLabel: 'Lines & Channels', defaultShortcut: '', type: 'tool', toolKey: 'flatTopBottom' },
  { id: 'tool_disjointChannel', name: 'Disjoint Channel', category: 'lines', categoryLabel: 'Lines & Channels', defaultShortcut: '', type: 'tool', toolKey: 'disjointChannel' },
  { id: 'tool_andrews', name: "Andrews' Pitchfork", category: 'lines', categoryLabel: 'Lines & Channels', defaultShortcut: '', type: 'tool', toolKey: 'andrews' },
  { id: 'tool_schiff', name: 'Schiff Pitchfork', category: 'lines', categoryLabel: 'Lines & Channels', defaultShortcut: '', type: 'tool', toolKey: 'schiff' },
  { id: 'tool_modifiedSchiff', name: 'Modified Schiff Pitchfork', category: 'lines', categoryLabel: 'Lines & Channels', defaultShortcut: '', type: 'tool', toolKey: 'modifiedSchiff' },
  { id: 'tool_inside', name: 'Inside Pitchfork', category: 'lines', categoryLabel: 'Lines & Channels', defaultShortcut: '', type: 'tool', toolKey: 'inside' },

  // ─── Fibonacci & Gann ───
  { id: 'tool_retracement', name: 'Fib Retracement', category: 'fib', categoryLabel: 'Fibonacci & Gann', defaultShortcut: 'Alt + F', type: 'tool', toolKey: 'retracement' },
  { id: 'tool_extension', name: 'Trend-Based Fib Extension', category: 'fib', categoryLabel: 'Fibonacci & Gann', defaultShortcut: 'Alt + X', type: 'tool', toolKey: 'extension' },
  { id: 'tool_channel', name: 'Fib Channel', category: 'fib', categoryLabel: 'Fibonacci & Gann', defaultShortcut: '', type: 'tool', toolKey: 'channel' },
  { id: 'tool_timeZone', name: 'Fib Time Zone', category: 'fib', categoryLabel: 'Fibonacci & Gann', defaultShortcut: '', type: 'tool', toolKey: 'timeZone' },
  { id: 'tool_speedFan', name: 'Fib Speed Resistance Fan', category: 'fib', categoryLabel: 'Fibonacci & Gann', defaultShortcut: '', type: 'tool', toolKey: 'speedFan' },
  { id: 'tool_timeExtension', name: 'Trend-Based Fib Time', category: 'fib', categoryLabel: 'Fibonacci & Gann', defaultShortcut: '', type: 'tool', toolKey: 'timeExtension' },
  { id: 'tool_circles', name: 'Fib Circles', category: 'fib', categoryLabel: 'Fibonacci & Gann', defaultShortcut: '', type: 'tool', toolKey: 'circles' },
  { id: 'tool_spiral', name: 'Fib Spiral', category: 'fib', categoryLabel: 'Fibonacci & Gann', defaultShortcut: '', type: 'tool', toolKey: 'spiral' },
  { id: 'tool_arcs', name: 'Fib Speed Resistance Arcs', category: 'fib', categoryLabel: 'Fibonacci & Gann', defaultShortcut: '', type: 'tool', toolKey: 'arcs' },
  { id: 'tool_wedge', name: 'Fib Wedge', category: 'fib', categoryLabel: 'Fibonacci & Gann', defaultShortcut: '', type: 'tool', toolKey: 'wedge' },
  { id: 'tool_pitchfan', name: 'Pitchfan', category: 'fib', categoryLabel: 'Fibonacci & Gann', defaultShortcut: '', type: 'tool', toolKey: 'pitchfan' },
  { id: 'tool_box', name: 'Gann Box', category: 'fib', categoryLabel: 'Fibonacci & Gann', defaultShortcut: '', type: 'tool', toolKey: 'box' },
  { id: 'tool_fan', name: 'Gann Fan', category: 'fib', categoryLabel: 'Fibonacci & Gann', defaultShortcut: '', type: 'tool', toolKey: 'fan' },
  { id: 'tool_square', name: 'Gann Square', category: 'fib', categoryLabel: 'Fibonacci & Gann', defaultShortcut: '', type: 'tool', toolKey: 'square' },

  // ─── Waves, Patterns & Cycles ───
  { id: 'tool_xabcdPattern', name: 'XABCD Pattern', category: 'waves', categoryLabel: 'Waves & Patterns', defaultShortcut: '', type: 'tool', toolKey: 'xabcdPattern' },
  { id: 'tool_cypherPattern', name: 'Cypher Pattern', category: 'waves', categoryLabel: 'Waves & Patterns', defaultShortcut: '', type: 'tool', toolKey: 'cypherPattern' },
  { id: 'tool_headAndShoulders', name: 'Head and Shoulders', category: 'waves', categoryLabel: 'Waves & Patterns', defaultShortcut: '', type: 'tool', toolKey: 'headAndShoulders' },
  { id: 'tool_abcdPattern', name: 'ABCD Pattern', category: 'waves', categoryLabel: 'Waves & Patterns', defaultShortcut: '', type: 'tool', toolKey: 'abcdPattern' },
  { id: 'tool_trianglePattern', name: 'Triangle Pattern', category: 'waves', categoryLabel: 'Waves & Patterns', defaultShortcut: '', type: 'tool', toolKey: 'trianglePattern' },
  { id: 'tool_threeDrivesPattern', name: 'Three Drives Pattern', category: 'waves', categoryLabel: 'Waves & Patterns', defaultShortcut: '', type: 'tool', toolKey: 'threeDrivesPattern' },
  { id: 'tool_elliottImpulseWave', name: 'Elliott Impulse Wave (12345)', category: 'waves', categoryLabel: 'Waves & Patterns', defaultShortcut: '', type: 'tool', toolKey: 'elliottImpulseWave' },
  { id: 'tool_elliottCorrectionWave', name: 'Elliott Correction Wave (ABC)', category: 'waves', categoryLabel: 'Waves & Patterns', defaultShortcut: '', type: 'tool', toolKey: 'elliottCorrectionWave' },
  { id: 'tool_elliottTriangleWave', name: 'Elliott Triangle Wave (ABCDE)', category: 'waves', categoryLabel: 'Waves & Patterns', defaultShortcut: '', type: 'tool', toolKey: 'elliottTriangleWave' },
  { id: 'tool_elliottTripleComboWave', name: 'Elliott Triple Combo (WXYXZ)', category: 'waves', categoryLabel: 'Waves & Patterns', defaultShortcut: '', type: 'tool', toolKey: 'elliottTripleComboWave' },
  { id: 'tool_elliottDoubleComboWave', name: 'Elliott Double Combo (WXY)', category: 'waves', categoryLabel: 'Waves & Patterns', defaultShortcut: '', type: 'tool', toolKey: 'elliottDoubleComboWave' },
  { id: 'tool_elliottWavePath', name: 'Elliott Wave Path', category: 'waves', categoryLabel: 'Waves & Patterns', defaultShortcut: '', type: 'tool', toolKey: 'elliottWavePath' },
  { id: 'tool_cyclicLines', name: 'Cyclic Lines', category: 'waves', categoryLabel: 'Waves & Patterns', defaultShortcut: '', type: 'tool', toolKey: 'cyclicLines' },
  { id: 'tool_timeCycles', name: 'Time Cycles', category: 'waves', categoryLabel: 'Waves & Patterns', defaultShortcut: '', type: 'tool', toolKey: 'timeCycles' },
  { id: 'tool_sineLine', name: 'Sine Line', category: 'waves', categoryLabel: 'Waves & Patterns', defaultShortcut: '', type: 'tool', toolKey: 'sineLine' },

  // ─── Forecasting & Measurement ───
  { id: 'tool_longPosition', name: 'Long Position', category: 'forecasting', categoryLabel: 'Forecasting & Measure', defaultShortcut: 'Alt + L', type: 'tool', toolKey: 'longPosition' },
  { id: 'tool_shortPosition', name: 'Short Position', category: 'forecasting', categoryLabel: 'Forecasting & Measure', defaultShortcut: 'Alt + S', type: 'tool', toolKey: 'shortPosition' },
  { id: 'tool_forecast', name: 'Forecast', category: 'forecasting', categoryLabel: 'Forecasting & Measure', defaultShortcut: '', type: 'tool', toolKey: 'forecast' },
  { id: 'tool_barsPattern', name: 'Bars Pattern', category: 'forecasting', categoryLabel: 'Forecasting & Measure', defaultShortcut: '', type: 'tool', toolKey: 'barsPattern' },
  { id: 'tool_ghostFeed', name: 'Ghost Feed', category: 'forecasting', categoryLabel: 'Forecasting & Measure', defaultShortcut: '', type: 'tool', toolKey: 'ghostFeed' },
  { id: 'tool_sector', name: 'Sector', category: 'forecasting', categoryLabel: 'Forecasting & Measure', defaultShortcut: '', type: 'tool', toolKey: 'sector' },
  { id: 'tool_anchoredVwap', name: 'Anchored VWAP', category: 'forecasting', categoryLabel: 'Forecasting & Measure', defaultShortcut: '', type: 'tool', toolKey: 'anchoredVwap' },
  { id: 'tool_fixedRangeVolumeProfile', name: 'Fixed Range Volume Profile', category: 'forecasting', categoryLabel: 'Forecasting & Measure', defaultShortcut: '', type: 'tool', toolKey: 'fixedRangeVolumeProfile' },
  { id: 'tool_anchoredVolumeProfile', name: 'Anchored Volume Profile', category: 'forecasting', categoryLabel: 'Forecasting & Measure', defaultShortcut: '', type: 'tool', toolKey: 'anchoredVolumeProfile' },
  { id: 'tool_priceRange', name: 'Price Range', category: 'forecasting', categoryLabel: 'Forecasting & Measure', defaultShortcut: 'Alt + Shift + P', type: 'tool', toolKey: 'priceRange' },
  { id: 'tool_dateRange', name: 'Date Range', category: 'forecasting', categoryLabel: 'Forecasting & Measure', defaultShortcut: 'Alt + Shift + D', type: 'tool', toolKey: 'dateRange' },
  { id: 'tool_datePriceRange', name: 'Date & Price Range', category: 'forecasting', categoryLabel: 'Forecasting & Measure', defaultShortcut: 'Alt + Shift + R', type: 'tool', toolKey: 'datePriceRange' },
  { id: 'tool_measure', name: 'Measure Ruler', category: 'forecasting', categoryLabel: 'Forecasting & Measure', defaultShortcut: 'Shift + M', type: 'tool', toolKey: 'measure' },

  // ─── Shapes & Brushes ───
  { id: 'tool_brush', name: 'Brush', category: 'shapes', categoryLabel: 'Shapes & Brushes', defaultShortcut: '', type: 'tool', toolKey: 'brush' },
  { id: 'tool_highlighter', name: 'Highlighter', category: 'shapes', categoryLabel: 'Shapes & Brushes', defaultShortcut: '', type: 'tool', toolKey: 'highlighter' },
  { id: 'tool_rectangle', name: 'Rectangle', category: 'shapes', categoryLabel: 'Shapes & Brushes', defaultShortcut: 'Alt + R', type: 'tool', toolKey: 'rectangle' },
  { id: 'tool_rotatedRectangle', name: 'Rotated Rectangle', category: 'shapes', categoryLabel: 'Shapes & Brushes', defaultShortcut: '', type: 'tool', toolKey: 'rotatedRectangle' },
  { id: 'tool_circle', name: 'Circle', category: 'shapes', categoryLabel: 'Shapes & Brushes', defaultShortcut: 'Alt + O', type: 'tool', toolKey: 'circle' },
  { id: 'tool_ellipse', name: 'Ellipse', category: 'shapes', categoryLabel: 'Shapes & Brushes', defaultShortcut: '', type: 'tool', toolKey: 'ellipse' },
  { id: 'tool_triangle', name: 'Triangle', category: 'shapes', categoryLabel: 'Shapes & Brushes', defaultShortcut: '', type: 'tool', toolKey: 'triangle' },
  { id: 'tool_arc', name: 'Arc', category: 'shapes', categoryLabel: 'Shapes & Brushes', defaultShortcut: '', type: 'tool', toolKey: 'arc' },
  { id: 'tool_curve', name: 'Curve', category: 'shapes', categoryLabel: 'Shapes & Brushes', defaultShortcut: '', type: 'tool', toolKey: 'curve' },
  { id: 'tool_doubleCurve', name: 'Double Curve', category: 'shapes', categoryLabel: 'Shapes & Brushes', defaultShortcut: '', type: 'tool', toolKey: 'doubleCurve' },
  { id: 'tool_path', name: 'Path', category: 'shapes', categoryLabel: 'Shapes & Brushes', defaultShortcut: '', type: 'tool', toolKey: 'path' },
  { id: 'tool_polyline', name: 'Polyline', category: 'shapes', categoryLabel: 'Shapes & Brushes', defaultShortcut: 'Alt + B', type: 'tool', toolKey: 'polyline' },

  // ─── Text & Annotations ───
  { id: 'tool_text', name: 'Text', category: 'annotations', categoryLabel: 'Text & Annotations', defaultShortcut: 'Ctrl + Alt + T', type: 'tool', toolKey: 'text' },
  { id: 'tool_anchoredText', name: 'Anchored Text', category: 'annotations', categoryLabel: 'Text & Annotations', defaultShortcut: '', type: 'tool', toolKey: 'anchoredText' },
  { id: 'tool_textBox', name: 'Text Box', category: 'annotations', categoryLabel: 'Text & Annotations', defaultShortcut: '', type: 'tool', toolKey: 'textBox' },
  { id: 'tool_note', name: 'Note', category: 'annotations', categoryLabel: 'Text & Annotations', defaultShortcut: '', type: 'tool', toolKey: 'note' },
  { id: 'tool_priceNote', name: 'Price Note', category: 'annotations', categoryLabel: 'Text & Annotations', defaultShortcut: '', type: 'tool', toolKey: 'priceNote' },
  { id: 'tool_priceLabel', name: 'Price Label', category: 'annotations', categoryLabel: 'Text & Annotations', defaultShortcut: '', type: 'tool', toolKey: 'priceLabel' },
  { id: 'tool_flagMark', name: 'Flag Mark', category: 'annotations', categoryLabel: 'Text & Annotations', defaultShortcut: '', type: 'tool', toolKey: 'flagMark' },
  { id: 'tool_pin', name: 'Pin', category: 'annotations', categoryLabel: 'Text & Annotations', defaultShortcut: '', type: 'tool', toolKey: 'pin' },
  { id: 'tool_comment', name: 'Comment', category: 'annotations', categoryLabel: 'Text & Annotations', defaultShortcut: '', type: 'tool', toolKey: 'comment' },
  { id: 'tool_signpost', name: 'Signpost', category: 'annotations', categoryLabel: 'Text & Annotations', defaultShortcut: '', type: 'tool', toolKey: 'signpost' },
  { id: 'tool_table', name: 'Table', category: 'annotations', categoryLabel: 'Text & Annotations', defaultShortcut: '', type: 'tool', toolKey: 'table' },
  { id: 'tool_arrow', name: 'Arrow Marker', category: 'annotations', categoryLabel: 'Text & Annotations', defaultShortcut: '', type: 'tool', toolKey: 'arrow' },
  { id: 'tool_arrowMarkUp', name: 'Arrow Mark Up', category: 'annotations', categoryLabel: 'Text & Annotations', defaultShortcut: '', type: 'tool', toolKey: 'arrowMarkUp' },
  { id: 'tool_arrowMarkDown', name: 'Arrow Mark Down', category: 'annotations', categoryLabel: 'Text & Annotations', defaultShortcut: '', type: 'tool', toolKey: 'arrowMarkDown' },
  { id: 'tool_emoji', name: 'Emojis & Stickers', category: 'annotations', categoryLabel: 'Text & Annotations', defaultShortcut: '', type: 'tool', toolKey: 'emoji' },
];

export const STORAGE_KEY_CUSTOM_SHORTCUTS = '__user_custom_shortcuts__';

const BARE_MODIFIER_KEYS = new Set([
  'Control',
  'Alt',
  'Shift',
  'Meta',
  'AltGraph',
  'CapsLock',
  'NumLock',
  'ScrollLock',
  'OS',
  'Fn',
]);

const CODE_PUNCTUATION_MAP: Record<string, string> = {
  Slash: '/',
  Comma: ',',
  Period: '.',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Backquote: '`',
};

const SPECIAL_KEY_DISPLAY_MAP: Record<string, string> = {
  ' ': 'Space',
  Spacebar: 'Space',
  Escape: 'Escape',
  Esc: 'Escape',
  Delete: 'Delete',
  Del: 'Delete',
  Backspace: 'Backspace',
  Enter: 'Enter',
  Return: 'Enter',
  Tab: 'Tab',
  Insert: 'Insert',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
};

const SPECIAL_KEY_CANONICAL_UPPER: Record<string, string> = {
  SPACE: 'SPACE',
  SPACEBAR: 'SPACE',
  ESC: 'ESCAPE',
  ESCAPE: 'ESCAPE',
  DEL: 'DELETE',
  DELETE: 'DELETE',
  BACKSPACE: 'BACKSPACE',
  ENTER: 'ENTER',
  RETURN: 'ENTER',
  TAB: 'TAB',
  INSERT: 'INSERT',
  HOME: 'HOME',
  END: 'END',
  PAGEUP: 'PAGEUP',
  PAGEDOWN: 'PAGEDOWN',
  UP: 'UP',
  ARROWUP: 'UP',
  DOWN: 'DOWN',
  ARROWDOWN: 'DOWN',
  LEFT: 'LEFT',
  ARROWLEFT: 'LEFT',
  RIGHT: 'RIGHT',
  ARROWRIGHT: 'RIGHT',
};

let _isRecordingShortcut = false;

/**
 * Mark global state while user is recording a shortcut so background chart handlers pause cleanly.
 */
export function setShortcutRecording(active: boolean): void {
  _isRecordingShortcut = active;
  if (typeof document !== 'undefined' && document.body) {
    if (active) {
      document.body.setAttribute('data-shortcut-recording', 'true');
    } else {
      document.body.removeAttribute('data-shortcut-recording');
    }
  }
}

/**
 * Check whether the user is actively recording a keyboard shortcut.
 */
export function isShortcutRecording(): boolean {
  if (_isRecordingShortcut) return true;
  if (typeof document !== 'undefined') {
    if (document.body?.getAttribute('data-shortcut-recording') === 'true') return true;
    if (document.activeElement?.classList?.contains('custom-shortcut-recorder')) return true;
  }
  return false;
}

function normalizeMainKeyToken(rawToken: string): string {
  const trimmed = rawToken.trim();
  if (!trimmed) return '';
  const upper = trimmed.toUpperCase();
  if (SPECIAL_KEY_CANONICAL_UPPER[upper]) {
    const canon = SPECIAL_KEY_CANONICAL_UPPER[upper];
    if (canon === 'PAGEUP') return 'PageUp';
    if (canon === 'PAGEDOWN') return 'PageDown';
    return canon.charAt(0) + canon.slice(1).toLowerCase();
  }
  if (/^F([1-9]|1[0-2])$/i.test(trimmed)) {
    return upper;
  }
  if (trimmed.length === 1) {
    return trimmed.toUpperCase();
  }
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

/**
 * Normalize a shortcut string into canonical modifier + key order ("Ctrl + Alt + Shift + Key").
 */
export function normalizeShortcutString(shortcutStr: string): string {
  if (!shortcutStr || !shortcutStr.trim()) return '';
  const rawParts = shortcutStr
    .split('+')
    .map((p) => p.trim())
    .filter(Boolean);

  let hasCtrl = false;
  let hasAlt = false;
  let hasShift = false;
  let mainKey = '';

  for (const part of rawParts) {
    const up = part.toUpperCase();
    if (up === 'CTRL' || up === 'CONTROL' || up === 'CMD' || up === 'META') {
      hasCtrl = true;
    } else if (up === 'ALT' || up === 'OPTION') {
      hasAlt = true;
    } else if (up === 'SHIFT') {
      hasShift = true;
    } else {
      mainKey = normalizeMainKeyToken(part);
    }
  }

  if (!mainKey) return '';
  const ordered: string[] = [];
  if (hasCtrl) ordered.push('Ctrl');
  if (hasAlt) ordered.push('Alt');
  if (hasShift) ordered.push('Shift');
  ordered.push(mainKey);
  return ordered.join(' + ');
}

/**
 * Split a shortcut string into display tokens suitable for <kbd> keycaps.
 */
export function formatShortcutTokens(shortcutStr: string): string[] {
  const normalized = normalizeShortcutString(shortcutStr);
  if (!normalized) return [];
  return normalized.split('+').map((p) => p.trim()).filter(Boolean);
}

/**
 * Build a live modifier preview string while the user holds modifier keys during recording.
 */
export function formatModifierHoldPreview(e: KeyboardEvent): string {
  const held: string[] = [];
  if (e.ctrlKey || e.metaKey) held.push('Ctrl');
  if (e.altKey) held.push('Alt');
  if (e.shiftKey) held.push('Shift');
  return held.length > 0 ? `${held.join(' + ')} + ...` : '';
}

function extractMainKeyFromEvent(e: KeyboardEvent): string {
  const rawKey = e.key || '';
  const rawCode = e.code || '';

  if (SPECIAL_KEY_DISPLAY_MAP[rawKey]) {
    return SPECIAL_KEY_DISPLAY_MAP[rawKey];
  }
  if (rawCode === 'Space') {
    return 'Space';
  }
  if (/^F([1-9]|1[0-2])$/i.test(rawKey)) {
    return rawKey.toUpperCase();
  }
  if (/^Key([A-Z])$/.test(rawCode)) {
    return rawCode.slice(3).toUpperCase();
  }
  if (/^Digit([0-9])$/.test(rawCode)) {
    return rawCode.slice(5);
  }
  if (/^Numpad([0-9])$/.test(rawCode)) {
    return rawCode.slice(6);
  }
  if (CODE_PUNCTUATION_MAP[rawCode] && (e.shiftKey || e.altKey || e.ctrlKey || e.metaKey)) {
    return CODE_PUNCTUATION_MAP[rawCode];
  }
  if (rawKey.length === 1) {
    return rawKey.toUpperCase();
  }
  if (CODE_PUNCTUATION_MAP[rawCode]) {
    return CODE_PUNCTUATION_MAP[rawCode];
  }
  return normalizeMainKeyToken(rawKey);
}

/**
 * Get current configured shortcuts (user customized + fallback defaults).
 */
export function getCustomShortcuts(): Record<string, string> {
  const customMap: Record<string, string> = {};

  ALL_SHORTCUT_DEFINITIONS.forEach((def) => {
    if (def.defaultShortcut) {
      customMap[def.id] = normalizeShortcutString(def.defaultShortcut);
    }
  });

  try {
    if (typeof window !== 'undefined') {
      const raw = localStorage.getItem(STORAGE_KEY_CUSTOM_SHORTCUTS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed === 'object' && parsed !== null) {
          const validIds = new Set(ALL_SHORTCUT_DEFINITIONS.map((d) => d.id));
          Object.keys(parsed).forEach((k) => {
            const targetKey = k === 'tool_projection' ? 'tool_sector' : k;
            if (!validIds.has(targetKey)) return;
            const val = typeof parsed[k] === 'string' ? parsed[k] : '';
            customMap[targetKey] = val.trim() ? normalizeShortcutString(val) : '';
          });
        }
      }
    }
  } catch (e) {
    console.warn('Failed to load custom shortcuts:', e);
  }

  return customMap;
}

/**
 * Save user custom shortcuts to localStorage and notify listeners.
 */
export function saveCustomShortcuts(shortcuts: Record<string, string>): void {
  try {
    if (typeof window !== 'undefined') {
      const normalizedMap: Record<string, string> = {};
      Object.keys(shortcuts).forEach((k) => {
        const val = shortcuts[k];
        normalizedMap[k] = val && val.trim() ? normalizeShortcutString(val) : '';
      });
      localStorage.setItem(STORAGE_KEY_CUSTOM_SHORTCUTS, JSON.stringify(normalizedMap));
      window.dispatchEvent(new CustomEvent('custom-shortcuts-updated', { detail: normalizedMap }));
    }
  } catch (e) {
    console.warn('Failed to save custom shortcuts:', e);
  }
}

/**
 * Reset all shortcuts back to default values.
 */
export function resetCustomShortcuts(): Record<string, string> {
  try {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(STORAGE_KEY_CUSTOM_SHORTCUTS);
      const defaults = getCustomShortcuts();
      window.dispatchEvent(new CustomEvent('custom-shortcuts-updated', { detail: defaults }));
      return defaults;
    }
  } catch { }
  return getCustomShortcuts();
}

/**
 * Convert a KeyboardEvent into a normalized shortcut string (e.g. "Alt + T", "Ctrl + Shift + Z").
 */
export function parseKeyEventToShortcutString(e: KeyboardEvent): string | null {
  if (BARE_MODIFIER_KEYS.has(e.key)) {
    return null;
  }

  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');

  const key = extractMainKeyFromEvent(e);
  if (!key) return null;

  parts.push(key);
  return parts.join(' + ');
}

/**
 * Test if a KeyboardEvent matches a normalized shortcut string.
 */
export function matchesShortcut(e: KeyboardEvent, shortcutStr: string): boolean {
  if (!shortcutStr || !shortcutStr.trim()) return false;

  const parts = shortcutStr
    .split('+')
    .map((p) => p.trim().toUpperCase())
    .filter(Boolean);

  const hasCtrl = parts.includes('CTRL') || parts.includes('CONTROL') || parts.includes('CMD') || parts.includes('META');
  const hasAlt = parts.includes('ALT') || parts.includes('OPTION');
  const hasShift = parts.includes('SHIFT');

  const mainKeyRaw = parts.find(
    (p) => !['CTRL', 'CONTROL', 'CMD', 'META', 'ALT', 'OPTION', 'SHIFT'].includes(p)
  );
  if (!mainKeyRaw) return false;

  const actualCtrl = !!(e.ctrlKey || e.metaKey);
  const actualAlt = !!e.altKey;
  const actualShift = !!e.shiftKey;

  if (actualCtrl !== hasCtrl) return false;
  if (actualAlt !== hasAlt) return false;
  if (actualShift !== hasShift) return false;

  const canonicalMain = SPECIAL_KEY_CANONICAL_UPPER[mainKeyRaw] || mainKeyRaw;
  const rawKeyUpper = (e.key || '').toUpperCase();
  const canonicalEventKey = SPECIAL_KEY_CANONICAL_UPPER[rawKeyUpper] || rawKeyUpper;
  const extractedUpper = extractMainKeyFromEvent(e).toUpperCase();
  const canonicalExtracted = SPECIAL_KEY_CANONICAL_UPPER[extractedUpper] || extractedUpper;
  const codeUpper = (e.code || '').toUpperCase();
  const codePunc = CODE_PUNCTUATION_MAP[e.code || '']?.toUpperCase() || '';

  return (
    canonicalEventKey === canonicalMain ||
    canonicalExtracted === canonicalMain ||
    codeUpper === canonicalMain ||
    `KEY${canonicalMain}` === codeUpper ||
    `DIGIT${canonicalMain}` === codeUpper ||
    (!!codePunc && codePunc === canonicalMain)
  );
}

/**
 * Find shortcut string for a toolKey (e.g. 'trendLine') from active shortcuts map.
 */
export function getShortcutForToolKey(toolKey: string, shortcutsMap: Record<string, string>): string {
  const canonicalKey = toolKey === 'projection' ? 'sector' : toolKey;
  const def = ALL_SHORTCUT_DEFINITIONS.find((d) => d.toolKey === canonicalKey);
  if (!def) return '';
  return shortcutsMap[def.id] || '';
}

/**
 * Find shortcut string for an actionKey (e.g. 'createAlert') from active shortcuts map.
 */
export function getShortcutForActionKey(actionKey: string, shortcutsMap: Record<string, string>): string {
  const def = ALL_SHORTCUT_DEFINITIONS.find((d) => d.actionKey === actionKey);
  if (!def) return '';
  return shortcutsMap[def.id] || '';
}
