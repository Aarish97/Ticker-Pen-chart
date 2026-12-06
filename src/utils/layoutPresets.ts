export interface LayoutCellRect {
  /** 1-based CSS grid column start */
  colStart: number;
  colSpan: number;
  /** 1-based CSS grid row start */
  rowStart: number;
  rowSpan: number;
}

export interface LayoutSpec {
  key: string;
  label: string;
  count: number;
  rows: number;
  cols: number;
  gridCols: number;
  gridRows: number;
  cells: LayoutCellRect[];
  /** True when the layout is a uniform `rows x cols` matrix selectable on the 4x4 grid picker. */
  isMatrixRect?: boolean;
}

export const EXPANDED_LAYOUT_SYMBOLS = [
  'BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT',
  'ADAUSDT', 'XRPUSDT', 'DOGEUSDT', 'DOTUSDT',
  'AVAXUSDT', 'LINKUSDT', 'SHIBUSDT', 'PEPEUSDT',
  'SUIUSDT', 'TONUSDT', 'NEARUSDT', 'APTUSDT',
];

function createRectLayout(
  key: string,
  rows: number,
  cols: number,
  label?: string,
  isMatrixRect: boolean = true,
): LayoutSpec {
  const cells: LayoutCellRect[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      cells.push({ colStart: c + 1, colSpan: 1, rowStart: r + 1, rowSpan: 1 });
    }
  }
  return {
    key,
    label: label || `${rows} × ${cols}`,
    count: rows * cols,
    rows,
    cols,
    gridCols: cols,
    gridRows: rows,
    cells,
    isMatrixRect,
  };
}

