import { registerIndicator } from 'tickerpen';
import {
  drawHorizontalLinesWithLabels,
  resolveSymbolPricePrecision,
  type HorizontalLabeledLine,
} from './indicator-line-label';

// Derived from Support Resistance Channels by LonesomeTheBlue.
// Copyright LonesomeTheBlue; MPL-2.0.
export interface SupportResistanceSettings {
  pivotPeriod: number; source: 'High/Low' | 'Close/Open'; channelWidth: number;
  minStrength: number; maxChannels: number; loopback: number;
  resistanceColor: string; supportColor: string; insideColor: string;
  showPivots: boolean; showBreaks: boolean;
  ma1Enabled: boolean; ma1Length: number; ma1Type: 'SMA' | 'EMA';
  ma2Enabled: boolean; ma2Length: number; ma2Type: 'SMA' | 'EMA';
}

export const DEFAULT_SR_SETTINGS: SupportResistanceSettings = {
  pivotPeriod:10, source:'High/Low', channelWidth:5, minStrength:1, maxChannels:6, loopback:290,
  resistanceColor:'#ff4040', supportColor:'#00d084', insideColor:'#909399',
  showPivots:false, showBreaks:false, ma1Enabled:false, ma1Length:50, ma1Type:'SMA',
  ma2Enabled:false, ma2Length:200, ma2Type:'SMA',
};

interface SRChannel { top:number; bottom:number; strength:number }
interface SRComputed { channels:SRChannel[]; pivots:Array<{index:number;price:number;high:boolean}>; breaks:Array<{index:number;resistance:boolean;support:boolean}>; ma1:Array<number|null>; ma2:Array<number|null> }
const clampInt=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,Math.floor(Number(n)||min)));

function movingAverage(data:any[],length:number,type:'SMA'|'EMA'):(number|null)[]{
  const n=clampInt(length,1,1000), out:Array<number|null>=Array(data.length).fill(null);
  if(type==='EMA'){
    const alpha=2/(n+1); let ema:number|undefined;
    for(let i=0;i<data.length;i++){const close=Number(data[i].close); if(!Number.isFinite(close))continue; ema=ema===undefined?close:close*alpha+ema*(1-alpha); if(i>=n-1)out[i]=ema;}
  }else{
    let sum=0; for(let i=0;i<data.length;i++){sum+=Number(data[i].close)||0;if(i>=n)sum-=Number(data[i-n].close)||0;if(i>=n-1)out[i]=sum/n;}
  }
  return out;
}

function findPivot(data:any[],center:number,period:number,source:SupportResistanceSettings['source']):{index:number;price:number;high:boolean}|null{
  const highAt=(i:number)=>source==='High/Low'?Number(data[i].high):Math.max(Number(data[i].close),Number(data[i].open));
  const lowAt=(i:number)=>source==='High/Low'?Number(data[i].low):Math.min(Number(data[i].close),Number(data[i].open));
  const high=highAt(center),low=lowAt(center);let isHigh=Number.isFinite(high),isLow=Number.isFinite(low);
  for(let i=center-period;i<=center+period;i++)if(i!==center){if(highAt(i)>=high)isHigh=false;if(lowAt(i)<=low)isLow=false;}
  if(isHigh)return{index:center,price:high,high:true};
  if(isLow)return{index:center,price:low,high:false};
  return null;
}

function channelFromSeed(seed:number,pivots:Array<{index:number;price:number;high:boolean}>,width:number):{top:number;bottom:number;count:number}{
  let top=seed,bottom=seed,count=0;
  for(const pivot of pivots){const price=pivot.price,distance=price<=top?top-price:price-bottom;if(distance<=width){if(price<=top)bottom=Math.min(bottom,price);else top=Math.max(top,price);count++;}}
  return{top,bottom,count};
}

function selectChannels(pivots:Array<{index:number;price:number;high:boolean}>,data:any[],at:number,settings:SupportResistanceSettings,width:number):SRChannel[]{
  const from=Math.max(0,at-settings.loopback), candidates:SRChannel[]=[];
  for(const pivot of pivots){
    const channel=channelFromSeed(pivot.price,pivots,width);let touches=0;
    for(let i=from;i<=at;i++){const high=Number(data[i].high),low=Number(data[i].low);if(high>=channel.bottom&&high<=channel.top||low>=channel.bottom&&low<=channel.top)touches++;}
    const strength=channel.count*20+touches;
    if(strength>=settings.minStrength*20)candidates.push({top:channel.top,bottom:channel.bottom,strength});
  }
  candidates.sort((a,b)=>b.strength-a.strength);
  const chosen:SRChannel[]=[];
  for(const candidate of candidates){
    const overlaps=chosen.some(existing=>Math.max(candidate.bottom,existing.bottom)<=Math.min(candidate.top,existing.top));
    if(!overlaps)chosen.push(candidate);
    if(chosen.length>=10)break;
  }
  return chosen;
}

