import React, { useEffect, useState } from 'react';
import { OfficialLogo } from './BrandGraphics';

export const SplashScreen: React.FC = () => {
  const [phase, setPhase] = useState<'visible' | 'fading' | 'gone'>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        return 'gone';
      }
    }
    return 'visible';
  });

  useEffect(() => {
    if (phase === 'gone') return;

    const fadeTimer = window.setTimeout(() => {
      setPhase('fading');
    }, 1500);

    const unmountTimer = window.setTimeout(() => {
      setPhase('gone');
    }, 1820);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(unmountTimer);
    };
  }, [phase]);

  if (phase === 'gone') return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed inset-0 z-[100] min-h-[100dvh] flex flex-col items-center justify-center bg-[#090E1A] text-slate-100 transition-opacity duration-300 ease-out ${
        phase === 'fading' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="relative flex flex-col items-center gap-5 px-6">
        <OfficialLogo
          sizeClass="w-32 h-32 sm:w-36 sm:h-36"
          className="shadow-2xl shadow-black/60 ring-1 ring-white/15"
        />
        <p className="text-sm font-medium tracking-wide text-slate-300">
          Carregando Arcon Burguer...
        </p>
      </div>
    </div>
  );
};
