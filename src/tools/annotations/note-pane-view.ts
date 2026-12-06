import type { IPrimitivePaneView, IPrimitivePaneRenderer } from 'lightweight-charts';
import type { CanvasRenderingTarget2D, BitmapCoordinatesRenderingScope } from 'fancy-canvas';

import type { Note } from './note';
import { drawControlPoints } from '../../rendering/canvas-utils';

export class NotePaneView implements IPrimitivePaneView {
  private _renderer: NotePaneRenderer;

  constructor(drawing: Note) {
    this._renderer = new NotePaneRenderer(drawing);
  }

  zOrder(): 'bottom' | 'normal' | 'top' {
    return 'top';
  }

  renderer(): IPrimitivePaneRenderer {
    return this._renderer;
  }
}

class NotePaneRenderer implements IPrimitivePaneRenderer {
  private _drawing: Note;

  constructor(drawing: Note) {
    this._drawing = drawing;
  }

  draw(target: CanvasRenderingTarget2D): void {
    target.useBitmapCoordinateSpace((scope: BitmapCoordinatesRenderingScope) => {
      this.drawImpl(scope);
    });
  }

  private drawImpl(scope: BitmapCoordinatesRenderingScope): void {
    const { context: ctx, horizontalPixelRatio } = scope;
    const pixelRatio = horizontalPixelRatio;

    const viewport = this._drawing.getViewport();
    if (!viewport) return;
    if (!this._drawing.options.visible) return;
    if (!this._drawing.isValid()) return;

    const anchor = this._drawing.anchors[0];
    const p = this._drawing.anchorToPixel(anchor, viewport);
    if (!p) return;

    const options = this._drawing.noteOptions;
    const text = options.text ?? '';
    const rawFontSize = options.fontSize ?? 11;
    const fontSize = rawFontSize * pixelRatio;
    const fontWeight = options.fontWeight ?? 'normal';
    const fontStyle = options.fontStyle ?? 'normal';
    const isUnderline = options.underline === true;
    const backgroundColor = options.backgroundColor ?? '#FFEB3B';
    const textColor = options.textColor ?? options.iconColor ?? '#000000';
    const iconColor = options.iconColor ?? textColor;
    const padding = 8 * pixelRatio;
    const iconSize = 16 * pixelRatio;
    const iconWidthOffset = options.showIcon ? iconSize + padding / 2 : 0;

    const x = p.x * pixelRatio;
    const y = p.y * pixelRatio;

    ctx.save();

    // Calculate responsive width for larger font sizes & wrap text
    ctx.font = `${fontStyle} ${fontWeight} ${fontSize}px 'Rubik', sans-serif`;
    const baseWidth = (options.width ?? 120) * pixelRatio;
    const explicitLines = text.split('\n');
    const maxTokenWidth = explicitLines.reduce((maxW, line) => {
      const words = line.split(' ');
      let lineMax = ctx.measureText(line).width;
      for (const word of words) {
        lineMax = Math.max(lineMax, ctx.measureText(word).width);
      }
      return Math.max(maxW, Math.min(ctx.measureText(line).width, 280 * pixelRatio));
    }, 0);
    const width = Math.max(baseWidth, Math.min(340 * pixelRatio, maxTokenWidth + padding * 2 + iconWidthOffset + (options.showIcon ? padding / 2 : 0)));
    const lines = this.wrapText(ctx, text, Math.max(32 * pixelRatio, width - padding * 2 - iconWidthOffset));
    const lineHeight = fontSize * 1.3;
    const contentHeight = Math.max(lines.length * lineHeight, iconSize);
    const totalHeight = contentHeight + padding * 2;

    const isTransparentBg =
      !backgroundColor ||
      backgroundColor === 'transparent' ||
      /^rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*0(?:\.0+)?\s*\)$/i.test(backgroundColor.trim());

    if (!isTransparentBg) {
      // Draw note background with folded corner effect
      ctx.fillStyle = backgroundColor;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + width - 10 * pixelRatio, y);
      ctx.lineTo(x + width, y + 10 * pixelRatio);
      ctx.lineTo(x + width, y + totalHeight);
      ctx.lineTo(x, y + totalHeight);
      ctx.closePath();
      ctx.fill();

