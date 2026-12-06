import { registerIndicator } from 'tickerpen';
import {
  clamp,
  colorWithAlpha,
  computeBalancedScaleMargins,
  createBarVolumeLadderContext,
  findStackedRuns,
  formatSignedVolume,
  formatVolume,
  markDiagonalImbalances,
  type FootprintRow,
  type FootprintRowSizeMode,
} from './volume-footprint';

export type OrderFlowImbalanceMode = 'diagonal' | 'horizontal';
export type OrderFlowLegendToggleKey =
  | 'orderflowShowNumbers'
  | 'orderflowShowProfile'
  | 'orderflowShowCandle'
  | 'orderflowShowCompositeProfile';

export interface OrderFlowSettings {
  imbalanceMode: OrderFlowImbalanceMode;
  rowSizeMode: FootprintRowSizeMode;
  atrLength: number;
  ticksPerRow: number;
  showNumbers: boolean;
  showProfile: boolean;
  showPoc: boolean;
  pocColor: string;
  showCandle: boolean;
  showStackedImbalance: boolean;
  imbalancePercent: number;
  stackedCount: number;
  showUnfinishedAuction: boolean;
  showDeltaDivergence: boolean;
  showCompositeProfile: boolean;
  showSummaryTable: boolean;
  showDeltaPercent: boolean;
  showLegend: boolean;
  buyColor: string;
  sellColor: string;
}