export const LAYOUT_SPECS: Record<string, LayoutSpec> = {
  // 1 chart
  '1': createRectLayout('1', 1, 1, '1 × 1'),

  // 2 charts
  '2v': createRectLayout('2v', 1, 2, '1 × 2'),
  '2h': createRectLayout('2h', 2, 1, '2 × 1'),

  // 3 charts
  '3v': createRectLayout('3v', 1, 3, '1 × 3'),
  '3h': createRectLayout('3h', 3, 1, '3 × 1'),
  '3g': {
    key: '3g',
    label: '3 Mixed (Left Full)',
    count: 3,
    rows: 2,
    cols: 2,
    gridCols: 2,
    gridRows: 2,
    cells: [
      { colStart: 1, colSpan: 1, rowStart: 1, rowSpan: 2 },
      { colStart: 2, colSpan: 1, rowStart: 1, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 2, rowSpan: 1 },
    ],
  },
  '3g4': {
    key: '3g4',
    label: '3 Mixed (Right Full)',
    count: 3,
    rows: 2,
    cols: 2,
    gridCols: 2,
    gridRows: 2,
    cells: [
      { colStart: 2, colSpan: 1, rowStart: 1, rowSpan: 2 },
      { colStart: 1, colSpan: 1, rowStart: 1, rowSpan: 1 },
      { colStart: 1, colSpan: 1, rowStart: 2, rowSpan: 1 },
    ],
  },
  '3g2': {
    key: '3g2',
    label: '3 Mixed (Top Full)',
    count: 3,
    rows: 2,
    cols: 2,
    gridCols: 2,
    gridRows: 2,
    cells: [
      { colStart: 1, colSpan: 2, rowStart: 1, rowSpan: 1 },
      { colStart: 1, colSpan: 1, rowStart: 2, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 2, rowSpan: 1 },
    ],
  },
  '3g3': {
    key: '3g3',
    label: '3 Mixed (Bottom Full)',
    count: 3,
    rows: 2,
    cols: 2,
    gridCols: 2,
    gridRows: 2,
    cells: [
      { colStart: 1, colSpan: 2, rowStart: 2, rowSpan: 1 },
      { colStart: 1, colSpan: 1, rowStart: 1, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 1, rowSpan: 1 },
    ],
  },

  // 4 charts (all 10 arrangements ordered to match Arrange As toolbar grid)
  '4': createRectLayout('4', 2, 2, '2 × 2'),
  '4h': createRectLayout('4h', 4, 1, '4 × 1'),
  '4v': createRectLayout('4v', 1, 4, '1 × 4'),
  '4g_l1_r3': {
    key: '4g_l1_r3',
    label: '4 Charts (1 Left + 3 Right)',
    count: 4,
    rows: 3,
    cols: 2,
    gridCols: 2,
    gridRows: 3,
    cells: [
      { colStart: 1, colSpan: 1, rowStart: 1, rowSpan: 3 },
      { colStart: 2, colSpan: 1, rowStart: 1, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 2, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 3, rowSpan: 1 },
    ],
  },
  '4g_l3_r1': {
    key: '4g_l3_r1',
    label: '4 Charts (3 Left + 1 Right)',
    count: 4,
    rows: 3,
    cols: 2,
    gridCols: 2,
    gridRows: 3,
    cells: [
      { colStart: 2, colSpan: 1, rowStart: 1, rowSpan: 3 },
      { colStart: 1, colSpan: 1, rowStart: 1, rowSpan: 1 },
      { colStart: 1, colSpan: 1, rowStart: 2, rowSpan: 1 },
      { colStart: 1, colSpan: 1, rowStart: 3, rowSpan: 1 },
    ],
  },
  '4g_t1_b3': {
    key: '4g_t1_b3',
    label: '4 Charts (1 Top + 3 Bottom)',
    count: 4,
    rows: 2,
    cols: 3,
    gridCols: 3,
    gridRows: 2,
    cells: [
      { colStart: 1, colSpan: 3, rowStart: 1, rowSpan: 1 },
      { colStart: 1, colSpan: 1, rowStart: 2, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 2, rowSpan: 1 },
      { colStart: 3, colSpan: 1, rowStart: 2, rowSpan: 1 },
    ],
  },
  '4g_t3_b1': {
    key: '4g_t3_b1',
    label: '4 Charts (3 Top + 1 Bottom)',
    count: 4,
    rows: 2,
    cols: 3,
    gridCols: 3,
    gridRows: 2,
    cells: [
      { colStart: 1, colSpan: 3, rowStart: 2, rowSpan: 1 },
      { colStart: 1, colSpan: 1, rowStart: 1, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 1, rowSpan: 1 },
      { colStart: 3, colSpan: 1, rowStart: 1, rowSpan: 1 },
    ],
  },
  '4g_l1_rt1_rb2': {
    key: '4g_l1_rt1_rb2',
    label: '4 Charts (Left Full + Split Bottom-Right)',
    count: 4,
    rows: 2,
    cols: 4,
    gridCols: 4,
    gridRows: 2,
    cells: [
      { colStart: 1, colSpan: 2, rowStart: 1, rowSpan: 2 },
      { colStart: 3, colSpan: 2, rowStart: 1, rowSpan: 1 },
      { colStart: 3, colSpan: 1, rowStart: 2, rowSpan: 1 },
      { colStart: 4, colSpan: 1, rowStart: 2, rowSpan: 1 },
    ],
  },
  '4g_lt1_lb2_r1': {
    key: '4g_lt1_lb2_r1',
    label: '4 Charts (Right Full + Split Bottom-Left)',
    count: 4,
    rows: 2,
    cols: 4,
    gridCols: 4,
    gridRows: 2,
    cells: [
      { colStart: 3, colSpan: 2, rowStart: 1, rowSpan: 2 },
      { colStart: 1, colSpan: 2, rowStart: 1, rowSpan: 1 },
      { colStart: 1, colSpan: 1, rowStart: 2, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 2, rowSpan: 1 },
    ],
  },
  '4g_t1_bl1_br2': {
    key: '4g_t1_bl1_br2',
    label: '4 Charts (Top Full + Bottom-Left + 2 Right)',
    count: 4,
    rows: 4,
    cols: 2,
    gridCols: 2,
    gridRows: 4,
    cells: [
      { colStart: 1, colSpan: 2, rowStart: 1, rowSpan: 2 },
      { colStart: 1, colSpan: 1, rowStart: 3, rowSpan: 2 },
      { colStart: 2, colSpan: 1, rowStart: 3, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 4, rowSpan: 1 },
    ],
  },

  // 5 charts
  '5': {
    key: '5',
    label: '5 Charts (2 Top + 3 Bottom)',
    count: 5,
    rows: 2,
    cols: 3,
    gridCols: 6,
    gridRows: 2,
    cells: [
      { colStart: 1, colSpan: 3, rowStart: 1, rowSpan: 1 },
      { colStart: 4, colSpan: 3, rowStart: 1, rowSpan: 1 },
      { colStart: 1, colSpan: 2, rowStart: 2, rowSpan: 1 },
      { colStart: 3, colSpan: 2, rowStart: 2, rowSpan: 1 },
      { colStart: 5, colSpan: 2, rowStart: 2, rowSpan: 1 },
    ],
  },
  '5g_t3_b2': {
    key: '5g_t3_b2',
    label: '5 Charts (3 Top + 2 Bottom)',
    count: 5,
    rows: 2,
    cols: 3,
    gridCols: 6,
    gridRows: 2,
    cells: [
      { colStart: 1, colSpan: 2, rowStart: 1, rowSpan: 1 },
      { colStart: 3, colSpan: 2, rowStart: 1, rowSpan: 1 },
      { colStart: 5, colSpan: 2, rowStart: 1, rowSpan: 1 },
      { colStart: 1, colSpan: 3, rowStart: 2, rowSpan: 1 },
      { colStart: 4, colSpan: 3, rowStart: 2, rowSpan: 1 },
    ],
  },
  '5g_l1_r4': {
    key: '5g_l1_r4',
    label: '5 Charts (1 Left + 4 Right)',
    count: 5,
    rows: 2,
    cols: 3,
    gridCols: 2,
    gridRows: 4,
    cells: [
      { colStart: 1, colSpan: 1, rowStart: 1, rowSpan: 4 },
      { colStart: 2, colSpan: 1, rowStart: 1, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 2, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 3, rowSpan: 1 },
      { colStart: 2, colSpan: 1, rowStart: 4, rowSpan: 1 },
    ],
  },
  '5h': createRectLayout('5h', 5, 1, '5 Rows', false),
  '5v': createRectLayout('5v', 1, 5, '5 Columns', false),

  // 6 charts
  '6': createRectLayout('6', 2, 3, '2 × 3'),
  '6v': createRectLayout('6v', 3, 2, '3 × 2'),
  '6h': createRectLayout('6h', 6, 1, '6 Rows', false),
  '6c': createRectLayout('6c', 1, 6, '6 Columns', false),

  // 7 charts
  '7': {
    key: '7',
    label: '7 Charts (3 Top + 4 Bottom)',
    count: 7,
    rows: 2,
    cols: 4,
    gridCols: 12,
    gridRows: 2,
    cells: [
      { colStart: 1, colSpan: 4, rowStart: 1, rowSpan: 1 },
      { colStart: 5, colSpan: 4, rowStart: 1, rowSpan: 1 },
      { colStart: 9, colSpan: 4, rowStart: 1, rowSpan: 1 },
      { colStart: 1, colSpan: 3, rowStart: 2, rowSpan: 1 },
      { colStart: 4, colSpan: 3, rowStart: 2, rowSpan: 1 },
      { colStart: 7, colSpan: 3, rowStart: 2, rowSpan: 1 },
      { colStart: 10, colSpan: 3, rowStart: 2, rowSpan: 1 },
    ],
  },
  '7g_t4_b3': {
    key: '7g_t4_b3',
    label: '7 Charts (4 Top + 3 Bottom)',
    count: 7,
    rows: 2,
    cols: 4,
    gridCols: 12,
    gridRows: 2,
    cells: [
      { colStart: 1, colSpan: 3, rowStart: 1, rowSpan: 1 },
      { colStart: 4, colSpan: 3, rowStart: 1, rowSpan: 1 },
      { colStart: 7, colSpan: 3, rowStart: 1, rowSpan: 1 },
      { colStart: 10, colSpan: 3, rowStart: 1, rowSpan: 1 },
      { colStart: 1, colSpan: 4, rowStart: 2, rowSpan: 1 },
      { colStart: 5, colSpan: 4, rowStart: 2, rowSpan: 1 },
      { colStart: 9, colSpan: 4, rowStart: 2, rowSpan: 1 },
    ],
  },

  // 8 charts
  '8': createRectLayout('8', 2, 4, '2 × 4'),
  '8v': createRectLayout('8v', 4, 2, '4 × 2'),

  // 9 charts
  '9': createRectLayout('9', 3, 3, '3 × 3'),

  // 10 charts
  '10': createRectLayout('10', 2, 5, '2 × 5', false),
  '10v': createRectLayout('10v', 5, 2, '5 × 2', false),

  // 11 charts (3 + 4 + 4 staggered rows)
  '11': {
    key: '11',
    label: '11 Charts',
    count: 11,
    rows: 3,
    cols: 4,
    gridCols: 12,
    gridRows: 3,
    cells: [
      { colStart: 1, colSpan: 4, rowStart: 1, rowSpan: 1 },
      { colStart: 5, colSpan: 4, rowStart: 1, rowSpan: 1 },
      { colStart: 9, colSpan: 4, rowStart: 1, rowSpan: 1 },
      { colStart: 1, colSpan: 3, rowStart: 2, rowSpan: 1 },
      { colStart: 4, colSpan: 3, rowStart: 2, rowSpan: 1 },
      { colStart: 7, colSpan: 3, rowStart: 2, rowSpan: 1 },
      { colStart: 10, colSpan: 3, rowStart: 2, rowSpan: 1 },
      { colStart: 1, colSpan: 3, rowStart: 3, rowSpan: 1 },
      { colStart: 4, colSpan: 3, rowStart: 3, rowSpan: 1 },
      { colStart: 7, colSpan: 3, rowStart: 3, rowSpan: 1 },
      { colStart: 10, colSpan: 3, rowStart: 3, rowSpan: 1 },
    ],
  },

  // 12 charts
  '12': createRectLayout('12', 3, 4, '3 × 4'),
  '12v': createRectLayout('12v', 4, 3, '4 × 3'),

  // 13..16 charts
  '13': {
    key: '13',
    label: '13 Charts',
    count: 13,
    rows: 4,
    cols: 4,
    gridCols: 12,
    gridRows: 4,
    cells: [
      { colStart: 1, colSpan: 3, rowStart: 1, rowSpan: 1 },
      { colStart: 4, colSpan: 3, rowStart: 1, rowSpan: 1 },
      { colStart: 7, colSpan: 3, rowStart: 1, rowSpan: 1 },
      { colStart: 10, colSpan: 3, rowStart: 1, rowSpan: 1 },
      { colStart: 1, colSpan: 4, rowStart: 2, rowSpan: 1 },
      { colStart: 5, colSpan: 4, rowStart: 2, rowSpan: 1 },
      { colStart: 9, colSpan: 4, rowStart: 2, rowSpan: 1 },
      { colStart: 1, colSpan: 4, rowStart: 3, rowSpan: 1 },
      { colStart: 5, colSpan: 4, rowStart: 3, rowSpan: 1 },
      { colStart: 9, colSpan: 4, rowStart: 3, rowSpan: 1 },
      { colStart: 1, colSpan: 4, rowStart: 4, rowSpan: 1 },
      { colStart: 5, colSpan: 4, rowStart: 4, rowSpan: 1 },
      { colStart: 9, colSpan: 4, rowStart: 4, rowSpan: 1 },
    ],
  },
  '14': {
    key: '14',
    label: '14 Charts',
    count: 14,
    rows: 4,
    cols: 4,
    gridCols: 12,
    gridRows: 4,
    cells: [
      { colStart: 1, colSpan: 3, rowStart: 1, rowSpan: 1 },
      { colStart: 4, colSpan: 3, rowStart: 1, rowSpan: 1 },
      { colStart: 7, colSpan: 3, rowStart: 1, rowSpan: 1 },
      { colStart: 10, colSpan: 3, rowStart: 1, rowSpan: 1 },
      { colStart: 1, colSpan: 3, rowStart: 2, rowSpan: 1 },
      { colStart: 4, colSpan: 3, rowStart: 2, rowSpan: 1 },
      { colStart: 7, colSpan: 3, rowStart: 2, rowSpan: 1 },
      { colStart: 10, colSpan: 3, rowStart: 2, rowSpan: 1 },
      { colStart: 1, colSpan: 4, rowStart: 3, rowSpan: 1 },
      { colStart: 5, colSpan: 4, rowStart: 3, rowSpan: 1 },
      { colStart: 9, colSpan: 4, rowStart: 3, rowSpan: 1 },
      { colStart: 1, colSpan: 4, rowStart: 4, rowSpan: 1 },
      { colStart: 5, colSpan: 4, rowStart: 4, rowSpan: 1 },
      { colStart: 9, colSpan: 4, rowStart: 4, rowSpan: 1 },
    ],
  },
  '15': createRectLayout('15', 3, 5, '3 × 5', false),
  '16': createRectLayout('16', 4, 4, '4 × 4'),
};

