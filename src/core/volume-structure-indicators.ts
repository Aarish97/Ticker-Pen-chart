import { registerIndicator } from 'tickerpen';
import {
  drawHorizontalLinesWithLabels,
  resolveCanvasBackdropColor,
  resolveSymbolPricePrecision,
  type HorizontalLabeledLine,
} from './indicator-line-label';
import { calcSMA } from './trend-channel-indicators';
import { getVolumeFootprintBarSummary } from './volume-footprint';

interface VolumeProfileBin {
  low: number;
  high: number;
  mid: number;
  upVol: number;
  downVol: number;
  totalVol: number;
}

interface VolumeProfileResult {
  bins: VolumeProfileBin[];
  poc: number;
  vah: number;
  val: number;
  pocIndex: number;
  vaLowIdx: number;
  vaHighIdx: number;
  maxBinVol: number;
}

/** Compute binned Volume Profile + Value Area + Point of Control over a slice of OHLCV bars. */
function computeVolumeProfile(bars: any[], rows: number, valueAreaPct: number): VolumeProfileResult | null {
  if (!bars.length) return null;
  let minLow = Infinity;
  let maxHigh = -Infinity;
  for (const bar of bars) {
    const lo = Number(bar?.low);
    const hi = Number(bar?.high);
    if (Number.isFinite(lo) && lo < minLow) minLow = lo;
    if (Number.isFinite(hi) && hi > maxHigh) maxHigh = hi;
  }
  if (!Number.isFinite(minLow) || !Number.isFinite(maxHigh) || maxHigh <= minLow) return null;

  const binCount = Math.max(8, Math.min(80, Math.floor(rows)));
  const step = (maxHigh - minLow) / binCount;
  const bins: VolumeProfileBin[] = Array.from({ length: binCount }, (_, idx) => {
    const low = minLow + idx * step;
    const high = idx === binCount - 1 ? maxHigh : low + step;
    return { low, high, mid: (low + high) / 2, upVol: 0, downVol: 0, totalVol: 0 };
  });

  let totalVolume = 0;
  for (const bar of bars) {
    const lo = Number(bar?.low);
    const hi = Number(bar?.high);
    const open = Number(bar?.open);
    const close = Number(bar?.close);
    const vol = Math.max(0, Number(bar?.volume) || 0);
    if (!Number.isFinite(lo) || !Number.isFinite(hi) || vol <= 0) continue;

    const firstIdx = Math.max(0, Math.min(binCount - 1, Math.floor((lo - minLow) / step)));
    const lastIdx = Math.max(firstIdx, Math.min(binCount - 1, Math.floor((hi - minLow) / step)));
    const span = lastIdx - firstIdx + 1;
    const share = vol / span;
    const isUp = Number.isFinite(open) && Number.isFinite(close) ? close >= open : true;

    for (let idx = firstIdx; idx <= lastIdx; idx++) {
      if (isUp) bins[idx].upVol += share;
      else bins[idx].downVol += share;
      bins[idx].totalVol += share;
    }
    totalVolume += vol;
  }

  if (totalVolume <= 0) return null;

  let pocIndex = 0;
  let maxBinVol = 0;
  for (let i = 0; i < bins.length; i++) {
    if (bins[i].totalVol > maxBinVol) {
      maxBinVol = bins[i].totalVol;
      pocIndex = i;
    }
  }

  const targetVaVol = (Math.max(10, Math.min(99, valueAreaPct)) / 100) * totalVolume;
  let accVol = bins[pocIndex].totalVol;
  let vaLowIdx = pocIndex;
  let vaHighIdx = pocIndex;

  while (accVol < targetVaVol && (vaLowIdx > 0 || vaHighIdx < binCount - 1)) {
    const downCandidate = vaLowIdx > 0 ? bins[vaLowIdx - 1].totalVol : -1;
    const upCandidate = vaHighIdx < binCount - 1 ? bins[vaHighIdx + 1].totalVol : -1;
    if (upCandidate >= downCandidate && vaHighIdx < binCount - 1) {
      vaHighIdx++;
      accVol += bins[vaHighIdx].totalVol;
    } else if (vaLowIdx > 0) {
      vaLowIdx--;
      accVol += bins[vaLowIdx].totalVol;
    } else {
      break;
    }
  }

  return {
    bins,
    poc: bins[pocIndex].mid,
    vah: bins[vaHighIdx].high,
    val: bins[vaLowIdx].low,
    pocIndex,
    vaLowIdx,
    vaHighIdx,
    maxBinVol,
  };
}

interface FvgZone {
  startIdx: number;
  endIdx: number;
  top: number;
  bottom: number;
  bullish: boolean;
  mitigated: boolean;
}

