import { registerIndicator } from 'tickerpen';
import { resolveSymbolPricePrecision } from './indicator-line-label';

// ==========================================
// Shared TA Math & Canvas Helpers
// ==========================================

export function calcSMA(values: number[], period: number): number[] {
  const n = Math.max(1, Math.floor(period));
  const out = new Array<number>(values.length).fill(NaN);
  if (values.length < n) return out;
  let sum = 0;
  let count = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (!Number.isFinite(v)) {
      sum = 0;
      count = 0;
      continue;
    }
    sum += v;
    count++;
    if (count > n) {
      const drop = values[i - n];
      if (Number.isFinite(drop)) sum -= drop;
    }
    if (count >= n) out[i] = sum / n;
  }
  return out;
}

export function calcWMA(values: number[], period: number): number[] {
  const n = Math.max(1, Math.floor(period));
  const out = new Array<number>(values.length).fill(NaN);
  if (values.length < n) return out;
  const denom = (n * (n + 1)) / 2;
  for (let i = n - 1; i < values.length; i++) {
    let weighted = 0;
    let valid = true;
    for (let j = 0; j < n; j++) {
      const v = values[i - j];
      if (!Number.isFinite(v)) {
        valid = false;
        break;
      }
      weighted += v * (n - j);
    }
    if (valid) out[i] = weighted / denom;
  }
  return out;
}

export function calcEMA(values: number[], period: number): number[] {
  const n = Math.max(1, Math.floor(period));
  const out = new Array<number>(values.length).fill(NaN);
  if (values.length < n) return out;
  let sum = 0;
  let count = 0;
  let seedIdx = -1;
  for (let i = 0; i < values.length; i++) {
    if (Number.isFinite(values[i])) {
      sum += values[i];
      count++;
      if (count === n) {
        out[i] = sum / n;
        seedIdx = i;
        break;
      }
    }
  }
  if (seedIdx === -1) return out;
  const k = 2 / (n + 1);
  for (let i = seedIdx + 1; i < values.length; i++) {
    out[i] = Number.isFinite(values[i]) ? values[i] * k + out[i - 1] * (1 - k) : out[i - 1];
  }
  return out;
}

export function calcRMA(values: number[], period: number): number[] {
  const n = Math.max(1, Math.floor(period));
  const out = new Array<number>(values.length).fill(NaN);
  if (values.length < n) return out;
  let sum = 0;
  let count = 0;
  let seedIdx = -1;
  for (let i = 0; i < values.length; i++) {
    if (Number.isFinite(values[i])) {
      sum += values[i];
      count++;
      if (count === n) {
        out[i] = sum / n;
        seedIdx = i;
        break;
      }
    }
  }
  if (seedIdx === -1) return out;
  for (let i = seedIdx + 1; i < values.length; i++) {
    out[i] = Number.isFinite(values[i]) ? (out[i - 1] * (n - 1) + values[i]) / n : out[i - 1];
  }
  return out;
}

export function calcTrueRange(bars: any[]): number[] {
  return bars.map((bar, i) => {
    const h = Number(bar.high);
    const l = Number(bar.low);
    if (i === 0) return h - l;
    const prevC = Number(bars[i - 1].close);
    return Math.max(h - l, Math.abs(h - prevC), Math.abs(l - prevC));
  });
}

export function calcATR(bars: any[], period: number): number[] {
  return calcRMA(calcTrueRange(bars), period);
}

export function calcHighest(values: number[], period: number): number[] {
  const n = Math.max(1, Math.floor(period));
  const out = new Array<number>(values.length).fill(NaN);
  for (let i = n - 1; i < values.length; i++) {
    let best = -Infinity;
    for (let j = i - n + 1; j <= i; j++) {
      if (Number.isFinite(values[j]) && values[j] > best) best = values[j];
    }
    if (best > -Infinity) out[i] = best;
  }
  return out;
}

export function calcLowest(values: number[], period: number): number[] {
  const n = Math.max(1, Math.floor(period));
  const out = new Array<number>(values.length).fill(NaN);
  for (let i = n - 1; i < values.length; i++) {
    let best = Infinity;
    for (let j = i - n + 1; j <= i; j++) {
      if (Number.isFinite(values[j]) && values[j] < best) best = values[j];
    }
    if (best < Infinity) out[i] = best;
  }
  return out;
}