const MATRIX_KEY_MAP: Record<string, string> = {
  '1x1': '1',
  '1x2': '2v',
  '2x1': '2h',
  '1x3': '3v',
  '3x1': '3h',
  '1x4': '4v',
  '4x1': '4h',
  '2x2': '4',
  '2x3': '6',
  '3x2': '6v',
  '2x4': '8',
  '4x2': '8v',
  '3x3': '9',
  '3x4': '12',
  '4x3': '12v',
  '4x4': '16',
};

const DEFAULT_KEY_BY_COUNT: Record<number, string> = {
  1: '1',
  2: '2v',
  3: '3v',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: '11',
  12: '12',
  13: '13',
  14: '14',
  15: '15',
  16: '16',
};

export function getLayoutSpec(key: string | undefined | null): LayoutSpec {
  if (key && LAYOUT_SPECS[key]) return LAYOUT_SPECS[key];
  return LAYOUT_SPECS['1'];
}

export function getLayoutKeyForMatrix(rows: number, cols: number): string {
  const r = Math.max(1, Math.min(4, Math.round(rows)));
  const c = Math.max(1, Math.min(4, Math.round(cols)));
  return MATRIX_KEY_MAP[`${r}x${c}`] || '1';
}

export function getDefaultLayoutForCount(count: number): string {
  const clamped = Math.max(1, Math.min(16, Math.round(count)));
  return DEFAULT_KEY_BY_COUNT[clamped] || '1';
}

