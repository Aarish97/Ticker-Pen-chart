import { registerIndicator } from 'tickerpen';
import {
  drawHorizontalLinesWithLabels,
  resolveSymbolPricePrecision,
  type HorizontalLabeledLine,
} from './indicator-line-label';

export const AUTO_FIB_VALUES = [-0.65,-0.618,-0.382,-0.236,0,0.236,0.382,0.5,0.618,0.65,0.786,1,1.272,1.414,1.618,1.65,2.618,2.65,3.618,3.65,4.236,4.618];
export const AUTO_FIB_DEFAULT_VISIBLE = [false,false,false,false,true,true,true,true,true,false,true,true,false,false,true,false,true,false,true,false,true,false];
const AUTO_FIB_COLORS = ['#f44336','#009688','#81c784','#f44336','#787b86','#f44336','#81c784','#4caf50','#009688','#009688','#64b5f6','#787b86','#81c784','#f44336','#2962ff','#2962ff','#f44336','#f44336','#9c27b0','#9c27b0','#e91e63','#81c784'];

export interface AutoFibSettings {
  deviation: number; depth: number; reverse: boolean; extend: 'None' | 'Left' | 'Right' | 'Both';
  showPrices: boolean; showLevels: boolean; levelsFormat: 'Values' | 'Percent'; labelsPosition: 'Left' | 'Right';
  backgroundTransparency: number; visible: boolean[]; values: number[]; colors: string[];
}
export const DEFAULT_AUTO_FIB_SETTINGS: AutoFibSettings = {
  deviation: 3, depth: 10, reverse: false, extend: 'Right', showPrices: true, showLevels: true,
  levelsFormat: 'Values', labelsPosition: 'Left', backgroundTransparency: 85,
  visible: [...AUTO_FIB_DEFAULT_VISIBLE], values: [...AUTO_FIB_VALUES], colors: [...AUTO_FIB_COLORS],
};

interface Pivot { index: number; price: number; high: boolean }
function findPivots(data: any[], settings: AutoFibSettings): Pivot[] {
  const depth = Math.max(2, Math.floor(settings.depth));
  const atr = new Array(data.length).fill(0);
  const trs = data.map((bar, i) => i ? Math.max(bar.high-bar.low, Math.abs(bar.high-data[i-1].close), Math.abs(bar.low-data[i-1].close)) : bar.high-bar.low);
  for (let i = 0; i < data.length; i++) atr[i] = i < 9 ? trs.slice(0, i+1).reduce((a,b)=>a+b,0)/(i+1) : atr[i-1] * 9/10 + trs[i]/10;
  const pivots: Pivot[] = [];
  for (let i = depth; i < data.length - depth; i++) {
    const left = Math.max(0, i-depth), right = Math.min(data.length-1, i+depth);
    let high = true, low = true;
    for (let j=left; j<=right; j++) if (j !== i) { if (data[j].high >= data[i].high) high=false; if (data[j].low <= data[i].low) low=false; }
    if (!high && !low) continue;
    const last = pivots[pivots.length-1];
    const candidate: Pivot = high && low
      ? { index:i, price: Math.abs(data[i].close-data[i].high) > Math.abs(data[i].close-data[i].low) ? data[i].low : data[i].high, high: Math.abs(data[i].close-data[i].high) > Math.abs(data[i].close-data[i].low) }
      : high ? { index:i, price:data[i].high, high:true } : { index:i, price:data[i].low, high:false };
    if (!last) { pivots.push(candidate); continue; }
    if (candidate.high === last.high) {
      if ((candidate.high && candidate.price > last.price) || (!candidate.high && candidate.price < last.price)) pivots[pivots.length-1] = candidate;
      continue;
    }
    if (candidate.index-last.index < depth) continue;
    const basePrice = Math.abs(last.price);
    if (!(basePrice > 0)) continue;
    const deviationPct = Math.abs(candidate.price-last.price) / basePrice * 100;
    const requiredPct = data[i].close ? atr[i] / Math.abs(data[i].close) * 100 * settings.deviation : Infinity;
    if (deviationPct >= requiredPct) pivots.push(candidate);
  }
  return pivots;
}

export function calculateAutoFib(data: any[], settings = DEFAULT_AUTO_FIB_SETTINGS): { pivots: Pivot[]; start: number; end: number; height: number } | null {
  const pivots = findPivots(data, settings);
  if (pivots.length < 2) return null;
  const start = pivots[pivots.length-1].price;
  const end = pivots[pivots.length-2].price;
  const fibStart = settings.reverse ? end : start;
  const fibEnd = settings.reverse ? start : end;
  return { pivots, start: fibStart, end: fibEnd, height: (fibStart > fibEnd ? -1 : 1) * Math.abs(fibStart-fibEnd) };
}

