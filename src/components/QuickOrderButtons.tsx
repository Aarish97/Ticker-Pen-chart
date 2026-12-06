import React, { useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { useWheelNumberStep } from '../utils/useWheelNumberStep';

export interface QuickOrderButtonsProps {
  price: number | null;
  precision: number;
  quantity: number;
  onQuantityChange: (nextQty: number) => void;
  isLightChart: boolean;
  onSell: () => void;
  onBuy: () => void;
}

function roundQty(val: number): number {
  return Math.max(0.01, Math.round(val * 10000) / 10000);
}

const BROKERAGE_SIDE_CONFIG = {
  sell: {
    label: 'SELL',
    accent: '#f23645',
    hoverBg: '#f23645',
  },
  buy: {
    label: 'BUY',
    accent: '#089981',
    hoverBg: '#089981',
  },
} as const;

export const QuickOrderButtons: React.FC<QuickOrderButtonsProps> = ({
  price,
  precision,
  quantity,
  onQuantityChange,
  isLightChart,
  onSell,
  onBuy,
}) => {
  const [hoveredSide, setHoveredSide] = useState<'sell' | 'buy' | null>(null);
  const [hoveredStep, setHoveredStep] = useState<'dec' | 'inc' | null>(null);
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [draftText, setDraftText] = useState<string | null>(null);

  const formattedPrice =
    price !== null && Number.isFinite(price) ? price.toFixed(precision) : '--';

  const displayedQty = isInputFocused && draftText !== null ? draftText : String(quantity);
  const dynamicInputWidth = Math.max(36, Math.round(displayedQty.length * 8.5 + 12));

  const qtyStepperRef = useRef<HTMLDivElement>(null);

  const handleDecrement = () => {
    setDraftText(null);
    const step = quantity > 1 ? 1 : 0.1;
    const min = quantity > 1 ? 1 : 0.1;
    onQuantityChange(Math.max(min, roundQty(quantity - step)));
  };

  const handleIncrement = () => {
    setDraftText(null);
    const step = quantity < 1 ? 0.1 : 1;
    onQuantityChange(roundQty(quantity + step));
  };

  useWheelNumberStep(qtyStepperRef, (dir) => {
    if (dir > 0) handleIncrement();
    else handleDecrement();
  });

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setDraftText(raw);
    if (raw === '') return;
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed > 0) {
      onQuantityChange(roundQty(parsed));
    }
  };

  const stopEvent = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  const cardBg = isLightChart ? '#ffffff' : '#1b1f2a';
  const cardBorder = isInputFocused
    ? '#2962ff'
    : (isLightChart ? '#d1d5db' : '#2e3446');
  const dividerColor = isLightChart ? '#e5e7eb' : '#2a3040';
  const primaryText = isLightChart ? '#131722' : '#f0f3fa';
  const mutedText = isLightChart ? '#6b7280' : '#787b86';
  const stepIdleColor = isLightChart ? '#374151' : '#b2b5be';
  const stepHoverBg = isLightChart ? 'rgba(19, 23, 34, 0.06)' : 'rgba(255, 255, 255, 0.08)';

  const renderBrokerageSide = (side: 'sell' | 'buy', onClick: () => void) => {
    const cfg = BROKERAGE_SIDE_CONFIG[side];
    const isHovered = hoveredSide === side;

    return (
      <button
        type="button"
        className={side === 'sell' ? 'custom-quick-sell-btn' : 'custom-quick-buy-btn'}
        title={`${side === 'sell' ? 'Sell' : 'Buy'} ${quantity} @ ${formattedPrice}`}
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
        onMouseEnter={() => setHoveredSide(side)}
        onMouseLeave={() => setHoveredSide(null)}
        style={{
          display: 'inline-flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '2px',
          minWidth: '82px',
          height: '100%',
          padding: '0 11px',
          border: 'none',
          borderLeft: side === 'sell' ? `3px solid ${cfg.accent}` : 'none',
          borderRight: side === 'buy' ? `3px solid ${cfg.accent}` : 'none',
          backgroundColor: isHovered ? cfg.hoverBg : 'transparent',
          cursor: 'pointer',
          transition: 'background-color 0.15s, color 0.15s',
          fontVariantNumeric: 'tabular-nums',
          boxSizing: 'border-box',
          flexShrink: 0,
        }}
      >
        <span
          style={{
            fontSize: '9px',
            fontWeight: 700,
            lineHeight: 1,
            letterSpacing: '0.07em',
            color: isHovered ? 'rgba(255, 255, 255, 0.92)' : cfg.accent,
          }}
        >
          {cfg.label}
        </span>
        <span
          style={{
            fontSize: '11.5px',
            fontWeight: 700,
            lineHeight: 1.05,
            color: isHovered ? '#ffffff' : primaryText,
          }}
        >
          {formattedPrice}
        </span>
      </button>
    );
  };

  const renderStepButton = (dir: 'dec' | 'inc', handler: () => void) => {
    const hovered = hoveredStep === dir;
    return (
      <button
        type="button"
        className={dir === 'dec' ? 'custom-quick-qty-dec-btn' : 'custom-quick-qty-inc-btn'}
        aria-label={dir === 'dec' ? 'Decrease order quantity' : 'Increase order quantity'}
        title={dir === 'dec' ? 'Decrease quantity' : 'Increase quantity'}
        onClick={(e) => {
          e.stopPropagation();
          handler();
        }}
        onMouseEnter={() => setHoveredStep(dir)}
        onMouseLeave={() => setHoveredStep(null)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '22px',
          height: '100%',
          padding: 0,
          border: 'none',
          backgroundColor: hovered ? stepHoverBg : 'transparent',
          color: hovered ? primaryText : stepIdleColor,
          cursor: 'pointer',
          transition: 'background-color 0.15s, color 0.15s',
          flexShrink: 0,
        }}
      >
        {dir === 'dec' ? <Minus size={10} strokeWidth={3} /> : <Plus size={10} strokeWidth={3} />}
      </button>
    );
  };

  return (
    <div
      className="custom-status-buy-sell-bar"
      onMouseDown={stopEvent}
      onPointerDown={stopEvent}
      onClick={stopEvent}
      style={{
        display: 'inline-flex',
        alignItems: 'stretch',
        height: '36px',
        borderRadius: '6px',
        border: `1px solid ${cardBorder}`,
        backgroundColor: cardBg,
        boxShadow: isLightChart ? '0 2px 8px rgba(0, 0, 0, 0.08)' : '0 2px 10px rgba(0, 0, 0, 0.42)',
        overflow: 'hidden',
        pointerEvents: 'auto',
        userSelect: 'none',
        fontFamily: 'var(--font-sans, Rubik, sans-serif)',
        marginTop: '2px',
        marginBottom: '2px',
        boxSizing: 'border-box',
        transition: 'border-color 0.15s',
        whiteSpace: 'nowrap',
      }}
    >
      {renderBrokerageSide('sell', onSell)}

      <div style={{ width: '1px', height: '100%', backgroundColor: dividerColor, flexShrink: 0 }} />

      {/* Middle Quantity Selector with QTY label and auto-expanding width */}
      <div
        ref={qtyStepperRef}
        className="custom-quick-qty-stepper"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          height: '100%',
          boxSizing: 'border-box',
        }}
      >
        {renderStepButton('dec', handleDecrement)}

        <div
          style={{
            display: 'inline-flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '1px',
            height: '100%',
            padding: '0 6px',
            borderLeft: `1px solid ${dividerColor}`,
            borderRight: `1px solid ${dividerColor}`,
            boxSizing: 'border-box',
          }}
        >
          <span
            style={{
              fontSize: '8px',
              fontWeight: 700,
              lineHeight: 1,
              letterSpacing: '0.09em',
              color: mutedText,
              textTransform: 'uppercase',
            }}
          >
            QTY
          </span>
          <input
            type="number"
            className="custom-quick-qty-input"
            aria-label="Order quantity"
            min={0.01}
            step="any"
            value={displayedQty}
            onChange={handleInputChange}
            onFocus={() => {
              setIsInputFocused(true);
              setDraftText(String(quantity));
            }}
            onBlur={() => {
              setIsInputFocused(false);
              setDraftText(null);
            }}
            onClick={stopEvent}
            onMouseDown={stopEvent}
            onKeyDown={stopEvent}
            style={{
              width: `${dynamicInputWidth}px`,
              height: '16px',
              padding: 0,
              border: 'none',
              outline: 'none',
              backgroundColor: 'transparent',
              color: primaryText,
              fontSize: '12px',
              fontWeight: 400,
              fontFamily: 'inherit',
              textAlign: 'center',
              fontVariantNumeric: 'tabular-nums',
              transition: 'width 0.1s ease-out',
              MozAppearance: 'textfield',
            }}
          />
        </div>

        {renderStepButton('inc', handleIncrement)}
      </div>

      <div style={{ width: '1px', height: '100%', backgroundColor: dividerColor, flexShrink: 0 }} />

      {renderBrokerageSide('buy', onBuy)}
    </div>
  );
};

export default QuickOrderButtons;
