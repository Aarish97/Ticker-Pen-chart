import { registerIndicator } from 'tickerpen';
import {
  calcEMA,
  calcHighest,
  calcLowest,
  calcSMA,
  calcTrueRange,
} from './trend-channel-indicators';

function calcRollingStdDev(values: number[], period: number, sma: number[]): number[] {
  const n = Math.max(1, Math.floor(period));
  const out = new Array<number>(values.length).fill(NaN);
  for (let i = n - 1; i < values.length; i++) {
    const mean = sma[i];
    if (!Number.isFinite(mean)) continue;
    let variance = 0;
    for (let j = 0; j < n; j++) {
      const d = values[i - j] - mean;
      variance += d * d;
    }
    out[i] = Math.sqrt(variance / n);
  }
  return out;
}

function calcRollingLinReg(values: number[], period: number): number[] {
  const n = Math.max(2, Math.floor(period));
  const out = new Array<number>(values.length).fill(NaN);
  const sumX = (n * (n - 1)) / 2;
  const sumXX = ((n - 1) * n * (2 * n - 1)) / 6;
  const denom = n * sumXX - sumX * sumX;
  if (denom === 0) return out;

  for (let i = n - 1; i < values.length; i++) {
    let sumY = 0;
    let sumXY = 0;
    let valid = true;
    for (let j = 0; j < n; j++) {
      const y = values[i - (n - 1) + j];
      if (!Number.isFinite(y)) {
        valid = false;
        break;
      }
      sumY += y;
      sumXY += j * y;
    }
    if (!valid) continue;
    const slope = (n * sumXY - sumX * sumY) / denom;
    const intercept = (sumY - slope * sumX) / n;
    out[i] = intercept + slope * (n - 1);
  }
  return out;
}

