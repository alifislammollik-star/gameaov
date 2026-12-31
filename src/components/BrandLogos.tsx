export const HEADER_LOGO_URL =
  'https://i.ibb.co.com/MkfX0Zwb/photo-2026-12-30-23-22-34-Photoroom.png';

export const APP_ICON_URL =
  'https://i.ibb.co.com/VpCgY2xr/photo-2026-12-30-23-34-24-Photoroom.png';

interface LogoMarkProps {
  className?: string;
}

/**
 * Square App Icon / Crest Emblem (used in IntroSplash finale & app icon slots)
 */
export function GameAovEmblem({ className = 'h-9 w-9' }: LogoMarkProps) {
  return (
    <img
      src={APP_ICON_URL}
      alt="Game AOV"
      draggable={false}
      referrerPolicy="no-referrer"
      className={`${className} rounded-2xl object-contain select-none`}
    />
  );
}

/**
 * Horizontal Transparent Game AOV Logo (Navbar, Footer, Auth Modal)
 * Floats cleanly with zero background box on both day & night themes.
 */
export function GameAovBrand({
  size = 'md',
}: {
  size?: 'sm' | 'md' | 'lg';
  tone?: 'auto' | 'light';
}) {
  const heightClass =
    size === 'sm'
      ? 'h-9 w-auto sm:h-10'
      : size === 'lg'
        ? 'h-14 w-auto sm:h-16'
        : 'h-11 w-auto sm:h-12 lg:h-[54px]';

  return (
    <img
      src={HEADER_LOGO_URL}
      alt="Game AOV"
      draggable={false}
      referrerPolicy="no-referrer"
      className={`${heightClass} shrink-0 object-contain select-none drop-shadow-[0_3px_10px_rgba(0,0,0,0.45)] dark:drop-shadow-[0_4px_16px_rgba(0,0,0,0.9)]`}
    />
  );
}