function toAlpha(color: string, alpha: number): string {
  const m = color.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return color;
  const h = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
  return `rgba(${parseInt(h.slice(0, 2), 16)},${parseInt(h.slice(2, 4), 16)},${parseInt(h.slice(4, 6), 16)},${alpha})`;
}

/** Paint a shaded polygon fill between two series over visible chart bars. */
function fillBandBetween(
  ctx: CanvasRenderingContext2D,
  xAxis: any,
  yAxis: any,
  result: any[],
  upperKey: string,
  lowerKey: string,
  fillStyle: string,
): void {
  let segment: Array<{ x: number; yu: number; yl: number }> = [];
  const flush = () => {
    if (segment.length < 2) {
      segment = [];
      return;
    }
    ctx.beginPath();
    ctx.moveTo(segment[0].x, segment[0].yu);
    for (let k = 1; k < segment.length; k++) ctx.lineTo(segment[k].x, segment[k].yu);
    for (let k = segment.length - 1; k >= 0; k--) ctx.lineTo(segment[k].x, segment[k].yl);
    ctx.closePath();
    ctx.fillStyle = fillStyle;
    ctx.fill();
    segment = [];
  };

  for (let i = 0; i < result.length; i++) {
    const pt = result[i];
    const u = Number(pt?.[upperKey]);
    const l = Number(pt?.[lowerKey]);
    if (!Number.isFinite(u) || !Number.isFinite(l)) {
      flush();
      continue;
    }
    const x = xAxis.convertToPixel(i);
    const yu = yAxis.convertToPixel(u);
    const yl = yAxis.convertToPixel(l);
    if (![x, yu, yl].every(Number.isFinite)) {
      flush();
      continue;
    }
    segment.push({ x, yu, yl });
  }
  flush();
}

function strokeSeries(
  ctx: CanvasRenderingContext2D,
  points: Array<{ x: number; y: number } | null>,
  color: string,
  lineWidth = 1.5,
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.setLineDash([]);
  ctx.beginPath();
  let active = false;
  for (const pt of points) {
    if (!pt || ![pt.x, pt.y].every(Number.isFinite)) {
      active = false;
      continue;
    }
    if (active) ctx.lineTo(pt.x, pt.y);
    else {
      ctx.moveTo(pt.x, pt.y);
      active = true;
    }
  }
  ctx.stroke();
}