function drawGuideLevels(
  ctx: CanvasRenderingContext2D,
  yAxis: any,
  width: number,
  height: number,
  levels: number[],
): void {
  ctx.save();
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = 'rgba(134, 137, 147, 0.35)';
  ctx.lineWidth = 1;
  for (const level of levels) {
    const y = yAxis.convertToPixel(level);
    if (!Number.isFinite(y) || y < 0 || y > height) continue;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
  ctx.restore();
}

export function registerOscillatorIndicators(): void {
  // 1. Squeeze Momentum (SQZMOM)
  interface SqueezePt {
    mom?: number;
    sqzOn?: number;
  }
  registerIndicator({
    name: 'SQZMOM',
    shortName: 'SQZMOM',
    series: 'normal',
    precision: 2,
    calcParams: [20, 2, 20, 1.5],
    styles: {
      bars: [{ style: 'fill', upColor: '#00e676', downColor: '#ff5252', noChangeColor: '#787b86' }],
    },
    figures: [{ key: 'mom', title: 'Mom: ', type: 'bar' }],
    calc: (dataList: any[], indicator: any) => {
      const bbLen = Math.max(2, Math.floor(Number(indicator.calcParams?.[0]) || 20));
      const bbMult = Math.max(0.1, Number(indicator.calcParams?.[1]) || 2);
      const kcLen = Math.max(2, Math.floor(Number(indicator.calcParams?.[2]) || 20));
      const kcMult = Math.max(0.1, Number(indicator.calcParams?.[3]) || 1.5);

      const closes = dataList.map((b) => Number(b.close));
      const highs = dataList.map((b) => Number(b.high));
      const lows = dataList.map((b) => Number(b.low));
      const tr = calcTrueRange(dataList);

      const basis = calcSMA(closes, bbLen);
      const dev = calcRollingStdDev(closes, bbLen, basis);
      const kcMa = calcSMA(closes, kcLen);
      const kcRange = calcSMA(tr, kcLen);

      const hh = calcHighest(highs, kcLen);
      const ll = calcLowest(lows, kcLen);
      const deltaSrc = closes.map((c, i) => {
        if (!Number.isFinite(hh[i]) || !Number.isFinite(ll[i]) || !Number.isFinite(kcMa[i])) return NaN;
        const donchianAvg = (hh[i] + ll[i]) / 2;
        return c - (donchianAvg + kcMa[i]) / 2;
      });
      const mom = calcRollingLinReg(deltaSrc, kcLen);

      return dataList.map((_, i): SqueezePt => {
        if (!Number.isFinite(mom[i])) return {};
        let sqzOn: number | undefined;
        if (
          Number.isFinite(basis[i]) &&
          Number.isFinite(dev[i]) &&
          Number.isFinite(kcMa[i]) &&
          Number.isFinite(kcRange[i])
        ) {
          const upperBB = basis[i] + bbMult * dev[i];
          const lowerBB = basis[i] - bbMult * dev[i];
          const upperKC = kcMa[i] + kcMult * kcRange[i];
          const lowerKC = kcMa[i] - kcMult * kcRange[i];
          sqzOn = lowerBB > lowerKC && upperBB < upperKC ? 1 : 0;
        }
        return { mom: mom[i], sqzOn };
      });
    },
    draw: (params: any) => {
      const { ctx, chart, indicator, xAxis, yAxis, bounding } = params || {};
      const result: SqueezePt[] = indicator?.result;
      if (!ctx || !xAxis || !yAxis || !bounding || !result?.length) return false;

      const width = Number(bounding.width) || 0;
      const height = Number(bounding.height) || 0;
      const yZero = yAxis.convertToPixel(0);
      if (!Number.isFinite(yZero)) return false;

      const barSpace = chart?.getBarSpace?.()?.bar ?? 6;
      const barW = Math.max(1.5, Math.min(14, barSpace * 0.65));

      ctx.save();
      ctx.setLineDash([]);

      for (let i = 0; i < result.length; i++) {
        const pt = result[i];
        if (!pt || !Number.isFinite(pt.mom)) continue;
        const x = xAxis.convertToPixel(i);
        if (!Number.isFinite(x) || x < -barW || x > width + barW) continue;
        const val = pt.mom!;
        const prevVal = i > 0 && Number.isFinite(result[i - 1]?.mom) ? result[i - 1].mom! : 0;
        const yVal = yAxis.convertToPixel(val);
        if (!Number.isFinite(yVal)) continue;

        ctx.fillStyle =
          val >= 0
            ? val >= prevVal
              ? '#00e676'
              : '#1f7a5a'
            : val < prevVal
              ? '#ff5252'
              : '#9a2f39';
        const top = Math.min(yZero, yVal);
        const h = Math.max(1, Math.abs(yVal - yZero));
        ctx.fillRect(x - barW / 2, top, barW, h);

        if (yZero >= 2 && yZero <= height - 2) {
          ctx.fillStyle = pt.sqzOn === 1 ? '#ff5252' : '#00e676';
          ctx.beginPath();
          ctx.arc(x, yZero, Math.min(2.8, Math.max(1.5, barW * 0.35)), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
      return true;
    },
  } as any);

  // 2. Choppiness Index (CHOP)
  registerIndicator({
    name: 'CHOP',
    shortName: 'CHOP',
    series: 'normal',
    precision: 2,
    calcParams: [14],
    styles: {
      lines: [{ style: 'solid', smooth: false, size: 1.5, dashedValue: [2, 2], color: '#2962ff' }],
    },
    figures: [{ key: 'chop', title: 'CHOP: ', type: 'line' }],
    calc: (dataList: any[], indicator: any) => {
      const period = Math.max(2, Math.floor(Number(indicator.calcParams?.[0]) || 14));
      const tr = calcTrueRange(dataList);
      const hh = calcHighest(dataList.map((b) => Number(b.high)), period);
      const ll = calcLowest(dataList.map((b) => Number(b.low)), period);
      const logN = Math.log10(period);

      let trSum = 0;
      return dataList.map((_, i) => {
        trSum += tr[i];
        if (i >= period) trSum -= tr[i - period];
        if (i < period - 1 || !Number.isFinite(hh[i]) || !Number.isFinite(ll[i])) return {};
        const range = hh[i] - ll[i];
        if (range <= 0 || trSum <= 0) return {};
        const val = Math.max(0, Math.min(100, (100 * Math.log10(trSum / range)) / logN));
        return { chop: val };
      });
    },
    draw: (params: any) => {
      const { ctx, yAxis, bounding } = params || {};
      if (!ctx || !yAxis || !bounding) return false;
      drawGuideLevels(ctx, yAxis, Number(bounding.width) || 0, Number(bounding.height) || 0, [61.8, 38.2]);
      return false;
    },
  } as any);

  // 3. True Strength Index (TSI)
  registerIndicator({
    name: 'TSI',
    shortName: 'TSI',
    series: 'normal',
    precision: 2,
    calcParams: [25, 13, 13],
    styles: {
      lines: [
        { style: 'solid', smooth: false, size: 1.5, dashedValue: [2, 2], color: '#2962ff' },
        { style: 'solid', smooth: false, size: 1.25, dashedValue: [2, 2], color: '#ff5252' },
      ],
    },
    figures: [
      { key: 'tsi', title: 'TSI: ', type: 'line' },
      { key: 'signal', title: 'Signal: ', type: 'line' },
    ],
    calc: (dataList: any[], indicator: any) => {
      const longLen = Math.max(1, Math.floor(Number(indicator.calcParams?.[0]) || 25));
      const shortLen = Math.max(1, Math.floor(Number(indicator.calcParams?.[1]) || 13));
      const sigLen = Math.max(1, Math.floor(Number(indicator.calcParams?.[2]) || 13));
      const mom = dataList.map((b, i) => (i === 0 ? NaN : Number(b.close) - Number(dataList[i - 1].close)));
      const absMom = mom.map((m) => (Number.isFinite(m) ? Math.abs(m) : NaN));

      const doubleSmoothed = calcEMA(calcEMA(mom, longLen), shortLen);
      const doubleSmoothedAbs = calcEMA(calcEMA(absMom, longLen), shortLen);
      const tsi = dataList.map((_, i) =>
        Number.isFinite(doubleSmoothed[i]) && doubleSmoothedAbs[i] > 0
          ? 100 * (doubleSmoothed[i] / doubleSmoothedAbs[i])
          : NaN,
      );
      const signal = calcEMA(tsi, sigLen);
      return dataList.map((_, i) => ({
        tsi: Number.isFinite(tsi[i]) ? tsi[i] : undefined,
        signal: Number.isFinite(signal[i]) ? signal[i] : undefined,
      }));
    },
    draw: (params: any) => {
      const { ctx, yAxis, bounding } = params || {};
      if (!ctx || !yAxis || !bounding) return false;
      drawGuideLevels(ctx, yAxis, Number(bounding.width) || 0, Number(bounding.height) || 0, [0]);
      return false;
    },
  } as any);

  // 4. Ultimate Oscillator (UO)
  registerIndicator({
    name: 'UO',
    shortName: 'UO',
    series: 'normal',
    precision: 2,
    calcParams: [7, 14, 28],
    styles: {
      lines: [{ style: 'solid', smooth: false, size: 1.5, dashedValue: [2, 2], color: '#ff5252' }],
    },
    figures: [{ key: 'uo', title: 'UO: ', type: 'line' }],
    calc: (dataList: any[], indicator: any) => {
      const p1 = Math.max(1, Math.floor(Number(indicator.calcParams?.[0]) || 7));
      const p2 = Math.max(1, Math.floor(Number(indicator.calcParams?.[1]) || 14));
      const p3 = Math.max(1, Math.floor(Number(indicator.calcParams?.[2]) || 28));

      const bp = new Array<number>(dataList.length).fill(0);
      const tr = new Array<number>(dataList.length).fill(0);
      for (let i = 0; i < dataList.length; i++) {
        const hi = Number(dataList[i].high);
        const lo = Number(dataList[i].low);
        const cl = Number(dataList[i].close);
        const prevC = i > 0 ? Number(dataList[i - 1].close) : lo;
        const trueLow = Math.min(lo, prevC);
        const trueHigh = Math.max(hi, prevC);
        bp[i] = cl - trueLow;
        tr[i] = Math.max(0, trueHigh - trueLow);
      }

      const avgRatio = (index: number, len: number) => {
        if (index < len - 1) return NaN;
        let sBp = 0;
        let sTr = 0;
        for (let j = index - len + 1; j <= index; j++) {
          sBp += bp[j];
          sTr += tr[j];
        }
        return sTr > 0 ? sBp / sTr : 0;
      };

      const maxP = Math.max(p1, p2, p3);
      return dataList.map((_, i) => {
        if (i < maxP - 1) return {};
        const a1 = avgRatio(i, p1);
        const a2 = avgRatio(i, p2);
        const a3 = avgRatio(i, p3);
        if (![a1, a2, a3].every(Number.isFinite)) return {};
        return { uo: (100 * (4 * a1 + 2 * a2 + a3)) / 7 };
      });
    },
    draw: (params: any) => {
      const { ctx, yAxis, bounding } = params || {};
      if (!ctx || !yAxis || !bounding) return false;
      drawGuideLevels(ctx, yAxis, Number(bounding.width) || 0, Number(bounding.height) || 0, [70, 30]);
      return false;
    },
  } as any);

  // 5. Bollinger Bandwidth (BBW)
  registerIndicator({
    name: 'BBW',
    shortName: 'BBW',
    series: 'normal',
    precision: 3,
    calcParams: [20, 2],
    styles: {
      lines: [{ style: 'solid', smooth: false, size: 1.5, dashedValue: [2, 2], color: '#00bcd4' }],
    },
    figures: [{ key: 'bbw', title: 'BBW: ', type: 'line' }],
    calc: (dataList: any[], indicator: any) => {
      const period = Math.max(2, Math.floor(Number(indicator.calcParams?.[0]) || 20));
      const mult = Math.max(0.1, Number(indicator.calcParams?.[1]) || 2);
      const closes = dataList.map((b) => Number(b.close));
      const basis = calcSMA(closes, period);
      const dev = calcRollingStdDev(closes, period, basis);
      return dataList.map((_, i) => {
        if (!Number.isFinite(basis[i]) || !Number.isFinite(dev[i]) || basis[i] === 0) return {};
        return { bbw: (100 * (2 * mult * dev[i])) / Math.abs(basis[i]) };
      });
    },
  } as any);

  // 6. Bollinger %B (BBP)
  registerIndicator({
    name: 'BBP',
    shortName: '%B',
    series: 'normal',
    precision: 3,
    calcParams: [20, 2],
    styles: {
      lines: [{ style: 'solid', smooth: false, size: 1.5, dashedValue: [2, 2], color: '#2962ff' }],
    },
    figures: [{ key: 'bbp', title: '%B: ', type: 'line' }],
    calc: (dataList: any[], indicator: any) => {
      const period = Math.max(2, Math.floor(Number(indicator.calcParams?.[0]) || 20));
      const mult = Math.max(0.1, Number(indicator.calcParams?.[1]) || 2);
      const closes = dataList.map((b) => Number(b.close));
      const basis = calcSMA(closes, period);
      const dev = calcRollingStdDev(closes, period, basis);
      return dataList.map((bar, i) => {
        if (!Number.isFinite(basis[i]) || !Number.isFinite(dev[i])) return {};
        const upper = basis[i] + mult * dev[i];
        const lower = basis[i] - mult * dev[i];
        const width = upper - lower;
        if (width <= 0) return {};
        return { bbp: (Number(bar.close) - lower) / width };
      });
    },
    draw: (params: any) => {
      const { ctx, yAxis, bounding } = params || {};
      if (!ctx || !yAxis || !bounding) return false;
      drawGuideLevels(ctx, yAxis, Number(bounding.width) || 0, Number(bounding.height) || 0, [1, 0]);
      return false;
    },
  } as any);
}
