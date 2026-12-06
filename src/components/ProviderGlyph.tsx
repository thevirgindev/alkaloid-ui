import { ProviderId } from '../model/types';

interface ProviderGlyphProps {
  providerId: ProviderId;
  size?: number;
  className?: string;
}

export function ProviderGlyph({
  providerId,
  size = 13,
  className = '',
}: ProviderGlyphProps) {
  switch (providerId) {
    case 'anthropic':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
          className={`shrink-0 ${className}`}
        >
          <path
            d="M5.2 13L8.2 3.2h1.5L12.7 13h-1.45l-.72-2.45H7.36L6.64 13H5.2Zm2.56-3.7h2.38L8.95 5.3 7.76 9.3ZM3.3 13L6.25 3.2h1.32L4.62 13H3.3Z"
            fill="currentColor"
          />
        </svg>
      );
    case 'openai':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
          className={`shrink-0 ${className}`}
        >
          <circle cx="8" cy="8" r="5.5" stroke="currentColor" strokeWidth="1.3" />
          <path
            d="M8 2.5v3.2M12.76 5.25L10 6.85M12.76 10.75L10 9.15M8 13.5v-3.2M3.24 10.75L6 9.15M3.24 5.25L6 6.85"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'google':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
          className={`shrink-0 ${className}`}
        >
          <path
            d="M8 2.2c.65 2.75 3.05 5.15 5.8 5.8-2.75.65-5.15 3.05-5.8 5.8-.65-2.75-3.05-5.15-5.8-5.8 2.75-.65 5.15-3.05 5.8-5.8Z"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'deepseek':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
          className={`shrink-0 ${className}`}
        >
          <path
            d="M2.6 9.5c1.3-3.4 4.2-5.4 8.2-5.3 1.2.03 2.1.42 2.6 1.05-.9.35-1.55.98-1.9 1.85 1.15.2 1.85.88 1.9 1.95-.95 1.85-3.15 2.95-5.95 2.95-2.25 0-4.05-.9-4.85-2.5Z"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeLinejoin="round"
          />
          <circle cx="9.6" cy="7.1" r="0.8" fill="currentColor" />
        </svg>
      );
    case 'ollama':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
          className={`shrink-0 ${className}`}
        >
          <rect
            x="3"
            y="4"
            width="10"
            height="8.5"
            rx="3.2"
            stroke="currentColor"
            strokeWidth="1.3"
          />
          <circle cx="6.2" cy="8" r="0.9" fill="currentColor" />
          <circle cx="9.8" cy="8" r="0.9" fill="currentColor" />
        </svg>
      );
    case 'openrouter':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
          className={`shrink-0 ${className}`}
        >
          <circle cx="4" cy="8" r="1.6" stroke="currentColor" strokeWidth="1.25" />
          <circle cx="12" cy="4.5" r="1.5" stroke="currentColor" strokeWidth="1.25" />
          <circle cx="12" cy="11.5" r="1.5" stroke="currentColor" strokeWidth="1.25" />
          <path
            d="M5.5 7.4L10.5 5M5.5 8.6L10.5 11"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeLinecap="round"
          />
        </svg>
      );
  }
}
