import React from 'react';

export interface TransparencySliderBarProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  color?: string;
  mode?: 'opacity' | 'transparency';
  disabled?: boolean;
  isLight?: boolean;
  width?: number | string;
  showPercentBadge?: boolean;
  testId?: string;
  onChange: (value: number) => void;
}

function parseRgbChannels(color?: string): { r: number; g: number; b: number } {
  if (!color || color === 'transparent') return { r: 41, g: 98, b: 255 };
  const trimmed = color.trim();
  const rgbMatch = trimmed.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
  if (rgbMatch) {
    return {
      r: Math.max(0, Math.min(255, Math.round(Number(rgbMatch[1])))),
      g: Math.max(0, Math.min(255, Math.round(Number(rgbMatch[2])))),
      b: Math.max(0, Math.min(255, Math.round(Number(rgbMatch[3])))),
    };
  }
  if (trimmed.startsWith('#')) {
    let hex = trimmed.slice(1);
    if (hex.length === 3) {
      hex = hex.split('').map((c) => c + c).join('');
    } else if (hex.length >= 6) {
      hex = hex.slice(0, 6);
    }
    const num = parseInt(hex, 16);
    if (!Number.isNaN(num)) {
      return {
        r: (num >> 16) & 255,
        g: (num >> 8) & 255,
        b: num & 255,
      };
    }
  }
  return { r: 41, g: 98, b: 255 };
}

export const TransparencySliderBar: React.FC<TransparencySliderBarProps> = ({
  value,
  min = 0,
  max = 100,
  step = 1,
  color = '#2962ff',
  mode = 'opacity',
  disabled = false,
  isLight = false,
  width,
  showPercentBadge = true,
  testId,
  onChange,
}) => {
  const { r, g, b } = parseRgbChannels(color);
  const clamped = Math.max(min, Math.min(max, Math.round(value)));
  const startAlpha = mode === 'transparency' ? 1 : 0;
  const endAlpha = mode === 'transparency' ? 0 : 1;

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        width: typeof width === 'number' ? `${width}px` : (width ?? '100%'),
        opacity: disabled ? 0.4 : 1,
        pointerEvents: disabled ? 'none' : 'auto',
      }}
    >
      <div
        style={{
          flex: 1,
          position: 'relative',
          height: '8px',
          borderRadius: '4px',
          background: `linear-gradient(to right, rgba(${r}, ${g}, ${b}, ${startAlpha}), rgba(${r}, ${g}, ${b}, ${endAlpha})),
                       repeating-conic-gradient(${isLight ? '#e0e3eb 0% 25%, #ffffff 0% 50%' : '#3c4050 0% 25%, #252834 0% 50%'}) 50% / 6px 6px`,
          boxShadow: isLight ? 'inset 0 1px 2px rgba(0,0,0,0.1)' : 'inset 0 1px 2px rgba(0,0,0,0.3)',
          display: 'flex',
          alignItems: 'center',
        }}
      >
        <input
          data-testid={testId}
          type="range"
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          value={clamped}
          onChange={(e) => onChange(Number(e.target.value))}
          className={isLight ? 'tv-transparency-slider tv-transparency-slider--light' : 'tv-transparency-slider'}
          style={{
            width: '100%',
            WebkitAppearance: 'none',
            appearance: 'none',
            background: 'transparent',
            cursor: disabled ? 'not-allowed' : 'pointer',
            margin: 0,
            outline: 'none',
          }}
        />
      </div>

      {showPercentBadge && (
        <div
          style={{
            fontSize: '11px',
            color: isLight ? '#131722' : '#d1d4dc',
            backgroundColor: isLight ? '#f0f3fa' : '#131722',
            border: isLight ? '1px solid #e0e3eb' : '1px solid #2a2e39',
            borderRadius: '3px',
            padding: '2px 6px',
            minWidth: '38px',
            textAlign: 'center',
            boxSizing: 'border-box',
            flexShrink: 0,
          }}
        >
          {clamped}%
        </div>
      )}

      <style>{`
        .tv-transparency-slider::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 14px;
          height: 14px;
          border-radius: 50%;
          background: #ffffff;
          border: 1px solid #131722;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
          cursor: pointer;
          transition: transform 0.1s;
        }
        .tv-transparency-slider--light::-webkit-slider-thumb {
          border-color: #d1d4dc;
        }
        .tv-transparency-slider::-webkit-slider-thumb:hover {
          transform: scale(1.15);
        }
        .tv-transparency-slider::-moz-range-thumb {
          width: 14px;
          height: 14px;
          border-radius: 50%;
          background: #ffffff;
          border: 1px solid #131722;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
          cursor: pointer;
          transition: transform 0.1s;
        }
        .tv-transparency-slider--light::-moz-range-thumb {
          border-color: #d1d4dc;
        }
        .tv-transparency-slider::-moz-range-thumb:hover {
          transform: scale(1.15);
        }
      `}</style>
    </div>
  );
};

export default TransparencySliderBar;
