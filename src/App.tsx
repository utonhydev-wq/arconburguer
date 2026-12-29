import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BackgroundLineArt, CheckIcon, CloseIcon } from './components/BrandGraphics';
import { BurgerModal } from './components/BurgerModal';
import { CartDrawer } from './components/CartDrawer';
import { CategoryRail } from './components/CategoryRail';
import { FloatingStackAndChat } from './components/FloatingStackAndChat';
import { Header } from './components/Header';
import { HeroAndStory } from './components/HeroAndStory';
import { HoursLocationFooter } from './components/HoursLocationFooter';
import { MenuCatalog } from './components/MenuCatalog';
import { SearchOverlay } from './components/SearchOverlay';
import { SplashScreen } from './components/SplashScreen';
import { BurgerItem, SimpleMenuItem } from './data/menuData';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useStoreStatus } from './hooks/useStoreStatus';
import { useTheme } from './hooks/useTheme';
import {
  buildCartKey,
  CartItem,
  getCartCount,
} from './utils/catalogLogic';

const CART_STORAGE_KEY = 'arcon-burguer-cart-v1';

function readInitialCart(): CartItem[] {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
  } catch {
    // Ignore invalid storage
  }
  return [];
}

export default function App() {
  const { theme, toggleTheme } = useTheme();
  const status = useStoreStatus(30_000);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const [cart, setCart] = useState<CartItem[]>(readInitialCart);
  const [searchOpen, setSearchOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [activeBurger, setActiveBurger] = useState<BurgerItem | null>(null);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2200);
  }, []);

  const handleAddToCart = useCallback(
    (incoming: CartItem) => {
      setCart((prev) => {
        const idx = prev.findIndex((i) => i.cartKey === incoming.cartKey);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = {
            ...next[idx],
            quantity: next[idx].quantity + incoming.quantity,
          };
          return next;
        }
        return [...prev, incoming];
      });
      const label = incoming.variantLabel
        ? `${incoming.name} (${incoming.variantLabel})`
        : incoming.name;
      showToast(`${label} adicionado à sacola`);
    },
    [showToast]
  );

  const handleQuickAddSimple = useCallback(
    (item: SimpleMenuItem, variantLabel?: string, priceOverride?: number) => {
      const unitBasePrice = priceOverride ?? item.price;
      const category: CartItem['category'] =
        item.category === 'porcoes'
          ? 'porcoes'
          : item.category === 'bebidas'
          ? 'bebidas'
          : 'molhos';

      handleAddToCart({
        cartKey: buildCartKey({ itemId: item.id, variantLabel }),
        itemId: item.id,
        name: item.name,
        category,
        unitBasePrice,
        variantLabel,
        extras: [],
        quantity: 1,
      });
    },
    [handleAddToCart]
  );

  const handleUpdateQuantity = useCallback((cartKey: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.cartKey === cartKey
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  }, []);

  const handleRemoveItem = useCallback((cartKey: string) => {
    setCart((prev) => prev.filter((item) => item.cartKey !== cartKey));
  }, []);

  const handleClearCart = useCallback(() => {
    setCart([]);
  }, []);

  const handleOpenSearch = useCallback(() => setSearchOpen(true), []);
  const handleCloseSearch = useCallback(() => setSearchOpen(false), []);
  const handleOpenCart = useCallback(() => setCartOpen(true), []);
  const handleCloseCart = useCallback(() => setCartOpen(false), []);
  const handleSelectBurger = useCallback((burger: BurgerItem) => {
    setActiveBurger(burger);
  }, []);
  const handleCloseBurger = useCallback(() => setActiveBurger(null), []);
  const handleShowIOSGuide = useCallback(() => setShowIOSGuide(true), []);

  const cartCount = useMemo(() => getCartCount(cart), [cart]);

  return (
    <div
      className={`relative min-h-[100dvh] transition-colors duration-200 ${
        theme === 'dark' ? 'bg-brasa-gelo-dark' : 'bg-brasa-gelo-light'
      }`}
    >
      {/* 1.5s Splash Screen */}
      <SplashScreen />

      {/* Subtle inline SVG vector line-art background */}
      <BackgroundLineArt />

      {/* Fixed Header with 2px Reading Progress Bar */}
      <Header
        status={status}
        theme={theme}
        onToggleTheme={toggleTheme}
        isInstallable={isInstallable}
        isIOS={isIOS}
        isInstalled={isInstalled}
        onInstallApp={install}
        onShowIOSGuide={handleShowIOSGuide}
      />

      {/* Main Content */}
      <main>
        <HeroAndStory status={status} />

        <MenuCatalog
          onOpenSearch={handleOpenSearch}
          onSelectBurger={handleSelectBurger}
          onQuickAddSimple={handleQuickAddSimple}
        />

        <HoursLocationFooter
          status={status}
          isInstallable={isInstallable}
          isIOS={isIOS}
          isInstalled={isInstalled}
          onInstallApp={install}
          onShowIOSGuide={handleShowIOSGuide}
        />
      </main>

      {/* Isolated Vertical CategoryRail with ScrollSpy */}
      <CategoryRail />

      {/* Right Floating Vertical Stack: Bag + AI Agent + WhatsApp */}
      <FloatingStackAndChat
        cartCount={cartCount}
        status={status}
        onOpenCart={handleOpenCart}
      />

      {/* Fullscreen Portal Search Overlay */}
      <SearchOverlay
        isOpen={searchOpen}
        onClose={handleCloseSearch}
        onSelectBurger={handleSelectBurger}
        onQuickAddSimple={handleQuickAddSimple}
      />

      {/* Burger Customization Modal */}
      <BurgerModal
        burger={activeBurger}
        onClose={handleCloseBurger}
        onAddToCart={handleAddToCart}
      />

      {/* Persistent Bag Drawer & WhatsApp Checkout */}
      <CartDrawer
        isOpen={cartOpen}
        items={cart}
        onClose={handleCloseCart}
        onUpdateQuantity={handleUpdateQuantity}
        onRemoveItem={handleRemoveItem}
        onClearCart={handleClearCart}
      />

      {/* Brief Added-to-Bag Feedback Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-1/2 -translate-x-1/2 bottom-[calc(1.25rem+env(safe-area-inset-bottom))] z-[65] max-w-[calc(100vw-6rem)] rounded-full border border-emerald-500/40 bg-slate-900/95 text-white px-4 py-2 text-xs sm:text-sm font-semibold shadow-xl flex items-center gap-2 pointer-events-none"
        >
          <CheckIcon className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="truncate">{toastMessage}</span>
        </div>
      )}

      {/* iOS Safari Add-to-Home-Screen Guide Modal */}
      {showIOSGuide &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Instalar no iPhone ou iPad"
            className="fixed inset-0 z-[80] flex items-center justify-center p-4"
          >
            <div
              onClick={() => setShowIOSGuide(false)}
              className="fixed inset-0 bg-slate-950/75"
              aria-hidden="true"
            />
            <div className="relative z-10 w-full max-w-sm rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111827] p-5 shadow-2xl">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                  Instalar no iPhone
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Fechar guia"
                  className="w-9 h-9 rounded-lg border border-slate-200 dark:border-white/15 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <CloseIcon className="w-4 h-4" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300 list-decimal list-inside">
                <li>
                  Toque no botão <strong>Compartilhar</strong> na barra do Safari.
                </li>
                <li>
                  Role para baixo e toque em <strong>Adicionar à Tela de Início</strong>.
                </li>
                <li>
                  Confirme em <strong>Adicionar</strong> para abrir como app.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full min-h-[44px] rounded-xl bg-[#FF5A00] text-white text-sm font-bold cursor-pointer"
              >
                Entendi
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
