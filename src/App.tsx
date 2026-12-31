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
import { PrintJob, PrintTicketPortal } from './components/PrintTicketPortal';
import { PromotionsBanner } from './components/PromotionsBanner';
import { PromotionsPage } from './components/PromotionsPage';
import { SearchOverlay } from './components/SearchOverlay';
import { SplashScreen } from './components/SplashScreen';
import {
  ActiveTableBar,
  RecentTableOrderSession,
  TableArrivalModal,
} from './components/TableArrivalModal';
import { BurgerItem, SimpleMenuItem } from './data/menuData';
import { SubmitTableOrderResult, useComandas } from './hooks/useComandas';
import { useMenuCatalog } from './hooks/useMenuCatalog';
import { usePromotions } from './hooks/usePromotions';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useStoreStatus } from './hooks/useStoreStatus';
import { useTheme } from './hooks/useTheme';
import {
  buildCartKey,
  buildPromotionCartItem,
  CartItem,
  getCartCount,
} from './utils/catalogLogic';
import {
  getRemainingEditSeconds,
  MesaDoc,
  resolveTableLinkParam,
  TableLinkParam,
} from './utils/comandasLogic';
import { formatLiveMenuForAI } from './utils/menuAdminLogic';
import { Promotion } from './utils/promotionsLogic';
import { AppViewMode, resolveAppViewMode } from './utils/pwaLogic';

const CART_STORAGE_KEY = 'arcon-burguer-cart-v1';
const ACTIVE_TABLE_SESSION_KEY = 'arcon-active-table-v1';
const RECENT_TABLE_ORDER_KEY = 'arcon-recent-table-order-v1';

function readInitialTableParam(): TableLinkParam | null {
  if (typeof window === 'undefined') return null;
  return resolveTableLinkParam(window.location.search);
}

