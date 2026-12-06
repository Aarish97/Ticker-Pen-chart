import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import catalogData from '../data/emoji_2d_catalog.json';
import spriteMeta from '../data/emoji_sprite_meta.json';
import { isLightChrome, subscribeChromeTheme } from '../utils/themeManager';
import { Search, X, Clock, Smile, User, Cat, Utensils, Trophy, Plane, Lightbulb, Hash, Flag } from 'lucide-react';

export interface Emoji2DItem {
  id: string;
  name: string;
  unified: string;
  category: string;
  tags?: string[];
  aliases?: string[];
}

interface IndexedEmoji2DItem extends Emoji2DItem {
  col: number;
  row: number;
  searchHaystack: string;
}

interface EmojiStickerPickerProps {
  onSelect: (emoji: { id: string; name: string; unified: string }) => void;
  onClose?: () => void;
}

const CATEGORIES = [
  { id: 'recent', label: 'Recent', icon: Clock },
  { id: 'Smileys & Emotion', label: 'Smileys', icon: Smile },
  { id: 'People & Body', label: 'People', icon: User },
  { id: 'Animals & Nature', label: 'Animals', icon: Cat },
  { id: 'Food & Drink', label: 'Food', icon: Utensils },
  { id: 'Activities', label: 'Activity', icon: Trophy },
  { id: 'Travel & Places', label: 'Travel', icon: Plane },
  { id: 'Objects', label: 'Objects', icon: Lightbulb },
  { id: 'Symbols', label: 'Symbols', icon: Hash },
  { id: 'Flags', label: 'Flags', icon: Flag },
];

const SPRITE_URL = spriteMeta.spriteUrl;
const SPRITE_COLS = spriteMeta.cols;
const SPRITE_ROWS = spriteMeta.rows;

const GRID_COLS = 8;
const TILE_SIZE = 36;
const ROW_GAP = 4;
const ROW_HEIGHT = TILE_SIZE + ROW_GAP;
const GRID_PADDING = 10;
const OVERSCAN_ROWS = 3;

// Pre-index catalog once at module load for O(1) category switches, O(1) recent lookups, and instant search
const INDEXED_CATALOG: IndexedEmoji2DItem[] = (catalogData as Emoji2DItem[]).map((item, idx) => {
  const tags = item.tags?.length ? ` ${item.tags.join(' ')}` : '';
  const aliases = item.aliases?.length ? ` ${item.aliases.join(' ')}` : '';
  return {
    ...item,
    col: idx % SPRITE_COLS,
    row: Math.floor(idx / SPRITE_COLS),
    searchHaystack: `${item.name} ${item.id}${tags}${aliases}`.toLowerCase(),
  };
});

const CATEGORY_MAP = new Map<string, IndexedEmoji2DItem[]>();
const UNIFIED_MAP = new Map<string, IndexedEmoji2DItem>();

for (const item of INDEXED_CATALOG) {
  let bucket = CATEGORY_MAP.get(item.category);
  if (!bucket) {
    bucket = [];
    CATEGORY_MAP.set(item.category, bucket);
  }
  bucket.push(item);
  if (!UNIFIED_MAP.has(item.unified)) {
    UNIFIED_MAP.set(item.unified, item);
  }
}

type SpriteStatus = 'idle' | 'loading' | 'ready' | 'error';
let spriteStatus: SpriteStatus = 'idle';
let retainedSpriteImg: HTMLImageElement | null = null;
const spriteListeners = new Set<(status: SpriteStatus) => void>();

function notifySpriteStatus(next: SpriteStatus) {
  spriteStatus = next;
  spriteListeners.forEach((cb) => cb(next));
}

/**
 * Fetches and GPU-decodes the unified Twemoji WebP sprite sheet once so opening
 * the emoji picker or switching categories requires zero per-icon HTTP requests.
 */
export function preloadEmojiSprite(): void {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return;
  if (spriteStatus === 'ready' || spriteStatus === 'loading' || spriteStatus === 'error') return;

  spriteStatus = 'loading';
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => {
    const finishReady = () => notifySpriteStatus('ready');
    if (typeof img.decode === 'function') {
      img.decode().then(finishReady, finishReady);
    } else {
      finishReady();
    }
  };
  img.onerror = () => notifySpriteStatus('error');
  img.src = SPRITE_URL;
  retainedSpriteImg = img;
}

