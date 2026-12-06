export interface ChartBarData {
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
  timestamp?: number;
}

export interface ChartOverlayContext {
  dataList: ChartBarData[];
  anchorIndices: number[];
  barToPixelX: (barIdx: number) => number | null;
  priceToPixelY: (price: number) => number | null;
}
