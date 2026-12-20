import type { ComponentChildren } from 'preact';
import type { WeatherKind } from '../data/weather';

interface IconProps {
  size?: number;
  class?: string;
}

function Svg({ size = 24, children, ...rest }: IconProps & { children: ComponentChildren; fill?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={rest.fill ?? 'none'}
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      class={rest.class}
    >
      {children}
    </svg>
  );
}

export const IconBack = (p: IconProps) => (
  <Svg {...p}>
    <path d="M15 5l-7 7 7 7" />
  </Svg>
);

export const IconPlay = (p: IconProps) => (
  <Svg {...p} fill="currentColor">
    <path d="M7 4.5v15l12.5-7.5z" />
  </Svg>
);

export const IconPause = (p: IconProps) => (
  <Svg {...p} fill="currentColor">
    <rect x="6" y="5" width="4" height="14" rx="1" />
    <rect x="14" y="5" width="4" height="14" rx="1" />
  </Svg>
);

export const IconPencil = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 013 3L8 18.5z" />
    <path d="M14.5 6l3.5 3.5" />
  </Svg>
);

export const IconUndo = (p: IconProps) => (
  <Svg {...p}>
    <path d="M8 5L3 10l5 5" />
    <path d="M3 10h11a6 6 0 010 12h-3" />
  </Svg>
);

export const IconRedo = (p: IconProps) => (
  <Svg {...p}>
    <path d="M16 5l5 5-5 5" />
    <path d="M21 10H10a6 6 0 000 12h3" />
  </Svg>
);

export const IconEraser = (p: IconProps) => (
  <Svg {...p}>
    <path d="M8.5 19.5l-5-5a1.5 1.5 0 010-2.1l8.9-8.9a1.5 1.5 0 012.1 0l6 6a1.5 1.5 0 010 2.1L13 19.5z" />
    <path d="M8 9l7 7" />
    <path d="M8.5 19.5H21" />
  </Svg>
);

export const IconMove = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3v18M3 12h18" />
    <path d="M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" />
  </Svg>
);

export const IconTrash = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 7h16M10 3h4M6 7l1 13h10l1-13M10 11v6M14 11v6" />
  </Svg>
);

export const IconBulb = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9 18h6M10 21h4" />
    <path d="M12 3a6 6 0 00-3.6 10.8c.6.5 1 1.3 1.1 2.2h5c.1-.9.5-1.7 1.1-2.2A6 6 0 0012 3z" />
  </Svg>
);

export const IconGauge = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 16a8 8 0 1116 0" />
    <path d="M12 16l4-6" />
    <circle cx="12" cy="16" r="1.2" fill="currentColor" />
  </Svg>
);

/** A bar pulled apart, and a bar pushed together. */
export const IconPushPull = (p: IconProps) => (
  <Svg {...p}>
    <path d="M10 7H3.5M6.2 4.3L3.5 7l2.7 2.7M14 7h6.5M17.8 4.3L20.5 7l-2.7 2.7" />
    <path d="M3.5 17H10M7.3 14.3L10 17l-2.7 2.7M20.5 17H14M16.7 14.3L14 17l2.7 2.7" />
  </Svg>
);

export const IconArrows = (p: IconProps) => (
  <Svg {...p}>
    <path d="M7 4v13M3.5 13.5L7 17l3.5-3.5" />
    <path d="M17 20V7M13.5 10.5L17 7l3.5 3.5" />
  </Svg>
);

export const IconGear = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" />
  </Svg>
);

export const IconBook = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 5.5A2.5 2.5 0 016.5 3H20v15H6.5A2.5 2.5 0 004 20.5z" />
    <path d="M4 20.5A2.5 2.5 0 016.5 18H20v3H6.5" />
    <path d="M9 8h7M9 12h5" />
  </Svg>
);

export const IconStar = (p: IconProps & { filled?: boolean }) => (
  <Svg size={p.size} class={p.class} fill={p.filled ? 'currentColor' : 'none'}>
    <path d="M12 3l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 16.9l-5.4 2.9 1.1-6.1L3.2 9.4l6.1-.8z" />
  </Svg>
);

export const IconLock = (p: IconProps) => (
  <Svg {...p}>
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V8a4 4 0 018 0v3" />
  </Svg>
);

export const IconCheck = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Svg>
);

export const IconClose = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Svg>
);

export const IconTarget = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 9V5a1 1 0 011-1h4M15 4h4a1 1 0 011 1v4M20 15v4a1 1 0 01-1 1h-4M9 20H5a1 1 0 01-1-1v-4" />
  </Svg>
);

export const IconMirror = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3v18" stroke-dasharray="2 3" />
    <path d="M9 7l-6 10h6zM15 7l6 10h-6z" />
  </Svg>
);

export const IconSound = (p: IconProps & { off?: boolean }) => (
  <Svg size={p.size} class={p.class}>
    <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" />
    {p.off ? <path d="M16 9.5l5 5M21 9.5l-5 5" /> : <path d="M15.5 9a4 4 0 010 6M18 6.5a7.5 7.5 0 010 11" />}
  </Svg>
);

