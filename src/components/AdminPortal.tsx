import React, {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  User,
} from 'firebase/auth';
import { auth } from '../lib/firebase';
import { formatBRL } from '../utils/catalogLogic';
import {
  compressPromoImage,
  createEmptyPromotionDraft,
  formatBrasiliaDateBR,
  formatFileSizeKB,
  formatNumberToBRLInput,
  getPromotionScheduleState,
  Promotion,
  PromotionDraft,
  translateAuthError,
  ValidatedPromotionPayload,
  validatePromotionDraft,
} from '../utils/promotionsLogic';
import {
  CLIENT_EXTRACTION_TIMEOUT_MS,
  ExtractedPromotionData,
  parseDataUrlImage,
  PROMO_EXTRACTION_ERROR_MESSAGE,
} from '../utils/promoExtraction';
import {
  computePWABannerDismissUntil,
  isPWABannerDismissed,
  PWA_BANNER_DELAY_MS,
  PWA_BANNER_DISMISS_STORAGE_KEY,
} from '../utils/pwaLogic';
import {
  MenuCategoryDoc,
  MenuCategoryDraft,
  MenuItemDoc,
  MenuItemDraft,
} from '../utils/menuAdminLogic';
import {
  countActiveComandasBadge,
  getPendingEditAlertOrders,
  MesaDoc,
  PedidoCozinhaStatus,
  PedidoDoc,
  PedidoItem,
} from '../utils/comandasLogic';
import { useAdminPin } from '../hooks/useAdminPin';
import { AdminComandasManager } from './AdminComandasManager';
import { AdminMenuManager } from './AdminMenuManager';
import { AdminMetricsManager } from './AdminMetricsManager';
import {
  AdminPinConfigModal,
  AdminPinLockScreen,
  AdminPinSecurityBar,
  PinLockIcon,
} from './AdminPinGate';
import {
  CloseIcon,
  DownloadIcon,
  OfficialLogo,
  PlusIcon,
} from './BrandGraphics';
import { CustomSelect, CustomSelectOption } from './CustomSelect';
import { PrintJob } from './PrintTicketPortal';

const AdminBrandLogo = memo(function AdminBrandLogo({
  sizeClass,
}: {
  sizeClass: string;
}) {
  return (
    <div className={`relative shrink-0 ${sizeClass}`}>
      <OfficialLogo
        sizeClass="w-full h-full"
        className="shadow-lg shadow-black/35 ring-1 ring-white/15"
      />
    </div>
  );
});

interface AdminPortalProps {
  firestorePromotions: Promotion[];
  loadingPromotions: boolean;
  nowTick: Date;
  isInstallable: boolean;
  isIOS: boolean;
  isInstalled: boolean;
  onInstallApp: () => Promise<boolean> | void;
  onShowIOSGuide: () => void;
  onBackToSite: () => void;
  onCreatePromocao: (payload: ValidatedPromotionPayload) => Promise<void>;
  onUpdatePromocao: (id: string, payload: ValidatedPromotionPayload) => Promise<void>;
  onTogglePromocao: (id: string, nextAtiva: boolean) => Promise<void>;
  onDeletePromocao: (id: string) => Promise<void>;
  firestoreCategories: MenuCategoryDoc[];
  firestoreMenuItems: MenuItemDoc[];
  effectiveCategories: MenuCategoryDoc[];
  isUsingDefaultCatalog: boolean;
  loadingMenu: boolean;
  onImportCurrentMenu: () => Promise<void>;
  onCreateCategory: (draft: MenuCategoryDraft) => Promise<void>;
  onUpdateCategory: (id: string, draft: MenuCategoryDraft) => Promise<void>;
  onReorderCategories: (ordered: MenuCategoryDoc[]) => Promise<void>;
  onDeleteCategory: (id: string) => Promise<void>;
  onCreateMenuItem: (draft: MenuItemDraft, categories: MenuCategoryDoc[]) => Promise<void>;
  onCreateManyMenuItems: (drafts: MenuItemDraft[], categories: MenuCategoryDoc[]) => Promise<void>;
  onUpdateMenuItem: (id: string, draft: MenuItemDraft, categories: MenuCategoryDoc[]) => Promise<void>;
  onToggleMenuItemAtivo: (id: string, nextAtivo: boolean) => Promise<void>;
  onDeleteMenuItem: (id: string) => Promise<void>;
  effectiveMenuItems: MenuItemDoc[];
  mesas: MesaDoc[];
  loadingMesas: boolean;
  pedidos: PedidoDoc[];
  loadingPedidos: boolean;
  onCreateMesa: (customName?: string) => Promise<MesaDoc>;
  onDeleteMesa: (mesaId: string) => Promise<void>;
  onJoinMesas: (selectedMesas: MesaDoc[]) => Promise<MesaDoc>;
  onSeparateCombinedMesa: (combinedMesaId: string) => Promise<void>;
  onConfirmDeliveryOrder: (pedidoId: string) => Promise<void>;
  onCancelOrder: (pedidoId: string) => Promise<void>;
  onAdvanceKitchenStatus: (
    pedidoId: string,
    nextStatus: PedidoCozinhaStatus
  ) => Promise<void>;
  onUpdateOrderItemsAndResolveEdit: (
    pedidoId: string,
    nextItems: PedidoItem[],
    nextObservacoes: string
  ) => Promise<void>;
  onDismissEditAlert: (pedidoId: string) => Promise<void>;
  onPrintJob: (job: PrintJob) => void;
  onNotify: (message: string) => void;
}

type AdminSectionTab = 'promocoes' | 'cardapio' | 'comandas' | 'metricas';
type AdminFilter = 'todas' | 'ativas' | 'pausadas' | 'agendadas';

const FILTER_OPTIONS: CustomSelectOption<AdminFilter>[] = [
  { value: 'todas', label: 'Todas as promoções' },
  { value: 'ativas', label: 'Ativas no ar agora' },
  { value: 'pausadas', label: 'Pausadas' },
  { value: 'agendadas', label: 'Com agendamento' },
];


function promotionToDraft(promo: Promotion): PromotionDraft {
  return {
    titulo: promo.titulo,
    descricao: promo.descricao,
    precoOriginalText: formatNumberToBRLInput(promo.precoOriginal),
    precoPromocionalText: formatNumberToBRLInput(promo.precoPromocional),
    imagemUrl: promo.imagemUrl,
    ativa: promo.ativa,
    agendada: promo.agendada,
    dataInicio: promo.dataInicio ?? '',
    dataFim: promo.dataFim ?? '',
    ordemText: String(promo.ordem),
  };
}