function readStoredActiveTable(): MesaDoc | null {
  try {
    const raw = window.sessionStorage.getItem(ACTIVE_TABLE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MesaDoc;
    if (parsed && typeof parsed.id === 'string' && typeof parsed.nome === 'string') {
      return parsed;
    }
  } catch {
    // Ignore storage error
  }
  return null;
}

function readStoredRecentOrder(): RecentTableOrderSession | null {
  try {
    const raw = window.sessionStorage.getItem(RECENT_TABLE_ORDER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RecentTableOrderSession;
    if (
      parsed &&
      typeof parsed.pedidoId === 'string' &&
      typeof parsed.createdAtMs === 'number' &&
      (parsed.editRequested || getRemainingEditSeconds(parsed.createdAtMs) > 0)
    ) {
      return parsed;
    }
  } catch {
    // Ignore storage error
  }
  return null;
}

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
  } = usePromotions();
  const {
    firestoreCategories,
    firestoreItems: firestoreMenuItems,
    effectiveCategories,
    effectiveActiveItems,
    isUsingDefaultCatalog,
    loading: loadingMenu,
    importCurrentMenuToFirestore,
    createCategory,
    updateCategory,
    reorderCategories,
    deleteCategory,
    createMenuItem,
    createManyMenuItems,
    updateMenuItem,
    toggleMenuItemAtivo,
    deleteMenuItem,
  } = useMenuCatalog();

  const liveMenuSummary = useMemo(
    () =>
      isUsingDefaultCatalog
        ? ''
        : formatLiveMenuForAI(effectiveCategories, effectiveActiveItems),
    [isUsingDefaultCatalog, effectiveCategories, effectiveActiveItems]
  );

  const [viewMode, setViewMode] = useState<AppViewMode>(readInitialViewMode);
  const {
    mesas,
    loadingMesas,
    pedidos,
    loadingPedidos,
    fetchMesaById,
    createMesa,
    deleteMesa,
    joinMesas,
    separateCombinedMesa,
    submitTableOrder,
    requestTableOrderEdit,
    submitDeliveryOrder,
    confirmDeliveryOrder,
    cancelOrder,
    advanceKitchenStatus,
    updateOrderItemsAndResolveEdit,
    dismissEditAlert,
  } = useComandas({ listenOrders: viewMode === 'admin' });

  const [pendingTableParam, setPendingTableParam] = useState<TableLinkParam | null>(
    readInitialTableParam
  );
  const [candidateMesa, setCandidateMesa] = useState<MesaDoc | null>(null);
  const [resolvingTable, setResolvingTable] = useState<boolean>(
    () => readInitialTableParam() !== null
  );
  const [activeTable, setActiveTable] = useState<MesaDoc | null>(readStoredActiveTable);
  const [recentTableOrder, setRecentTableOrder] =
    useState<RecentTableOrderSession | null>(readStoredRecentOrder);
  const [printJob, setPrintJob] = useState<PrintJob | null>(null);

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
      const nextTable = resolveTableLinkParam(window.location.search);
      if (nextTable) {
        setPendingTableParam(nextTable);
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

  // Resolve table document when URL has ?mesa=ID or ?mesaConjunta=ID
  useEffect(() => {
    if (!pendingTableParam || viewMode === 'admin') {
      setResolvingTable(false);
      return;
    }

    const fromLiveList = mesas.find((m) => m.id === pendingTableParam.id);
    if (fromLiveList) {
      setCandidateMesa(fromLiveList);
      setResolvingTable(false);
      return;
    }

    if (loadingMesas) {
      setResolvingTable(true);
      return;
    }

    let cancelled = false;
    setResolvingTable(true);
    const timeoutId = window.setTimeout(() => {
      if (!cancelled) {
        setResolvingTable(false);
      }
    }, 3500);

    void fetchMesaById(pendingTableParam.id).then((fetched) => {
      if (cancelled) return;
      window.clearTimeout(timeoutId);
      setCandidateMesa(fetched);
      setResolvingTable(false);
    });
    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [pendingTableParam, viewMode, mesas, loadingMesas, fetchMesaById]);

  // Universal print lifecycle (triggers window.print after QR SVG commits to DOM)
  const handlePrintJob = useCallback((job: PrintJob) => {
    setPrintJob(job);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        window.print();
      });
    });
  }, []);

  useEffect(() => {
    const handleAfterPrint = () => {
      setPrintJob(null);
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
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

  const handleAddPromotionToCart = useCallback(
    (promo: Promotion) => {
      const incoming = buildPromotionCartItem(promo);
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
      showToast('Promoção adicionada à sacola');
    },
    [showToast]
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

  const clearTableQueryParam = useCallback(() => {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('mesa') || url.searchParams.has('mesaConjunta')) {
        url.searchParams.delete('mesa');
        url.searchParams.delete('mesaConjunta');
        window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
      }
    } catch {
      // Ignore history API errors
    }
  }, []);

  const handleConfirmTableArrival = useCallback(
    (mesa: MesaDoc) => {
      setActiveTable(mesa);
      setPendingTableParam(null);
      setCandidateMesa(null);
      try {
        window.sessionStorage.setItem(ACTIVE_TABLE_SESSION_KEY, JSON.stringify(mesa));
      } catch {
        // Ignore storage error
      }
      showToast(`Conectado à ${mesa.nome}`);
    },
    [showToast]
  );

  const handleDeclineTableArrival = useCallback(() => {
    setPendingTableParam(null);
    setCandidateMesa(null);
    clearTableQueryParam();
  }, [clearTableQueryParam]);

  const handleExitActiveTable = useCallback(() => {
    setActiveTable(null);
    setRecentTableOrder(null);
    clearTableQueryParam();
    try {
      window.sessionStorage.removeItem(ACTIVE_TABLE_SESSION_KEY);
      window.sessionStorage.removeItem(RECENT_TABLE_ORDER_KEY);
    } catch {
      // Ignore storage error
    }
    showToast('Você saiu do modo mesa.');
  }, [clearTableQueryParam, showToast]);

  const handleTableOrderSubmitted = useCallback((result: SubmitTableOrderResult) => {
    const session: RecentTableOrderSession = {
      pedidoId: result.pedidoId,
      codigo: result.codigo,
      createdAtMs: result.createdAtMs,
      mesaId: result.mesaId,
      mesaNome: result.mesaNome,
      total: result.total,
      editRequested: false,
    };
    setRecentTableOrder(session);
    try {
      window.sessionStorage.setItem(RECENT_TABLE_ORDER_KEY, JSON.stringify(session));
    } catch {
      // Ignore storage error
    }
  }, []);

  const handleCustomerRequestOrderEdit = useCallback(
    async (pedidoId: string) => {
      await requestTableOrderEdit(pedidoId);
      setRecentTableOrder((prev) => {
        if (!prev || prev.pedidoId !== pedidoId) return prev;
        const updated = { ...prev, editRequested: true };
        try {
          window.sessionStorage.setItem(RECENT_TABLE_ORDER_KEY, JSON.stringify(updated));
        } catch {
          // Ignore storage error
        }
        return updated;
      });
      showToast('Solicitação de alteração enviada para nossa equipe!');
    },
    [requestTableOrderEdit, showToast]
  );

  const handleDismissRecentTableOrder = useCallback(() => {
    setRecentTableOrder(null);
    try {
      window.sessionStorage.removeItem(RECENT_TABLE_ORDER_KEY);
    } catch {
      // Ignore storage error
    }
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
            firestoreCategories={firestoreCategories}
            firestoreMenuItems={firestoreMenuItems}
            effectiveCategories={effectiveCategories}
            isUsingDefaultCatalog={isUsingDefaultCatalog}
            loadingMenu={loadingMenu}
            onImportCurrentMenu={importCurrentMenuToFirestore}
            onCreateCategory={createCategory}
            onUpdateCategory={updateCategory}
            onReorderCategories={reorderCategories}
            onDeleteCategory={deleteCategory}
            onCreateMenuItem={createMenuItem}
            onCreateManyMenuItems={createManyMenuItems}
            onUpdateMenuItem={updateMenuItem}
            onToggleMenuItemAtivo={toggleMenuItemAtivo}
            onDeleteMenuItem={deleteMenuItem}
            effectiveMenuItems={effectiveActiveItems}
            mesas={mesas}
            loadingMesas={loadingMesas}
            pedidos={pedidos}
            loadingPedidos={loadingPedidos}
            onCreateMesa={createMesa}
            onDeleteMesa={deleteMesa}
            onJoinMesas={joinMesas}
            onSeparateCombinedMesa={separateCombinedMesa}
            onConfirmDeliveryOrder={confirmDeliveryOrder}
            onCancelOrder={cancelOrder}
            onAdvanceKitchenStatus={advanceKitchenStatus}
            onUpdateOrderItemsAndResolveEdit={updateOrderItemsAndResolveEdit}
            onDismissEditAlert={dismissEditAlert}
            onPrintJob={handlePrintJob}
            onNotify={showToast}
          />
        </main>
      ) : viewMode === 'promotions' ? (
        <main>
          {activeTable && (
            <ActiveTableBar
              activeTable={activeTable}
              recentOrder={recentTableOrder}
              onExitTable={handleExitActiveTable}
              onRequestOrderEdit={handleCustomerRequestOrderEdit}
              onDismissRecentOrder={handleDismissRecentTableOrder}
            />
          )}
          <PromotionsPage
            promotions={activePromotions}
            onBackToMenu={handleBackToMenu}
            onAddPromotion={handleAddPromotionToCart}
          />
        </main>
      ) : (
        <main>
          {activeTable && (
            <ActiveTableBar
              activeTable={activeTable}
              recentOrder={recentTableOrder}
              onExitTable={handleExitActiveTable}
              onRequestOrderEdit={handleCustomerRequestOrderEdit}
              onDismissRecentOrder={handleDismissRecentTableOrder}
            />
          )}
          <HeroAndStory status={status} />

          {/* Floating Promotions Carousel right above MenuCatalog */}
          <PromotionsBanner
            promotions={activePromotions}
            onOpenAllPromotions={handleOpenAllPromotions}
            onAddPromotion={handleAddPromotionToCart}
          />

          <MenuCatalog
            onOpenSearch={handleOpenSearch}
            onSelectBurger={handleSelectBurger}
            onQuickAddSimple={handleQuickAddSimple}
            categories={effectiveCategories}
            items={effectiveActiveItems}
            isUsingDefaultCatalog={isUsingDefaultCatalog}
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
      {viewMode === 'menu' && <CategoryRail categories={effectiveCategories} />}

      {/* Right Floating Vertical Stack: Bag + AI Agent + WhatsApp */}
      {viewMode !== 'admin' && (
        <FloatingStackAndChat
          cartCount={cartCount}
          status={status}
          activePromotions={activePromotions}
          liveMenuSummary={liveMenuSummary}
          onOpenCart={handleOpenCart}
        />
      )}

      {/* Fullscreen Portal Search Overlay */}
      <SearchOverlay
        isOpen={searchOpen}
        onClose={handleCloseSearch}
        onSelectBurger={handleSelectBurger}
        onQuickAddSimple={handleQuickAddSimple}
        categories={effectiveCategories}
        items={effectiveActiveItems}
        isUsingDefaultCatalog={isUsingDefaultCatalog}
      />

      {/* Burger Customization Modal */}
      <BurgerModal
        burger={activeBurger}
        onClose={handleCloseBurger}
        onAddToCart={handleAddToCart}
      />

      {/* Persistent Bag Drawer & WhatsApp / Table Checkout */}
      <CartDrawer
        isOpen={cartOpen}
        items={cart}
        activeTable={activeTable}
        onClose={handleCloseCart}
        onUpdateQuantity={handleUpdateQuantity}
        onRemoveItem={handleRemoveItem}
        onClearCart={handleClearCart}
        onSubmitTableOrder={submitTableOrder}
        onTableOrderSubmitted={handleTableOrderSubmitted}
        onSubmitDeliveryOrder={submitDeliveryOrder}
      />

      {/* Table Arrival Confirmation Modal (?mesa=ID or ?mesaConjunta=ID) */}
      <TableArrivalModal
        isOpen={viewMode !== 'admin' && pendingTableParam !== null}
        loading={resolvingTable}
        mesa={candidateMesa}
        onConfirm={handleConfirmTableArrival}
        onDecline={handleDeclineTableArrival}
      />

      {/* Universal Thermal (58mm/80mm) & A4 Print Portal */}
      <PrintTicketPortal job={printJob} />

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
