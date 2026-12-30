import type { ClassificationCode } from '../chess/types';
import { CLASSIFICATION_META } from '../engine/classifier';

interface ClassificationIconProps {
  readonly code: ClassificationCode;
  readonly size?: number;
  readonly className?: string;
}

/**
 * 12 original vector SVG icons for move classifications (Section 6.1 & 6.2).
 * Each category has a distinct geometric silhouette so state is never conveyed by hue alone.
 */
export function ClassificationIcon({ code, size = 18, className = '' }: ClassificationIconProps) {
  const meta = CLASSIFICATION_META[code];

  const renderGlyph = () => {
    switch (code) {
      case 'forced':
        return (
          <path
            d="M5 12h12m0 0-4-4m4 4-4 4"
            stroke={meta.textColorHex}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        );
      case 'mate':
        return (
          <path
            d="M5 16l2-7 5 3 5-3 2 7H5zm2 3h10"
            stroke={meta.textColorHex}
            strokeWidth="2"
            strokeLinejoin="round"
            fill="none"
          />
        );
      case 'book':
        return (
          <path
            d="M5 6.5c2 0 4.5.5 7 2 2.5-1.5 5-2 7-2v11c-2 0-4.5.5-7 2-2.5-1.5-5-2-7-2v-11zm7 2v11"
            stroke={meta.textColorHex}
            strokeWidth="1.9"
            strokeLinejoin="round"
            fill="none"
          />
        );
      case 'brilliant':
        return (
          <path
            d="M12 3.5 14.8 9.2 20.5 12l-5.7 2.8L12 20.5l-2.8-5.7L3.5 12l5.7-2.8L12 3.5z"
            stroke={meta.textColorHex}
            strokeWidth="1.9"
            strokeLinejoin="round"
            fill="none"
          />
        );
      case 'great':
        return (
          <g stroke={meta.textColorHex} strokeWidth="2.3" strokeLinecap="round">
            <line x1="12" y1="5.5" x2="12" y2="14" />
            <circle cx="12" cy="18" r="1.2" fill={meta.textColorHex} stroke="none" />
          </g>
        );
      case 'best':
        return (
          <path
            d="M12 4.5 14.3 9.2 19.5 10l-3.7 3.6.9 5.2-4.7-2.5-4.7 2.5.9-5.2L4.5 10l5.2-.8L12 4.5z"
            stroke={meta.textColorHex}
            strokeWidth="1.8"
            strokeLinejoin="round"
            fill="none"
          />
        );
      case 'excellent':
        return (
          <path
            d="M5.5 12.5 10 17l8.5-9.5"
            stroke={meta.textColorHex}
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        );
      case 'good':
        return (
          <circle
            cx="12"
            cy="12"
            r="4.5"
            stroke={meta.textColorHex}
            strokeWidth="2.2"
            fill="none"
          />
        );
      case 'inaccuracy':
        return (
          <path
            d="M9.2 9.2a2.8 2.8 0 0 1 5.4.9c0 1.8-2.6 2.2-2.6 4m0 3.4h.01"
            stroke={meta.textColorHex}
            strokeWidth="2.2"
            strokeLinecap="round"
            fill="none"
          />
        );
      case 'miss':
        return (
          <g stroke={meta.textColorHex} strokeWidth="2.1" fill="none">
            <circle cx="12" cy="12" r="6.5" />
            <line x1="7.5" y1="16.5" x2="16.5" y2="7.5" />
          </g>
        );
      case 'mistake':
        return (
          <path
            d="M12 5 19 18H5L12 5zm0 5v3.5m0 2.5h.01"
            stroke={meta.textColorHex}
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        );
      case 'blunder':
        return (
          <path
            d="M7.5 7.5 16.5 16.5m0-9-9 9"
            stroke={meta.textColorHex}
            strokeWidth="2.4"
            strokeLinecap="round"
            fill="none"
          />
        );
    }
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={`shrink-0 ${className}`}
      role="img"
      aria-label={meta.labelEs}
    >
      <rect x="1" y="1" width="22" height="22" rx="5" fill={meta.colorHex} />
      {renderGlyph()}
    </svg>
  );
}