export const IconHome = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 11l8-7 8 7v8a1 1 0 01-1 1h-4v-6h-6v6H5a1 1 0 01-1-1z" />
  </Svg>
);

export const IconReplay = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 12a8 8 0 108-8 8 8 0 00-6.2 3" />
    <path d="M4 4v4h4" />
  </Svg>
);

export const IconNext = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </Svg>
);

export const IconGrid = (p: IconProps) => (
  <Svg {...p}>
    <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" />
    <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" />
    <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
    <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" />
  </Svg>
);

export const IconFloat = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="10" r="5.5" />
    <path d="M3 18c1.5-1.4 3-1.4 4.5 0s3 1.400 4.5 0 3-1.400 4.500 0 3 1.400 4.500 0" />
  </Svg>
);

export const IconInfo = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v6M12 7.5v.5" />
  </Svg>
);

export const IconSun = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5v2.5M12 19v2.500M2.500 12h2.500M19 12h2.500M5.300 5.300l1.800 1.800M16.900 16.900l1.800 1.800M5.300 18.700l1.800-1.800M16.900 7.100l1.800-1.800" />
  </Svg>
);

export const IconMoon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M19.500 14.200A7.800 7.800 0 019.800 4.500a7.800 7.800 0 109.700 9.700z" />
  </Svg>
);

const CLOUD = 'M7 17.500h10a4 4 0 00.700-7.940A5.500 5.500 0 007.200 10.500 3.500 3.500 0 007 17.500z';

export const IconCloud = (p: IconProps) => (
  <Svg {...p}>
    <path d={CLOUD} />
  </Svg>
);

export const IconWind = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 9h10.500a2.750 2.750 0 10-2.700-3.300" />
    <path d="M3 13.500h15a2.750 2.750 0 11-2.700 3.300" />
    <path d="M3 18h6" />
  </Svg>
);

export const IconRain = (p: IconProps) => (
  <Svg {...p}>
    <path d="M7 14.500h10a4 4 0 00.700-7.940A5.500 5.500 0 007.200 7.500 3.500 3.500 0 007 14.500z" />
    <path d="M8.500 18l-1 3M12.500 18l-1 3M16.500 18l-1 3" />
  </Svg>
);

export const IconStorm = (p: IconProps) => (
  <Svg {...p}>
    <path d="M7 14.500h10a4 4 0 00.700-7.940A5.500 5.500 0 007.200 7.500 3.500 3.500 0 007 14.500z" />
    <path d="M12.500 13l-2.500 4.500h3.500L11.500 22" />
  </Svg>
);

export const IconSnow = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9" />
    <path d="M9.500 4.500L12 6.500l2.500-2M9.500 19.500L12 17.500l2.500 2" />
  </Svg>
);

export const IconPlanet = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="5.500" />
    <path d="M4.500 15.500C2.800 17.200 2.200 18.600 2.900 19.400c1.300 1.500 6.600-.800 11.800-5.200S23 5 21.700 3.500c-.700-.800-2.200-.600-4.200.300" />
  </Svg>
);

export const IconSliders = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
    <circle cx="15" cy="7" r="2" />
    <circle cx="9" cy="17" r="2" />
  </Svg>
);

export const IconFlask = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9.500 3h5M10.500 3v6.500L5 19a1.500 1.500 0 001.300 2.200h11.400A1.500 1.500 0 0019 19l-5.500-9.500V3" />
    <path d="M7.500 15.500h9" />
  </Svg>
);

export const IconMinus = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 12h14" />
  </Svg>
);

export const IconPlus = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
);

export const IconQuake = (p: IconProps) => (
  <Svg {...p}>
    <path d="M2 12.500h3.500l2-6 3.200 12 2.800-9 2 5.200 1.400-2.200H22" />
  </Svg>
);

/** A boulder in flight: the sign of a bombardment. */
export const IconBoulder = (p: IconProps) => (
  <Svg {...p}>
    <path d="M13.500 10.500l3.200 1.100 1.800 3.400-1.300 3.700-3.900 1.300-3.600-1.600-1.200-3.500 1.600-3.300z" />
    <path d="M3 11c1.500-4.500 5-7 9.500-7.500" stroke-dasharray="0.100 3.600" />
  </Svg>
);

/** A boat under sail: the sign of a bridge that has boats to let through. */
export const IconBoat = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 15.500h18l-2.700 4.500H5.700z" />
    <path d="M11.500 12.500V3l6.500 9.500z" />
  </Svg>
);

/** The pictogram that stands for a kind of weather. */
export function WeatherIcon({ kind, ...p }: IconProps & { kind: WeatherKind }) {
  switch (kind) {
    case 'cloudy':
      return <IconCloud {...p} />;
    case 'wind':
      return <IconWind {...p} />;
    case 'rain':
      return <IconRain {...p} />;
    case 'storm':
      return <IconStorm {...p} />;
    case 'snow':
      return <IconSnow {...p} />;
    case 'space':
      return <IconPlanet {...p} />;
    default:
      return <IconSun {...p} />;
  }
}