const EmojiGlyph: React.FC<{
  item: IndexedEmoji2DItem;
  size: number;
  useSpriteFallback: boolean;
}> = React.memo(({ item, size, useSpriteFallback }) => {
  if (!useSpriteFallback) {
    return (
      <span
        aria-hidden="true"
        style={{
          width: `${size}px`,
          height: `${size}px`,
          display: 'block',
          flexShrink: 0,
          pointerEvents: 'none',
          backgroundImage: `url("${SPRITE_URL}")`,
          backgroundRepeat: 'no-repeat',
          backgroundSize: `${SPRITE_COLS * size}px ${SPRITE_ROWS * size}px`,
          backgroundPosition: `-${item.col * size}px -${item.row * size}px`,
        }}
      />
    );
  }

  return (
    <img
      src={`/emojis/twemoji/${item.unified}.svg`}
      alt={item.name}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      style={{ width: `${size}px`, height: `${size}px`, pointerEvents: 'none', display: 'block' }}
    />
  );
});

interface VirtualEmojiGridProps {
  items: IndexedEmoji2DItem[];
  isLight: boolean;
  isSearchActive: boolean;
  useSpriteFallback: boolean;
  onSelectItem: (item: IndexedEmoji2DItem) => void;
  onHoverItem: (item: IndexedEmoji2DItem | null) => void;
}