export function drawAutoFib(ctxParams: any, data: any[], settings: AutoFibSettings): void {
  const { ctx, chart, indicator, xAxis, yAxis, bounding } = ctxParams || {};
  const result = calculateAutoFib(data, settings);
  if (!ctx || !xAxis || !yAxis || !bounding || !result) return;
  const width = Number(bounding.width) || 0, height = Number(bounding.height) || 0;
  if (!width || !height) return;
  const pivotStart = result.pivots[result.pivots.length - 2], pivotEnd = result.pivots[result.pivots.length - 1];
  const xAt = (index: number) => xAxis.convertToPixel(index);
  const baseStart = xAt(pivotStart.index), baseEnd = xAt(pivotEnd.index);
  const spanLeft = Math.min(baseStart, baseEnd), spanRight = Math.max(baseStart, baseEnd);
  let x1 = spanLeft, x2 = spanRight;
  if (settings.extend === 'Left' || settings.extend === 'Both') x1 = 0;
  if (settings.extend === 'Right' || settings.extend === 'Both') x2 = width;
  if (![x1, x2].every(Number.isFinite)) return;
  const visLeft = Math.max(0, Math.min(x1, x2));
  const visRight = Math.min(width, Math.max(x1, x2));
  if (visRight <= 0 || visLeft >= width || visRight - visLeft < 2) return;

  const fibLevels = settings.values
    .map((ratio, index) => ({
      ratio,
      index,
      price: result.start + result.height * ratio,
      show: settings.visible[index] !== false,
      color: settings.colors[index] || '#787b86',
    }))
    .filter((item) => item.show)
    .sort((a, b) => a.ratio - b.ratio);

  ctx.save();
  ctx.setLineDash([]);
  for (let i = 0; i < fibLevels.length - 1; i++) {
    const a = fibLevels[i], b = fibLevels[i + 1];
    const ya = yAxis.convertToPixel(a.price), yb = yAxis.convertToPixel(b.price);
    if (![ya, yb].every(Number.isFinite)) continue;
    ctx.globalAlpha = Math.max(0, Math.min(100, 100 - settings.backgroundTransparency)) / 100;
    ctx.fillStyle = b.color;
    ctx.fillRect(visLeft, Math.min(ya, yb), visRight - visLeft, Math.abs(yb - ya));
  }
  ctx.globalAlpha = 1;

  const precision = resolveSymbolPricePrecision(chart, indicator);
  const isLeft = settings.labelsPosition === 'Left';
  const lines: HorizontalLabeledLine[] = [];
  for (const level of fibLevels) {
    const y = yAxis.convertToPixel(level.price);
    if (!Number.isFinite(y) || y < 0 || y > height) continue;
    const valueText = settings.levelsFormat === 'Percent' ? `${level.ratio * 100}%` : String(level.ratio);
    const priceText = settings.showPrices ? ` (${level.price.toFixed(precision)})` : '';
    const text = `${settings.showLevels ? valueText : ''}${priceText}`.trim();
    const anchorX = isLeft
      ? Math.max(6, Math.min(width - 6, visLeft + 4))
      : Math.min(width - 6, Math.max(6, visRight - 4));
    lines.push({
      y,
      x1,
      x2,
      strokeStyle: level.color,
      lineWidth: 1,
      labelText: y >= 6 && y <= height - 6 ? text : undefined,
      labelColor: level.color,
      anchorX,
      align: isLeft ? 'left' : 'right',
      minX: Math.max(6, visLeft + 2),
      maxX: Math.min(width - 6, visRight - 2),
    });
  }

  drawHorizontalLinesWithLabels(ctx, width, lines, {
    font: '12px Arial, sans-serif',
    drawUnderLabels: () => {
      const yPivotStart = yAxis.convertToPixel(pivotStart.price);
      const yPivotEnd = yAxis.convertToPixel(pivotEnd.price);
      if (![yPivotStart, yPivotEnd].every(Number.isFinite)) return;
      ctx.strokeStyle = '#8a8d98';
      ctx.lineWidth = 1;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(baseStart, yPivotStart);
      ctx.lineTo(baseEnd, yPivotEnd);
      ctx.stroke();
    },
  });
  ctx.restore();
}

export function registerAutoFibRetracement(): void {
  const states = new Map<string, { settings: AutoFibSettings; data: any[] }>();
  registerIndicator({
    name:'AUTO_FIB_RETRACEMENT', shortName:'Auto Fib Retracement', calcParams:[{...DEFAULT_AUTO_FIB_SETTINGS}], figures:[],
    calc:(data:any[], indicator:any)=>{
      const settings = {...DEFAULT_AUTO_FIB_SETTINGS,...(indicator.calcParams?.[0]||{})};
      states.set(String(indicator?.id || indicator?.name || 'AUTO_FIB_RETRACEMENT'), { settings, data });
      return data.map(()=>({}));
    },
    draw:(params:any)=>{
      const ind = params?.indicator;
      const state = states.get(String(ind?.id || ind?.name || 'AUTO_FIB_RETRACEMENT'));
      if (state) drawAutoFib(params, state.data, state.settings);
      return false;
    },
  } as any);
}