interface BotEmblemProps {
  readonly avatarAssetId: string;
  readonly elo: number;
  readonly size?: number;
}

/**
 * Original geometric SVG emblems for the 12 fictional bots (Assumption A-08).
 */
export function BotEmblem({ avatarAssetId, elo, size = 38 }: BotEmblemProps) {
  const accent =
    elo >= 2400
      ? '#E2BC72'
      : elo >= 1700
        ? '#93C5FD'
        : elo >= 1100
          ? '#6EE7B7'
          : '#CBD5E1';

  const bg =
    elo >= 2400
      ? '#262018'
      : elo >= 1700
        ? '#1A2433'
        : elo >= 1100
          ? '#182924'
          : '#21252E';

  const renderSymbol = () => {
    switch (avatarAssetId) {
      case 'emblem_sprout':
        return <path d="M18 28V16m0 0c-5 0-8-3-8-7 5 0 8 3 8 7zm0 3c4 0 7-2.5 7-6-4 0-7 2.5-7 6z" stroke={accent} strokeWidth="2" fill="none" strokeLinecap="round" />;
      case 'emblem_corner':
        return <path d="M10 26V10h16M14 22l10-10" stroke={accent} strokeWidth="2.1" fill="none" strokeLinecap="round" strokeLinejoin="round" />;
      case 'emblem_gambit':
        return <path d="M10 24 26 10m0 0h-8m8 0v8M10 14l6 6" stroke={accent} strokeWidth="2.1" fill="none" strokeLinecap="round" strokeLinejoin="round" />;
      case 'emblem_pawn':
        return <g stroke={accent} strokeWidth="2" fill="none"><circle cx="18" cy="12" r="3.5" /><path d="M13 26h10l-2-9h-6l-2 9z" strokeLinejoin="round" /></g>;
      case 'emblem_spark':
        return <path d="M19 8 11 19h6l-1 9 9-12h-6l0-8z" stroke={accent} strokeWidth="2" fill="none" strokeLinejoin="round" />;
      case 'emblem_clock':
        return <g stroke={accent} strokeWidth="2" fill="none"><circle cx="18" cy="18" r="9" /><path d="M18 13v5l3.5 2.5" strokeLinecap="round" /></g>;
      case 'emblem_bishop':
        return <path d="M18 8c4 4 6 8 6 12H12c0-4 2-8 6-12zm-5 15h10M15 15l6-4" stroke={accent} strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />;
      case 'emblem_architect':
        return <g stroke={accent} strokeWidth="1.9" fill="none"><rect x="10" y="10" width="16" height="16" rx="1" /><line x1="18" y1="10" x2="18" y2="26" /><line x1="10" y1="18" x2="26" y2="18" /></g>;
      case 'emblem_storm':
        return <path d="M10 16c2-5 14-5 16 0M12 21c3-3 9-3 12 0M18 11v15" stroke={accent} strokeWidth="2" fill="none" strokeLinecap="round" />;
      case 'emblem_oracle':
        return <g stroke={accent} strokeWidth="2" fill="none"><path d="M8 18s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z" /><circle cx="18" cy="18" r="2.8" /></g>;
      case 'emblem_specter':
        return <path d="M18 8 26 18 18 28 10 18 18 8zm0 5 4 5-4 5-4-5 4-5z" stroke={accent} strokeWidth="1.9" fill="none" strokeLinejoin="round" />;
      default:
        return <g stroke={accent} strokeWidth="2" fill="none"><polygon points="18,7 27,13 27,23 18,29 9,23 9,13" /><circle cx="18" cy="18" r="3.5" /></g>;
    }
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      className="shrink-0 rounded-lg border border-white/10"
      aria-hidden="true"
    >
      <rect x="0" y="0" width="36" height="36" rx="8" fill={bg} />
      {renderSymbol()}
    </svg>
  );
}