export function registerTrendChannelIndicators(): void {
  // 1. Hull Moving Average (HMA)
  registerIndicator({
    name: 'HMA',
    shortName: 'HMA',
    series: 'price',
    precision: 2,
    calcParams: [9],
    styles: {
      lines: [{ style: 'solid', smooth: false, size: 1.5, dashedValue: [2, 2], color: '#00bcd4' }],
    },
    figures: [{ key: 'hma', title: 'HMA: ', type: 'line' }],
    calc: (dataList: any[], indicator: any) => {
      const period = Math.max(2, Math.floor(Number(indicator.calcParams?.[0]) || 9));
      const closes = dataList.map((bar) => Number(bar.close));
      const half = calcWMA(closes, Math.max(1, Math.floor(period / 2)));
      const full = calcWMA(closes, period);
      const rawHull = closes.map((_, i) =>
        Number.isFinite(half[i]) && Number.isFinite(full[i]) ? 2 * half[i] - full[i] : NaN,
      );
      const hma = calcWMA(rawHull, Math.max(1, Math.floor(Math.sqrt(period))));
      return hma.map((v) => ({ hma: Number.isFinite(v) ? v : undefined }));
    },
  } as any);

  // 2. Volume Weighted Moving Average (VWMA)
  registerIndicator({
    name: 'VWMA',
    shortName: 'VWMA',
    series: 'price',
    precision: 2,
    calcParams: [20],
    styles: {
      lines: [{ style: 'solid', smooth: false, size: 1.5, dashedValue: [2, 2], color: '#2962ff' }],
    },
    figures: [{ key: 'vwma', title: 'VWMA: ', type: 'line' }],
    calc: (dataList: any[], indicator: any) => {
      const period = Math.max(1, Math.floor(Number(indicator.calcParams?.[0]) || 20));
      const pv = dataList.map((bar) => Number(bar.close) * (Number(bar.volume) || 0));
      const vol = dataList.map((bar) => Number(bar.volume) || 0);
      const pvSma = calcSMA(pv, period);
      const vSma = calcSMA(vol, period);
      return dataList.map((_, i) => {
        const val = Number.isFinite(pvSma[i]) && vSma[i] > 0 ? pvSma[i] / vSma[i] : NaN;
        return { vwma: Number.isFinite(val) ? val : undefined };
      });
    },
  } as any);

  // 3. Supertrend
  interface SupertrendBar {
    up?: number;
    down?: number;
    supertrend?: number;
    dir?: number;
  }
  const supertrendCache = new Map<string, { data: any[]; result: SupertrendBar[] }>();
  registerIndicator({
    name: 'SUPERTREND',
    shortName: 'Supertrend',
    series: 'price',
    precision: 2,
    calcParams: [10, 3],
    styles: {
      lines: [
        { style: 'solid', smooth: false, size: 2, dashedValue: [2, 2], color: '#00d084' },
        { style: 'solid', smooth: false, size: 2, dashedValue: [2, 2], color: '#ff4040' },
      ],
    },
    figures: [
      { key: 'up', title: 'UpTrend: ', type: 'line' },
      { key: 'down', title: 'DownTrend: ', type: 'line' },
    ],
    calc: (dataList: any[], indicator: any) => {
      const atrPeriod = Math.max(1, Math.floor(Number(indicator.calcParams?.[0]) || 10));
      const factor = Math.max(0.1, Number(indicator.calcParams?.[1]) || 3);
      const atr = calcATR(dataList, atrPeriod);
      const finalUpper = new Array<number>(dataList.length).fill(NaN);
      const finalLower = new Array<number>(dataList.length).fill(NaN);
      const out: SupertrendBar[] = new Array(dataList.length).fill(null).map(() => ({}));

      let dir = -1;
      for (let i = 0; i < dataList.length; i++) {
        if (!Number.isFinite(atr[i])) continue;
        const bar = dataList[i];
        const hl2 = (Number(bar.high) + Number(bar.low)) / 2;
        const close = Number(bar.close);
        let upBand = hl2 + factor * atr[i];
        let loBand = hl2 - factor * atr[i];

        if (i > 0 && Number.isFinite(finalUpper[i - 1]) && Number.isFinite(finalLower[i - 1])) {
          const prevClose = Number(dataList[i - 1].close);
          loBand = loBand > finalLower[i - 1] || prevClose < finalLower[i - 1] ? loBand : finalLower[i - 1];
          upBand = upBand < finalUpper[i - 1] || prevClose > finalUpper[i - 1] ? upBand : finalUpper[i - 1];
          if (dir === -1) {
            dir = close > finalUpper[i - 1] ? 1 : -1;
          } else {
            dir = close < finalLower[i - 1] ? -1 : 1;
          }
        } else {
          dir = close >= hl2 ? 1 : -1;
        }
        finalUpper[i] = upBand;
        finalLower[i] = loBand;
        const val = dir === 1 ? loBand : upBand;
        out[i] = dir === 1 ? { up: val, supertrend: val, dir } : { down: val, supertrend: val, dir };
      }

      supertrendCache.set(String(indicator?.id || indicator?.name || 'SUPERTREND'), { data: dataList, result: out });
      return out;
    },
    draw: (params: any) => {
      const { ctx, chart, indicator, xAxis, yAxis, bounding } = params || {};
      const state = supertrendCache.get(String(indicator?.id || indicator?.name || 'SUPERTREND'));
      const data = chart?.getDataList?.() || state?.data;
      const result: SupertrendBar[] = indicator?.result || state?.result;
      if (!ctx || !xAxis || !yAxis || !data?.length || !result?.length) return false;

      const lines = indicator?.styles?.lines;
      const upColor = lines?.[0]?.color || '#00d084';
      const downColor = lines?.[1]?.color || '#ff4040';
      const width = Number(bounding?.width) || 0;

      ctx.save();
      ctx.setLineDash([]);

      // Draw translucent shaded ribbon between body midpoint and active supertrend line.
      const drawRun = (dirTarget: number, color: string) => {
        let seg: Array<{ x: number; yMid: number; ySt: number }> = [];
        const flush = () => {
          if (seg.length >= 2) {
            ctx.beginPath();
            ctx.moveTo(seg[0].x, seg[0].yMid);
            for (let k = 1; k < seg.length; k++) ctx.lineTo(seg[k].x, seg[k].yMid);
            for (let k = seg.length - 1; k >= 0; k--) ctx.lineTo(seg[k].x, seg[k].ySt);
            ctx.closePath();
            ctx.fillStyle = toAlpha(color, 0.14);
            ctx.fill();

            ctx.strokeStyle = color;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(seg[0].x, seg[0].ySt);
            for (let k = 1; k < seg.length; k++) ctx.lineTo(seg[k].x, seg[k].ySt);
            ctx.stroke();
          }
          seg = [];
        };

        for (let i = 0; i < result.length; i++) {
          const item = result[i];
          if (!item || item.dir !== dirTarget || !Number.isFinite(item.supertrend)) {
            flush();
            continue;
          }
          const bar = data[i];
          if (!bar) {
            flush();
            continue;
          }
          const x = xAxis.convertToPixel(i);
          const ySt = yAxis.convertToPixel(item.supertrend!);
          const yMid = yAxis.convertToPixel((Number(bar.open) + Number(bar.close)) / 2);
          if (![x, ySt, yMid].every(Number.isFinite)) {
            flush();
            continue;
          }
          seg.push({ x, yMid, ySt });
        }
        flush();
      };

      drawRun(1, upColor);
      drawRun(-1, downColor);

      // Draw flip dots where direction reverses.
      for (let i = 1; i < result.length; i++) {
        const prev = result[i - 1];
        const curr = result[i];
        if (!prev?.dir || !curr?.dir || prev.dir === curr.dir || !Number.isFinite(curr.supertrend)) continue;
        const x = xAxis.convertToPixel(i);
        const y = yAxis.convertToPixel(curr.supertrend!);
        if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > width) continue;
        ctx.fillStyle = curr.dir === 1 ? upColor : downColor;
        ctx.beginPath();
        ctx.arc(x, y, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
      return true;
    },
  } as any);

  // 4. Ichimoku Cloud (Tenkan, Kijun, Senkou A/B Kumo cloud, Chikou)
  interface IchimokuState {
    tenkan: number[];
    kijun: number[];
    spanAUnshifted: number[];
    spanBUnshifted: number[];
    closes: number[];
    displacement: number;
  }
  const ichimokuCache = new Map<string, IchimokuState>();
  registerIndicator({
    name: 'ICHIMOKU',
    shortName: 'Ichimoku',
    series: 'price',
    precision: 2,
    calcParams: [9, 26, 52, 26],
    styles: {
      lines: [
        { style: 'solid', smooth: false, size: 1.5, dashedValue: [2, 2], color: '#2962ff' },
        { style: 'solid', smooth: false, size: 1.5, dashedValue: [2, 2], color: '#ff5252' },
        { style: 'solid', smooth: false, size: 1, dashedValue: [2, 2], color: '#00d084' },
        { style: 'solid', smooth: false, size: 1, dashedValue: [2, 2], color: '#ff4040' },
        { style: 'solid', smooth: false, size: 1, dashedValue: [2, 2], color: '#43a047' },
      ],
    },
    figures: [
      { key: 'tenkan', title: 'Tenkan: ', type: 'line' },
      { key: 'kijun', title: 'Kijun: ', type: 'line' },
      { key: 'spanA', title: 'SpanA: ', type: 'line' },
      { key: 'spanB', title: 'SpanB: ', type: 'line' },
      { key: 'chikou', title: 'Chikou: ', type: 'line' },
    ],
    calc: (dataList: any[], indicator: any) => {
      const convLen = Math.max(1, Math.floor(Number(indicator.calcParams?.[0]) || 9));
      const baseLen = Math.max(1, Math.floor(Number(indicator.calcParams?.[1]) || 26));
      const spanBLen = Math.max(1, Math.floor(Number(indicator.calcParams?.[2]) || 52));
      const displacement = Math.max(1, Math.floor(Number(indicator.calcParams?.[3]) || 26));
      const shift = displacement - 1;

      const highs = dataList.map((bar) => Number(bar.high));
      const lows = dataList.map((bar) => Number(bar.low));
      const closes = dataList.map((bar) => Number(bar.close));

      const donchianMid = (len: number) => {
        const hh = calcHighest(highs, len);
        const ll = calcLowest(lows, len);
        return closes.map((_, i) => (Number.isFinite(hh[i]) && Number.isFinite(ll[i]) ? (hh[i] + ll[i]) / 2 : NaN));
      };

      const tenkan = donchianMid(convLen);
      const kijun = donchianMid(baseLen);
      const spanAUnshifted = closes.map((_, i) =>
        Number.isFinite(tenkan[i]) && Number.isFinite(kijun[i]) ? (tenkan[i] + kijun[i]) / 2 : NaN,
      );
      const spanBUnshifted = donchianMid(spanBLen);

      ichimokuCache.set(String(indicator?.id || indicator?.name || 'ICHIMOKU'), {
        tenkan,
        kijun,
        spanAUnshifted,
        spanBUnshifted,
        closes,
        displacement,
      });

      return dataList.map((_, i) => {
        const srcIdx = i - shift;
        const chikouIdx = i + shift;
        const spanA = srcIdx >= 0 ? spanAUnshifted[srcIdx] : NaN;
        const spanB = srcIdx >= 0 ? spanBUnshifted[srcIdx] : NaN;
        const chikou = chikouIdx < closes.length ? closes[chikouIdx] : NaN;
        return {
          tenkan: Number.isFinite(tenkan[i]) ? tenkan[i] : undefined,
          kijun: Number.isFinite(kijun[i]) ? kijun[i] : undefined,
          spanA: Number.isFinite(spanA) ? spanA : undefined,
          spanB: Number.isFinite(spanB) ? spanB : undefined,
          chikou: Number.isFinite(chikou) ? chikou : undefined,
        };
      });
    },
    draw: (params: any) => {
      const { ctx, indicator, xAxis, yAxis } = params || {};
      const state = ichimokuCache.get(String(indicator?.id || indicator?.name || 'ICHIMOKU'));
      if (!ctx || !xAxis || !yAxis || !state) return false;

      const { tenkan, kijun, spanAUnshifted, spanBUnshifted, closes, displacement } = state;
      const shift = displacement - 1;
      const len = closes.length;
      if (!len) return false;

      const lineStyles = indicator?.styles?.lines || [];
      const tenkanColor = lineStyles[0]?.color || '#2962ff';
      const kijunColor = lineStyles[1]?.color || '#ff5252';
      const spanAColor = lineStyles[2]?.color || '#00d084';
      const spanBColor = lineStyles[3]?.color || '#ff4040';
      const chikouColor = lineStyles[4]?.color || '#43a047';

      ctx.save();
      ctx.setLineDash([]);

      // Draw Kumo cloud polygons from source index 0..len-1 projected +shift bars into future.
      for (let i = 0; i < len - 1; i++) {
        const a0 = spanAUnshifted[i];
        const b0 = spanBUnshifted[i];
        const a1 = spanAUnshifted[i + 1];
        const b1 = spanBUnshifted[i + 1];
        if (![a0, b0, a1, b1].every(Number.isFinite)) continue;
        const x0 = xAxis.convertToPixel(i + shift);
        const x1 = xAxis.convertToPixel(i + 1 + shift);
        const ya0 = yAxis.convertToPixel(a0);
        const yb0 = yAxis.convertToPixel(b0);
        const ya1 = yAxis.convertToPixel(a1);
        const yb1 = yAxis.convertToPixel(b1);
        if (![x0, x1, ya0, yb0, ya1, yb1].every(Number.isFinite)) continue;

        const bullish0 = a0 >= b0;
        const bullish1 = a1 >= b1;
        if (bullish0 === bullish1) {
          ctx.fillStyle = toAlpha(bullish0 ? spanAColor : spanBColor, 0.16);
          ctx.beginPath();
          ctx.moveTo(x0, ya0);
          ctx.lineTo(x1, ya1);
          ctx.lineTo(x1, yb1);
          ctx.lineTo(x0, yb0);
          ctx.closePath();
          ctx.fill();
        } else {
          const d0 = a0 - b0;
          const d1 = a1 - b1;
          const t = Math.abs(d0) / (Math.abs(d0) + Math.abs(d1) || 1);
          const xm = x0 + (x1 - x0) * t;
          const ym = ya0 + (ya1 - ya0) * t;

          ctx.fillStyle = toAlpha(bullish0 ? spanAColor : spanBColor, 0.16);
          ctx.beginPath();
          ctx.moveTo(x0, ya0);
          ctx.lineTo(xm, ym);
          ctx.lineTo(x0, yb0);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = toAlpha(bullish1 ? spanAColor : spanBColor, 0.16);
          ctx.beginPath();
          ctx.moveTo(xm, ym);
          ctx.lineTo(x1, ya1);
          ctx.lineTo(x1, yb1);
          ctx.closePath();
          ctx.fill();
        }
      }

      const toPts = (vals: number[], indexOffset: number) =>
        vals.map((v, i) =>
          Number.isFinite(v)
            ? { x: xAxis.convertToPixel(i + indexOffset), y: yAxis.convertToPixel(v) }
            : null,
        );

      strokeSeries(ctx, toPts(spanAUnshifted, shift), toAlpha(spanAColor, 0.85), 1);
      strokeSeries(ctx, toPts(spanBUnshifted, shift), toAlpha(spanBColor, 0.85), 1);
      strokeSeries(ctx, toPts(tenkan, 0), tenkanColor, 1.5);
      strokeSeries(ctx, toPts(kijun, 0), kijunColor, 1.5);
      strokeSeries(
        ctx,
        closes.map((c, i) => (i - shift >= 0 ? { x: xAxis.convertToPixel(i - shift), y: yAxis.convertToPixel(c) } : null)),
        chikouColor,
        1.25,
      );

      ctx.restore();
      return true;
    },
  } as any);

  // 5. Donchian Channels (DONCHIAN)
  registerIndicator({
    name: 'DONCHIAN',
    shortName: 'DC',
    series: 'price',
    precision: 2,
    calcParams: [20],
    styles: {
      lines: [
        { style: 'solid', smooth: false, size: 1.5, dashedValue: [2, 2], color: '#2196f3' },
        { style: 'solid', smooth: false, size: 1, dashedValue: [2, 2], color: '#ff9800' },
        { style: 'solid', smooth: false, size: 1.5, dashedValue: [2, 2], color: '#2196f3' },
      ],
    },
    figures: [
      { key: 'upper', title: 'Upper: ', type: 'line' },
      { key: 'middle', title: 'Basis: ', type: 'line' },
      { key: 'lower', title: 'Lower: ', type: 'line' },
    ],
    calc: (dataList: any[], indicator: any) => {
      const period = Math.max(1, Math.floor(Number(indicator.calcParams?.[0]) || 20));
      const hh = calcHighest(dataList.map((b) => Number(b.high)), period);
      const ll = calcLowest(dataList.map((b) => Number(b.low)), period);
      return dataList.map((_, i) =>
        Number.isFinite(hh[i]) && Number.isFinite(ll[i])
          ? { upper: hh[i], middle: (hh[i] + ll[i]) / 2, lower: ll[i] }
          : {},
      );
    },
    draw: (params: any) => {
      const { ctx, indicator, xAxis, yAxis } = params || {};
      const result = indicator?.result;
      if (!ctx || !xAxis || !yAxis || !result?.length) return false;
      const color = indicator?.styles?.lines?.[0]?.color || '#2196f3';
      ctx.save();
      fillBandBetween(ctx, xAxis, yAxis, result, 'upper', 'lower', toAlpha(color, 0.08));
      ctx.restore();
      return false;
    },
  } as any);

  // 6. Keltner Channels (KELTNER)
  registerIndicator({
    name: 'KELTNER',
    shortName: 'KC',
    series: 'price',
    precision: 2,
    calcParams: [20, 2, 10],
    styles: {
      lines: [
        { style: 'solid', smooth: false, size: 1.25, dashedValue: [2, 2], color: '#2962ff' },
        { style: 'solid', smooth: false, size: 1.25, dashedValue: [2, 2], color: '#ff9800' },
        { style: 'solid', smooth: false, size: 1.25, dashedValue: [2, 2], color: '#2962ff' },
      ],
    },
    figures: [
      { key: 'upper', title: 'Upper: ', type: 'line' },
      { key: 'middle', title: 'Basis: ', type: 'line' },
      { key: 'lower', title: 'Lower: ', type: 'line' },
    ],
    calc: (dataList: any[], indicator: any) => {
      const len = Math.max(1, Math.floor(Number(indicator.calcParams?.[0]) || 20));
      const mult = Math.max(0.1, Number(indicator.calcParams?.[1]) || 2);
      const atrLen = Math.max(1, Math.floor(Number(indicator.calcParams?.[2]) || 10));
      const basis = calcEMA(dataList.map((b) => Number(b.close)), len);
      const atr = calcATR(dataList, atrLen);
      return dataList.map((_, i) =>
        Number.isFinite(basis[i]) && Number.isFinite(atr[i])
          ? { upper: basis[i] + mult * atr[i], middle: basis[i], lower: basis[i] - mult * atr[i] }
          : {},
      );
    },
    draw: (params: any) => {
      const { ctx, indicator, xAxis, yAxis } = params || {};
      const result = indicator?.result;
      if (!ctx || !xAxis || !yAxis || !result?.length) return false;
      const color = indicator?.styles?.lines?.[0]?.color || '#2962ff';
      ctx.save();
      fillBandBetween(ctx, xAxis, yAxis, result, 'upper', 'lower', toAlpha(color, 0.08));
      ctx.restore();
      return false;
    },
  } as any);

  // 7. Anchored VWAP (ANCHORED_VWAP)
  const anchoredState = new Map<string, { anchorIdx: number }>();
  registerIndicator({
    name: 'ANCHORED_VWAP',
    shortName: 'AVWAP',
    series: 'price',
    precision: 2,
    calcParams: [50],
    styles: {
      lines: [{ style: 'solid', smooth: false, size: 2, dashedValue: [2, 2], color: '#ff9800' }],
    },
    figures: [{ key: 'avwap', title: 'AVWAP: ', type: 'line' }],
    calc: (dataList: any[], indicator: any) => {
      const barsBack = Math.max(1, Math.floor(Number(indicator.calcParams?.[0]) || 50));
      const anchorIdx = Math.max(0, dataList.length - barsBack);
      anchoredState.set(String(indicator?.id || indicator?.name || 'ANCHORED_VWAP'), { anchorIdx });
      let cumPV = 0;
      let cumV = 0;
      return dataList.map((bar, i) => {
        if (i < anchorIdx) return {};
        const hlc3 = (Number(bar.high) + Number(bar.low) + Number(bar.close)) / 3;
        const v = Number(bar.volume) || 0;
        cumPV += hlc3 * v;
        cumV += v;
        return cumV > 0 ? { avwap: cumPV / cumV } : {};
      });
    },
    draw: (params: any) => {
      const { ctx, indicator, xAxis, yAxis, bounding } = params || {};
      const state = anchoredState.get(String(indicator?.id || indicator?.name || 'ANCHORED_VWAP'));
      const result = indicator?.result;
      if (!ctx || !state || !xAxis || !yAxis || !result?.length) return false;
      const anchorPt = result[state.anchorIdx];
      const val = Number(anchorPt?.avwap);
      if (!Number.isFinite(val)) return false;
      const x = xAxis.convertToPixel(state.anchorIdx);
      const y = yAxis.convertToPixel(val);
      const width = Number(bounding?.width) || 0;
      const height = Number(bounding?.height) || 0;
      if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > width || y < 0 || y > height) return false;

      const color = indicator?.styles?.lines?.[0]?.color || '#ff9800';
      ctx.save();
      ctx.setLineDash([]);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return false;
    },
  } as any);

  // 8. Zig Zag (ZIGZAG)
  interface ZigPivot {
    index: number;
    price: number;
    isHigh: boolean;
  }
  const zigzagCache = new Map<string, { pivots: ZigPivot[]; data: any[] }>();
  registerIndicator({
    name: 'ZIGZAG',
    shortName: 'ZigZag',
    series: 'price',
    precision: 2,
    calcParams: [1.5, 10],
    styles: {
      lines: [{ style: 'solid', smooth: false, size: 1.75, dashedValue: [2, 2], color: '#2962ff' }],
    },
    figures: [{ key: 'zigzag', title: 'ZigZag: ', type: 'line' }],
    calc: (dataList: any[], indicator: any) => {
      const deviationPct = Math.max(0.1, Number(indicator.calcParams?.[0]) || 1.5);
      const depth = Math.max(2, Math.floor(Number(indicator.calcParams?.[1]) || 10));
      const halfDepth = Math.max(1, Math.floor(depth / 2));
      const pivots: ZigPivot[] = [];

      for (let i = halfDepth; i < dataList.length - halfDepth; i++) {
        const hi = Number(dataList[i].high);
        const lo = Number(dataList[i].low);
        let isSwingHigh = true;
        let isSwingLow = true;
        for (let j = i - halfDepth; j <= i + halfDepth; j++) {
          if (j === i) continue;
          if (Number(dataList[j].high) > hi) isSwingHigh = false;
          if (Number(dataList[j].low) < lo) isSwingLow = false;
        }
        if (!isSwingHigh && !isSwingLow) continue;

        const cand: ZigPivot = isSwingHigh
          ? { index: i, price: hi, isHigh: true }
          : { index: i, price: lo, isHigh: false };
        const last = pivots[pivots.length - 1];
        if (!last) {
          pivots.push(cand);
          continue;
        }
        if (cand.isHigh === last.isHigh) {
          if ((cand.isHigh && cand.price > last.price) || (!cand.isHigh && cand.price < last.price)) {
            pivots[pivots.length - 1] = cand;
          }
          continue;
        }
        const pctMove = last.price > 0 ? (Math.abs(cand.price - last.price) / last.price) * 100 : 0;
        if (pctMove >= deviationPct) {
          pivots.push(cand);
        }
      }

      // Anchor final live leg cleanly to most extreme recent candle if valid deviation holds.
      if (pivots.length > 0 && dataList.length > 0) {
        const lastPivot = pivots[pivots.length - 1];
        let bestIdx = lastPivot.index;
        let bestPrice = lastPivot.price;
        for (let i = lastPivot.index + 1; i < dataList.length; i++) {
          const candPrice = lastPivot.isHigh ? Number(dataList[i].low) : Number(dataList[i].high);
          if (
            (lastPivot.isHigh && (bestIdx === lastPivot.index || candPrice < bestPrice)) ||
            (!lastPivot.isHigh && (bestIdx === lastPivot.index || candPrice > bestPrice))
          ) {
            bestIdx = i;
            bestPrice = candPrice;
          }
        }
        if (bestIdx > lastPivot.index) {
          pivots.push({ index: bestIdx, price: bestPrice, isHigh: !lastPivot.isHigh });
        }
      }

      const out = new Array(dataList.length).fill(null).map(() => ({} as { zigzag?: number }));
      for (let k = 0; k < pivots.length - 1; k++) {
        const a = pivots[k];
        const b = pivots[k + 1];
        const span = Math.max(1, b.index - a.index);
        for (let idx = a.index; idx <= b.index; idx++) {
          out[idx] = { zigzag: a.price + ((b.price - a.price) * (idx - a.index)) / span };
        }
      }

      zigzagCache.set(String(indicator?.id || indicator?.name || 'ZIGZAG'), { pivots, data: dataList });
      return out;
    },
    draw: (params: any) => {
      const { ctx, chart, indicator, xAxis, yAxis, bounding } = params || {};
      const state = zigzagCache.get(String(indicator?.id || indicator?.name || 'ZIGZAG'));
      if (!ctx || !xAxis || !yAxis || !state?.pivots.length) return false;
      const color = indicator?.styles?.lines?.[0]?.color || '#2962ff';
      const width = Number(bounding?.width) || 0;
      const height = Number(bounding?.height) || 0;
      const precision = resolveSymbolPricePrecision(chart, indicator);

      ctx.save();
      ctx.setLineDash([]);
      strokeSeries(
        ctx,
        state.pivots.map((p) => ({ x: xAxis.convertToPixel(p.index), y: yAxis.convertToPixel(p.price) })),
        color,
        1.75,
      );

      ctx.font = '11px Arial, sans-serif';
      ctx.textAlign = 'center';
      for (const p of state.pivots) {
        const x = xAxis.convertToPixel(p.index);
        const y = yAxis.convertToPixel(p.price);
        if (!Number.isFinite(x) || !Number.isFinite(y) || x < 4 || x > width - 4 || y < 12 || y > height - 12) continue;
        ctx.fillStyle = p.isHigh ? '#ff5252' : '#00d084';
        ctx.textBaseline = p.isHigh ? 'bottom' : 'top';
        ctx.fillText(p.price.toFixed(precision), x, y + (p.isHigh ? -4 : 4));
      }
      ctx.restore();
      return true;
    },
  } as any);
}