interface StructureBreak {
  fromIdx: number;
  toIdx: number;
  price: number;
  bullish: boolean;
  label: 'BOS' | 'CHoCH';
}

function detectFvgAndStructure(
  dataList: any[],
  maxZones: number,
  swingLen: number,
): { zones: FvgZone[]; breaks: StructureBreak[] } {
  const zones: FvgZone[] = [];
  const breaks: StructureBreak[] = [];

  for (let i = 2; i < dataList.length; i++) {
    const prev2Hi = Number(dataList[i - 2].high);
    const prev2Lo = Number(dataList[i - 2].low);
    const curHi = Number(dataList[i].high);
    const curLo = Number(dataList[i].low);

    if (Number.isFinite(curLo) && Number.isFinite(prev2Hi) && curLo > prev2Hi) {
      let endIdx = dataList.length - 1;
      let mitigated = false;
      for (let j = i + 1; j < dataList.length; j++) {
        if (Number(dataList[j].low) <= prev2Hi) {
          endIdx = j;
          mitigated = true;
          break;
        }
      }
      zones.push({ startIdx: i - 1, endIdx, top: curLo, bottom: prev2Hi, bullish: true, mitigated });
    } else if (Number.isFinite(curHi) && Number.isFinite(prev2Lo) && curHi < prev2Lo) {
      let endIdx = dataList.length - 1;
      let mitigated = false;
      for (let j = i + 1; j < dataList.length; j++) {
        if (Number(dataList[j].high) >= prev2Lo) {
          endIdx = j;
          mitigated = true;
          break;
        }
      }
      zones.push({ startIdx: i - 1, endIdx, top: prev2Lo, bottom: curHi, bullish: false, mitigated });
    }
  }

  // Detect confirmed swing High / Low structure breaks (BOS & CHoCH).
  const len = Math.max(2, Math.floor(swingLen));
  let lastSwingHigh: { index: number; price: number } | null = null;
  let lastSwingLow: { index: number; price: number } | null = null;
  let trend: 1 | -1 | 0 = 0;

  for (let i = len; i < dataList.length; i++) {
    const pivotIdx = i - len;
    if (pivotIdx >= len) {
      const pHi = Number(dataList[pivotIdx].high);
      const pLo = Number(dataList[pivotIdx].low);
      let isHigh = true;
      let isLow = true;
      for (let j = pivotIdx - len; j <= pivotIdx + len; j++) {
        if (j === pivotIdx) continue;
        if (Number(dataList[j].high) > pHi) isHigh = false;
        if (Number(dataList[j].low) < pLo) isLow = false;
      }
      if (isHigh) lastSwingHigh = { index: pivotIdx, price: pHi };
      if (isLow) lastSwingLow = { index: pivotIdx, price: pLo };
    }

    const close = Number(dataList[i].close);
    if (lastSwingHigh && close > lastSwingHigh.price) {
      breaks.push({
        fromIdx: lastSwingHigh.index,
        toIdx: i,
        price: lastSwingHigh.price,
        bullish: true,
        label: trend === -1 ? 'CHoCH' : 'BOS',
      });
      trend = 1;
      lastSwingHigh = null;
    } else if (lastSwingLow && close < lastSwingLow.price) {
      breaks.push({
        fromIdx: lastSwingLow.index,
        toIdx: i,
        price: lastSwingLow.price,
        bullish: false,
        label: trend === 1 ? 'CHoCH' : 'BOS',
      });
      trend = -1;
      lastSwingLow = null;
    }
  }

  const cap = Math.max(1, Math.min(40, Math.floor(maxZones)));
  const activeZones = zones.filter((z) => !z.mitigated);
  const recentZones = (activeZones.length >= cap ? activeZones : zones).slice(-cap);
  return { zones: recentZones, breaks: breaks.slice(-cap) };
}