      // Draw folded corner
      ctx.fillStyle = this.darkenColor(backgroundColor, 0.2);
      ctx.beginPath();
      ctx.moveTo(x + width - 10 * pixelRatio, y);
      ctx.lineTo(x + width - 10 * pixelRatio, y + 10 * pixelRatio);
      ctx.lineTo(x + width, y + 10 * pixelRatio);
      ctx.closePath();
      ctx.fill();

      // Draw border
      ctx.strokeStyle = this.darkenColor(backgroundColor, 0.3);
      ctx.lineWidth = 1 * pixelRatio;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + width - 10 * pixelRatio, y);
      ctx.lineTo(x + width, y + 10 * pixelRatio);
      ctx.lineTo(x + width, y + totalHeight);
      ctx.lineTo(x, y + totalHeight);
      ctx.closePath();
      ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(120, 123, 134, 0.55)';
      ctx.lineWidth = 1 * pixelRatio;
      ctx.strokeRect(x, y, width, totalHeight);
    }

    // Draw icon & text unless inline text editor is active
    let textX = x + padding;
    if (options.showIcon) {
      ctx.fillStyle = iconColor;
      ctx.font = `bold ${iconSize}px 'Rubik', sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('📝', x + padding, y + padding);
      textX = x + padding + iconSize + padding / 2;
    }

    if (this._drawing.state !== 'editing') {
      ctx.fillStyle = textColor;
      ctx.font = `${fontStyle} ${fontWeight} ${fontSize}px 'Rubik', sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';

      for (let i = 0; i < lines.length; i++) {
        const lineY = y + padding + i * lineHeight;
        ctx.fillText(lines[i], textX, lineY);
        if (isUnderline && lines[i].length > 0) {
          const lineW = ctx.measureText(lines[i]).width;
          ctx.strokeStyle = textColor;
          ctx.lineWidth = Math.max(1, fontSize * 0.08);
          ctx.beginPath();
          ctx.moveTo(textX, lineY + fontSize * 1.05);
          ctx.lineTo(textX + lineW, lineY + fontSize * 1.05);
          ctx.stroke();
        }
      }
    }

    ctx.restore();

    // Draw control points if selected
    const state = this._drawing.state;
    if (state === 'selected' || state === 'editing' || state === 'hovered') {
      const controlPoints = this._drawing.getControlPoints(viewport);
      drawControlPoints(ctx, controlPoints, null, pixelRatio);
    }
  }

  private wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
    const paragraphs = text.split('\n');
    const lines: string[] = [];

    for (const paragraph of paragraphs) {
      const words = paragraph.split(' ');
      let currentLine = '';

      for (const word of words) {
        const testLine = currentLine ? `${currentLine} ${word}` : word;
        const metrics = ctx.measureText(testLine);

        if (metrics.width > maxWidth && currentLine) {
          lines.push(currentLine);
          currentLine = word;
        } else {
          currentLine = testLine;
        }
      }

      lines.push(currentLine);
    }

    return lines.length > 0 ? lines : [''];
  }

  private darkenColor(color: string, amount: number): string {
    if (!color) return '#C7B800';
    const rgbaMatch = color.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
    if (rgbaMatch) {
      const r = Math.max(0, Math.floor(Number(rgbaMatch[1]) * (1 - amount)));
      const g = Math.max(0, Math.floor(Number(rgbaMatch[2]) * (1 - amount)));
      const b = Math.max(0, Math.floor(Number(rgbaMatch[3]) * (1 - amount)));
      const a = rgbaMatch[4] !== undefined ? Math.min(1, Number(rgbaMatch[4])) : 1;
      return `rgba(${r}, ${g}, ${b}, ${a})`;
    }
    if (!color.startsWith('#')) return '#C7B800';
    let clean = color.slice(1);
    if (clean.length === 3) {
      clean = clean.split('').map((c) => c + c).join('');
    }
    if (clean.length < 6) return '#C7B800';
    let r = parseInt(clean.slice(0, 2), 16);
    let g = parseInt(clean.slice(2, 4), 16);
    let b = parseInt(clean.slice(4, 6), 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return '#C7B800';

    r = Math.max(0, Math.floor(r * (1 - amount)));
    g = Math.max(0, Math.floor(g * (1 - amount)));
    b = Math.max(0, Math.floor(b * (1 - amount)));

    return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
  }
}
