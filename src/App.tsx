import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminPortal } from './components/AdminPortal';
import { BackgroundLineArt, CheckIcon } from './components/BrandGraphics';
import { BurgerModal } from './components/BurgerModal';
import { CartDrawer } from './components/CartDrawer';
import { CategoryRail } from './components/CategoryRail';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FloatingStackAndChat } from './components/FloatingStackAndChat';
import { Header } from './components/Header';
import { HeroAndStory } from './components/HeroAndStory';
import { HoursLocationFooter } from './components/HoursLocationFooter';
import { IOSInstallSheet } from './components/IOSInstallSheet';
import { MenuCatalog } from './components/MenuCatalog';
import { PromotionsBanner } from './components/PromotionsBanner';
import { PromotionsPage } from './components/PromotionsPage';
import { SearchOverlay } from './components/SearchOverlay';
import { SplashScreen } from './components/SplashScreen';
import { BurgerItem, SimpleMenuItem } from './data/menuData';
import { usePromotions } from './hooks/usePromotions';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useStoreStatus } from './hooks/useStoreStatus';
import { useTheme } from './hooks/useTheme';
import {
  buildCartKey,
  CartItem,
  getCartCount,
} from './utils/catalogLogic';
import { AppViewMode, resolveAppViewMode } from './utils/pwaLogic';

const CART_STORAGE_KEY = 'arcon-burguer-cart-v1';

function readInitialViewMode(): AppViewMode {
  if (typeof window === 'undefined') return 'menu';
  return resolveAppViewMode(window.location.search, window.location.hash);
}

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

function AppContent() {
  const { theme, toggleTheme } = useTheme();
  const status = useStoreStatus(30_000);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const {
    firestorePromotions,
    activePromotions,
    loading: loadingPromotions,
    nowTick,
    createPromocao,
    updatePromocao,
    togglePromocaoAtiva,
    deletePromocao,
    seedDefaultPromotions,
  } = usePromotions();

  const [viewMode, setViewMode] = useState<AppViewMode>(readInitialViewMode);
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
    const syncRoute = () => {
      const next = resolveAppViewMode(window.location.search, window.location.hash);
      if (next !== 'menu') {
        setViewMode(next);
      }
    };
    window.addEventListener('hashchange', syncRoute);
    window.addEventListener('popstate', syncRoute);
    return () => {
      window.removeEventListener('hashchange', syncRoute);
      window.removeEventListener('popstate', syncRoute);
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
  const handleCloseIOSGuide = useCallback(() => setShowIOSGuide(false), []);

  const handleOpenAllPromotions = useCallback(() => {
    setViewMode('promotions');
  }, []);

  const handleOpenAdmin = useCallback(() => {
    setViewMode('admin');
  }, []);

  const handleBackToMenu = useCallback(() => {
    setViewMode('menu');
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: 'instant' });
    });
  }, []);

  const cartCount = useMemo(() => getCartCount(cart), [cart]);

  return (
    <div
      className={`relative min-h-[100dvh] transition-colors duration-200 ${
        theme === 'dark' ? 'bg-brasa-gelo-dark' : 'bg-brasa-gelo-light'
      }`}
    >
      {/* 1.5s Splash Screen (skipped when entering admin directly) */}
      {viewMode !== 'admin' && <SplashScreen />}

      {/* Subtle inline SVG vector line-art background */}
      <BackgroundLineArt />

      {/* Main Header (kept intact for storefront and promotions views) */}
      {viewMode !== 'admin' && (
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
      )}

      {/* Active View */}
      {viewMode === 'admin' ? (
        <main>
          <AdminPortal
            firestorePromotions={firestorePromotions}
            loadingPromotions={loadingPromotions}
            nowTick={nowTick}
            isInstallable={isInstallable}
            isIOS={isIOS}
            isInstalled={isInstalled}
            onInstallApp={install}
            onShowIOSGuide={handleShowIOSGuide}
            onBackToSite={handleBackToMenu}
            onCreatePromocao={createPromocao}
            onUpdatePromocao={updatePromocao}
            onTogglePromocao={togglePromocaoAtiva}
            onDeletePromocao={deletePromocao}
            onSeedDefaults={seedDefaultPromotions}
            onNotify={showToast}
          />
        </main>
      ) : viewMode === 'promotions' ? (
        <main>
          <PromotionsPage
            promotions={activePromotions}
            onBackToMenu={handleBackToMenu}
          />
        </main>
      ) : (
        <main>
          <HeroAndStory status={status} />

          {/* Floating Promotions Carousel right above MenuCatalog */}
          <PromotionsBanner
            promotions={activePromotions}
            onOpenAllPromotions={handleOpenAllPromotions}
          />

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
            onOpenAdmin={handleOpenAdmin}
          />
        </main>
      )}

      {/* Isolated Vertical CategoryRail with ScrollSpy (menu view only) */}
      {viewMode === 'menu' && <CategoryRail />}

      {/* Right Floating Vertical Stack: Bag + AI Agent + WhatsApp */}
      {viewMode !== 'admin' && (
        <FloatingStackAndChat
          cartCount={cartCount}
          status={status}
          onOpenCart={handleOpenCart}
        />
      )}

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

      {/* Brief Feedback Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-1/2 -translate-x-1/2 bottom-[calc(1.25rem+env(safe-area-inset-bottom))] z-[85] max-w-[calc(100vw-6rem)] rounded-full border border-emerald-500/40 bg-slate-900/95 text-white px-4 py-2 text-xs sm:text-sm font-semibold shadow-xl flex items-center gap-2 pointer-events-none"
        >
          <CheckIcon className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="truncate">{toastMessage}</span>
        </div>
      )}

      {/* iOS Safari Add-to-Home-Screen Native Bottom-Sheet */}
      <IOSInstallSheet isOpen={showIOSGuide} onClose={handleCloseIOSGuide} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