export interface OrderFlowLegendHitBox {
  key: OrderFlowLegendToggleKey;
  label: string;
  enabled: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface OrderFlowHoveredLevel {
  barIndex: number;
  rowIndex: number;
  x: number;
  barLeft: number;
  barWidth: number;
  heatmapLeft: number;
  heatmapWidth: number;
  rowTopY: number;
  rowBottomY: number;
  price: number;
  bid: number;
  ask: number;
  volume: number;
  imbalance: number;
  isPoc: boolean;
  stackedSide: 'buy' | 'sell' | null;
  unfinishedSide: 'high' | 'low' | null;
  barVolume: number;
  barDelta: number;
  deltaDivergence: 'bull' | 'bear' | null;
  precision: number;
  imbalanceMode: OrderFlowImbalanceMode;
}

export type OrderFlowHitResult =
  | { kind: 'legend'; hit: OrderFlowLegendHitBox; chartAreaHeight: number }
  | { kind: 'row'; level: OrderFlowHoveredLevel; chartAreaHeight: number; plotWidth: number }
  | null;

interface OrderFlowBarSnapshot {
  barIndex: number;
  x: number;
  barLeft: number;
  barWidth: number;
  heatmapLeft: number;
  heatmapWidth: number;
  rows: FootprintRow[];
  imbalances: number[];
  pocIndex: number;
  stackedSides: Array<'buy' | 'sell' | null>;
  unfinishedHigh: boolean;
  unfinishedLow: boolean;
  barVolume: number;
  barDelta: number;
  deltaDivergence: 'bull' | 'bear' | null;
}

interface OrderFlowSceneSnapshot {
  bars: OrderFlowBarSnapshot[];
  legendHits: OrderFlowLegendHitBox[];
  chartAreaHeight: number;
  plotWidth: number;
  precision: number;
  imbalanceMode: OrderFlowImbalanceMode;
}

const orderFlowSceneByChart = new WeakMap<object, OrderFlowSceneSnapshot>();

export const DEFAULT_ORDERFLOW_STYLE_CONFIG = {
  orderflowImbalanceMode: 'diagonal' as OrderFlowImbalanceMode,
  orderflowRowSizeMode: 'auto' as FootprintRowSizeMode,
  orderflowAtrLength: 14,
  orderflowTicksPerRow: 10,
  orderflowShowNumbers: true,
  orderflowShowProfile: true,
  orderflowShowPoc: true,
  orderflowPocColor: '#dfb452',
  orderflowShowCandle: true,
  orderflowShowStackedImbalance: true,
  orderflowImbalancePercent: 300,
  orderflowStackedCount: 3,
  orderflowShowUnfinishedAuction: true,
  orderflowShowDeltaDivergence: true,
  orderflowShowCompositeProfile: true,
  orderflowShowSummaryTable: true,
  orderflowShowDeltaPercent: true,
  orderflowShowLegend: true,
};

function getOrderFlowSettings(chartStyles: Record<string, any>): OrderFlowSettings {
  return {
    imbalanceMode: chartStyles.orderflowImbalanceMode === 'horizontal' ? 'horizontal' : 'diagonal',
    rowSizeMode: chartStyles.orderflowRowSizeMode === 'manual' ? 'manual' : 'auto',
    atrLength: clamp(
      Number(chartStyles.orderflowAtrLength) || DEFAULT_ORDERFLOW_STYLE_CONFIG.orderflowAtrLength,
      2,
      100,
    ),
    ticksPerRow: clamp(
      Number(chartStyles.orderflowTicksPerRow) || DEFAULT_ORDERFLOW_STYLE_CONFIG.orderflowTicksPerRow,
      1,
      10000,
    ),
    showNumbers: chartStyles.orderflowShowNumbers !== false,
    showProfile: chartStyles.orderflowShowProfile !== false,
    showPoc: chartStyles.orderflowShowPoc !== false,
    pocColor: chartStyles.orderflowPocColor || DEFAULT_ORDERFLOW_STYLE_CONFIG.orderflowPocColor,
    showCandle: chartStyles.orderflowShowCandle !== false,
    showStackedImbalance: chartStyles.orderflowShowStackedImbalance !== false,
    imbalancePercent: clamp(
      Number(chartStyles.orderflowImbalancePercent) || DEFAULT_ORDERFLOW_STYLE_CONFIG.orderflowImbalancePercent,
      100,
      1000,
    ),
    stackedCount: clamp(
      Number(chartStyles.orderflowStackedCount) || DEFAULT_ORDERFLOW_STYLE_CONFIG.orderflowStackedCount,
      2,
      8,
    ),
    showUnfinishedAuction: chartStyles.orderflowShowUnfinishedAuction !== false,
    showDeltaDivergence: chartStyles.orderflowShowDeltaDivergence !== false,
    showCompositeProfile: chartStyles.orderflowShowCompositeProfile !== false,
    showSummaryTable: chartStyles.orderflowShowSummaryTable !== false,
    showDeltaPercent: chartStyles.orderflowShowDeltaPercent !== false,
    showLegend: chartStyles.orderflowShowLegend !== false,
    buyColor: chartStyles.footprintBuyColor || chartStyles.candleUpColor || '#089981',
    sellColor: chartStyles.footprintSellColor || chartStyles.candleDownColor || '#f23645',
  };
}

// Multi-stop thermal diverging palette (pure Bid extreme -> Cyan -> Cream -> Gold -> Orange -> Crimson -> pure Ask extreme).
const THERMAL_COLOR_STOPS: ReadonlyArray<readonly [number, readonly [number, number, number]]> = [
  [0.0, [9, 13, 20]],
  [0.10, [12, 48, 98]],
  [0.24, [22, 102, 178]],
  [0.38, [84, 194, 224]],
  [0.50, [232, 236, 200]],
  [0.62, [232, 180, 56]],
  [0.76, [212, 90, 22]],
  [0.88, [142, 22, 10]],
  [1.0, [11, 13, 18]],
];

/** Compute signed imbalance in [-1, 1] (-1 = Bid dominance, +1 = Ask dominance). */
function computeThermalImbalance(
  rows: FootprintRow[],
  rIdx: number,
  mode: OrderFlowImbalanceMode,
): number {
  const row = rows[rIdx];
  if (mode === 'horizontal') {
    const total = row.bid + row.ask;
    return total > 0 ? (row.ask - row.bid) / total : 0;
  }
  // Diagonal auction comparison: Ask[P + step] (`rows[rIdx - 1]`) vs Bid[P] (`row.bid`).
  const aboveAsk = rIdx > 0 ? rows[rIdx - 1].ask : 0;
  const total = row.bid + aboveAsk;
  return total > 0 ? (aboveAsk - row.bid) / total : 0;
}

function resolveThermalCellStyle(imbalance: number): { bg: string; fg: string } {
  const boosted = Math.sign(imbalance) * Math.min(1, Math.pow(Math.abs(imbalance), 0.72) * 1.45);
  const t = clamp(0.5 + 0.5 * boosted, 0, 1);

  let lo = THERMAL_COLOR_STOPS[0];
  let hi = THERMAL_COLOR_STOPS[THERMAL_COLOR_STOPS.length - 1];
  for (let i = 0; i < THERMAL_COLOR_STOPS.length - 1; i++) {
    if (t >= THERMAL_COLOR_STOPS[i][0] && t <= THERMAL_COLOR_STOPS[i + 1][0]) {
      lo = THERMAL_COLOR_STOPS[i];
      hi = THERMAL_COLOR_STOPS[i + 1];
      break;
    }
  }
  const span = Math.max(1e-6, hi[0] - lo[0]);
  const f = (t - lo[0]) / span;
  const r = Math.round(lo[1][0] + (hi[1][0] - lo[1][0]) * f);
  const g = Math.round(lo[1][1] + (hi[1][1] - lo[1][1]) * f);
  const b = Math.round(lo[1][2] + (hi[1][2] - lo[1][2]) * f);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return {
    bg: `rgb(${r}, ${g}, ${b})`,
    fg: luminance > 0.50 ? '#11151e' : '#f3f6fc',
  };
}

function formatOrderFlowCellNumber(value: number): string {
  if (!Number.isFinite(value) || value <= 0.05) return '0';
  if (value < 1) return value.toFixed(1);
  if (value < 1000) return String(Math.round(value));
  return formatVolume(value);
}

/** Hit-test legend toggles and individual Order Flow price buckets at pane-local coordinates. */
export function hitTestOrderFlowScene(
  chart: unknown,
  relX: number,
  relY: number,
): OrderFlowHitResult {
  if (!chart || typeof chart !== 'object') return null;
  const snapshot = orderFlowSceneByChart.get(chart);
  if (!snapshot) return null;

  for (const hit of snapshot.legendHits) {
    if (relX >= hit.x && relX <= hit.x + hit.width && relY >= hit.y && relY <= hit.y + hit.height) {
      return { kind: 'legend', hit, chartAreaHeight: snapshot.chartAreaHeight };
    }
  }

  if (relY < 0 || relY > snapshot.chartAreaHeight) return null;

  for (const bar of snapshot.bars) {
    if (relX < bar.barLeft || relX > bar.barLeft + bar.barWidth) continue;
    for (let rIdx = 0; rIdx < bar.rows.length; rIdx++) {
      const row = bar.rows[rIdx];
      if (relY >= row.topY && relY <= row.bottomY) {
        const unfinishedSide =
          rIdx === 0 && bar.unfinishedHigh
            ? 'high'
            : rIdx === bar.rows.length - 1 && bar.unfinishedLow
              ? 'low'
              : null;
        return {
          kind: 'row',
          chartAreaHeight: snapshot.chartAreaHeight,
          plotWidth: snapshot.plotWidth,
          level: {
            barIndex: bar.barIndex,
            rowIndex: rIdx,
            x: bar.x,
            barLeft: bar.barLeft,
            barWidth: bar.barWidth,
            heatmapLeft: bar.heatmapLeft,
            heatmapWidth: bar.heatmapWidth,
            rowTopY: row.topY,
            rowBottomY: row.bottomY,
            price: row.price,
            bid: row.bid,
            ask: row.ask,
            volume: row.volume,
            imbalance: bar.imbalances[rIdx] ?? 0,
            isPoc: rIdx === bar.pocIndex,
            stackedSide: bar.stackedSides[rIdx] ?? null,
            unfinishedSide,
            barVolume: bar.barVolume,
            barDelta: bar.barDelta,
            deltaDivergence: bar.deltaDivergence,
            precision: snapshot.precision,
            imbalanceMode: snapshot.imbalanceMode,
          },
        };
      }
    }
  }

  return null;
}

interface CompositeBucket {
  price: number;
  vol: number;
  topY: number;
  bottomY: number;
}

function drawCompositeVolumeProfile(
  ctx: CanvasRenderingContext2D,
  buckets: Map<string, CompositeBucket>,
  width: number,
  chartAreaHeight: number,
  pocColor: string,
  isLightTheme: boolean,
): void {
  if (!buckets.size || width < 520) return;
  const maxBarW = clamp(Math.round(width * 0.045), 34, 54);
  let maxVol = 0;
  let pocBucket: CompositeBucket | null = null;
  for (const bucket of buckets.values()) {
    if (bucket.vol > maxVol) {
      maxVol = bucket.vol;
      pocBucket = bucket;
    }
  }
  if (maxVol <= 0) return;

  const topSafeY = 30;
  ctx.save();
  ctx.beginPath();
  ctx.rect(width - maxBarW - 28, topSafeY, maxBarW + 28, Math.max(0, chartAreaHeight - topSafeY));
  ctx.clip();

  for (const bucket of buckets.values()) {
    if (bucket.bottomY < topSafeY || bucket.topY > chartAreaHeight) continue;
    const h = Math.max(1, bucket.bottomY - bucket.topY - 0.5);
    const barW = Math.max(2, maxBarW * (bucket.vol / maxVol));
    const isPoc = pocBucket === bucket;
    ctx.fillStyle = isPoc
      ? colorWithAlpha(pocColor, 0.72)
      : (isLightTheme ? 'rgba(94, 108, 126, 0.28)' : 'rgba(104, 118, 134, 0.34)');
    ctx.fillRect(width - barW, bucket.topY, barW, h);
  }

  if (pocBucket) {
    const pocY = Math.round((pocBucket.topY + pocBucket.bottomY) * 0.5) + 0.5;
    if (pocY >= topSafeY && pocY <= chartAreaHeight - 4) {
      ctx.strokeStyle = colorWithAlpha(pocColor, 0.9);
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(width - maxBarW - 6, pocY);
      ctx.lineTo(width, pocY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = '600 9px Arial';
      ctx.fillStyle = pocColor;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText('cPOC', width - 4, Math.max(topSafeY + 10, pocY - 2));
    }
  }
  ctx.restore();
}

function drawInteractiveLegend(
  ctx: CanvasRenderingContext2D,
  width: number,
  settings: OrderFlowSettings,
  isLightTheme: boolean,
): OrderFlowLegendHitBox[] {
  const hits: OrderFlowLegendHitBox[] = [];
  if (!settings.showLegend || width < 540) return hits;

  const ly = 14;
  let lx = width - 14;
  ctx.save();
  ctx.font = '400 11px Arial';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const textColor = isLightTheme ? '#131722' : '#d1d4dc';

  const recordHit = (
    key: OrderFlowLegendToggleKey,
    label: string,
    enabled: boolean,
    itemLeft: number,
    itemRight: number,
  ) => {
    hits.push({
      key,
      label,
      enabled,
      x: itemLeft - 4,
      y: ly - 9,
      width: Math.max(16, itemRight - itemLeft + 8),
      height: 18,
    });
  };

  if (width >= 660) {
    const lbl = 'Composite';
    const tw = ctx.measureText(lbl).width;
    const itemRight = lx;
    lx -= tw;
    ctx.globalAlpha = settings.showCompositeProfile ? 1 : 0.4;
    ctx.fillStyle = textColor;
    ctx.fillText(lbl, lx, ly);
    lx -= 14;
    ctx.fillStyle = colorWithAlpha(settings.pocColor, 0.85);
    ctx.fillRect(lx, ly - 5, 9, 10);
    recordHit('orderflowShowCompositeProfile', lbl, settings.showCompositeProfile, lx, itemRight);
    lx -= 14;
  }

  {
    const lbl = 'Candle';
    const tw = ctx.measureText(lbl).width;
    const itemRight = lx;
    lx -= tw;
    ctx.globalAlpha = settings.showCandle ? 1 : 0.4;
    ctx.fillStyle = textColor;
    ctx.fillText(lbl, lx, ly);
    lx -= 24;
    ctx.strokeStyle = settings.buyColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(lx + 18, ly);
    ctx.stroke();
    recordHit('orderflowShowCandle', lbl, settings.showCandle, lx, itemRight);
    lx -= 14;
  }

  {
    const lbl = 'Volume profile';
    const tw = ctx.measureText(lbl).width;
    const itemRight = lx;
    lx -= tw;
    ctx.globalAlpha = settings.showProfile ? 1 : 0.4;
    ctx.fillStyle = textColor;
    ctx.fillText(lbl, lx, ly);
    lx -= 16;
    ctx.fillStyle = isLightTheme ? 'rgba(94, 108, 126, 0.72)' : 'rgba(104, 118, 134, 0.85)';
    ctx.fillRect(lx, ly - 5, 10, 10);
    recordHit('orderflowShowProfile', lbl, settings.showProfile, lx, itemRight);
    lx -= 14;
  }

  {
    const lbl = 'Bid x Ask';
    const tw = ctx.measureText(lbl).width;
    const itemRight = lx;
    lx -= tw;
    ctx.globalAlpha = settings.showNumbers ? 1 : 0.4;
    ctx.fillStyle = textColor;
    ctx.fillText(lbl, lx, ly);
    lx -= 26;
    const grad = ctx.createLinearGradient(lx, ly, lx + 20, ly);
    grad.addColorStop(0, '#090d14');
    grad.addColorStop(0.25, '#1666b2');
    grad.addColorStop(0.5, '#eaecc6');
    grad.addColorStop(0.75, '#d45a16');
    grad.addColorStop(1, '#8e160a');
    ctx.fillStyle = grad;
    ctx.fillRect(lx, ly - 3, 20, 6);
    recordHit('orderflowShowNumbers', lbl, settings.showNumbers, lx, itemRight);
  }

  ctx.restore();
  return hits;
}

interface SummaryColumnData {
  x: number;
  totalVol: number;
  delta: number;
  cumDelta: number;
  deltaPct: number;
}

function drawOrderFlowSummaryTable(
  ctx: CanvasRenderingContext2D,
  summaryColumns: SummaryColumnData[],
  settings: OrderFlowSettings,
  width: number,
  height: number,
  tableHeight: number,
  tableRowHeight: number,
  summaryRowCount: number,
  spacing: number,
  cellWidth: number,
  halfWidth: number,
  isLightTheme: boolean,
): void {
  const labelColWidth = 68;
  const tableY = height - tableHeight;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, tableY, width, tableHeight);
  ctx.clip();

  ctx.fillStyle = isLightTheme ? 'rgba(248, 249, 253, 0.96)' : 'rgba(19, 23, 34, 0.94)';
  ctx.fillRect(0, tableY, width, tableHeight);

  // Peak-normalize column intensities across visible bars (OrderflowChart style scaling).
  let maxVol = 1;
  let maxAbsDelta = 1;
  let maxAbsCumDelta = 1;
  for (const col of summaryColumns) {
    if (col.totalVol > maxVol) maxVol = col.totalVol;
    const ad = Math.abs(col.delta);
    if (ad > maxAbsDelta) maxAbsDelta = ad;
    const ac = Math.abs(col.cumDelta);
    if (ac > maxAbsCumDelta) maxAbsCumDelta = ac;
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(labelColWidth, tableY, Math.max(0, width - labelColWidth), tableHeight);
  ctx.clip();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const valFontSize = clamp(Math.floor(spacing * 0.15), 8.5, 11.5);
  ctx.font = `500 ${valFontSize}px Arial`;
  const rowCenterY = (row: number) => tableY + 2 + tableRowHeight * (row + 0.5);
  const signedValueColor = (val: number) => (
    val >= 0
      ? (isLightTheme ? '#00695c' : '#00e676')
      : (isLightTheme ? '#c62828' : '#ff5252')
  );

  for (const col of summaryColumns) {
    if (col.x + halfWidth < labelColWidth || col.x - halfWidth > width) continue;
    const cellX = col.x - halfWidth;

    const volAlpha = clamp((col.totalVol / maxVol) * 0.20, 0.02, 0.20);
    ctx.fillStyle = colorWithAlpha(isLightTheme ? '#5c6bc0' : '#78909c', volAlpha);
    ctx.fillRect(cellX, tableY + 2, cellWidth, tableRowHeight - 1);

    const deltaAlpha = clamp((Math.abs(col.delta) / maxAbsDelta) * 0.30 + 0.06, 0.06, 0.36);
    ctx.fillStyle = colorWithAlpha(col.delta >= 0 ? settings.buyColor : settings.sellColor, deltaAlpha);
    ctx.fillRect(cellX, tableY + 2 + tableRowHeight, cellWidth, tableRowHeight - 1);

    const cumAlpha = clamp((Math.abs(col.cumDelta) / maxAbsCumDelta) * 0.28 + 0.06, 0.06, 0.34);
    ctx.fillStyle = colorWithAlpha(col.cumDelta >= 0 ? settings.buyColor : settings.sellColor, cumAlpha);
    ctx.fillRect(cellX, tableY + 2 + tableRowHeight * 2, cellWidth, tableRowHeight - 1);

    if (settings.showDeltaPercent) {
      const pctAlpha = clamp((Math.abs(col.deltaPct) / 100) * 0.35 + 0.08, 0.08, 0.26);
      ctx.fillStyle = colorWithAlpha(col.deltaPct >= 0 ? settings.buyColor : settings.sellColor, pctAlpha);
      ctx.fillRect(cellX, tableY + 2 + tableRowHeight * 3, cellWidth, tableRowHeight - 1);
    }

    ctx.fillStyle = isLightTheme ? '#131722' : '#d1d4dc';
    ctx.fillText(formatVolume(col.totalVol), col.x, rowCenterY(0), cellWidth - 4);

    ctx.fillStyle = signedValueColor(col.delta);
    ctx.fillText(formatSignedVolume(col.delta), col.x, rowCenterY(1), cellWidth - 4);

    ctx.fillStyle = signedValueColor(col.cumDelta);
    ctx.fillText(formatSignedVolume(col.cumDelta), col.x, rowCenterY(2), cellWidth - 4);

    if (settings.showDeltaPercent) {
      ctx.fillStyle = signedValueColor(col.deltaPct);
      ctx.fillText(`${col.deltaPct}%`, col.x, rowCenterY(3), cellWidth - 4);
    }
  }
  ctx.restore();

  // Frozen left header column + crisp 1px dividers across full width
  const borderColor = isLightTheme ? '#e0e3eb' : '#2a2e39';
  ctx.fillStyle = isLightTheme ? '#f0f3fa' : '#181c27';
  ctx.fillRect(0, tableY + 1, labelColWidth, tableHeight - 1);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, tableY + 0.5);
  ctx.lineTo(width, tableY + 0.5);
  for (let r = 1; r < summaryRowCount; r++) {
    const lineY = tableY + 2 + r * tableRowHeight + 0.5;
    ctx.moveTo(0, lineY);
    ctx.lineTo(width, lineY);
  }
  ctx.moveTo(labelColWidth + 0.5, tableY);
  ctx.lineTo(labelColWidth + 0.5, height);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '400 10px Arial';
  const labels = settings.showDeltaPercent
    ? ['Volume', 'Delta', 'Cum. delta', 'Delta %']
    : ['Volume', 'Delta', 'Cum. delta'];
  labels.forEach((label, idx) => {
    ctx.fillStyle = isLightTheme ? '#5d606b' : '#868993';
    ctx.fillText(label, 8, tableY + 2 + (idx + 0.5) * tableRowHeight);
  });

  ctx.restore();
}

/**
 * Registers the Order Flow chart renderer combining thermal Bid x Ask ladders
 * (diagonal or horizontal imbalance), slim center candles, stacked imbalance brackets,
 * unfinished-auction & delta-divergence markers, composite volume profile, interactive legend,
 * summary table, and zoom-out candle fallback.
 */
export function registerOrderFlow(): void {
  registerIndicator({
    name: 'ORDERFLOW_OVERLAY',
    shortName: 'Order Flow',
    calcParams: [],
    shouldUpdate: () => ({ calc: true, draw: true }),
    figures: [
      {
        key: '__orderflowScaleLow',
        title: '',
        type: 'line',
        noRange: true,
        styles: () => ({ color: 'rgba(0, 0, 0, 0)', size: 0 }),
      },
      {
        key: '__orderflowScaleHigh',
        title: '',
        type: 'line',
        noRange: true,
        styles: () => ({ color: 'rgba(0, 0, 0, 0)', size: 0 }),
      },
    ],
    calc: (bars: any[]) => {
      const chartStyles = typeof window !== 'undefined' ? ((window as any).__chart_styles__ || {}) : {};
      const settings = getOrderFlowSettings(chartStyles);
      const topFactor = 0.22;
      const bottomFactor = settings.showSummaryTable ? (settings.showDeltaPercent ? 0.30 : 0.28) : 0.22;
      return computeBalancedScaleMargins(
        bars,
        topFactor,
        bottomFactor,
        '__orderflowScaleHigh',
        '__orderflowScaleLow',
      );
    },
    draw: (params: any) => {
      const chartStyles = typeof window !== 'undefined' ? ((window as any).__chart_styles__ || {}) : {};
      const settings = getOrderFlowSettings(chartStyles);
      const scene = createBarVolumeLadderContext(params, {
        rowSizeMode: settings.rowSizeMode,
        atrLength: settings.atrLength,
        ticksPerRow: settings.ticksPerRow,
        buyColor: settings.buyColor,
        sellColor: settings.sellColor,
        maxCellWidth: 280,
        cellWidthRatio: 0.88,
      });
      if (!scene) return true;

      const {
        ctx,
        chart,
        yAxis,
        data,
        width,
        height,
        isLightTheme,
        spacing,
        cellWidth,
        halfWidth,
        visibleIndices,
        xAt,
        pxPerFinalStep,
        precision,
        drawCandle,
        renderNormalCandlesFallback,
        initVolumeSources,
      } = scene;

      const candleSlotW = settings.showCandle
        ? clamp(Math.round(cellWidth * 0.11), 6, 24)
        : (settings.showProfile ? 2 : 0);
      const heatmapRatio = settings.showProfile ? 0.60 : 1.0;
      const heatmapWidth = Math.max(8, Math.round((cellWidth - candleSlotW) * heatmapRatio));
      const canFitOrderFlow =
        spacing >= 58 &&
        heatmapWidth >= 34 &&
        (!Number.isFinite(pxPerFinalStep) || pxPerFinalStep <= 0 || pxPerFinalStep >= 10.5);

      if (!canFitOrderFlow) {
        if (chart && typeof chart === 'object') orderFlowSceneByChart.delete(chart);
        renderNormalCandlesFallback();
        return true;
      }

      const { resolveBarVolumeTotals, buildBarRows } = initVolumeSources();

      const showSummaryTable = settings.showSummaryTable && spacing >= 28 && height >= 240;
      const summaryRowCount = settings.showDeltaPercent ? 4 : 3;
      const tableRowHeight = 16;
      const tableHeight = showSummaryTable ? tableRowHeight * summaryRowCount + 2 : 0;
      const chartAreaHeight = Math.max(40, height - tableHeight);
      const imbalanceRatio = settings.imbalancePercent / 100;

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, width, chartAreaHeight);
      ctx.clip();
      ctx.textBaseline = 'middle';

      const summaryColumns: SummaryColumnData[] = [];
      const barSnapshots: OrderFlowBarSnapshot[] = [];
      const compositeBuckets = new Map<string, CompositeBucket>();

      let runningCumDelta = 0;
      let cumCursorIdx = 0;

      for (const i of visibleIndices) {
        const bar = data[i];
        const open = Number(bar.open);
        const high = Number(bar.high);
        const low = Number(bar.low);
        const close = Number(bar.close);
        const volume = Math.max(0, Number(bar.volume) || 0);
        if (![open, high, low, close].every(Number.isFinite) || high < low) continue;

        if (showSummaryTable) {
          for (; cumCursorIdx < i; cumCursorIdx++) {
            const prevTotals = resolveBarVolumeTotals(cumCursorIdx, null);
            runningCumDelta += prevTotals.buyVol - prevTotals.sellVol;
          }
        }

        const x = xAt(i);
        const highY = Number(yAxis.convertToPixel(high));
        const lowY = Number(yAxis.convertToPixel(low));
        if (!Number.isFinite(highY) || !Number.isFinite(lowY)) continue;

        if (volume <= 0) {
          if (showSummaryTable) cumCursorIdx = i + 1;
          if (settings.showCandle) drawCandle(x, open, high, low, close);
          continue;
        }

        const barData = buildBarRows(i);
        if (!barData) {
          if (showSummaryTable) cumCursorIdx = i + 1;
          continue;
        }
        const { barBuyTotal, barSellTotal, measuredVolume, rows, pocIndex, maxRowVol } = barData;

        const blockLeft = x - halfWidth;
        const heatmapLeft = blockLeft;
        const heatmapCenter = heatmapLeft + heatmapWidth / 2;
        const candleCenter = heatmapLeft + heatmapWidth + candleSlotW / 2;
        const vpLeft = heatmapLeft + heatmapWidth + candleSlotW;
        const vpMaxWidth = settings.showProfile ? Math.max(4, blockLeft + cellWidth - vpLeft) : 0;

        if (settings.showStackedImbalance) {
          markDiagonalImbalances(rows, maxRowVol, imbalanceRatio);
        }
        const buyRuns = settings.showStackedImbalance
          ? findStackedRuns(rows.map(r => r.buyImbalance), settings.stackedCount)
          : [];
        const sellRuns = settings.showStackedImbalance
          ? findStackedRuns(rows.map(r => r.sellImbalance), settings.stackedCount)
          : [];
        const stackedSides: Array<'buy' | 'sell' | null> = new Array(rows.length).fill(null);
        for (const [s, e] of buyRuns) {
          for (let rIdx = s; rIdx <= e; rIdx++) stackedSides[rIdx] = 'buy';
        }
        for (const [s, e] of sellRuns) {
          for (let rIdx = s; rIdx <= e; rIdx++) stackedSides[rIdx] = 'sell';
        }

        const imbalances: number[] = new Array(rows.length);

        for (let rIdx = 0; rIdx < rows.length; rIdx++) {
          const row = rows[rIdx];
          const imbalance = computeThermalImbalance(rows, rIdx, settings.imbalanceMode);
          imbalances[rIdx] = imbalance;

          if (settings.showCompositeProfile && row.volume > 0) {
            const key = row.price.toFixed(Math.min(8, precision + 2));
            const existing = compositeBuckets.get(key);
            if (existing) {
              existing.vol += row.volume;
            } else {
              compositeBuckets.set(key, {
                price: row.price,
                vol: row.volume,
                topY: row.topY,
                bottomY: row.bottomY,
              });
            }
          }

          if (!Number.isFinite(row.y) || row.bottomY < -row.height || row.topY > chartAreaHeight + row.height) continue;

          const cellY = row.topY;
          const cellH = Math.max(1, row.height);
          const { bg, fg } = resolveThermalCellStyle(imbalance);

          // 1. Thermal Bid x Ask cluster box
          ctx.fillStyle = bg;
          ctx.fillRect(heatmapLeft, cellY, heatmapWidth, Math.max(1, cellH - 0.5));

          if (settings.showNumbers && cellH >= 8.5) {
            const fontSize = clamp(Math.floor(Math.min(heatmapWidth * 0.21, cellH * 0.70)), 7.5, 15.5);
            const sideMaxW = Math.max(4, heatmapWidth / 2 - 3);
            ctx.font = `500 ${fontSize}px Arial`;
            ctx.fillStyle = fg;
            ctx.textAlign = 'right';
            ctx.fillText(formatOrderFlowCellNumber(row.bid), heatmapCenter - 2, row.y, sideMaxW);
            ctx.textAlign = 'left';
            ctx.fillText(formatOrderFlowCellNumber(row.ask), heatmapCenter + 2, row.y, sideMaxW);
          }

          // 2. Right-side Volume Profile bar with gold POC highlight
          if (settings.showProfile && vpMaxWidth >= 4 && row.volume > 0) {
            const barW = Math.max(1.5, vpMaxWidth * (row.volume / maxRowVol));
            const isPoc = settings.showPoc && rIdx === pocIndex;
            ctx.fillStyle = isPoc
              ? settings.pocColor
              : (isLightTheme ? 'rgba(94, 108, 126, 0.56)' : 'rgba(104, 118, 134, 0.72)');
            ctx.fillRect(vpLeft, cellY + 0.5, barW, Math.max(1, cellH - 1));
          }
        }

        // Stacked Imbalance brackets (Ask stack right bracket, Bid stack left bracket)
        const drawStackBrackets = (runs: Array<[number, number]>, color: string, edgeX: number, dir: number) => {
          if (!runs.length) return;
          ctx.strokeStyle = color;
          ctx.lineWidth = 2;
          for (const [startIdx, endIdx] of runs) {
            const zTop = Math.min(rows[startIdx].topY, rows[endIdx].topY) + 0.5;
            const zBot = Math.max(rows[startIdx].bottomY, rows[endIdx].bottomY) - 0.5;
            if (zBot < 0 || zTop > chartAreaHeight) continue;
            ctx.beginPath();
            ctx.moveTo(edgeX + dir * 4, zTop);
            ctx.lineTo(edgeX, zTop);
            ctx.lineTo(edgeX, zBot);
            ctx.lineTo(edgeX + dir * 4, zBot);
            ctx.stroke();
          }
        };
        if (settings.showStackedImbalance) {
          drawStackBrackets(buyRuns, '#00e676', heatmapLeft + heatmapWidth - 1, -1);
          drawStackBrackets(sellRuns, '#ff5252', heatmapLeft + 1, 1);
        }

        // Unfinished Auction markers on extremity rows (both Bid & Ask > 0 at bar high/low)
        const unfinishedHigh =
          settings.showUnfinishedAuction &&
          rows.length >= 2 &&
          rows[0].bid > 0.05 &&
          rows[0].ask > 0.05;
        const unfinishedLow =
          settings.showUnfinishedAuction &&
          rows.length >= 2 &&
          rows[rows.length - 1].bid > 0.05 &&
          rows[rows.length - 1].ask > 0.05;
        if (unfinishedHigh || unfinishedLow) {
          ctx.strokeStyle = '#ffab40';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([3, 2]);
          if (unfinishedHigh) {
            const uy = Math.round(rows[0].topY) + 1;
            ctx.beginPath();
            ctx.moveTo(heatmapLeft, uy);
            ctx.lineTo(heatmapLeft + heatmapWidth, uy);
            ctx.stroke();
          }
          if (unfinishedLow) {
            const ly = Math.round(rows[rows.length - 1].bottomY) - 1;
            ctx.beginPath();
            ctx.moveTo(heatmapLeft, ly);
            ctx.lineTo(heatmapLeft + heatmapWidth, ly);
            ctx.stroke();
          }
          ctx.setLineDash([]);
        }

        // 3. Adjacent Candle between heatmap & volume profile (widens proportionally when zoomed in close)
        if (settings.showCandle) {
          const estValueSize = clamp(Math.min(heatmapWidth * 0.21, spacing * 0.10), 8, 15.5);
          const candleBodyW = spacing > 105
            ? clamp(Math.max(estValueSize * 0.95, candleSlotW * 0.72), 6, Math.max(6, candleSlotW - 3))
            : Math.max(3, Math.min(6, candleSlotW * 0.62));
          drawCandle(x, open, high, low, close, 1, candleBodyW, candleCenter);
        }

        // Delta Divergence marker (bearish: green close + negative delta; bullish: red close + positive delta)
        const barDelta = barBuyTotal - barSellTotal;
        const deltaDivergence: 'bull' | 'bear' | null =
          settings.showDeltaDivergence
            ? close > open && barDelta < -1e-6
              ? 'bear'
              : close < open && barDelta > 1e-6
                ? 'bull'
                : null
            : null;
        if (deltaDivergence) {
          const markerX = Math.round(x);
          const isBear = deltaDivergence === 'bear';
          const markerY = isBear
            ? Math.max(12, Math.round(highY - 7))
            : Math.min(chartAreaHeight - 10, Math.round(lowY + 7));
          ctx.fillStyle = isBear ? '#ff5252' : '#00e676';
          ctx.strokeStyle = isLightTheme ? '#ffffff' : '#11151e';
          ctx.lineWidth = 1;
          ctx.beginPath();
          if (isBear) {
            ctx.moveTo(markerX - 4.5, markerY - 3.5);
            ctx.lineTo(markerX + 4.5, markerY - 3.5);
            ctx.lineTo(markerX, markerY + 3.5);
          } else {
            ctx.moveTo(markerX - 4.5, markerY + 3.5);
            ctx.lineTo(markerX + 4.5, markerY + 3.5);
            ctx.lineTo(markerX, markerY - 3.5);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }

        barSnapshots.push({
          barIndex: i,
          x,
          barLeft: blockLeft,
          barWidth: cellWidth,
          heatmapLeft,
          heatmapWidth,
          rows,
          imbalances,
          pocIndex,
          stackedSides,
          unfinishedHigh,
          unfinishedLow,
          barVolume: measuredVolume,
          barDelta,
          deltaDivergence,
        });

        if (showSummaryTable) {
          runningCumDelta += barDelta;
          cumCursorIdx = i + 1;
        }
        summaryColumns.push({
          x,
          totalVol: measuredVolume,
          delta: barDelta,
          cumDelta: runningCumDelta,
          deltaPct: measuredVolume > 0 ? Math.round((barDelta / measuredVolume) * 100) : 0,
        });
      }

      // Visible-Range Composite Volume Profile (right edge)
      if (settings.showCompositeProfile) {
        drawCompositeVolumeProfile(ctx, compositeBuckets, width, chartAreaHeight, settings.pocColor, isLightTheme);
      }

      // Top-right Interactive Order Flow Legend
      const legendHits = drawInteractiveLegend(ctx, width, settings, isLightTheme);

      ctx.restore();

      // Cache latest drawn geometry/rows for fast zero-redraw hover tooltip & legend clicks
      if (chart && typeof chart === 'object') {
        orderFlowSceneByChart.set(chart, {
          bars: barSnapshots,
          legendHits,
          chartAreaHeight,
          plotWidth: width,
          precision,
          imbalanceMode: settings.imbalanceMode,
        });
      }

      // 4. Docked 4-Row Summary Table (Volume, Delta, Cum. delta, Delta %) with peak-normalized intensity
      if (showSummaryTable && summaryColumns.length > 0) {
        drawOrderFlowSummaryTable(
          ctx,
          summaryColumns,
          settings,
          width,
          height,
          tableHeight,
          tableRowHeight,
          summaryRowCount,
          spacing,
          cellWidth,
          halfWidth,
          isLightTheme,
        );
      }

      return true;
    },
  } as any);
}