/** Format large volume or signed delta numbers concisely (e.g., 1.24K, +380). */
export function formatCompactVolume(val: number, signed = false): string {
  if (!Number.isFinite(val)) return '-';
  const sign = signed ? (val > 0 ? '+' : val < 0 ? '-' : '') : '';
  const abs = Math.abs(val);
  if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${sign}${(abs / 1e3).toFixed(2)}K`;
  return `${sign}${abs.toFixed(abs >= 100 || abs === 0 ? 0 : 1)}`;
}

interface VolDeltaBar {
  volume: number;
  buyVolume: number;
  sellVolume: number;
  delta: number;
  ma?: number;
}

export function registerVolumeStructureIndicators(): void {
  // 1. Visible Range Volume Profile (VOLUME_PROFILE)
  const vpCache = new Map<string, { data: any[]; rows: number; valueAreaPct: number }>();
  registerIndicator({
    name: 'VOLUME_PROFILE',
    shortName: 'VPVR',
    series: 'price',
    precision: 2,
    calcParams: [24, 70],
    styles: {
      lines: [
        { style: 'solid', smooth: false, size: 1.5, dashedValue: [2, 2], color: '#ff5252' },
        { style: 'solid', smooth: false, size: 1, dashedValue: [2, 2], color: '#2962ff' },
        { style: 'solid', smooth: false, size: 1, dashedValue: [2, 2], color: '#2962ff' },
      ],
    },
    figures: [
      { key: 'poc', title: 'POC: ', type: 'line' },
      { key: 'vah', title: 'VAH: ', type: 'line' },
      { key: 'val', title: 'VAL: ', type: 'line' },
    ],
    calc: (dataList: any[], indicator: any) => {
      const rows = Math.max(8, Math.min(80, Math.floor(Number(indicator.calcParams?.[0]) || 24)));
      const valueAreaPct = Math.max(10, Math.min(99, Number(indicator.calcParams?.[1]) || 70));
      vpCache.set(String(indicator?.id || indicator?.name || 'VOLUME_PROFILE'), {
        data: dataList,
        rows,
        valueAreaPct,
      });

      const sample = computeVolumeProfile(dataList.slice(-Math.min(120, dataList.length)), rows, valueAreaPct);
      if (!sample || !dataList.length) return dataList.map(() => ({}));
      return dataList.map((_, i) =>
        i === dataList.length - 1 ? { poc: sample.poc, vah: sample.vah, val: sample.val } : {},
      );
    },
    draw: (params: any) => {
      const { ctx, chart, indicator, xAxis, yAxis, bounding } = params || {};
      const state = vpCache.get(String(indicator?.id || indicator?.name || 'VOLUME_PROFILE'));
      const data = chart?.getDataList?.() || state?.data;
      if (!ctx || !xAxis || !yAxis || !bounding || !data?.length || !state) return false;

      const width = Number(bounding.width) || 0;
      const height = Number(bounding.height) || 0;
      if (width <= 0 || height <= 0) return false;

      const range = chart?.getVisibleRange?.();
      const from = Number.isFinite(range?.from) ? Math.max(0, Math.floor(range.from)) : Math.max(0, data.length - 120);
      const to = Number.isFinite(range?.to) ? Math.min(data.length - 1, Math.ceil(range.to)) : data.length - 1;
      const visibleBars = data.slice(from, Math.max(from + 1, to + 1));
      const profile = computeVolumeProfile(visibleBars, state.rows, state.valueAreaPct);
      if (!profile || profile.maxBinVol <= 0) return false;

      const lineStyles = indicator?.styles?.lines || [];
      const pocColor = lineStyles[0]?.color || '#ff5252';
      const vaColor = lineStyles[1]?.color || '#2962ff';
      const maxBarWidth = Math.min(180, width * 0.24);
      const rightEdge = width - 4;
      const precision = resolveSymbolPricePrecision(chart, indicator);

      ctx.save();
      ctx.setLineDash([]);

      for (let i = 0; i < profile.bins.length; i++) {
        const bin = profile.bins[i];
        const yTop = yAxis.convertToPixel(bin.high);
        const yBot = yAxis.convertToPixel(bin.low);
        if (!Number.isFinite(yTop) || !Number.isFinite(yBot)) continue;
        const barTop = Math.min(yTop, yBot) + 0.5;
        const barHeight = Math.max(1, Math.abs(yBot - yTop) - 1);
        if (barTop + barHeight < 0 || barTop > height) continue;

        const totalPx = (bin.totalVol / profile.maxBinVol) * maxBarWidth;
        const upPx = bin.totalVol > 0 ? totalPx * (bin.upVol / bin.totalVol) : 0;
        const downPx = Math.max(0, totalPx - upPx);
        const inValueArea = i >= profile.vaLowIdx && i <= profile.vaHighIdx;
        const alpha = inValueArea ? 0.52 : 0.24;

        if (downPx > 0.5) {
          ctx.fillStyle = `rgba(239, 83, 80, ${alpha})`;
          ctx.fillRect(rightEdge - downPx, barTop, downPx, barHeight);
        }
        if (upPx > 0.5) {
          ctx.fillStyle = `rgba(38, 166, 154, ${alpha})`;
          ctx.fillRect(rightEdge - totalPx, barTop, upPx, barHeight);
        }
      }

      const lines: HorizontalLabeledLine[] = [];
      const vpLabelAnchor = Math.max(200, rightEdge - maxBarWidth - 10);
      const addLevel = (price: number, title: string, color: string, lw: number) => {
        const y = yAxis.convertToPixel(price);
        if (!Number.isFinite(y) || y < 0 || y > height) return;
        lines.push({
          y,
          x1: 0,
          x2: width,
          strokeStyle: color,
          lineWidth: lw,
          labelText: y >= 8 && y <= height - 8 ? `${title} ${price.toFixed(precision)}` : undefined,
          labelColor: color,
          anchorX: vpLabelAnchor,
          align: 'right',
          minX: 8,
          maxX: rightEdge - 4,
        });
      };

      addLevel(profile.poc, 'POC', pocColor, 1.5);
      addLevel(profile.vah, 'VAH', vaColor, 1);
      addLevel(profile.val, 'VAL', vaColor, 1);
      if (lines.length) drawHorizontalLinesWithLabels(ctx, width, lines, { font: '12px Arial, sans-serif' });

      ctx.restore();
      return true;
    },
  } as any);

  // 2. Fair Value Gaps & Structure (FVG_SMC)
  const fvgCache = new Map<string, { zones: FvgZone[]; breaks: StructureBreak[]; data: any[] }>();
  registerIndicator({
    name: 'FVG_SMC',
    shortName: 'FVG/BOS',
    series: 'price',
    calcParams: [12, 5],
    figures: [],
    calc: (dataList: any[], indicator: any) => {
      const maxZones = Math.max(1, Math.min(40, Math.floor(Number(indicator.calcParams?.[0]) || 12)));
      const swingLen = Math.max(2, Math.min(20, Math.floor(Number(indicator.calcParams?.[1]) || 5)));
      const computed = detectFvgAndStructure(dataList, maxZones, swingLen);
      fvgCache.set(String(indicator?.id || indicator?.name || 'FVG_SMC'), {
        ...computed,
        data: dataList,
      });
      return dataList.map(() => ({}));
    },
    draw: (params: any) => {
      const { ctx, indicator, xAxis, yAxis, bounding } = params || {};
      const state = fvgCache.get(String(indicator?.id || indicator?.name || 'FVG_SMC'));
      if (!ctx || !xAxis || !yAxis || !bounding || !state) return false;

      const width = Number(bounding.width) || 0;
      const height = Number(bounding.height) || 0;
      if (width <= 0 || height <= 0) return false;

      ctx.save();
      ctx.setLineDash([]);

      for (const zone of state.zones) {
        const x1 = Math.max(0, xAxis.convertToPixel(zone.startIdx));
        const x2 = Math.min(width, zone.mitigated ? xAxis.convertToPixel(zone.endIdx) : width);
        const yTop = yAxis.convertToPixel(zone.top);
        const yBot = yAxis.convertToPixel(zone.bottom);
        if (![x1, x2, yTop, yBot].every(Number.isFinite) || x2 <= x1 + 2) continue;
        const upper = Math.min(yTop, yBot);
        const h = Math.max(1, Math.abs(yBot - yTop));
        if (upper + h < 0 || upper > height) continue;

        const baseRgb = zone.bullish ? '0, 208, 132' : '255, 82, 82';
        ctx.fillStyle = `rgba(${baseRgb}, ${zone.mitigated ? 0.08 : 0.16})`;
        ctx.fillRect(x1, upper, x2 - x1, h);
        ctx.strokeStyle = `rgba(${baseRgb}, ${zone.mitigated ? 0.35 : 0.7})`;
        ctx.lineWidth = 1;
        ctx.strokeRect(x1, upper, x2 - x1, h);
      }

      ctx.font = 'bold 10px Arial, sans-serif';
      ctx.textAlign = 'center';
      for (const br of state.breaks) {
        const x1 = xAxis.convertToPixel(br.fromIdx);
        const x2 = xAxis.convertToPixel(br.toIdx);
        const y = yAxis.convertToPixel(br.price);
        if (![x1, x2, y].every(Number.isFinite) || x2 < 0 || x1 > width || y < 8 || y > height - 8) continue;

        const cx1 = Math.max(0, x1);
        const cx2 = Math.min(width, x2);
        if (cx2 - cx1 < 12) continue;

        const color = br.bullish ? '#00d084' : '#ff5252';
        const midX = (cx1 + cx2) / 2;
        const tw = ctx.measureText(br.label).width + 6;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        if (midX - tw / 2 > cx1 + 2) {
          ctx.moveTo(cx1, y);
          ctx.lineTo(midX - tw / 2, y);
        }
        if (cx2 > midX + tw / 2 + 2) {
          ctx.moveTo(midX + tw / 2, y);
          ctx.lineTo(cx2, y);
        }
        ctx.stroke();

        ctx.fillStyle = color;
        ctx.textBaseline = 'middle';
        ctx.fillText(br.label, midX, y);
      }

      ctx.restore();
      return true;
    },
  } as any);

  // 3. Cumulative Volume Delta (CVD)
  registerIndicator({
    name: 'CVD',
    shortName: 'CVD',
    series: 'normal',
    precision: 2,
    calcParams: [14],
    styles: {
      lines: [
        { style: 'solid', smooth: false, size: 1.5, dashedValue: [2, 2], color: '#26a69a' },
        { style: 'solid', smooth: false, size: 1.25, dashedValue: [2, 2], color: '#ff9800' },
      ],
    },
    figures: [
      { key: 'cvd', title: 'CVD: ', type: 'line' },
      { key: 'signal', title: 'MA: ', type: 'line' },
    ],
    calc: (dataList: any[], indicator: any) => {
      const maLen = Math.max(1, Math.floor(Number(indicator.calcParams?.[0]) || 14));
      const chart = typeof window !== 'undefined' ? (window as any).__active_chart_instance__ : null;
      const symbol = chart?.getSymbol?.() ?? null;
      const period = chart?.getPeriod?.() ?? null;

      let cumulative = 0;
      const cvdSeries: number[] = new Array(dataList.length).fill(0);
      for (let i = 0; i < dataList.length; i++) {
        const summary = getVolumeFootprintBarSummary(symbol, period, dataList[i], dataList);
        cumulative += Number.isFinite(summary.delta) ? summary.delta : 0;
        cvdSeries[i] = cumulative;
      }
      const ma = calcSMA(cvdSeries, maLen);
      return dataList.map((_, i) => ({
        cvd: cvdSeries[i],
        signal: Number.isFinite(ma[i]) ? ma[i] : undefined,
      }));
    },
    draw: (params: any) => {
      const { ctx, yAxis, bounding } = params || {};
      if (!ctx || !yAxis || !bounding) return false;
      const yZero = yAxis.convertToPixel(0);
      const width = Number(bounding.width) || 0;
      const height = Number(bounding.height) || 0;
      if (!Number.isFinite(yZero) || yZero < 0 || yZero > height) return false;
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(134, 137, 147, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, yZero);
      ctx.lineTo(width, yZero);
      ctx.stroke();
      ctx.restore();
      return false;
    },
  } as any);

  // 4. Chaikin Money Flow (CMF)
  registerIndicator({
    name: 'CMF',
    shortName: 'CMF',
    series: 'normal',
    precision: 3,
    calcParams: [20],
    styles: {
      lines: [{ style: 'solid', smooth: false, size: 1.5, dashedValue: [2, 2], color: '#4caf50' }],
    },
    figures: [{ key: 'cmf', title: 'CMF: ', type: 'line' }],
    calc: (dataList: any[], indicator: any) => {
      const period = Math.max(1, Math.floor(Number(indicator.calcParams?.[0]) || 20));
      const mfv = dataList.map((bar) => {
        const h = Number(bar.high);
        const l = Number(bar.low);
        const c = Number(bar.close);
        const v = Math.max(0, Number(bar.volume) || 0);
        if (![h, l, c].every(Number.isFinite) || h <= l || v <= 0) return 0;
        return (((c - l) - (h - c)) / (h - l)) * v;
      });
      const vols = dataList.map((bar) => Math.max(0, Number(bar.volume) || 0));

      let sumMfv = 0;
      let sumVol = 0;
      return dataList.map((_, i) => {
        sumMfv += mfv[i];
        sumVol += vols[i];
        if (i >= period) {
          sumMfv -= mfv[i - period];
          sumVol -= vols[i - period];
        }
        if (i < period - 1 || sumVol <= 0) return {};
        return { cmf: Math.max(-1, Math.min(1, sumMfv / sumVol)) };
      });
    },
    draw: (params: any) => {
      const { ctx, yAxis, bounding } = params || {};
      if (!ctx || !yAxis || !bounding) return false;
      const yZero = yAxis.convertToPixel(0);
      const width = Number(bounding.width) || 0;
      const height = Number(bounding.height) || 0;
      if (!Number.isFinite(yZero) || yZero < 0 || yZero > height) return false;
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(134, 137, 147, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, yZero);
      ctx.lineTo(width, yZero);
      ctx.stroke();
      ctx.restore();
      return false;
    },
  } as any);

  // 5. Combined Volume + Delta Overlay (VOL_DELTA_OVERLAY)
  registerIndicator({
    name: 'VOL_DELTA_OVERLAY',
    shortName: 'VOL Δ',
    precision: 0,
    zLevel: -1,
    calcParams: [0.75, 20, 28],
    // Keep figures empty so volume values do not alter the main price scale.
    figures: [],
    styles: {
      bars: [
        { style: 'fill', color: 'rgba(38, 166, 154, 1)' },
        { style: 'fill', color: 'rgba(239, 83, 80, 1)' },
      ],
      lines: [{ style: 'solid', smooth: false, size: 1.5, dashedValue: [2, 2], color: '#ff9800' }],
    },
    calc: (dataList: any[], indicator: any) => {
      const maPeriod = Math.max(1, Math.floor(Number(indicator.calcParams?.[1]) || 20));
      const chart = typeof window !== 'undefined' ? (window as any).__active_chart_instance__ : null;
      const symbol = chart?.getSymbol?.() ?? null;
      const period = chart?.getPeriod?.() ?? null;

      const summaries = dataList.map((bar) => getVolumeFootprintBarSummary(symbol, period, bar, dataList));
      const volumes = summaries.map((s) => s.totalVolume);
      const ma = calcSMA(volumes, maPeriod);

      return summaries.map((s, i): VolDeltaBar => ({
        volume: Number.isFinite(s.totalVolume) ? s.totalVolume : 0,
        buyVolume: Number.isFinite(s.buyVolume) ? s.buyVolume : 0,
        sellVolume: Number.isFinite(s.sellVolume) ? s.sellVolume : 0,
        delta: Number.isFinite(s.delta) ? s.delta : 0,
        ma: Number.isFinite(ma[i]) ? ma[i] : undefined,
      }));
    },
    createTooltipDataSource: (params: any) => {
      const { chart, crosshair, indicator, defaultStyles } = params;
      const dataList = chart?.getDataList?.() || params.dataList || params.kLineDataList || [];
      const result: VolDeltaBar[] = indicator?.result || [];
      let idx = dataList.length - 1;
      if (crosshair && typeof crosshair.dataIndex === 'number' && crosshair.dataIndex >= 0 && crosshair.dataIndex < dataList.length) {
        idx = crosshair.dataIndex;
      }
      const k = dataList[idx];
      const pt = result[idx];
      const upColor = indicator?.styles?.bars?.[0]?.color || '#26a69a';
      const downColor = indicator?.styles?.bars?.[1]?.color || '#ef5350';
      const maColor = indicator?.styles?.lines?.[0]?.color || '#ff9800';
      const labelColor = defaultStyles?.tooltip?.text?.color || '#868993';
      const showValues = typeof window === 'undefined' || (window as any).__status_indicator_values__ !== false;

      if (!showValues || !pt) {
        return { name: 'VOL Δ', calcParamsText: '', features: [], legends: [] };
      }
      const volColor = k && Number(k.close) < Number(k.open) ? downColor : upColor;
      const deltaColor = pt.delta >= 0 ? upColor : downColor;
      return {
        name: 'VOL Δ',
        calcParamsText: '',
        features: [],
        legends: [
          { title: { text: 'Vol: ', color: labelColor }, value: { text: formatCompactVolume(pt.volume), color: volColor } },
          { title: { text: 'Buy: ', color: labelColor }, value: { text: formatCompactVolume(pt.buyVolume), color: upColor } },
          { title: { text: 'Sell: ', color: labelColor }, value: { text: formatCompactVolume(pt.sellVolume), color: downColor } },
          { title: { text: 'Δ: ', color: labelColor }, value: { text: formatCompactVolume(pt.delta, true), color: deltaColor } },
          ...(Number.isFinite(pt.ma)
            ? [{ title: { text: 'MA: ', color: labelColor }, value: { text: formatCompactVolume(pt.ma!), color: maColor } }]
            : []),
        ],
      };
    },
    draw: (params: any) => {
      const { ctx, chart, indicator, bounding, xAxis } = params || {};
      if (indicator?.visible === false || !ctx || !bounding || !xAxis) return false;
      const dataList = chart?.getDataList?.() || params.dataList || params.kLineDataList || [];
      const result: VolDeltaBar[] = indicator?.result || [];
      if (!dataList.length || !result.length) return false;

      const visibleRange = chart?.getVisibleRange?.() || params.visibleRange || { from: 0, to: dataList.length };
      const barSpace = chart?.getBarSpace?.() || params.barSpace || { bar: 6 };
      const from = Math.max(0, Math.floor(Number(visibleRange.from ?? 0)));
      const to = Math.min(dataList.length, Math.ceil(Number(visibleRange.to ?? dataList.length)));
      const width = Number(bounding.width) || 0;
      const height = Number(bounding.height) || 0;
      if (width <= 0 || height <= 0 || to <= from) return false;

      let maxVol = 0;
      let maxAbsDelta = 0;
      for (let i = from; i < to; i++) {
        const pt = result[i];
        if (!pt) continue;
        if (pt.volume > maxVol) maxVol = pt.volume;
        if (pt.ma !== undefined && pt.ma > maxVol) maxVol = pt.ma;
        const absD = Math.abs(pt.delta);
        if (absD > maxAbsDelta) maxAbsDelta = absD;
      }
      if (maxVol <= 0) return false;

      const rawHeightPct = Number(indicator?.calcParams?.[2]);
      const heightPct = Number.isFinite(rawHeightPct) ? Math.min(50, Math.max(10, rawHeightPct)) : 28;
      const maxBarHeight = height * (heightPct / 100);
      const barW = Number(barSpace?.bar) || 6;
      const halfBarWidth = Math.max(0.5, (barW * 0.9) / 2);
      const coreHalfWidth = barW >= 6 ? Math.max(1.2, Math.min(halfBarWidth, barW * 0.26)) : halfBarWidth;
      const upColor = indicator?.styles?.bars?.[0]?.color || 'rgba(38, 166, 154, 1)';
      const downColor = indicator?.styles?.bars?.[1]?.color || 'rgba(239, 83, 80, 1)';
      const maColor = indicator?.styles?.lines?.[0]?.color || '#ff9800';
      const rawOpacity = Number(indicator?.calcParams?.[0]);
      const opacity = Number.isFinite(rawOpacity) ? Math.min(1, Math.max(0, rawOpacity)) : 0.75;
      const haloColor = resolveCanvasBackdropColor(0.92);

      ctx.save();
      ctx.setLineDash([]);
      const isDestOver = ctx.globalCompositeOperation === 'destination-over';

      const drawVolumeEnvelopeLayer = () => {
        for (let i = from; i < to; i++) {
          const pt = result[i];
          const k = dataList[i];
          if (!pt || !k || pt.volume <= 0) continue;
          const x = xAxis.convertToPixel(i);
          if (!Number.isFinite(x) || x < -halfBarWidth || x > width + halfBarWidth) continue;
          const totalH = (pt.volume / maxVol) * maxBarHeight;
          if (totalH <= 0) continue;
          const isUpCandle = Number(k.close ?? 0) >= Number(k.open ?? 0);
          ctx.globalAlpha = opacity * 0.28;
          ctx.fillStyle = isUpCandle ? upColor : downColor;
          ctx.fillRect(x - halfBarWidth, Math.max(0, height - totalH), halfBarWidth * 2, totalH);
        }
      };

      const drawDeltaCoreLayer = () => {
        for (let i = from; i < to; i++) {
          const pt = result[i];
          if (!pt || pt.volume <= 0) continue;
          const x = xAxis.convertToPixel(i);
          if (!Number.isFinite(x) || x < -halfBarWidth || x > width + halfBarWidth) continue;
          const deltaH = (Math.min(pt.volume, Math.abs(pt.delta)) / maxVol) * maxBarHeight;
          if (deltaH <= 0.5) continue;
          const dy = Math.max(0, height - deltaH);
          const isPosDelta = pt.delta >= 0;
          ctx.globalAlpha = Math.min(1, opacity * 1.25);
          ctx.fillStyle = isPosDelta ? upColor : downColor;
          ctx.fillRect(x - coreHalfWidth, dy, coreHalfWidth * 2, deltaH);
          ctx.globalAlpha = 0.96;
          ctx.fillRect(x - halfBarWidth, dy, halfBarWidth * 2, Math.min(2, deltaH));
        }
      };

      const drawVolumeMaLayer = () => {
        ctx.globalAlpha = 0.95;
        ctx.strokeStyle = maColor;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        let active = false;
        for (let i = from; i < to; i++) {
          const pt = result[i];
          if (!pt || !Number.isFinite(pt.ma)) {
            active = false;
            continue;
          }
          const x = xAxis.convertToPixel(i);
          const y = Math.max(0, height - (pt.ma! / maxVol) * maxBarHeight);
          if (!Number.isFinite(x) || !Number.isFinite(y)) {
            active = false;
            continue;
          }
          if (active) ctx.lineTo(x, y);
          else {
            ctx.moveTo(x, y);
            active = true;
          }
        }
        ctx.stroke();
      };

      const drawLabelsLayer = () => {
        const labelFont = barW >= 24 ? '600 10.5px Arial, sans-serif' : '600 10px Arial, sans-serif';
        ctx.font = labelFont;
        const placedRanges: Array<[number, number]> = [];
        const canPlaceLabel = (left: number, right: number) =>
          left >= 4 && right <= width - 4 && !placedRanges.some(([l, r]) => !(right + 6 <= l || left - 6 >= r));

        // Respect composite mode so bright fillText always renders in front of halo strokeText.
        const drawDeltaText = (text: string, x: number, y: number, color: string, align: CanvasTextAlign = 'center') => {
          ctx.textAlign = align;
          ctx.textBaseline = 'bottom';
          ctx.lineJoin = 'round';
          ctx.lineWidth = 3;
          ctx.globalAlpha = 1;
          if (isDestOver) {
            ctx.fillStyle = color;
            ctx.fillText(text, x, y);
            ctx.strokeStyle = haloColor;
            ctx.strokeText(text, x, y);
          } else {
            ctx.strokeStyle = haloColor;
            ctx.strokeText(text, x, y);
            ctx.fillStyle = color;
            ctx.fillText(text, x, y);
          }
        };

        const lastIdx = Math.min(to - 1, result.length - 1);
        if (lastIdx >= from && result[lastIdx]) {
          const lastPt = result[lastIdx];
          const lastX = xAxis.convertToPixel(lastIdx);
          if (Number.isFinite(lastX) && lastPt.volume > 0) {
            const liveText = `\u0394 ${formatCompactVolume(lastPt.delta, true)} \u00b7 Vol ${formatCompactVolume(lastPt.volume)}`;
            const tw = ctx.measureText(liveText).width;
            const totalH = (lastPt.volume / maxVol) * maxBarHeight;
            const preferRight = lastX + halfBarWidth + 8 + tw <= width - 6;
            const labelX = preferRight ? lastX + halfBarWidth + 8 : Math.min(width - 6, lastX);
            const align: CanvasTextAlign = preferRight ? 'left' : 'right';
            const rangeLeft = preferRight ? labelX : labelX - tw;
            const rangeRight = preferRight ? labelX + tw : labelX;
            const labelY = preferRight
              ? Math.max(18, height - Math.min(maxBarHeight * 0.55, Math.max(18, totalH * 0.5)))
              : Math.max(14, height - totalH - 4);
            if (rangeLeft >= 4 && rangeRight <= width - 4) {
              drawDeltaText(liveText, labelX, labelY, lastPt.delta >= 0 ? upColor : downColor, align);
              placedRanges.push([rangeLeft, rangeRight]);
            }
          }
        }

        if (barW >= 26) {
          for (let i = from; i <= lastIdx; i++) {
            const pt = result[i];
            if (!pt || pt.delta === 0) continue;
            const x = xAxis.convertToPixel(i);
            if (!Number.isFinite(x)) continue;
            const text = formatCompactVolume(pt.delta, true);
            const tw = ctx.measureText(text).width;
            if (!canPlaceLabel(x - tw / 2, x + tw / 2)) continue;
            const totalH = (pt.volume / maxVol) * maxBarHeight;
            drawDeltaText(text, x, Math.max(12, height - totalH - 3), pt.delta >= 0 ? upColor : downColor);
            placedRanges.push([x - tw / 2, x + tw / 2]);
          }
        } else if (barW >= 4 && maxAbsDelta > 0) {
          const peaks: Array<{ idx: number; absDelta: number; delta: number; volume: number }> = [];
          const minThreshold = maxAbsDelta * 0.28;
          for (let i = from; i <= lastIdx; i++) {
            const pt = result[i];
            if (!pt || Math.abs(pt.delta) < minThreshold) continue;
            const prevAbs = i > from ? Math.abs(result[i - 1]?.delta || 0) : 0;
            const nextAbs = i < lastIdx ? Math.abs(result[i + 1]?.delta || 0) : 0;
            const absDelta = Math.abs(pt.delta);
            if (absDelta >= prevAbs && absDelta >= nextAbs) {
              peaks.push({ idx: i, absDelta, delta: pt.delta, volume: pt.volume });
            }
          }
          peaks.sort((a, b) => b.absDelta - a.absDelta);

          for (const pk of peaks) {
            const x = xAxis.convertToPixel(pk.idx);
            if (!Number.isFinite(x)) continue;
            const text = formatCompactVolume(pk.delta, true);
            const tw = ctx.measureText(text).width;
            if (!canPlaceLabel(x - tw / 2, x + tw / 2)) continue;
            const totalH = (pk.volume / maxVol) * maxBarHeight;
            const labelY = Math.max(14, height - totalH - 5);
            const color = pk.delta >= 0 ? upColor : downColor;
            if (isDestOver) {
              drawDeltaText(text, x, labelY - 2, color);
              ctx.globalAlpha = 0.75;
              ctx.strokeStyle = color;
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(x, height - totalH);
              ctx.lineTo(x, labelY - 2);
              ctx.stroke();
            } else {
              ctx.globalAlpha = 0.75;
              ctx.strokeStyle = color;
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(x, height - totalH);
              ctx.lineTo(x, labelY - 2);
              ctx.stroke();
              drawDeltaText(text, x, labelY - 2, color);
            }
            placedRanges.push([x - tw / 2, x + tw / 2]);
          }
        }
      };

      if (isDestOver) {
        drawLabelsLayer();
        drawVolumeMaLayer();
        drawDeltaCoreLayer();
        drawVolumeEnvelopeLayer();
      } else {
        drawVolumeEnvelopeLayer();
        drawDeltaCoreLayer();
        drawVolumeMaLayer();
        drawLabelsLayer();
      }

      ctx.restore();
      return false;
    },
  } as any);
}