const VirtualEmojiGrid: React.FC<VirtualEmojiGridProps> = React.memo(
  ({ items, isLight, isSearchActive, useSpriteFallback, onSelectItem, onHoverItem }) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const rafRef = useRef<number | null>(null);
    const [scrollTop, setScrollTop] = useState(0);
    const [viewportHeight, setViewportHeight] = useState(332);

    // Reset scroll position when switching categories or changing search filter
    useEffect(() => {
      if (containerRef.current) {
        containerRef.current.scrollTop = 0;
      }
      setScrollTop(0);
    }, [items]);

    useEffect(() => {
      const el = containerRef.current;
      if (!el) return;
      const updateHeight = () => {
        if (el.clientHeight > 0) setViewportHeight(el.clientHeight);
      };
      updateHeight();
      if (typeof ResizeObserver === 'undefined') return;
      const ro = new ResizeObserver(updateHeight);
      ro.observe(el);
      return () => ro.disconnect();
    }, []);

    useEffect(() => {
      return () => {
        if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      };
    }, []);

    const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
      const nextTop = e.currentTarget.scrollTop;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        setScrollTop(nextTop);
      });
    }, []);

    const totalRows = Math.ceil(items.length / GRID_COLS);
    const contentHeight = totalRows > 0 ? totalRows * ROW_HEIGHT - ROW_GAP + GRID_PADDING * 2 : 0;
    const adjustedScroll = Math.max(0, scrollTop - GRID_PADDING);
    const startRow = Math.max(0, Math.floor(adjustedScroll / ROW_HEIGHT) - OVERSCAN_ROWS);
    const endRow = Math.min(
      totalRows - 1,
      Math.ceil((adjustedScroll + viewportHeight) / ROW_HEIGHT) + OVERSCAN_ROWS
    );

    const visibleRows: number[] = [];
    for (let r = startRow; r <= endRow; r++) {
      visibleRows.push(r);
    }

    return (
      <div
        ref={containerRef}
        className="emoji-picker-grid-scroll"
        onScroll={handleScroll}
        onMouseLeave={() => onHoverItem(null)}
        style={{
          flex: 1,
          overflowY: 'auto',
          overflowX: 'hidden',
          position: 'relative',
          backgroundColor: isLight ? '#ffffff' : 'transparent',
        }}
      >
        {items.length === 0 ? (
          <div
            style={{
              textAlign: 'center',
              padding: '40px 10px',
              color: '#787b86',
              fontSize: '13px',
            }}
          >
            {isSearchActive ? 'No 2D stickers found' : 'No recent items'}
          </div>
        ) : (
          <div style={{ position: 'relative', width: '100%', height: `${contentHeight}px` }}>
            {visibleRows.map((rowIdx) => {
              const rowStart = rowIdx * GRID_COLS;
              const rowItems = items.slice(rowStart, rowStart + GRID_COLS);
              return (
                <div
                  key={rowIdx}
                  style={{
                    position: 'absolute',
                    top: `${GRID_PADDING + rowIdx * ROW_HEIGHT}px`,
                    left: `${GRID_PADDING}px`,
                    right: `${GRID_PADDING}px`,
                    height: `${TILE_SIZE}px`,
                    display: 'grid',
                    gridTemplateColumns: `repeat(${GRID_COLS}, 1fr)`,
                    gap: `${ROW_GAP}px`,
                  }}
                >
                  {rowItems.map((item) => (
                    <button
                      key={`${item.category}-${item.unified}-${item.id}`}
                      type="button"
                      className="emoji-grid-item"
                      onClick={() => onSelectItem(item)}
                      onMouseEnter={() => onHoverItem(item)}
                      title={item.name}
                    >
                      <EmojiGlyph item={item} size={24} useSpriteFallback={useSpriteFallback} />
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }
);

interface EmojiFooterPreviewProps {
  isLight: boolean;
  useSpriteFallback: boolean;
  subscribeHover: (cb: (item: IndexedEmoji2DItem | null) => void) => () => void;
}

const EmojiFooterPreview: React.FC<EmojiFooterPreviewProps> = React.memo(
  ({ isLight, useSpriteFallback, subscribeHover }) => {
    const [hoveredEmoji, setHoveredEmoji] = useState<IndexedEmoji2DItem | null>(null);

    useEffect(() => {
      return subscribeHover(setHoveredEmoji);
    }, [subscribeHover]);

    return (
      <div
        style={{
          height: '38px',
          flexShrink: 0,
          borderTop: isLight ? '1px solid #e0e3eb' : '1px solid #2a2e39',
          backgroundColor: isLight ? '#f8f9fd' : '#191d26',
          display: 'flex',
          alignItems: 'center',
          padding: '0 12px',
          gap: '8px',
          fontSize: '12px',
          color: '#787b86',
          overflow: 'hidden',
        }}
      >
        {hoveredEmoji ? (
          <>
            <EmojiGlyph item={hoveredEmoji} size={20} useSpriteFallback={useSpriteFallback} />
            <span
              style={{
                color: isLight ? '#131722' : '#d1d4dc',
                fontWeight: 500,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {hoveredEmoji.name}
            </span>
          </>
        ) : (
          <span>Select a 2D sticker to place on chart</span>
        )}
      </div>
    );
  }
);

export const EmojiStickerPicker: React.FC<EmojiStickerPickerProps> = ({ onSelect, onClose }) => {
  const [activeCategory, setActiveCategory] = useState<string>('Smileys & Emotion');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [useSpriteFallback, setUseSpriteFallback] = useState<boolean>(() => spriteStatus === 'error');
  const [recentUnifieds, setRecentUnifieds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('trading_recent_2d_emojis');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [chromeTheme, setChromeTheme] = useState<'light' | 'dark'>(() => (isLightChrome() ? 'light' : 'dark'));

  const hoverSubscribersRef = useRef(new Set<(item: IndexedEmoji2DItem | null) => void>());

  const emitHover = useCallback((item: IndexedEmoji2DItem | null) => {
    hoverSubscribersRef.current.forEach((cb) => cb(item));
  }, []);

  const subscribeHover = useCallback((cb: (item: IndexedEmoji2DItem | null) => void) => {
    hoverSubscribersRef.current.add(cb);
    return () => {
      hoverSubscribersRef.current.delete(cb);
    };
  }, []);

  useEffect(() => {
    preloadEmojiSprite();
    if (spriteStatus === 'error') {
      setUseSpriteFallback(true);
    }
    const handleSpriteStatus = (next: SpriteStatus) => {
      if (next === 'error') setUseSpriteFallback(true);
    };
    spriteListeners.add(handleSpriteStatus);
    return () => {
      spriteListeners.delete(handleSpriteStatus);
    };
  }, []);

  useEffect(() => {
    return subscribeChromeTheme((effective) => setChromeTheme(effective));
  }, []);

  const isLight = chromeTheme === 'light';
  const trimmedQuery = searchQuery.trim().toLowerCase();

  const filteredList = useMemo(() => {
    if (trimmedQuery) {
      return INDEXED_CATALOG.filter((item) => item.searchHaystack.includes(trimmedQuery));
    }

    if (activeCategory === 'recent') {
      const recents: IndexedEmoji2DItem[] = [];
      for (const u of recentUnifieds) {
        const found = UNIFIED_MAP.get(u);
        if (found) recents.push(found);
      }
      return recents;
    }

    return CATEGORY_MAP.get(activeCategory) ?? [];
  }, [activeCategory, trimmedQuery, recentUnifieds]);

  const handleEmojiClick = useCallback(
    (item: IndexedEmoji2DItem) => {
      const updated = [item.unified, ...recentUnifieds.filter((u) => u !== item.unified)].slice(0, 40);
      setRecentUnifieds(updated);
      try {
        localStorage.setItem('trading_recent_2d_emojis', JSON.stringify(updated));
      } catch {}

      onSelect({
        id: item.id,
        name: item.name,
        unified: item.unified,
      });
    },
    [recentUnifieds, onSelect]
  );

  // Keep reference live in module scope to preserve decoded GPU texture across reopens
  void retainedSpriteImg;

  return (
    <div
      className="custom-emoji-picker-container"
      data-light={isLight ? 'true' : undefined}
      style={{
        width: '350px',
        maxWidth: '90vw',
        height: '460px',
        maxHeight: 'calc(100vh - 60px)',
        backgroundColor: isLight ? '#ffffff' : '#1e222d',
        border: isLight ? '1px solid #e0e3eb' : '1px solid #2a2e39',
        borderRadius: '8px',
        boxShadow: isLight ? '0 8px 32px rgba(0, 0, 0, 0.12)' : '0 8px 32px rgba(0, 0, 0, 0.75)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        userSelect: 'none',
        fontFamily: "'Rubik', sans-serif",
        color: isLight ? '#131722' : '#d1d4dc',
        boxSizing: 'border-box',
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Top Header / Search */}
      <div
        style={{
          padding: '10px 12px 8px 12px',
          borderBottom: isLight ? '1px solid #e0e3eb' : '1px solid #2a2e39',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          backgroundColor: isLight ? '#f8f9fd' : '#191d26',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div
            style={{
              fontSize: '13px',
              fontWeight: 600,
              color: isLight ? '#131722' : '#f0f3fa',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <span>2D Emojis & Stickers</span>
          </div>
          {onClose && (
            <button
              type="button"
              className="emoji-picker-close-btn"
              onClick={onClose}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#787b86',
                cursor: 'pointer',
                padding: '2px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: '4px',
              }}
            >
              <X size={16} />
            </button>
          )}
        </div>

        {/* Search Bar */}
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <Search size={14} style={{ position: 'absolute', left: '10px', color: '#787b86', pointerEvents: 'none' }} />
          <input
            type="text"
            className="emoji-picker-search-input"
            placeholder="Search 2D stickers..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              width: '100%',
              height: '32px',
              backgroundColor: isLight ? '#ffffff' : '#131722',
              border: isLight ? '1px solid #e0e3eb' : '1px solid #2a2e39',
              borderRadius: '4px',
              padding: '0 28px 0 30px',
              color: isLight ? '#131722' : '#d1d4dc',
              fontSize: '12px',
              outline: 'none',
              transition: 'border-color 0.15s',
            }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              style={{
                position: 'absolute',
                right: '8px',
                background: 'transparent',
                border: 'none',
                color: '#787b86',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 0,
              }}
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Category Tabs Bar */}
      {!trimmedQuery && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '2px',
            padding: '4px 8px',
            backgroundColor: isLight ? '#f8f9fd' : '#191d26',
            borderBottom: isLight ? '1px solid #e0e3eb' : '1px solid #2a2e39',
            overflowX: 'auto',
            scrollbarWidth: 'none',
            flexShrink: 0,
          }}
        >
          {CATEGORIES.map((cat) => {
            const IconComp = cat.icon;
            const isActive = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                className={`emoji-cat-btn${isActive ? ' is-active' : ''}`}
                onClick={() => setActiveCategory(cat.id)}
                title={cat.label}
              >
                <IconComp size={15} />
              </button>
            );
          })}
        </div>
      )}

      {/* Virtualized Emoji Grid */}
      <VirtualEmojiGrid
        items={filteredList}
        isLight={isLight}
        isSearchActive={Boolean(trimmedQuery)}
        useSpriteFallback={useSpriteFallback}
        onSelectItem={handleEmojiClick}
        onHoverItem={emitHover}
      />

      {/* Isolated Footer Preview Bar */}
      <EmojiFooterPreview
        isLight={isLight}
        useSpriteFallback={useSpriteFallback}
        subscribeHover={subscribeHover}
      />
    </div>
  );
};