export function calculateSupportResistance(data:any[],input:SupportResistanceSettings=DEFAULT_SR_SETTINGS):SRComputed{
  const settings={...DEFAULT_SR_SETTINGS,...input};
  const period=clampInt(settings.pivotPeriod,4,30), loopback=clampInt(settings.loopback,1,400);
  const pivots:Array<{index:number;price:number;high:boolean}>=[], breaks:SRComputed['breaks']=[];
  let channels:SRChannel[]=[];
  for(let i=0;i<data.length;i++){
    const center=i-period;
    let newPivot:ReturnType<typeof findPivot>=null;
    if(center>=period)newPivot=findPivot(data,center,period,settings.source);
    if(newPivot){pivots.unshift(newPivot);while(pivots.length&&i-pivots[pivots.length-1].index>loopback)pivots.pop();if(pivots.length>100)pivots.length=100;}
    if(newPivot&&pivots.length){
      const from=Math.max(0,i-299);let highest=-Infinity,lowest=Infinity;
      for(let j=from;j<=i;j++){highest=Math.max(highest,Number(data[j].high));lowest=Math.min(lowest,Number(data[j].low));}
      const width=(highest-lowest)*settings.channelWidth/100;
      channels=selectChannels(pivots,data,i,settings,width);
    }
    let inside=false;for(const channel of channels)if(data[i].close<=channel.top&&data[i].close>=channel.bottom){inside=true;break;}
    let resistance=false,support=false;
    if(!inside&&i>0)for(let j=0;j<Math.min(settings.maxChannels,channels.length);j++){
      const channel=channels[j],previous=Number(data[i-1].close),close=Number(data[i].close);
      if(previous<=channel.top&&close>channel.top)resistance=true;
      if(previous>=channel.bottom&&close<channel.bottom)support=true;
    }
    if(resistance||support)breaks.push({index:i,resistance,support});
  }
  return{channels:channels.slice(0,clampInt(settings.maxChannels,1,10)),pivots,breaks,
    ma1:settings.ma1Enabled?movingAverage(data,settings.ma1Length,settings.ma1Type):[],
    ma2:settings.ma2Enabled?movingAverage(data,settings.ma2Length,settings.ma2Type):[]};
}

function rgba(color:string,alpha:number):string{
  const trimmed=String(color||'').trim();
  if(!trimmed||trimmed==='transparent')return'transparent';
  const rgbMatch=trimmed.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
  if(rgbMatch){
    const existingAlpha=rgbMatch[4]!==undefined?Math.max(0,Math.min(1,Number.parseFloat(rgbMatch[4]))):1;
    const effectiveAlpha=Math.max(0,Math.min(1,existingAlpha*alpha));
    return`rgba(${Math.round(Number(rgbMatch[1]))},${Math.round(Number(rgbMatch[2]))},${Math.round(Number(rgbMatch[3]))},${effectiveAlpha})`;
  }
  const value=trimmed.replace('#','');const full=value.length===3?value.split('').map(c=>c+c).join(''):value;
  const number=Number.parseInt(full.slice(0,6),16);if(!Number.isFinite(number))return`rgba(128,128,128,${alpha})`;
  return`rgba(${number>>16},${number>>8&255},${number&255},${alpha})`;
}

