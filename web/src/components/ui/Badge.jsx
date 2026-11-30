import React from 'react';
import { formatEnumLabel } from '../../lib/format';

const STATUS_MAP = {
  AVAILABLE: { bg: '#ECFDF3', fg: '#15803D', border: '#BBF7D0' },
  HEALTHY: { bg: '#ECFDF3', fg: '#15803D', border: '#BBF7D0' },
  NORMAL: { bg: '#ECFDF3', fg: '#15803D', border: '#BBF7D0' },
  ACTIVE: { bg: '#ECFDF3', fg: '#15803D', border: '#BBF7D0' },
  ACCEPTED: { bg: '#ECFDF3', fg: '#15803D', border: '#BBF7D0' },
  COMPLETED: { bg: '#ECFDF3', fg: '#15803D', border: '#BBF7D0' },
  ROUTINE: { bg: '#ECFDF3', fg: '#15803D', border: '#BBF7D0' },

  RESERVED: { bg: '#F0F9FF', fg: '#0369A1', border: '#BAE6FD' },
  REPLAY: { bg: '#F0F9FF', fg: '#0369A1', border: '#BAE6FD' },

  CLEANING: { bg: '#FFFBEB', fg: '#B45309', border: '#FDE68A' },
  PENDING: { bg: '#FFFBEB', fg: '#B45309', border: '#FDE68A' },
  ELEVATED: { bg: '#FFFBEB', fg: '#B45309', border: '#FDE68A' },
  URGENT: { bg: '#FFFBEB', fg: '#B45309', border: '#FDE68A' },
  HIGH: { bg: '#FFF2EC', fg: '#C23D00', border: '#FFCBB3' },
  MAINTENANCE: { bg: '#FFFBEB', fg: '#B45309', border: '#FDE68A' },

  OCCUPIED: { bg: '#FEF2F2', fg: '#DC2626', border: '#FECACA' },
  CRITICAL: { bg: '#FEF2F2', fg: '#DC2626', border: '#FECACA' },
  EMERGENCY: { bg: '#FEF2F2', fg: '#DC2626', border: '#FECACA' },
  REJECTED: { bg: '#FEF2F2', fg: '#DC2626', border: '#FECACA' },
  OUT_OF_SERVICE: { bg: '#FEF2F2', fg: '#DC2626', border: '#FECACA' },

  CANCELLED: { bg: '#F0EFED', fg: '#605D52', border: '#D6D3D1' },
  EXPIRED: { bg: '#F0EFED', fg: '#605D52', border: '#D6D3D1' },
};

export function Badge({ status, label, children, className = '' }) {
  const key = String(status || '').toUpperCase();
  const palette = STATUS_MAP[key] || {
    bg: '#F0EFED',
    fg: '#292524',
    border: '#D6D3D1',
  };

  const displayText = label || children || formatEnumLabel(key);

  return (
    <span
      className={`font-mono-data inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider whitespace-nowrap ${className}`}
      style={{
        backgroundColor: palette.bg,
        color: palette.fg,
        border: `1px solid ${palette.border}`,
      }}
    >
      <span
        className="w-1.5 h-1.5 rounded-full shrink-0"
        style={{ backgroundColor: palette.fg }}
        aria-hidden="true"
      />
      {displayText}
    </span>
  );
}
