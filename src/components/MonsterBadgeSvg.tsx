import type { MonsterId } from '../game/types';

interface MonsterBadgeSvgProps {
  monsterId: MonsterId;
  size?: number;
}

export function MonsterBadgeSvg({ monsterId, size = 36 }: MonsterBadgeSvgProps) {
  if (monsterId === 'lizzie') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
        <rect x="4" y="4" width="40" height="40" rx="8" fill="#0d1321" stroke="#22d3ee" strokeWidth="2" />
        <path d="M12 16 L6 22 L12 26 Z" fill="#22d3ee" stroke="#090b12" strokeWidth="2" />
        <rect x="13" y="13" width="24" height="22" rx="4" fill="#15803d" stroke="#090b12" strokeWidth="2.5" />
        <rect x="17" y="25" width="18" height="8" rx="2" fill="#bef264" />
        <rect x="25" y="17" width="8" height="4" fill="#fef08a" />
        <rect x="29" y="18" width="3" height="3" fill="#090b12" />
      </svg>
    );
  }
  if (monsterId === 'ralph') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
        <rect x="4" y="4" width="40" height="40" rx="8" fill="#0d1321" stroke="#ef4444" strokeWidth="2" />
        <polygon points="14,16 18,7 22,16" fill="#475569" stroke="#090b12" strokeWidth="2" />
        <polygon points="26,16 30,7 34,16" fill="#475569" stroke="#090b12" strokeWidth="2" />
        <rect x="13" y="15" width="22" height="21" rx="4" fill="#475569" stroke="#090b12" strokeWidth="2.5" />
        <rect x="18" y="26" width="15" height="8" rx="2" fill="#cbd5e1" />
        <rect x="23" y="19" width="8" height="4" fill="#fef08a" />
        <rect x="27" y="20" width="3" height="3" fill="#090b12" />
      </svg>
    );
  }
  if (monsterId === 'boris') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
        <rect x="4" y="4" width="40" height="40" rx="8" fill="#0d1321" stroke="#fb7185" strokeWidth="2" />
        <rect x="12" y="12" width="24" height="24" rx="6" fill="#6d28d9" stroke="#090b12" strokeWidth="2.5" />
        <circle cx="26" cy="22" r="6" fill="#fb7185" stroke="#090b12" strokeWidth="2" />
        <circle cx="27" cy="22" r="2.5" fill="#090b12" />
        <rect x="18" y="30" width="14" height="4" rx="1" fill="#c4b5fd" />
      </svg>
    );
  }
  if (monsterId === 'curtis') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
        <rect x="4" y="4" width="40" height="40" rx="8" fill="#0d1321" stroke="#a3e635" strokeWidth="2" />
        <polygon points="28,15 39,7 34,19" fill="#a3e635" stroke="#090b12" strokeWidth="2" />
        <rect x="12" y="15" width="23" height="21" rx="6" fill="#0e7490" stroke="#090b12" strokeWidth="2.5" />
        <rect x="16" y="27" width="15" height="6" rx="2" fill="#67e8f9" />
        <rect x="23" y="19" width="8" height="5" fill="#a3e635" />
        <rect x="28" y="20" width="3" height="3" fill="#090b12" />
      </svg>
    );
  }
  if (monsterId === 'ruby') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
        <rect x="4" y="4" width="40" height="40" rx="8" fill="#0d1321" stroke="#fbbf24" strokeWidth="2" />
        <line x1="18" y1="15" x2="11" y2="7" stroke="#fbbf24" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="29" y1="15" x2="36" y2="7" stroke="#fbbf24" strokeWidth="2.5" strokeLinecap="round" />
        <rect x="12" y="14" width="24" height="22" rx="5" fill="#b91c1c" stroke="#090b12" strokeWidth="2.5" />
        <rect x="17" y="27" width="16" height="5" rx="2" fill="#fca5a5" />
        <rect x="23" y="18" width="8" height="4" fill="#fef08a" />
        <rect x="27" y="19" width="3" height="3" fill="#090b12" />
      </svg>
    );
  }
  // George-X
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <rect x="4" y="4" width="40" height="40" rx="8" fill="#0d1321" stroke="#f59e0b" strokeWidth="2" />
      <rect x="12" y="13" width="24" height="23" rx="5" fill="#7c4a2d" stroke="#090b12" strokeWidth="2.5" />
      <rect x="16" y="22" width="18" height="12" rx="3" fill="#d6a57a" />
      <rect x="23" y="17" width="8" height="4" fill="#fef08a" />
      <rect x="27" y="18" width="3" height="3" fill="#090b12" />
    </svg>
  );
}
