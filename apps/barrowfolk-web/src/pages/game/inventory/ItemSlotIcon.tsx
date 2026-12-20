import type { EquipmentSlot, WeaponType } from '@average.dev/barrowfolk-shared';

export type ItemIconKey = WeaponType | EquipmentSlot;

export interface ItemSlotIconProps {
  iconKey: ItemIconKey;
  color: string;
  size?: number;
  thumbnailUrl?: string;
  label?: string;
  dimmed?: boolean;
}

export function ItemSlotIcon({
  iconKey,
  color,
  size = 28,
  thumbnailUrl,
  label,
  dimmed = false,
}: ItemSlotIconProps) {
  if (thumbnailUrl) {
    return (
      <img
        src={thumbnailUrl}
        alt={label ?? iconKey}
        draggable={false}
        style={{
          width: `${size}px`,
          height: `${size}px`,
          objectFit: 'contain',
          opacity: dimmed ? 0.52 : 1,
          filter: dimmed ? 'grayscale(0.45) contrast(1.08)' : 'none',
          pointerEvents: 'none',
          userSelect: 'none',
        }}
      />
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {renderIconPath(iconKey, color)}
    </svg>
  );
}

function renderIconPath(iconKey: ItemIconKey, color: string) {
  switch (iconKey) {
    case 'sword':
      return (
        <>
          <path
            d="M19.5 4.5 16.2 4.8 8.8 12.2l3 3 7.4-7.4.3-3.3z"
            fill={color}
            fillOpacity={0.2}
          />
          <path d="M18.2 5.8 10.6 13.4" strokeWidth={1.2} strokeOpacity={0.55} />
          <path d="M6.8 11.8 12.2 17.2" strokeWidth={2.2} />
          <path d="M8.5 15.5 4.8 19.2" strokeWidth={2.2} />
          <circle cx="4.4" cy="19.6" r="1.25" fill={color} stroke="none" />
        </>
      );
    case 'bow':
      return (
        <>
          <path d="M15.5 3.5c-6.2 3.2-6.2 13.8 0 17" strokeWidth={2} />
          <path d="M15.5 3.5v17" strokeOpacity={0.65} strokeWidth={1.2} />
          <path d="M6.5 12h12.5" strokeWidth={1.7} />
          <path d="M16.5 9.8 19.5 12l-3 2.2" />
        </>
      );
    case 'unarmed':
      // Crossed medieval sword + bow emblem representing the weapon slot.
      return (
        <>
          {/* Curved bow and string */}
          <path
            d="M6.2 4.2c-3.8 4.4-3.8 11.2 0 15.6"
            strokeWidth={1.85}
          />
          <path
            d="M6.2 4.2 6.2 19.8"
            strokeWidth={1.15}
            strokeOpacity={0.6}
          />
          {/* Diagonal broadsword */}
          <path
            d="M20.2 3.8 17.4 4.1 10.2 11.3l2.5 2.5 7.2-7.2.3-2.8z"
            fill={color}
            fillOpacity={0.18}
          />
          <path d="M8.4 10.6 13.4 15.6" strokeWidth={2} />
          <path d="M10.1 13.9 6.8 17.2" strokeWidth={2} />
          <circle cx="6.2" cy="17.8" r="1.15" fill={color} stroke="none" />
        </>
      );
    case 'hood':
      return (
        <>
          <path d="M5 19c0-5 2-12 7-14 5 2 7 9 7 14l-3.5-2.5L12 18l-3.5-1.5L5 19z" />
          <path d="M9.2 12.2c.8-1.8 4.8-1.8 5.6 0-.4 2-1.4 3.3-2.8 3.3s-2.4-1.3-2.8-3.3z" fill={color} fillOpacity={0.2} />
        </>
      );
    case 'shoulderArmor':
      return (
        <>
          <path d="M3.5 13c0-3.5 2.5-6 6-6 2 0 3 1.5 2.5 4-.5 2.5-3.2 4.5-6.5 4.5-1.2 0-2-1-2-2.5z" fill={color} fillOpacity={0.2} />
          <path d="M20.5 13c0-3.5-2.5-6-6-6-2 0-3 1.5-2.5 4 .5 2.5 3.2 4.5 6.5 4.5 1.2 0 2-1 2-2.5z" fill={color} fillOpacity={0.2} />
          <path d="M9.5 7h5" />
        </>
      );
    case 'armArmor':
      return (
        <>
          <path d="M8 5h8l1.5 6-2 8h-7l-2-8L8 5z" fill={color} fillOpacity={0.18} />
          <path d="M7.5 11h9" />
          <path d="M8.5 15h7" />
        </>
      );
    case 'armGuard':
      return (
        <>
          <path d="M7 6h10l-1.2 12H8.2L7 6z" fill={color} fillOpacity={0.2} />
          <path d="M7.5 10h9" />
          <path d="M8 14h8" />
          <circle cx="12" cy="12" r="1.2" fill={color} stroke="none" />
        </>
      );
    case 'kneeGuard':
      return (
        <>
          <path d="M7 7c0-2 2.2-3 5-3s5 1 5 3v6c0 3.5-2.2 6.5-5 7-2.8-.5-5-3.5-5-7V7z" fill={color} fillOpacity={0.2} />
          <path d="M8 11h8" />
        </>
      );
    case 'shinCloth':
      return (
        <>
          <path d="M8 4h8v16H8z" fill={color} fillOpacity={0.15} />
          <path d="M8 7l8 3" />
          <path d="M8 12l8 3" />
          <path d="M8 17l8 2" />
        </>
      );
    case 'shirt':
      return (
        <path
          d="M8 5l4 2 4-2 4 3-2.5 3.5L16 10v10H8V10l-1.5 1.5L4 8l4-3z"
          fill={color}
          fillOpacity={0.18}
        />
      );
    case 'pants':
      return (
        <path
          d="M7 4h10l1.5 16h-4.5L12 11l-2 9H5.5L7 4z"
          fill={color}
          fillOpacity={0.18}
        />
      );
    case 'belt':
      return (
        <>
          <rect x="3" y="9" width="18" height="6" rx="1.5" fill={color} fillOpacity={0.18} />
          <rect x="9.5" y="8" width="5" height="8" rx="1" />
          <path d="M12 10.5v3" />
        </>
      );
    case 'shoes':
      return (
        <>
          <path
            d="M5 10h5l1 5 6.5 1.5c1 .2 1.5 1 1.5 2V20H4v-5c0-2 .4-3.8 1-5z"
            fill={color}
            fillOpacity={0.2}
          />
          <path d="M4 18h15" />
        </>
      );
  }
}