export function drawSupportResistance(params:any,data:any[],settings:SupportResistanceSettings,computed:SRComputed):void{
  const{ctx,chart,indicator,yAxis,xAxis,bounding}=params||{};if(!ctx||!yAxis||!xAxis||!bounding||!data.length)return;
  const width=Number(bounding.width)||0,height=Number(bounding.height)||0;if(width<=0||height<=0)return;
  const precision=resolveSymbolPricePrecision(chart,indicator);
  const lastClose=Number(data[data.length-1].close);
  const lines:HorizontalLabeledLine[]=[];

  ctx.save();
  ctx.setLineDash([]);
  for(const channel of computed.channels){
    const mid=(channel.top+channel.bottom)/2;
    const color=mid>lastClose?settings.resistanceColor:mid<lastClose?settings.supportColor:settings.insideColor;
    const top=yAxis.convertToPixel(channel.top),bottom=yAxis.convertToPixel(channel.bottom);
    if(!Number.isFinite(top)||!Number.isFinite(bottom))continue;
    const upper=Math.min(top,bottom),lower=Math.max(top,bottom),zoneHeight=Math.max(1,lower-upper);
    // Pine's color.new(color, 75) is 25% opaque fill, with crisp solid normal boundary lines.
    ctx.fillStyle=rgba(color,.22);
    ctx.fillRect(0,upper,width,zoneHeight);

    const lineColor=rgba(color,.9);
    const upperPrice=top<=bottom?channel.top:channel.bottom;
    const lowerPrice=top<=bottom?channel.bottom:channel.top;
    const showUpper=upper>=0&&upper<=height;
    const showLower=lower>=0&&lower<=height&&zoneHeight>1.5;

    if(zoneHeight<18){
      const labelPrice=Math.abs(upperPrice-lowerPrice)<Math.pow(10,-precision)
        ? upperPrice.toFixed(precision)
        : `${lowerPrice.toFixed(precision)} - ${upperPrice.toFixed(precision)}`;
      if(showUpper){
        lines.push({
          y:upper,x1:0,x2:width,strokeStyle:lineColor,lineWidth:1,
          labelText:upper>=8&&upper<=height-8?labelPrice:undefined,
          labelColor:color,anchorX:width-8,align:'right',minX:8,maxX:width-8,
        });
      }
      if(showLower){
        lines.push({y:lower,x1:0,x2:width,strokeStyle:lineColor,lineWidth:1});
      }
    }else{
      if(showUpper){
        lines.push({
          y:upper,x1:0,x2:width,strokeStyle:lineColor,lineWidth:1,
          labelText:upper>=8&&upper<=height-8?upperPrice.toFixed(precision):undefined,
          labelColor:color,anchorX:width-8,align:'right',minX:8,maxX:width-8,
        });
      }
      if(showLower){
        lines.push({
          y:lower,x1:0,x2:width,strokeStyle:lineColor,lineWidth:1,
          labelText:lower>=8&&lower<=height-8?lowerPrice.toFixed(precision):undefined,
          labelColor:color,anchorX:width-8,align:'right',minX:8,maxX:width-8,
        });
      }
    }
  }
  if(settings.showPivots)for(const pivot of computed.pivots){
    const x=xAxis.convertToPixel(pivot.index),y=yAxis.convertToPixel(pivot.price);
    if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||x>width||y<0||y>height)continue;
    ctx.fillStyle=pivot.high?'#ff4040':'#00d084';ctx.font='10px Arial';ctx.textAlign='center';ctx.textBaseline=pivot.high?'bottom':'top';ctx.fillText(pivot.high?'H':'L',x,y+(pivot.high?-3:3));
  }
  for(const line of [{enabled:settings.ma1Enabled,values:computed.ma1,color:'#2962ff'},{enabled:settings.ma2Enabled,values:computed.ma2,color:'#f23645'}])if(line.enabled&&line.values.length){
    ctx.strokeStyle=line.color;ctx.lineWidth=1.5;ctx.setLineDash([]);ctx.beginPath();let active=false;
    for(let i=0;i<line.values.length;i++){const value=line.values[i];if(value==null){active=false;continue;}const x=xAxis.convertToPixel(i),y=yAxis.convertToPixel(value);if(!Number.isFinite(x)||!Number.isFinite(y)){active=false;continue;}if(active)ctx.lineTo(x,y);else{ctx.moveTo(x,y);active=true;}}
    ctx.stroke();
  }
  if(settings.showBreaks)for(const event of computed.breaks){const x=xAxis.convertToPixel(event.index),bar=data[event.index];const price=event.resistance?bar.low:bar.high,y=yAxis.convertToPixel(price);if(!Number.isFinite(x)||!Number.isFinite(y))continue;ctx.fillStyle=event.resistance?'#00d084':'#f23645';ctx.beginPath();if(event.resistance){ctx.moveTo(x,y+5);ctx.lineTo(x-4,y-3);ctx.lineTo(x+4,y-3);}else{ctx.moveTo(x,y-5);ctx.lineTo(x-4,y+3);ctx.lineTo(x+4,y+3);}ctx.closePath();ctx.fill();}
  if(lines.length){
    drawHorizontalLinesWithLabels(ctx,width,lines,{font:'12px Arial, sans-serif'});
  }
  ctx.restore();
}

export function registerSupportResistanceChannels():void{
  const states=new Map<string,{settings:SupportResistanceSettings;data:any[];computed:SRComputed}>();
  registerIndicator({name:'SUPPORT_RESISTANCE_CHANNELS',shortName:'SRchannel',calcParams:[{...DEFAULT_SR_SETTINGS}],figures:[],
    calc:(data:any[],indicator:any)=>{const settings={...DEFAULT_SR_SETTINGS,...(indicator.calcParams?.[0]||{})};const computed=calculateSupportResistance(data,settings);states.set(String(indicator.id||indicator.name),{settings,data,computed});return data.map(()=>({}));},
    draw:(params:any)=>{const indicator=params?.indicator;const state=states.get(String(indicator?.id||indicator?.name||'SUPPORT_RESISTANCE_CHANNELS'));if(state)drawSupportResistance(params,state.data,state.settings,state.computed);return false;},
  } as any);
}
