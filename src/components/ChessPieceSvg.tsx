import type { Color, PieceType } from '../chess/types';

interface ChessPieceSvgProps {
  readonly type: PieceType;
  readonly color: Color;
  readonly size?: number;
  readonly className?: string;
}

/**
 * High-contrast Staunton vector pieces calibrated for both Ivory and Dark Slate Marble squares:
 * - White pieces: crisp Alabaster Ivory fill with deep charcoal ink outline & warm gold trim
 * - Black pieces: deep Obsidian fill with crisp champagne-ivory outer stroke & gold interior highlights
 */
export function ChessPieceSvg({ type, color, size = 44, className = '' }: ChessPieceSvgProps) {
  const isWhite = color === 'w';
  const fill = isWhite ? '#FFFBF2' : '#151820';
  const stroke = isWhite ? '#171A21' : '#EFE8DB';
  const detail = isWhite ? '#9C7B43' : '#D5B572';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 45 45"
      className={`select-none pointer-events-none ${className}`}
      aria-hidden="true"
    >
      {type === 'p' && (
        <g stroke={stroke} strokeWidth="1.95" strokeLinejoin="round" strokeLinecap="round">
          <circle cx="22.5" cy="14" r="4.9" fill={fill} />
          <path
            d="M17.5 21.5c1.6-2 8.4-2 10 0-1.4 3.4-.8 7.5 2.5 11H15c3.3-3.5 3.9-7.6 2.5-11z"
            fill={fill}
          />
          <rect x="12" y="33" width="21" height="4.4" rx="1.6" fill={fill} />
          <line x1="15.5" y1="35.2" x2="29.5" y2="35.2" stroke={detail} strokeWidth="1.4" />
        </g>
      )}
      {type === 'r' && (
        <g stroke={stroke} strokeWidth="1.95" strokeLinejoin="round" strokeLinecap="round">
          <path
            d="M12 10h4v3.5h4.5V10h4v3.5H29V10h4v7.5l-2.8 2.5v11.5l3 2.5v3.5H11.8V34l3-2.5V20L12 17.5V10z"
            fill={fill}
          />
          <line x1="15" y1="20" x2="30" y2="20" stroke={detail} strokeWidth="1.45" />
          <line x1="15" y1="31.5" x2="30" y2="31.5" stroke={detail} strokeWidth="1.45" />
        </g>
      )}
      {type === 'n' && (
        <g stroke={stroke} strokeWidth="1.95" strokeLinejoin="round" strokeLinecap="round">
          <path
            d="M14.5 33.5c.8-5.5 2.2-9.5 4.2-12.5-2.6 1-5 1.8-6.4 1-1.3-.8-1-2.8.5-4.3 2.4-2.5 4.8-5.4 6.2-8.2l2.3-1.5 1.5 2.2c4.4.4 7.7 3.6 8.4 8.8.7 5.2-.3 10-1.4 14.5H14.5z"
            fill={fill}
          />
          <circle cx="19.5" cy="14.5" r="1.35" fill={detail} stroke="none" />
          <rect x="11.5" y="33.5" width="22" height="4.2" rx="1.6" fill={fill} />
          <line x1="15" y1="35.6" x2="30" y2="35.6" stroke={detail} strokeWidth="1.35" />
        </g>
      )}
      {type === 'b' && (
        <g stroke={stroke} strokeWidth="1.95" strokeLinejoin="round" strokeLinecap="round">
          <circle cx="22.5" cy="8.5" r="2.3" fill={fill} />
          <path
            d="M22.5 11.2c5.4 3.4 7.5 8.8 5.2 14.3H17.3c-2.3-5.5-.2-10.9 5.2-14.3z"
            fill={fill}
          />
          <path d="M16.5 25.5h12l2.5 7.5H14l2.5-7.5z" fill={fill} />
          <path d="M22.5 15v5M20 17.5h5" stroke={detail} strokeWidth="1.7" />
          <rect x="11.5" y="33.5" width="22" height="4.2" rx="1.6" fill={fill} />
        </g>
      )}
      {type === 'q' && (
        <g stroke={stroke} strokeWidth="1.95" strokeLinejoin="round" strokeLinecap="round">
          <circle cx="9.5" cy="13" r="2.1" fill={fill} />
          <circle cx="15.5" cy="10" r="2.1" fill={fill} />
          <circle cx="22.5" cy="8.5" r="2.2" fill={fill} />
          <circle cx="29.5" cy="10" r="2.1" fill={fill} />
          <circle cx="35.5" cy="13" r="2.1" fill={fill} />
          <path
            d="M10.5 15l4.2 11 1.6-13.5 4.2 12 2-13.5 2 13.5 4.2-12 1.6 13.5 4.2-11-3.3 18H13.8l-3.3-18z"
            fill={fill}
          />
          <line x1="15.5" y1="29.8" x2="29.5" y2="29.8" stroke={detail} strokeWidth="1.45" />
          <rect x="11.5" y="33.5" width="22" height="4.2" rx="1.6" fill={fill} />
        </g>
      )}
      {type === 'k' && (
        <g stroke={stroke} strokeWidth="1.95" strokeLinejoin="round" strokeLinecap="round">
          <path d="M22.5 5.8v6.7M19.3 9h6.4" stroke={detail} strokeWidth="2.3" />
          <path
            d="M15.5 26.5c-4.5-3.4-5.2-9.5-1.5-12.5 3.2-2.6 7-1 8.5 2 1.5-3 5.3-4.6 8.5-2 3.7 3 3 9.1-1.5 12.5l1.5 6.8H14l1.5-6.8z"
            fill={fill}
          />
          <line x1="15.5" y1="29.5" x2="29.5" y2="29.5" stroke={detail} strokeWidth="1.5" />
          <rect x="11.5" y="33.5" width="22" height="4.2" rx="1.6" fill={fill} />
        </g>
      )}
    </svg>
  );
}
