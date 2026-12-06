import React, { useState } from 'react';

export interface PanelCloseButtonProps {
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  ariaLabel?: string;
  title?: string;
  isLight?: boolean;
  size?: number;
}

/**
 * Standard framed panel/modal close button matching existing Settings modals.
 */
export const PanelCloseButton: React.FC<PanelCloseButtonProps> = ({
  onClick,
  ariaLabel = 'Close',
  title = 'Close',
  isLight = false,
  size = 28,
}) => {
  const [isHovered, setIsHovered] = useState(false);

  const iconSize = size <= 24 ? 11 : 13;
  const baseBg = isLight ? 'rgba(19, 23, 34, 0.04)' : 'rgba(255, 255, 255, 0.04)';
  const baseBorder = isLight ? '#e0e3eb' : 'rgba(255, 255, 255, 0.08)';
  const baseColor = isLight ? '#5d606b' : '#868993';

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      title={title}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        backgroundColor: isHovered
          ? (isLight ? 'rgba(242, 54, 69, 0.14)' : 'rgba(242, 54, 69, 0.2)')
          : baseBg,
        border: `1px solid ${
          isHovered
            ? (isLight ? 'rgba(242, 54, 69, 0.35)' : 'rgba(242, 54, 69, 0.4)')
            : baseBorder
        }`,
        color: isHovered ? (isLight ? '#f23645' : '#ffffff') : baseColor,
        cursor: 'pointer',
        borderRadius: '6px',
        width: `${size}px`,
        height: `${size}px`,
        padding: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        outline: 'none',
        flexShrink: 0,
        transition: 'all 0.15s ease',
      }}
    >
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ pointerEvents: 'none', display: 'block' }}
      >
        <line x1="18" y1="6" x2="6" y2="18" />
        <line x1="6" y1="6" x2="18" y2="18" />
      </svg>
    </button>
  );
};

export default PanelCloseButton;