export const AdminPortal = memo(function AdminPortal({
  firestorePromotions,
  loadingPromotions,
  nowTick,
  isInstallable,
  isIOS,
  isInstalled,
  onInstallApp,
  onShowIOSGuide,
  onBackToSite,
  onCreatePromocao,
  onUpdatePromocao,
  onTogglePromocao,
  onDeletePromocao,
  firestoreCategories,
  firestoreMenuItems,
  effectiveCategories,
  isUsingDefaultCatalog,
  loadingMenu,
  onImportCurrentMenu,
  onCreateCategory,
  onUpdateCategory,
  onReorderCategories,
  onDeleteCategory,
  onCreateMenuItem,
  onCreateManyMenuItems,
  onUpdateMenuItem,
  onToggleMenuItemAtivo,
  onDeleteMenuItem,
  effectiveMenuItems,
  mesas,
  loadingMesas,
  pedidos,
  loadingPedidos,
  onCreateMesa,
  onDeleteMesa,
  onJoinMesas,
  onSeparateCombinedMesa,
  onConfirmDeliveryOrder,
  onCancelOrder,
  onAdvanceKitchenStatus,
  onUpdateOrderItemsAndResolveEdit,
  onDismissEditAlert,
  onPrintJob,
  onNotify,
}: AdminPortalProps) {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [authReady, setAuthReady] = useState(false);

  // Unified Login State
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Panel State (ownerPinUnlocked shared in memory between Cardápio & Histórico & Métricas)
  const [activeTab, setActiveTab] = useState<AdminSectionTab>('promocoes');
  const [ownerPinUnlocked, setOwnerPinUnlocked] = useState(false);
  const [pinConfigModalOpen, setPinConfigModalOpen] = useState(false);
  const pinController = useAdminPin(Boolean(user));
  const [filter, setFilter] = useState<AdminFilter>('todas');
  const [signingOut, setSigningOut] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPromo, setEditingPromo] = useState<Promotion | null>(null);
  const [draft, setDraft] = useState<PromotionDraft>(() => createEmptyPromotionDraft(1));
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [compressingImage, setCompressingImage] = useState(false);
  const [imageFeedback, setImageFeedback] = useState<string | null>(null);
  const [extractingAI, setExtractingAI] = useState(false);
  const [aiFeedback, setAiFeedback] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const aiAbortRef = useRef<AbortController | null>(null);
  const aiCanceledByUserRef = useRef(false);

  // Delete Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState<Promotion | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Desktop/Generic PWA Install Tip Modal & 2.5s Smart Install Banner
  const [showInstallTip, setShowInstallTip] = useState(false);
  const [showInstallBanner, setShowInstallBanner] = useState(false);

  // Portal 3-dot Action Menu State
  const [menuTarget, setMenuTarget] = useState<{
    promo: Promotion;
    anchorRect: DOMRect;
  } | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [menuCoords, setMenuCoords] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (!currentUser) {
        setOwnerPinUnlocked(false);
        setPinConfigModalOpen(false);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Position 3-dot Portal menu within viewport
  useLayoutEffect(() => {
    if (!menuTarget) return;
    const { anchorRect } = menuTarget;
    const menuWidth = 188;
    const menuHeight = 156;
    const margin = 12;

    const left = Math.max(
      margin,
      Math.min(anchorRect.right - menuWidth, window.innerWidth - menuWidth - margin)
    );
    const fitsBelow = anchorRect.bottom + 6 + menuHeight <= window.innerHeight - margin;
    const top = fitsBelow
      ? anchorRect.bottom + 6
      : Math.max(margin, anchorRect.top - menuHeight - 6);

    setMenuCoords({ top, left });
  }, [menuTarget]);

  // Close 3-dot Portal menu on outside click / Escape / scroll
  useEffect(() => {
    if (!menuTarget) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && menuRef.current.contains(e.target as Node)) return;
      setMenuTarget(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuTarget(null);
    };
    const onScrollOrResize = () => setMenuTarget(null);

    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [menuTarget]);

  const cancelActiveAIExtraction = useCallback(() => {
    if (aiAbortRef.current) {
      aiCanceledByUserRef.current = true;
      aiAbortRef.current.abort();
      aiAbortRef.current = null;
    }
  }, []);

  const closePromoModal = useCallback(() => {
    cancelActiveAIExtraction();
    setExtractingAI(false);
    setModalOpen(false);
  }, [cancelActiveAIExtraction]);

  useEffect(() => {
    return () => {
      cancelActiveAIExtraction();
    };
  }, [cancelActiveAIExtraction]);

  // Escape closes modals
  useEffect(() => {
    if (!modalOpen && !deleteTarget && !showInstallTip) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (deleteTarget && !deleting) setDeleteTarget(null);
        else if (modalOpen && !saving) closePromoModal();
        else if (showInstallTip) setShowInstallTip(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, saving, deleteTarget, deleting, showInstallTip, closePromoModal]);

  const handleLogin = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const trimmedEmail = email.trim();
      if (!trimmedEmail || !password) {
        setLoginError('Preencha seu e-mail e sua senha para entrar.');
        return;
      }
      setLoginLoading(true);
      setLoginError(null);
      try {
        await signInWithEmailAndPassword(auth, trimmedEmail, password);
        setPassword('');
        onNotify('Login realizado com sucesso.');
      } catch (err) {
        setLoginError(translateAuthError(err));
      } finally {
        setLoginLoading(false);
      }
    },
    [email, password, onNotify]
  );

  const handleSignOut = useCallback(async () => {
    setSigningOut(true);
    setActionError(null);
    try {
      setOwnerPinUnlocked(false);
      setPinConfigModalOpen(false);
      await signOut(auth);
      onNotify('Você saiu do Painel Admin.');
    } catch {
      setActionError('Não foi possível encerrar a sessão agora. Tente novamente.');
    } finally {
      setSigningOut(false);
    }
  }, [onNotify]);

  const handleUnlockOwnerTabs = useCallback(() => {
    setOwnerPinUnlocked(true);
  }, []);

  const handleLockOwnerTabs = useCallback(() => {
    setOwnerPinUnlocked(false);
    setPinConfigModalOpen(false);
    onNotify('Acesso bloqueado. Informe o PIN para abrir Cardápio ou Histórico & Métricas.');
  }, [onNotify]);

  // Smart discreet PWA install banner inside Admin Panel after 2.5s (7-day dismissal)
  useEffect(() => {
    if (!user || isInstalled) {
      setShowInstallBanner(false);
      return;
    }

    try {
      const stored = window.localStorage.getItem(PWA_BANNER_DISMISS_STORAGE_KEY);
      if (isPWABannerDismissed(stored)) {
        setShowInstallBanner(false);
        return;
      }
    } catch {
      // Ignore storage access errors
    }

    const timer = window.setTimeout(() => {
      setShowInstallBanner(true);
    }, PWA_BANNER_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [user, isInstalled]);

  // Close fallback tip modal automatically if app gets installed
  useEffect(() => {
    if (isInstalled) {
      setShowInstallTip(false);
      setShowInstallBanner(false);
    }
  }, [isInstalled]);

  const handleDismissInstallBanner = useCallback(() => {
    setShowInstallBanner(false);
    try {
      const until = computePWABannerDismissUntil();
      window.localStorage.setItem(PWA_BANNER_DISMISS_STORAGE_KEY, String(until));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const handleDownloadAdminApp = useCallback(async () => {
    if (isInstalled) return;
    if (isIOS) {
      onShowIOSGuide();
      return;
    }
    if (isInstallable) {
      const accepted = await onInstallApp();
      if (accepted) {
        setShowInstallBanner(false);
        onNotify('Painel Admin instalado com sucesso!');
      }
      return;
    }
    setShowInstallTip(true);
  }, [isInstalled, isIOS, isInstallable, onInstallApp, onShowIOSGuide, onNotify]);

  const openCreateModal = useCallback(() => {
    cancelActiveAIExtraction();
    setEditingPromo(null);
    setDraft(createEmptyPromotionDraft(firestorePromotions.length + 1));
    setFormError(null);
    setImageFeedback(null);
    setAiFeedback(null);
    setAiError(null);
    setExtractingAI(false);
    setCompressingImage(false);
    setModalOpen(true);
  }, [firestorePromotions.length, cancelActiveAIExtraction]);

  const openEditModal = useCallback(
    (promo: Promotion) => {
      cancelActiveAIExtraction();
      setMenuTarget(null);
      setEditingPromo(promo);
      setDraft(promotionToDraft(promo));
      setFormError(null);
      setImageFeedback(null);
      setAiFeedback(null);
      setAiError(null);
      setExtractingAI(false);
      setCompressingImage(false);
      setModalOpen(true);
    },
    [cancelActiveAIExtraction]
  );

  const handleFileChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      cancelActiveAIExtraction();
      setCompressingImage(true);
      setFormError(null);
      setImageFeedback(null);
      setAiFeedback(null);
      setAiError(null);
      try {
        const result = await compressPromoImage(file);
        setDraft((prev) => ({ ...prev, imagemUrl: result.dataUrl }));
        setImageFeedback(
          `Foto otimizada (${formatFileSizeKB(result.sizeBytes)} • ${result.format} • ${result.width}×${result.height}px)`
        );
      } catch (err) {
        setImageFeedback(null);
        setFormError(
          err instanceof Error
            ? err.message
            : 'Arquivo inválido. Selecione uma imagem válida (JPG, PNG, WebP ou foto do celular).'
        );
      } finally {
        setCompressingImage(false);
      }
    },
    [cancelActiveAIExtraction]
  );

  const handleExtractWithAI = useCallback(async () => {
    const parsed = parseDataUrlImage(draft.imagemUrl);
    if (!parsed) {
      setAiError(PROMO_EXTRACTION_ERROR_MESSAGE);
      return;
    }

    cancelActiveAIExtraction();
    const controller = new AbortController();
    aiAbortRef.current = controller;
    aiCanceledByUserRef.current = false;

    setExtractingAI(true);
    setAiError(null);
    setAiFeedback(null);

    const timeoutId = window.setTimeout(() => {
      controller.abort();
    }, CLIENT_EXTRACTION_TIMEOUT_MS);

    try {
      const response = await fetch('/api/extrair-promocao', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: parsed.imageBase64,
          mimeType: parsed.mimeType,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = (await response.json()) as Partial<ExtractedPromotionData>;
      const nextTitulo = typeof data.titulo === 'string' ? data.titulo.trim() : '';
      const nextDescricao =
        typeof data.descricao === 'string' ? data.descricao.trim() : '';
      const nextPrecoDe =
        typeof data.precoDe === 'string' ? data.precoDe.trim() : '';
      const nextPrecoPor =
        typeof data.precoPor === 'string' ? data.precoPor.trim() : '';

      if (!nextTitulo && !nextDescricao && !nextPrecoDe && !nextPrecoPor) {
        throw new Error('Resposta vazia');
      }

      setDraft((prev) => ({
        ...prev,
        titulo: nextTitulo || prev.titulo,
        descricao: nextDescricao || prev.descricao,
        precoOriginalText: nextPrecoDe,
        precoPromocionalText: nextPrecoPor || prev.precoPromocionalText,
      }));
      setAiFeedback(
        'Campos preenchidos pela IA. Revise ou edite livremente antes de salvar.'
      );
    } catch {
      if (!aiCanceledByUserRef.current) {
        setAiError(PROMO_EXTRACTION_ERROR_MESSAGE);
      }
    } finally {
      window.clearTimeout(timeoutId);
      if (aiAbortRef.current === controller) {
        aiAbortRef.current = null;
      }
      aiCanceledByUserRef.current = false;
      setExtractingAI(false);
    }
  }, [draft.imagemUrl, cancelActiveAIExtraction]);

  const handleSubmitForm = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const validation = validatePromotionDraft(draft);
      if (!validation.valid || !validation.payload) {
        setFormError(validation.error ?? 'Revise os campos antes de salvar.');
        return;
      }

      setSaving(true);
      setFormError(null);
      setActionError(null);
      try {
        if (editingPromo) {
          await onUpdatePromocao(editingPromo.id, validation.payload);
          onNotify('Promoção atualizada com sucesso.');
        } else {
          await onCreatePromocao(validation.payload);
          onNotify('Promoção criada e publicada!');
        }
        closePromoModal();
      } catch {
        setFormError(
          'Não foi possível salvar a promoção. Verifique sua conexão e permissão de acesso.'
        );
      } finally {
        setSaving(false);
      }
    },
    [draft, editingPromo, onCreatePromocao, onUpdatePromocao, onNotify, closePromoModal]
  );

  const handleQuickToggle = useCallback(
    async (promo: Promotion) => {
      setMenuTarget(null);
      setTogglingId(promo.id);
      setActionError(null);
      try {
        await onTogglePromocao(promo.id, !promo.ativa);
        onNotify(!promo.ativa ? 'Promoção ativada.' : 'Promoção pausada.');
      } catch {
        setActionError('Não foi possível alterar o status da promoção.');
      } finally {
        setTogglingId(null);
      }
    },
    [onTogglePromocao, onNotify]
  );

  const handleConfirmDelete = useCallback(async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    setActionError(null);
    try {
      await onDeletePromocao(deleteTarget.id);
      setDeleteTarget(null);
      onNotify('Promoção e imagem excluídas.');
    } catch {
      const msg =
        'Não foi possível excluir a promoção agora. Verifique sua conexão e permissão de acesso.';
      setDeleteError(msg);
      setActionError(msg);
    } finally {
      setDeleting(false);
    }
  }, [deleteTarget, onDeletePromocao, onNotify]);


  const stats = useMemo(() => {
    let activeNow = 0;
    let paused = 0;
    let scheduled = 0;
    let expired = 0;

    for (const promo of firestorePromotions) {
      const state = getPromotionScheduleState(promo, nowTick);
      if (state === 'active') activeNow++;
      if (state === 'paused') paused++;
      if (promo.agendada) scheduled++;
      if (state === 'scheduled-expired') expired++;
    }
    return {
      total: firestorePromotions.length,
      activeNow,
      paused,
      scheduled,
      expired,
    };
  }, [firestorePromotions, nowTick]);

  const activeComandasCount = useMemo(
    () => countActiveComandasBadge(pedidos),
    [pedidos]
  );
  const hasComandasEditAlert = useMemo(
    () => getPendingEditAlertOrders(pedidos).length > 0,
    [pedidos]
  );

  const filteredPromotions = useMemo(() => {
    return firestorePromotions.filter((promo) => {
      const state = getPromotionScheduleState(promo, nowTick);
      if (filter === 'ativas') return state === 'active';
      if (filter === 'pausadas') return !promo.ativa;
      if (filter === 'agendadas') return promo.agendada;
      return true;
    });
  }, [firestorePromotions, filter, nowTick]);

  // 1. Auth Booting State
  if (!authReady) {
    return (
      <section className="relative z-10 min-h-[100dvh] flex items-center justify-center p-4">
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] px-6 py-5 text-sm font-medium text-slate-600 dark:text-slate-300 shadow-lg">
          Verificando acesso...
        </div>
      </section>
    );
  }

  // 2. Unified Login Screen (No Profile Tabs, Zero Technical Jargon)
  if (!user) {
    return (
      <section
        data-testid="admin-login-screen"
        aria-label="Acesso à Área Admin"
        className="relative z-10 min-h-[100dvh] flex items-center justify-center px-4 py-12 pb-[calc(3rem+env(safe-area-inset-bottom))]"
      >
        <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] card-brasa-gelo p-6 sm:p-8 shadow-2xl">
          <div className="flex flex-col items-center text-center">
            <AdminBrandLogo sizeClass="w-20 h-20" />
            <h1 className="mt-4 font-display text-3xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-[#F8FAFC]">
              Área Admin
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Entre com seu e-mail e senha para gerenciar promoções e cardápio.
            </p>
          </div>

          <form onSubmit={handleLogin} className="mt-6 flex flex-col gap-4" noValidate>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="admin-email"
                className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
              >
                E-mail
              </label>
              <input
                id="admin-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seuemail@exemplo.com"
                className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-base sm:text-sm text-slate-900 dark:text-[#F8FAFC] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="admin-password"
                className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
              >
                Senha
              </label>
              <div className="relative flex items-center">
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Digite sua senha"
                  className="w-full min-h-[46px] pl-3.5 pr-12 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-base sm:text-sm text-slate-900 dark:text-[#F8FAFC] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  aria-pressed={showPassword}
                  className="absolute right-1 w-11 h-11 rounded-lg inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                >
                  {showPassword ? (
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="w-5 h-5"
                      aria-hidden="true"
                    >
                      <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20C7 20 2.73 16.11 1 12c.73-1.74 1.87-3.36 3.31-4.69" />
                      <path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c5 0 9.27 3.89 11 8a11.75 11.75 0 0 1-2.16 3.19" />
                      <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
                      <line x1="1" y1="1" x2="23" y2="23" />
                    </svg>
                  ) : (
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="w-5 h-5"
                      aria-hidden="true"
                    >
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            {loginError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-700 dark:text-rose-300"
              >
                {loginError}
              </div>
            )}

            <button
              type="submit"
              disabled={loginLoading}
              className="mt-1 w-full min-h-[48px] rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] disabled:opacity-60 text-white text-sm font-bold tracking-wide shadow-md shadow-[#FF5A00]/25 transition-colors cursor-pointer"
            >
              {loginLoading ? 'Entrando...' : 'Entrar'}
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-slate-100 dark:border-white/[0.06] flex justify-center">
            <button
              type="button"
              onClick={onBackToSite}
              className="min-h-[44px] px-4 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              ← Voltar ao Cardápio
            </button>
          </div>
        </div>
      </section>
    );
  }

  // 3. Authenticated Admin Panel
  return (
    <section
      data-testid="admin-dashboard"
      aria-label="Painel Administrativo Arcon Burguer"
      className="relative z-10 min-h-[100dvh] pb-[calc(3rem+env(safe-area-inset-bottom))]"
    >
      {/* Dedicated Admin Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-white/10 bg-white/95 dark:bg-[#090E1A]/95 pt-[env(safe-area-inset-top)]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <AdminBrandLogo sizeClass="w-11 h-11" />
            <div className="min-w-0">
              <h1 className="font-display text-xl sm:text-2xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white leading-none truncate">
                Painel Admin
              </h1>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                {user.email}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isInstalled && (
              <button
                type="button"
                data-testid="admin-download-pwa-btn"
                onClick={() => void handleDownloadAdminApp()}
                className="min-h-[44px] px-3.5 rounded-xl border border-[#38BDF8]/40 bg-[#38BDF8]/10 hover:bg-[#38BDF8]/20 text-xs sm:text-sm font-semibold text-[#0284C7] dark:text-[#38BDF8] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <DownloadIcon className="w-4 h-4 shrink-0" />
                <span>Baixar Painel Admin</span>
              </button>
            )}

            <button
              type="button"
              onClick={onBackToSite}
              className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111827] hover:border-slate-400 dark:hover:border-white/30 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              Ver Site
            </button>

            <button
              type="button"
              disabled={signingOut}
              onClick={handleSignOut}
              className="min-h-[44px] px-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-60 text-xs sm:text-sm font-semibold text-rose-700 dark:text-rose-300 transition-colors cursor-pointer whitespace-nowrap"
            >
              {signingOut ? 'Saindo...' : 'Sair'}
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 flex flex-col gap-6 min-w-0">
        {/* Discreet Smart PWA Install Banner (appears after 2.5s, 7-day dismissal, auto-hides when installed) */}
        {!isInstalled && showInstallBanner && (
          <div
            role="region"
            aria-label="Instalar aplicativo Painel Admin"
            data-testid="admin-pwa-banner"
            className="sheet-panel-enter rounded-2xl border border-[#38BDF8]/30 bg-white dark:bg-[#111827] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg"
          >
            <div className="flex items-center gap-3 min-w-0">
              <AdminBrandLogo sizeClass="w-11 h-11" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                  Instale o Arcon Admin como aplicativo
                </p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                  Abra direto no Painel Admin em tela cheia no seu aparelho.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                data-testid="admin-pwa-banner-dismiss"
                onClick={handleDismissInstallBanner}
                className="min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
              >
                Depois
              </button>
              <button
                type="button"
                data-testid="admin-pwa-banner-install"
                onClick={() => void handleDownloadAdminApp()}
                className="min-h-[42px] px-4 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 shadow-md shadow-[#FF5A00]/25 transition-colors cursor-pointer whitespace-nowrap"
              >
                <DownloadIcon className="w-4 h-4 shrink-0" />
                <span>Instalar agora</span>
              </button>
            </div>
          </div>
        )}

        {/* Segmented Pill Tab Switcher: Promoções | Cardápio | Comandas */}
        <div
          role="tablist"
          aria-label="Seções do Painel Admin"
          data-testid="admin-section-tabs"
          className="inline-flex flex-wrap self-start p-1 rounded-2xl sm:rounded-full border border-slate-200 dark:border-white/12 bg-slate-100/90 dark:bg-[#111827] shadow-sm gap-1"
        >
          <button
            type="button"
            role="tab"
            data-testid="admin-tab-promocoes"
            aria-selected={activeTab === 'promocoes'}
            onClick={() => setActiveTab('promocoes')}
            className={`min-h-[40px] px-4 sm:px-5 rounded-full text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-[background-color,color,transform] duration-200 cursor-pointer ${
              activeTab === 'promocoes'
                ? 'bg-[#FF5A00] text-white shadow-sm shadow-[#FF5A00]/30'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <span>Promoções</span>
            <span
              className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold tabular-nums ${
                activeTab === 'promocoes'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-200/80 dark:bg-white/[0.08] text-slate-600 dark:text-slate-300'
              }`}
            >
              {stats.total}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            data-testid="admin-tab-cardapio"
            aria-selected={activeTab === 'cardapio'}
            onClick={() => setActiveTab('cardapio')}
            className={`min-h-[40px] px-4 sm:px-5 rounded-full text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-[background-color,color,transform] duration-200 cursor-pointer ${
              activeTab === 'cardapio'
                ? 'bg-[#FF5A00] text-white shadow-sm shadow-[#FF5A00]/30'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <PinLockIcon
              unlocked={ownerPinUnlocked}
              className="w-3.5 h-3.5 shrink-0"
            />
            <span>Cardápio</span>
            <span
              className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold tabular-nums ${
                activeTab === 'cardapio'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-200/80 dark:bg-white/[0.08] text-slate-600 dark:text-slate-300'
              }`}
            >
              {firestoreMenuItems.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            data-testid="admin-tab-comandas"
            aria-selected={activeTab === 'comandas'}
            onClick={() => setActiveTab('comandas')}
            className={`min-h-[40px] px-4 sm:px-5 rounded-full text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-[background-color,color,transform] duration-200 cursor-pointer ${
              activeTab === 'comandas'
                ? 'bg-[#FF5A00] text-white shadow-sm shadow-[#FF5A00]/30'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <span>Comandas</span>
            <span
              className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold tabular-nums ${
                activeTab === 'comandas'
                  ? 'bg-white/20 text-white'
                  : activeComandasCount > 0
                  ? 'bg-[#FF5A00] text-white'
                  : 'bg-slate-200/80 dark:bg-white/[0.08] text-slate-600 dark:text-slate-300'
              }`}
            >
              {activeComandasCount}
            </span>
            {hasComandasEditAlert && (
              <span
                className="w-2 h-2 rounded-full bg-amber-400 animate-status-dot"
                aria-label="Mesa solicitou alteração no pedido"
              />
            )}
          </button>

          <button
            type="button"
            role="tab"
            data-testid="admin-tab-metricas"
            aria-selected={activeTab === 'metricas'}
            onClick={() => setActiveTab('metricas')}
            className={`min-h-[40px] px-4 sm:px-5 rounded-full text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-[background-color,color,transform] duration-200 cursor-pointer ${
              activeTab === 'metricas'
                ? 'bg-[#FF5A00] text-white shadow-sm shadow-[#FF5A00]/30'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <PinLockIcon
              unlocked={ownerPinUnlocked}
              className="w-3.5 h-3.5 shrink-0"
            />
            <span>Histórico & Métricas</span>
          </button>
        </div>

        {activeTab === 'metricas' ? (
          ownerPinUnlocked ? (
            <AdminMetricsManager
              pedidos={pedidos}
              loadingPedidos={loadingPedidos}
              onOpenConfigPin={() => setPinConfigModalOpen(true)}
              onLock={handleLockOwnerTabs}
              onDeleteOrder={onCancelOrder}
              onNotify={onNotify}
            />
          ) : (
            <AdminPinLockScreen
              sectionKey="metricas"
              sectionTitle="Histórico & Métricas"
              sectionSubtitle="Acesso exclusivo do dono. Informe o PIN de 4 dígitos para visualizar o faturamento."
              pinController={pinController}
              onUnlock={handleUnlockOwnerTabs}
              onNotify={onNotify}
            />
          )
        ) : activeTab === 'comandas' ? (
          <AdminComandasManager
            mesas={mesas}
            loadingMesas={loadingMesas}
            pedidos={pedidos}
            loadingPedidos={loadingPedidos}
            effectiveMenuItems={effectiveMenuItems}
            onCreateMesa={onCreateMesa}
            onDeleteMesa={onDeleteMesa}
            onJoinMesas={onJoinMesas}
            onSeparateCombinedMesa={onSeparateCombinedMesa}
            onConfirmDeliveryOrder={onConfirmDeliveryOrder}
            onCancelOrder={onCancelOrder}
            onAdvanceKitchenStatus={onAdvanceKitchenStatus}
            onUpdateOrderItemsAndResolveEdit={onUpdateOrderItemsAndResolveEdit}
            onDismissEditAlert={onDismissEditAlert}
            onPrintJob={onPrintJob}
            onNotify={onNotify}
          />
        ) : activeTab === 'cardapio' ? (
          ownerPinUnlocked ? (
            <div
              key="cardapio-unlocked-wrap"
              className="flex flex-col gap-4 min-w-0"
            >
              <AdminPinSecurityBar
                onOpenConfigPin={() => setPinConfigModalOpen(true)}
                onLock={handleLockOwnerTabs}
              />
              <AdminMenuManager
                firestoreCategories={firestoreCategories}
                firestoreItems={firestoreMenuItems}
                effectiveCategories={effectiveCategories}
                isUsingDefaultCatalog={isUsingDefaultCatalog}
                loading={loadingMenu}
                onImportCurrentMenu={onImportCurrentMenu}
                onCreateCategory={onCreateCategory}
                onUpdateCategory={onUpdateCategory}
                onReorderCategories={onReorderCategories}
                onDeleteCategory={onDeleteCategory}
                onCreateMenuItem={onCreateMenuItem}
                onCreateManyMenuItems={onCreateManyMenuItems}
                onUpdateMenuItem={onUpdateMenuItem}
                onToggleMenuItemAtivo={onToggleMenuItemAtivo}
                onDeleteMenuItem={onDeleteMenuItem}
                onNotify={onNotify}
              />
            </div>
          ) : (
            <AdminPinLockScreen
              sectionKey="cardapio"
              sectionTitle="Cardápio"
              sectionSubtitle="Acesso exclusivo do dono. Informe o PIN de 4 dígitos para gerenciar categorias e itens do cardápio."
              pinController={pinController}
              onUnlock={handleUnlockOwnerTabs}
              onNotify={onNotify}
            />
          )
        ) : (
        <div
          key="promocoes-tab"
          data-testid="admin-promocoes-panel"
          className="admin-tab-panel-enter flex flex-col gap-6 min-w-0"
        >
        {/* KPI Row + Primary Create Action */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3 flex-1 max-w-xl">
            <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] px-3.5 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                No ar
              </p>
              <p className="mt-1 font-display text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {stats.activeNow}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] px-3.5 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Pausadas
              </p>
              <p className="mt-1 font-display text-2xl font-extrabold text-slate-800 dark:text-slate-200 tabular-nums">
                {stats.paused}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] px-3.5 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Agendadas
              </p>
              <p className="mt-1 font-display text-2xl font-extrabold text-[#0284C7] dark:text-[#38BDF8] tabular-nums">
                {stats.scheduled}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="admin-new-promo-btn"
            onClick={openCreateModal}
            className="min-h-[48px] px-5 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] active:scale-[0.98] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-md shadow-[#FF5A00]/25 transition-colors cursor-pointer whitespace-nowrap"
          >
            <PlusIcon className="w-4 h-4 shrink-0" />
            <span>Nova Promoção</span>
          </button>
        </div>

        {/* Conditional Alerts (strictly omitted when count === 0) */}
        {actionError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300"
          >
            {actionError}
          </div>
        )}

        {stats.expired > 0 && (
          <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">
            {stats.expired === 1
              ? '1 promoção agendada já encerrou e foi ocultada automaticamente do site.'
              : `${stats.expired} promoções agendadas já encerraram e foram ocultadas automaticamente do site.`}
          </div>
        )}

        {/* Filter Bar (CustomSelect in Portal z-[80] — ZERO native <select>) */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="w-full sm:w-64">
            <CustomSelect
              id="admin-promo-filter"
              label="Filtrar promoções"
              value={filter}
              options={FILTER_OPTIONS}
              onChange={setFilter}
            />
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Agendamentos seguem automaticamente o horário de Brasília.
          </p>
        </div>

        {/* Promotions List */}
        {loadingPromotions ? (
          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Carregando promoções...
          </div>
        ) : firestorePromotions.length === 0 ? (
          <div
            data-testid="admin-empty-promotions"
            className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] card-brasa-gelo p-6 sm:p-8 text-center"
          >
            <h2 className="font-display text-2xl font-extrabold uppercase text-slate-900 dark:text-white">
              Nenhuma promoção cadastrada
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              Crie sua primeira promoção para exibi-la em tempo real no cardápio.
            </p>
            <div className="mt-5 flex items-center justify-center">
              <button
                type="button"
                data-testid="admin-empty-create-btn"
                onClick={openCreateModal}
                className="min-h-[48px] px-6 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] active:scale-[0.98] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-md shadow-[#FF5A00]/25 transition-colors cursor-pointer"
              >
                <PlusIcon className="w-4 h-4 shrink-0" />
                <span>Nova Promoção</span>
              </button>
            </div>
          </div>
        ) : filteredPromotions.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Nenhuma promoção encontrada neste filtro.
          </div>
        ) : (
          <div className="flex flex-col gap-3.5">
            {filteredPromotions.map((promo) => {
              const state = getPromotionScheduleState(promo, nowTick);
              const badgeMap = {
                active: {
                  label: 'No ar',
                  cls: 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
                },
                paused: {
                  label: 'Pausada',
                  cls: 'border-slate-300 dark:border-white/15 bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300',
                },
                'scheduled-upcoming': {
                  label: 'Agendada',
                  cls: 'border-[#38BDF8]/40 bg-[#38BDF8]/12 text-[#0284C7] dark:text-[#38BDF8]',
                },
                'scheduled-expired': {
                  label: 'Encerrada',
                  cls: 'border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300',
                },
              } as const;
              const badge = badgeMap[state];
              const isBusy = togglingId === promo.id;

              return (
                <article
                  key={promo.id}
                  className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] card-brasa-gelo p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0"
                >
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden bg-[#090E1A] border border-slate-200 dark:border-white/10 shrink-0">
                      <img
                        src={promo.imagemUrl}
                        alt={promo.titulo}
                        className="w-full h-full object-cover"
                        loading="lazy"
                        decoding="async"
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          Ordem #{promo.ordem}
                        </span>
                      </div>

                      <h3 className="mt-1 font-display text-xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white leading-tight truncate">
                        {promo.titulo}
                      </h3>

                      {promo.descricao && (
                        <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400 line-clamp-2">
                          {promo.descricao}
                        </p>
                      )}

                      <div className="mt-2 flex flex-wrap items-baseline gap-2">
                        {promo.precoOriginal !== null &&
                          promo.precoOriginal > promo.precoPromocional && (
                            <span className="text-xs text-slate-500 dark:text-slate-400 line-through tabular-nums">
                              De {formatBRL(promo.precoOriginal)}
                            </span>
                          )}
                        <span className="text-sm sm:text-base font-bold text-[#EA580C] dark:text-[#FF5A00] tabular-nums">
                          Por {formatBRL(promo.precoPromocional)}
                        </span>
                      </div>

                      {promo.agendada && (promo.dataInicio || promo.dataFim) && (
                        <p className="mt-1 text-xs text-[#0284C7] dark:text-[#38BDF8] tabular-nums">
                          {promo.dataInicio
                            ? `Início: ${formatBrasiliaDateBR(promo.dataInicio, true)}`
                            : ''}
                          {promo.dataInicio && promo.dataFim ? ' • ' : ''}
                          {promo.dataFim
                            ? `Fim: ${formatBrasiliaDateBR(promo.dataFim, true)}`
                            : ''}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Quick Toggle + 3-Dot Portal Action Menu */}
                  <div className="flex items-center justify-end gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-white/[0.06] shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleQuickToggle(promo)}
                      aria-pressed={promo.ativa}
                      className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 ${
                        promo.ativa
                          ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                          : 'border-slate-300 dark:border-white/15 bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-200 hover:border-[#FF5A00]'
                      }`}
                    >
                      {isBusy ? 'Salvando...' : promo.ativa ? 'Ativa' : 'Pausada'}
                    </button>

                    <button
                      type="button"
                      aria-label={`Mais ações para ${promo.titulo}`}
                      aria-haspopup="menu"
                      aria-expanded={menuTarget?.promo.id === promo.id}
                      onClick={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        setMenuTarget((prev) =>
                          prev?.promo.id === promo.id
                            ? null
                            : { promo, anchorRect: rect }
                        );
                      }}
                      className="w-11 h-11 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#1B2436] hover:border-[#38BDF8] text-slate-700 dark:text-slate-200 inline-flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        className="w-5 h-5"
                        aria-hidden="true"
                      >
                        <circle cx="12" cy="5" r="1.8" />
                        <circle cx="12" cy="12" r="1.8" />
                        <circle cx="12" cy="19" r="1.8" />
                      </svg>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
        </div>
        )}
      </div>

      {/* 3-Dot Action Menu rendered in Portal z-[80] */}
      {menuTarget &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={`Opções para ${menuTarget.promo.titulo}`}
            style={{
              position: 'fixed',
              top: `${menuCoords.top}px`,
              left: `${menuCoords.left}px`,
              width: '188px',
            }}
            className="z-[80] rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#1B2436] p-1.5 shadow-2xl"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => openEditModal(menuTarget.promo)}
              className="w-full min-h-[44px] px-3 rounded-lg text-left text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              Editar
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => handleQuickToggle(menuTarget.promo)}
              className="w-full min-h-[44px] px-3 rounded-lg text-left text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              {menuTarget.promo.ativa ? 'Pausar' : 'Ativar'}
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const target = menuTarget.promo;
                setMenuTarget(null);
                setDeleteError(null);
                setDeleteTarget(target);
              }}
              className="w-full min-h-[44px] px-3 rounded-lg text-left text-sm font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
            >
              Excluir
            </button>
          </div>,
          document.body
        )}

      {/* Create / Edit Promotion Modal (Solid Backdrop, Opaque Mobile Bottom-Sheet) */}
      {modalOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editingPromo ? 'Editar promoção' : 'Nova promoção'}
            className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center sm:p-4"
          >
            <div
              onClick={() => {
                if (!saving) closePromoModal();
              }}
              className="fixed inset-0 bg-slate-950/75"
              aria-hidden="true"
            />
            <div className="sheet-panel-enter relative z-10 w-full sm:max-w-lg max-h-[92dvh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111827] shadow-2xl overflow-hidden">
              {/* Modal Header */}
              <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-3 shrink-0">
                <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
                  {editingPromo ? 'Editar Promoção' : 'Nova Promoção'}
                </h2>
                <button
                  type="button"
                  disabled={saving}
                  onClick={closePromoModal}
                  aria-label="Fechar janela"
                  className="w-11 h-11 rounded-xl border border-slate-200 dark:border-white/15 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <CloseIcon className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable Form Body */}
              <form
                onSubmit={handleSubmitForm}
                className="flex-1 overflow-y-auto overscroll-contain p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] flex flex-col gap-4"
              >
                {/* Image Preview + Upload + Presets */}
                <div className="flex flex-col gap-2.5">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Foto da promoção
                  </span>

                  <div className="flex items-center gap-3.5">
                    <div className="w-20 h-20 rounded-xl overflow-hidden bg-[#090E1A] border border-slate-200 dark:border-white/15 shrink-0">
                      {draft.imagemUrl ? (
                        <img
                          src={draft.imagemUrl}
                          alt="Prévia da promoção"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[11px] text-slate-400 text-center px-1">
                          Sem foto
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col gap-2 flex-1 min-w-0">
                      <label
                        className={`min-h-[44px] px-3.5 rounded-xl border border-[#38BDF8]/40 bg-[#38BDF8]/10 hover:bg-[#38BDF8]/20 text-[#0284C7] dark:text-[#38BDF8] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                          compressingImage ? 'opacity-75 cursor-wait' : 'cursor-pointer'
                        }`}
                      >
                        {compressingImage && (
                          <span
                            aria-hidden="true"
                            className="w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent animate-spin shrink-0"
                          />
                        )}
                        <span>
                          {compressingImage ? 'Comprimindo foto...' : 'Enviar foto do aparelho'}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          data-testid="promo-image-input"
                          disabled={compressingImage || saving}
                          onChange={handleFileChange}
                          className="sr-only"
                        />
                      </label>
                    </div>
                  </div>

                  {compressingImage && (
                    <p
                      role="status"
                      aria-live="polite"
                      className="text-xs font-medium text-[#0284C7] dark:text-[#38BDF8]"
                    >
                      Otimizando imagem automaticamente para salvar leve no banco...
                    </p>
                  )}

                  {!compressingImage && imageFeedback && (
                    <p
                      role="status"
                      aria-live="polite"
                      data-testid="promo-image-feedback"
                      className="text-xs font-medium text-emerald-600 dark:text-emerald-400 tabular-nums"
                    >
                      {imageFeedback}
                    </p>
                  )}

                  {/* Discreet AI Auto-Fill Action (appears once compressed photo is uploaded) */}
                  {!compressingImage && draft.imagemUrl.startsWith('data:image/') && (
                    <div className="flex flex-col gap-2 pt-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          data-testid="promo-ai-extract-btn"
                          disabled={extractingAI || saving}
                          aria-busy={extractingAI}
                          onClick={handleExtractWithAI}
                          className="min-h-[42px] px-3.5 rounded-xl border border-[#FF5A00]/40 bg-[#FF5A00]/10 hover:bg-[#FF5A00]/20 disabled:opacity-70 text-[#EA580C] dark:text-[#FF5A00] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                        >
                          {extractingAI ? (
                            <span
                              aria-hidden="true"
                              className="w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent animate-spin shrink-0"
                            />
                          ) : (
                            <svg
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.9"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              className="w-4 h-4 shrink-0"
                              aria-hidden="true"
                            >
                              <path d="M4 8V6a2 2 0 0 1 2-2h2" />
                              <path d="M16 4h2a2 2 0 0 1 2 2v2" />
                              <path d="M20 16v2a2 2 0 0 1-2 2h-2" />
                              <path d="M8 20H6a2 2 0 0 1-2-2v-2" />
                              <line x1="8" y1="10" x2="16" y2="10" />
                              <line x1="8" y1="14" x2="13" y2="14" />
                            </svg>
                          )}
                          <span>
                            {extractingAI ? 'Lendo arte...' : 'Preencher com IA'}
                          </span>
                        </button>

                        {extractingAI && (
                          <button
                            type="button"
                            data-testid="promo-ai-cancel-btn"
                            onClick={cancelActiveAIExtraction}
                            className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                          >
                            Cancelar
                          </button>
                        )}
                      </div>

                      {!extractingAI && aiFeedback && (
                        <p
                          role="status"
                          aria-live="polite"
                          data-testid="promo-ai-feedback"
                          className="text-xs font-medium text-[#0284C7] dark:text-[#38BDF8]"
                        >
                          {aiFeedback}
                        </p>
                      )}

                      {!extractingAI && aiError && (
                        <p
                          role="alert"
                          data-testid="promo-ai-error"
                          className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-800 dark:text-amber-300"
                        >
                          {aiError}
                        </p>
                      )}
                    </div>
                  )}

                  <input
                    type="url"
                    value={draft.imagemUrl.startsWith('data:') ? '' : draft.imagemUrl}
                    onChange={(e) => {
                      cancelActiveAIExtraction();
                      setImageFeedback(null);
                      setAiFeedback(null);
                      setAiError(null);
                      setDraft((prev) => ({ ...prev, imagemUrl: e.target.value }));
                    }}
                    placeholder="Ou cole o link da imagem (https://...)"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-base sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
                  />
                </div>

                {/* Title */}
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="promo-titulo"
                    className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                  >
                    Título da promoção
                  </label>
                  <input
                    id="promo-titulo"
                    type="text"
                    maxLength={120}
                    value={draft.titulo}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, titulo: e.target.value }))
                    }
                    placeholder="Ex: Promoção de Fim de Ano"
                    className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-base sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
                  />
                </div>

                {/* Description */}
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="promo-descricao"
                    className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                  >
                    Descrição
                  </label>
                  <textarea
                    id="promo-descricao"
                    rows={3}
                    maxLength={500}
                    value={draft.descricao}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, descricao: e.target.value }))
                    }
                    placeholder="Itens incluídos, molhos e observações..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-base sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF5A00] resize-none"
                  />
                </div>

                {/* Prices & Order (String state + inputMode="decimal", no clamping onChange) */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="promo-preco-original"
                      className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                    >
                      De (opcional)
                    </label>
                    <input
                      id="promo-preco-original"
                      type="text"
                      inputMode="decimal"
                      value={draft.precoOriginalText}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          precoOriginalText: e.target.value,
                        }))
                      }
                      placeholder="32,00"
                      className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-base sm:text-sm text-slate-900 dark:text-white tabular-nums placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="promo-preco-promocional"
                      className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                    >
                      Por (R$)
                    </label>
                    <input
                      id="promo-preco-promocional"
                      type="text"
                      inputMode="decimal"
                      value={draft.precoPromocionalText}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          precoPromocionalText: e.target.value,
                        }))
                      }
                      placeholder="20,00"
                      className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-base sm:text-sm text-slate-900 dark:text-white tabular-nums placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
                    />
                  </div>

                  <div className="col-span-2 sm:col-span-1 flex flex-col gap-1.5">
                    <label
                      htmlFor="promo-ordem"
                      className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                    >
                      Ordem
                    </label>
                    <input
                      id="promo-ordem"
                      type="text"
                      inputMode="numeric"
                      value={draft.ordemText}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, ordemText: e.target.value }))
                      }
                      placeholder="1"
                      className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-base sm:text-sm text-slate-900 dark:text-white tabular-nums placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
                    />
                  </div>
                </div>

                {/* Switches: Active & Scheduled */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="min-h-[48px] px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] flex items-center justify-between gap-3 cursor-pointer">
                    <span className="text-sm font-medium text-slate-800 dark:text-slate-100">
                      Promoção ativa
                    </span>
                    <input
                      type="checkbox"
                      checked={draft.ativa}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, ativa: e.target.checked }))
                      }
                      className="w-5 h-5 accent-[#FF5A00] cursor-pointer"
                    />
                  </label>

                  <label className="min-h-[48px] px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] flex items-center justify-between gap-3 cursor-pointer">
                    <span className="text-sm font-medium text-slate-800 dark:text-slate-100">
                      Agendar período
                    </span>
                    <input
                      type="checkbox"
                      checked={draft.agendada}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, agendada: e.target.checked }))
                      }
                      className="w-5 h-5 accent-[#38BDF8] cursor-pointer"
                    />
                  </label>
                </div>

                {/* Schedule Date/Time Fields (Brasilia Time, Displayed in DD/MM/YYYY) */}
                {draft.agendada && (
                  <div className="rounded-xl border border-[#38BDF8]/30 bg-[#38BDF8]/5 p-3.5 flex flex-col gap-3">
                    <p className="text-xs font-semibold text-[#0284C7] dark:text-[#38BDF8]">
                      Período de exibição (Horário de Brasília)
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="flex flex-col gap-1">
                        <label
                          htmlFor="promo-data-inicio"
                          className="text-xs font-medium text-slate-600 dark:text-slate-300"
                        >
                          Início
                        </label>
                        <input
                          id="promo-data-inicio"
                          type="datetime-local"
                          value={draft.dataInicio}
                          onChange={(e) =>
                            setDraft((prev) => ({ ...prev, dataInicio: e.target.value }))
                          }
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-base sm:text-sm text-slate-900 dark:text-white"
                        />
                        {draft.dataInicio && (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {formatBrasiliaDateBR(draft.dataInicio, true)}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-col gap-1">
                        <label
                          htmlFor="promo-data-fim"
                          className="text-xs font-medium text-slate-600 dark:text-slate-300"
                        >
                          Término
                        </label>
                        <input
                          id="promo-data-fim"
                          type="datetime-local"
                          value={draft.dataFim}
                          onChange={(e) =>
                            setDraft((prev) => ({ ...prev, dataFim: e.target.value }))
                          }
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-base sm:text-sm text-slate-900 dark:text-white"
                        />
                        {draft.dataFim && (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {formatBrasiliaDateBR(draft.dataFim, true)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {formError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-700 dark:text-rose-300"
                  >
                    {formError}
                  </div>
                )}

                <div className="pt-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={closePromoModal}
                    className="min-h-[46px] px-5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-slate-700 dark:text-slate-200 text-sm font-semibold cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={saving || compressingImage}
                    className="min-h-[46px] px-6 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-md shadow-[#FF5A00]/25 transition-colors cursor-pointer"
                  >
                    {(saving || compressingImage) && (
                      <span
                        aria-hidden="true"
                        className="w-3.5 h-3.5 rounded-full border-2 border-white border-t-transparent animate-spin shrink-0"
                      />
                    )}
                    <span>
                      {compressingImage
                        ? 'Comprimindo foto...'
                        : saving
                        ? 'Salvando...'
                        : editingPromo
                        ? 'Salvar alterações'
                        : 'Publicar promoção'}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Delete Confirmation Modal */}
      {deleteTarget &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirmar exclusão da promoção"
            className="fixed inset-0 z-[80] flex items-center justify-center p-4"
          >
            <div
              onClick={() => {
                if (!deleting) setDeleteTarget(null);
              }}
              className="fixed inset-0 bg-slate-950/75"
              aria-hidden="true"
            />
            <div className="relative z-10 w-full max-w-sm rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111827] p-5 shadow-2xl">
              <h3 className="font-display text-2xl font-extrabold uppercase text-slate-900 dark:text-white">
                Excluir promoção?
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                A promoção <strong>{deleteTarget.titulo}</strong> e sua imagem serão removidas do banco e do site imediatamente.
              </p>
              {deleteError && (
                <div
                  role="alert"
                  className="mt-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300"
                >
                  {deleteError}
                </div>
              )}
              <div className="mt-5 flex justify-end gap-2.5">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => {
                    setDeleteError(null);
                    setDeleteTarget(null);
                  }}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-white/15 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleConfirmDelete}
                  className="min-h-[44px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {deleting && (
                    <span
                      aria-hidden="true"
                      className="w-3.5 h-3.5 rounded-full border-2 border-white border-t-transparent animate-spin shrink-0"
                    />
                  )}
                  <span>{deleting ? 'Excluindo...' : 'Sim, excluir'}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Generic/Desktop PWA Install Modal */}
      {showInstallTip &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Baixar Painel Admin"
            className="fixed inset-0 z-[80] flex items-center justify-center p-4"
          >
            <div
              onClick={() => setShowInstallTip(false)}
              className="fixed inset-0 bg-slate-950/75"
              aria-hidden="true"
            />
            <div className="relative z-10 w-full max-w-sm rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111827] p-5 shadow-2xl">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-xl font-extrabold uppercase text-slate-900 dark:text-white">
                  Baixar Painel Admin
                </h3>
                <button
                  type="button"
                  onClick={() => setShowInstallTip(false)}
                  aria-label="Fechar"
                  className="w-9 h-9 rounded-lg border border-slate-200 dark:border-white/15 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <CloseIcon className="w-4 h-4" />
                </button>
              </div>
              {isInstalled ? (
                <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                  O aplicativo já está instalado neste aparelho e pronto para abrir direto da tela inicial.
                </p>
              ) : (
                <ol className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300 list-decimal list-inside">
                  <li>
                    Abra o menu do navegador (ícone de instalar na barra de endereço ou <strong>⋮</strong>).
                  </li>
                  <li>
                    Escolha <strong>Instalar aplicativo</strong> ou <strong>Adicionar à Tela de Início</strong>.
                  </li>
                  <li>
                    Confirme para acessar o Painel Admin como app independente.
                  </li>
                </ol>
              )}
              <button
                type="button"
                onClick={() => setShowInstallTip(false)}
                className="mt-4 w-full min-h-[44px] rounded-xl bg-[#FF5A00] text-white text-sm font-bold cursor-pointer"
              >
                Entendi
              </button>
            </div>
          </div>,
          document.body
        )}
      {/* Shared Configurar PIN Modal (accessible from both Cardápio and Histórico & Métricas) */}
      <AdminPinConfigModal
        open={pinConfigModalOpen}
        onClose={() => setPinConfigModalOpen(false)}
        pinController={pinController}
        onNotify={onNotify}
      />
    </section>
  );
});