export function getArrangePresetsForCount(count: number): LayoutSpec[] {
  const clamped = Math.max(1, Math.min(16, Math.round(count)));
  const matching = Object.values(LAYOUT_SPECS).filter((s) => s.count === clamped);
  return matching.length > 0 ? matching : [LAYOUT_SPECS['1']];
}

/** Generate a crisp miniature SVG icon mathematically from a LayoutSpec's exact cell rectangles. */
export function buildLayoutIconSvg(
  key: string | undefined | null,
  width: number = 21,
  height: number = 21,
  strokeWidth: number = 1.75,
): string {
  const spec = getLayoutSpec(key);
  const pad = 3;
  const inner = 24 - pad * 2;
  const x0 = pad;
  const y0 = pad;
  const xLines = new Set<number>();
  const yLines = new Set<number>();

  // Draw clean interior divider lines on a shared outer rounded frame for razor-sharp UI icons.
  const segments: string[] = [];
  for (const cell of spec.cells) {
    const left = x0 + ((cell.colStart - 1) / spec.gridCols) * inner;
    const right = x0 + ((cell.colStart - 1 + cell.colSpan) / spec.gridCols) * inner;
    const top = y0 + ((cell.rowStart - 1) / spec.gridRows) * inner;
    const bottom = y0 + ((cell.rowStart - 1 + cell.rowSpan) / spec.gridRows) * inner;

    if (left > x0 + 0.01) {
      const k = Math.round(left * 100);
      if (!xLines.has(k)) { /* still draw per-cell internal boundaries cleanly */ }
      segments.push(`M${left.toFixed(2)} ${top.toFixed(2)}V${bottom.toFixed(2)}`);
      xLines.add(k);
    }
    if (top > y0 + 0.01) {
      segments.push(`M${left.toFixed(2)} ${top.toFixed(2)}H${right.toFixed(2)}`);
      yLines.add(Math.round(top * 100));
    }
  }
  const uniquePaths = Array.from(new Set(segments)).join('');
  return `<svg width="${width}" height="${height}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" style="pointer-events: none; display: block;"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>${uniquePaths ? `<path d="${uniquePaths}"></path>` : ''}</svg>`;
}
