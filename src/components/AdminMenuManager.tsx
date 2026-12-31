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
  ArrowDown,
  ArrowUp,
  Camera,
  FolderPlus,
  ImagePlus,
  ScanText,
  Trash2,
} from 'lucide-react';
import { formatBRL } from '../utils/catalogLogic';
import {
  CategoryAccentColor,
  CLIENT_MENU_EXTRACTION_TIMEOUT_MS,
  createEmptyMenuItemDraft,
  formatMenuPriceForInput,
  matchSuggestedCategoryId,
  MENU_EXTRACTION_ERROR_MESSAGE,
  MenuCategoryDoc,
  MenuCategoryDraft,
  MenuExtractionResult,
  MenuItemDoc,
  MenuItemDraft,
  validateCategoryDraft,
  validateMenuItemDraft,
} from '../utils/menuAdminLogic';
import { parseDataUrlImage } from '../utils/promoExtraction';
import {
  compressPromoImage,
  formatFileSizeKB,
} from '../utils/promotionsLogic';
import { CloseIcon, PlusIcon } from './BrandGraphics';
import { CustomSelect, CustomSelectOption } from './CustomSelect';
import {
  HorizontalCategoryBar,
  HorizontalCategoryItem,
} from './HorizontalCategoryBar';

interface AdminMenuManagerProps {
  firestoreCategories: MenuCategoryDoc[];
  firestoreItems: MenuItemDoc[];
  effectiveCategories: MenuCategoryDoc[];
  isUsingDefaultCatalog: boolean;
  loading: boolean;
  onImportCurrentMenu: () => Promise<void>;
  onCreateCategory: (draft: MenuCategoryDraft) => Promise<void>;
  onUpdateCategory: (id: string, draft: MenuCategoryDraft) => Promise<void>;
  onReorderCategories: (ordered: MenuCategoryDoc[]) => Promise<void>;
  onDeleteCategory: (id: string) => Promise<void>;
  onCreateMenuItem: (
    draft: MenuItemDraft,
    categories: MenuCategoryDoc[]
  ) => Promise<void>;
  onCreateManyMenuItems: (
    drafts: MenuItemDraft[],
    categories: MenuCategoryDoc[]
  ) => Promise<void>;
  onUpdateMenuItem: (
    id: string,
    draft: MenuItemDraft,
    categories: MenuCategoryDoc[]
  ) => Promise<void>;
  onToggleMenuItemAtivo: (id: string, nextAtivo: boolean) => Promise<void>;
  onDeleteMenuItem: (id: string) => Promise<void>;
  onNotify: (message: string) => void;
}

interface ReviewExtractedItem {
  tempId: string;
  selected: boolean;
  nome: string;
  descricao: string;
  precoText: string;
  categoriaId: string;
}

const ACCENT_COLOR_OPTIONS: CustomSelectOption<CategoryAccentColor>[] = [
  { value: 'orange', label: 'Laranja Brasa' },
  { value: 'blue', label: 'Azul Gelo' },
  { value: 'slate', label: 'Neutro' },
];

const BURGER_LINE_OPTIONS: CustomSelectOption<'100g' | '150g'>[] = [
  { value: '100g', label: 'Linha 100g' },
  { value: '150g', label: 'Linha 150g Premium' },
];

function itemToDraft(item: MenuItemDoc): MenuItemDraft {
  return {
    nome: item.nome,
    descricao: item.descricao,
    precoText: formatMenuPriceForInput(item.preco),
    categoriaId: item.categoriaId,
    imagemUrl: item.imagemUrl,
    ativo: item.ativo,
    ordem: item.ordem,
    subgrupo: item.subgrupo ?? null,
    pressao: item.pressao ?? null,
    sauceMode: item.sauceMode ?? null,
    sauceHighlight: item.sauceHighlight ?? null,
    nameStyle: item.nameStyle ?? null,
    featuredFullWidth: Boolean(item.featuredFullWidth),
    variantes: item.variantes ?? null,
  };
}

export const AdminMenuManager = memo(function AdminMenuManager({
  firestoreCategories,
  firestoreItems,
  effectiveCategories,
  isUsingDefaultCatalog,
  loading,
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
  onNotify,
}: AdminMenuManagerProps) {
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('todas');
  const [searchTerm, setSearchTerm] = useState('');
  const [importingMenu, setImportingMenu] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Item Modal State
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItemDoc | null>(null);
  const [itemDraft, setItemDraft] = useState<MenuItemDraft>(() =>
    createEmptyMenuItemDraft('hamburgueres', 0)
  );
  const [itemFormError, setItemFormError] = useState<string | null>(null);
  const [savingItem, setSavingItem] = useState(false);
  const [compressingImage, setCompressingImage] = useState(false);
  const [imageFeedback, setImageFeedback] = useState<string | null>(null);

  // AI Photo Extraction State
  const [extractingAI, setExtractingAI] = useState(false);
  const [aiFeedback, setAiFeedback] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [reviewItems, setReviewItems] = useState<ReviewExtractedItem[]>([]);
  const aiAbortRef = useRef<AbortController | null>(null);
  const aiCanceledRef = useRef(false);

  // Category Manager Modal State
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState<CategoryAccentColor>('orange');
  const [catFormError, setCatFormError] = useState<string | null>(null);
  const [savingCat, setSavingCat] = useState(false);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState('');
  const [editingCatColor, setEditingCatColor] =
    useState<CategoryAccentColor>('orange');
  const [deletingCatId, setDeletingCatId] = useState<string | null>(null);

  // Delete Item Modal State
  const [deleteTarget, setDeleteTarget] = useState<MenuItemDoc | null>(null);
  const [deletingItem, setDeletingItem] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // 3-Dot Portal Action Menu State
  const [menuTarget, setMenuTarget] = useState<{
    item: MenuItemDoc;
    anchorRect: DOMRect;
  } | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [menuCoords, setMenuCoords] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });

  // Categories map for fast lookup
  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const cat of effectiveCategories) {
      map.set(cat.id, cat.nome);
    }
    return map;
  }, [effectiveCategories]);

  // Select options for CustomSelect
  const categorySelectOptions = useMemo<CustomSelectOption<string>[]>(
    () =>
      effectiveCategories.map((cat) => ({
        value: cat.id,
        label: cat.nome,
      })),
    [effectiveCategories]
  );

  // Reset selected filter if active category was deleted
  useEffect(() => {
    if (
      selectedCategoryId !== 'todas' &&
      !effectiveCategories.some((c) => c.id === selectedCategoryId)
    ) {
      setSelectedCategoryId('todas');
    }
  }, [selectedCategoryId, effectiveCategories]);

  // Position 3-dot Portal menu cleanly within viewport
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

  const cancelActiveAI = useCallback(() => {
    if (aiAbortRef.current) {
      aiCanceledRef.current = true;
      aiAbortRef.current.abort();
      aiAbortRef.current = null;
    }
  }, []);

  const closeItemModal = useCallback(() => {
    cancelActiveAI();
    setExtractingAI(false);
    setReviewItems([]);
    setItemModalOpen(false);
  }, [cancelActiveAI]);

  useEffect(() => {
    return () => {
      cancelActiveAI();
    };
  }, [cancelActiveAI]);

  useEffect(() => {
    if (!itemModalOpen && !catModalOpen && !deleteTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (deleteTarget && !deletingItem) setDeleteTarget(null);
        else if (itemModalOpen && !savingItem) closeItemModal();
        else if (catModalOpen && !savingCat) setCatModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    itemModalOpen,
    savingItem,
    catModalOpen,
    savingCat,
    deleteTarget,
    deletingItem,
    closeItemModal,
  ]);

  const stats = useMemo(() => {
    let active = 0;
    let paused = 0;
    for (const item of firestoreItems) {
      if (item.ativo) active++;
      else paused++;
    }
    return {
      total: firestoreItems.length,
      active,
      paused,
    };
  }, [firestoreItems]);

  const horizontalCategories = useMemo<HorizontalCategoryItem[]>(() => {
    const counts = new Map<string, number>();
    for (const item of firestoreItems) {
      counts.set(item.categoriaId, (counts.get(item.categoriaId) ?? 0) + 1);
    }

    return [
      {
        id: 'todas',
        label: 'Todas',
        count: firestoreItems.length,
        color: 'orange',
      },
      ...effectiveCategories.map((cat) => ({
        id: cat.id,
        label: cat.nome,
        count: counts.get(cat.id) ?? 0,
        color: cat.cor,
      })),
    ];
  }, [effectiveCategories, firestoreItems]);

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return firestoreItems.filter((item) => {
      if (selectedCategoryId !== 'todas' && item.categoriaId !== selectedCategoryId) {
        return false;
      }
      if (!q) return true;
      const catName = (categoryNameMap.get(item.categoriaId) || item.categoriaNome || '').toLowerCase();
      return (
        item.nome.toLowerCase().includes(q) ||
        item.descricao.toLowerCase().includes(q) ||
        catName.includes(q)
      );
    });
  }, [firestoreItems, selectedCategoryId, searchTerm, categoryNameMap]);

  const handleImportCurrentMenu = useCallback(async () => {
    setImportingMenu(true);
    setActionError(null);
    try {
      await onImportCurrentMenu();
      onNotify('Cardápio atual importado para edição em tempo real!');
    } catch {
      setActionError(
        'Não foi possível importar o cardápio agora. Verifique sua conexão e as regras do Firestore.'
      );
    } finally {
      setImportingMenu(false);
    }
  }, [onImportCurrentMenu, onNotify]);

  const openCreateItemModal = useCallback(() => {
    cancelActiveAI();
    const defaultCat =
      selectedCategoryId !== 'todas'
        ? selectedCategoryId
        : effectiveCategories[0]?.id ?? 'hamburgueres';
    setEditingItem(null);
    setItemDraft(createEmptyMenuItemDraft(defaultCat, firestoreItems.length));
    setItemFormError(null);
    setImageFeedback(null);
    setAiFeedback(null);
    setAiError(null);
    setReviewItems([]);
    setExtractingAI(false);
    setCompressingImage(false);
    setItemModalOpen(true);
  }, [
    cancelActiveAI,
    selectedCategoryId,
    effectiveCategories,
    firestoreItems.length,
  ]);

  const openEditItemModal = useCallback(
    (item: MenuItemDoc) => {
      cancelActiveAI();
      setMenuTarget(null);
      setEditingItem(item);
      setItemDraft(itemToDraft(item));
      setItemFormError(null);
      setImageFeedback(null);
      setAiFeedback(null);
      setAiError(null);
      setReviewItems([]);
      setExtractingAI(false);
      setCompressingImage(false);
      setItemModalOpen(true);
    },
    [cancelActiveAI]
  );

  const handleImageFileChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      cancelActiveAI();
      setCompressingImage(true);
      setItemFormError(null);
      setImageFeedback(null);
      setAiFeedback(null);
      setAiError(null);
      setReviewItems([]);

      try {
        const result = await compressPromoImage(file);
        setItemDraft((prev) => ({ ...prev, imagemUrl: result.dataUrl }));
        setImageFeedback(
          `Foto otimizada (${formatFileSizeKB(result.sizeBytes)} • ${result.format} • ${result.width}×${result.height}px)`
        );
      } catch (err) {
        setItemFormError(
          err instanceof Error
            ? err.message
            : 'Arquivo inválido. Selecione uma imagem válida (JPG, PNG, WebP ou foto do celular).'
        );
      } finally {
        setCompressingImage(false);
      }
    },
    [cancelActiveAI]
  );

  const handleExtractMenuWithAI = useCallback(async () => {
    const parsed = parseDataUrlImage(itemDraft.imagemUrl);
    if (!parsed) {
      setAiError(MENU_EXTRACTION_ERROR_MESSAGE);
      return;
    }

    cancelActiveAI();
    const controller = new AbortController();
    aiAbortRef.current = controller;
    aiCanceledRef.current = false;

    setExtractingAI(true);
    setAiError(null);
    setAiFeedback(null);

    const timeoutId = window.setTimeout(() => {
      controller.abort();
    }, CLIENT_MENU_EXTRACTION_TIMEOUT_MS);

    try {
      const response = await fetch('/api/extrair-cardapio', {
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

      const data = (await response.json()) as Partial<MenuExtractionResult>;
      const items = Array.isArray(data.items) ? data.items : [];
      if (items.length === 0) {
        throw new Error('Nenhum item encontrado');
      }

      if (items.length === 1 || editingItem) {
        const first = items[0];
        const matchedCat = matchSuggestedCategoryId(
          first.categoriaSugerida,
          effectiveCategories,
          itemDraft.categoriaId
        );
        setReviewItems([]);
        setItemDraft((prev) => ({
          ...prev,
          nome: first.nome || prev.nome,
          descricao: first.descricao || prev.descricao,
          precoText: first.preco || prev.precoText,
          categoriaId: matchedCat,
        }));
        setAiFeedback(
          'Campos preenchidos pela IA. Revise ou edite livremente antes de salvar.'
        );
      } else {
        const mapped: ReviewExtractedItem[] = items.map((entry, idx) => ({
          tempId: `ext-${Date.now()}-${idx}`,
          selected: true,
          nome: entry.nome,
          descricao: entry.descricao,
          precoText: entry.preco,
          categoriaId: matchSuggestedCategoryId(
            entry.categoriaSugerida,
            effectiveCategories,
            itemDraft.categoriaId
          ),
        }));
        setReviewItems(mapped);
        setAiFeedback(
          `${mapped.length} itens encontrados na imagem! Revise abaixo e salve todos de uma vez.`
        );
      }
    } catch {
      if (!aiCanceledRef.current) {
        setAiError(MENU_EXTRACTION_ERROR_MESSAGE);
      }
    } finally {
      window.clearTimeout(timeoutId);
      if (aiAbortRef.current === controller) {
        aiAbortRef.current = null;
      }
      aiCanceledRef.current = false;
      setExtractingAI(false);
    }
  }, [
    itemDraft.imagemUrl,
    itemDraft.categoriaId,
    editingItem,
    effectiveCategories,
    cancelActiveAI,
  ]);

  const handleSaveSingleItem = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const validation = validateMenuItemDraft(itemDraft, effectiveCategories);
      if (!validation.valid) {
        setItemFormError(validation.error ?? 'Revise os campos antes de salvar.');
        return;
      }

      setSavingItem(true);
      setItemFormError(null);
      setActionError(null);
      try {
        if (editingItem) {
          await onUpdateMenuItem(editingItem.id, itemDraft, effectiveCategories);
          onNotify('Item atualizado no cardápio.');
        } else {
          await onCreateMenuItem(itemDraft, effectiveCategories);
          onNotify('Novo item adicionado ao cardápio!');
        }
        closeItemModal();
      } catch (err) {
        setItemFormError(
          err instanceof Error && !err.message.startsWith('{')
            ? err.message
            : 'Não foi possível salvar o item. Verifique sua conexão e permissão de acesso.'
        );
      } finally {
        setSavingItem(false);
      }
    },
    [
      itemDraft,
      effectiveCategories,
      editingItem,
      onUpdateMenuItem,
      onCreateMenuItem,
      onNotify,
      closeItemModal,
    ]
  );

  const handleSaveReviewedItems = useCallback(async () => {
    const selected = reviewItems.filter((r) => r.selected);
    if (selected.length === 0) {
      setItemFormError('Selecione pelo menos 1 item para salvar no cardápio.');
      return;
    }

    const baseOrder = firestoreItems.length;
    const drafts: MenuItemDraft[] = selected.map((r, index) => ({
      ...createEmptyMenuItemDraft(r.categoriaId, baseOrder + index),
      nome: r.nome,
      descricao: r.descricao,
      precoText: r.precoText,
      categoriaId: r.categoriaId,
      imagemUrl: '',
      ativo: true,
    }));

    for (let i = 0; i < drafts.length; i++) {
      const check = validateMenuItemDraft(drafts[i], effectiveCategories);
      if (!check.valid) {
        setItemFormError(
          `Revise o item "${drafts[i].nome || `#${i + 1}`}": ${check.error}`
        );
        return;
      }
    }

    setSavingItem(true);
    setItemFormError(null);
    setActionError(null);
    try {
      await onCreateManyMenuItems(drafts, effectiveCategories);
      onNotify(`${drafts.length} itens adicionados ao cardápio!`);
      closeItemModal();
    } catch {
      setItemFormError(
        'Não foi possível salvar os itens agora. Verifique sua conexão e permissão de acesso.'
      );
    } finally {
      setSavingItem(false);
    }
  }, [
    reviewItems,
    firestoreItems.length,
    effectiveCategories,
    onCreateManyMenuItems,
    onNotify,
    closeItemModal,
  ]);

  const handleToggleItemAtivo = useCallback(
    async (item: MenuItemDoc) => {
      setMenuTarget(null);
      setTogglingId(item.id);
      setActionError(null);
      try {
        await onToggleMenuItemAtivo(item.id, !item.ativo);
        onNotify(!item.ativo ? 'Item ativado no cardápio.' : 'Item pausado.');
      } catch {
        setActionError('Não foi possível alterar o status do item.');
      } finally {
        setTogglingId(null);
      }
    },
    [onToggleMenuItemAtivo, onNotify]
  );

  const handleConfirmDeleteItem = useCallback(async () => {
    if (!deleteTarget) return;
    setDeletingItem(true);
    setDeleteError(null);
    setActionError(null);
    try {
      await onDeleteMenuItem(deleteTarget.id);
      setDeleteTarget(null);
      onNotify('Item excluído do cardápio.');
    } catch {
      const msg = 'Não foi possível excluir o item agora. Tente novamente.';
      setDeleteError(msg);
      setActionError(msg);
    } finally {
      setDeletingItem(false);
    }
  }, [deleteTarget, onDeleteMenuItem, onNotify]);

  // Category CRUD handlers
  const handleCreateCategory = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const draft: MenuCategoryDraft = {
        nome: newCatName,
        cor: newCatColor,
        ordem: effectiveCategories.length,
      };
      const check = validateCategoryDraft(draft);
      if (!check.valid) {
        setCatFormError(check.error ?? 'Informe um nome válido para a categoria.');
        return;
      }

      setSavingCat(true);
      setCatFormError(null);
      try {
        await onCreateCategory(draft);
        setNewCatName('');
        setNewCatColor('orange');
        onNotify('Categoria criada com sucesso.');
      } catch {
        setCatFormError('Não foi possível criar a categoria. Tente novamente.');
      } finally {
        setSavingCat(false);
      }
    },
    [newCatName, newCatColor, effectiveCategories.length, onCreateCategory, onNotify]
  );

  const handleSaveEditCategory = useCallback(
    async (cat: MenuCategoryDoc) => {
      const draft: MenuCategoryDraft = {
        nome: editingCatName,
        cor: editingCatColor,
        ordem: cat.ordem,
      };
      const check = validateCategoryDraft(draft);
      if (!check.valid) {
        setCatFormError(check.error ?? 'Nome inválido.');
        return;
      }

      setSavingCat(true);
      setCatFormError(null);
      try {
        await onUpdateCategory(cat.id, draft);
        setEditingCatId(null);
        onNotify('Categoria atualizada.');
      } catch {
        setCatFormError('Não foi possível renomear a categoria.');
      } finally {
        setSavingCat(false);
      }
    },
    [editingCatName, editingCatColor, onUpdateCategory, onNotify]
  );

  const handleMoveCategory = useCallback(
    async (index: number, direction: -1 | 1) => {
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= firestoreCategories.length) return;
      const reordered = [...firestoreCategories];
      const [moved] = reordered.splice(index, 1);
      reordered.splice(targetIndex, 0, moved);

      setSavingCat(true);
      setCatFormError(null);
      try {
        await onReorderCategories(reordered);
      } catch {
        setCatFormError('Não foi possível reordenar as categorias.');
      } finally {
        setSavingCat(false);
      }
    },
    [firestoreCategories, onReorderCategories]
  );

  const handleDeleteCategoryConfirm = useCallback(
    async (id: string) => {
      setSavingCat(true);
      setCatFormError(null);
      try {
        await onDeleteCategory(id);
        setDeletingCatId(null);
        onNotify('Categoria excluída.');
      } catch {
        setCatFormError('Não foi possível excluir a categoria.');
      } finally {
        setSavingCat(false);
      }
    },
    [onDeleteCategory, onNotify]
  );

  const selectedReviewCount = useMemo(
    () => reviewItems.filter((r) => r.selected).length,
    [reviewItems]
  );

  return (
    <div data-testid="admin-cardapio-panel" className="admin-tab-panel-enter flex flex-col gap-5 min-w-0">
      {/* KPI Row + Primary Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3 flex-1 max-w-xl">
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] px-3.5 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Itens
            </p>
            <p className="mt-1 font-display text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              {stats.total}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] px-3.5 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Ativos
            </p>
            <p className="mt-1 font-display text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {stats.active}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] px-3.5 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Pausados
            </p>
            <p className="mt-1 font-display text-2xl font-extrabold text-slate-700 dark:text-slate-300 tabular-nums">
              {stats.paused}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="admin-manage-categories-btn"
            onClick={() => {
              setCatFormError(null);
              setEditingCatId(null);
              setDeletingCatId(null);
              setCatModalOpen(true);
            }}
            className="min-h-[48px] px-4 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#111827] hover:border-[#38BDF8] text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <FolderPlus className="w-4 h-4 shrink-0 text-[#0284C7] dark:text-[#38BDF8]" />
            <span>Categorias</span>
          </button>

          <button
            type="button"
            data-testid="admin-new-menu-item-btn"
            onClick={openCreateItemModal}
            className="min-h-[48px] px-5 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] active:scale-[0.98] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-md shadow-[#FF5A00]/25 transition-colors cursor-pointer whitespace-nowrap"
          >
            <PlusIcon className="w-4 h-4 shrink-0" />
            <span>Novo Item</span>
          </button>
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300"
        >
          {actionError}
        </div>
      )}

      {/* Smart Migration Card when Firestore `cardapio` is empty */}
      {!loading && isUsingDefaultCatalog && (
        <div
          data-testid="admin-cardapio-import-banner"
          className="rounded-2xl border border-[#38BDF8]/35 bg-white dark:bg-[#111827] card-brasa-gelo p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="min-w-0">
            <h2 className="font-display text-xl sm:text-2xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
              Importar cardápio atual para edição
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              O site continua exibindo o cardápio padrão normalmente. Clique ao lado para copiar todas as categorias e lanches atuais para a nuvem e editar preços ou nomes em tempo real.
            </p>
          </div>

          <button
            type="button"
            data-testid="admin-import-current-menu-btn"
            disabled={importingMenu}
            onClick={() => void handleImportCurrentMenu()}
            className="min-h-[48px] px-5 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-md shadow-[#FF5A00]/25 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            <span>
              {importingMenu
                ? 'Importando cardápio...'
                : 'Importar cardápio atual para edição'}
            </span>
          </button>
        </div>
      )}

      {/* Horizontal Category Bar (Mobile Touch Drag + Desktop Thin Arrows) + Search */}
      <div className="flex flex-col gap-3 min-w-0">
        <HorizontalCategoryBar
          items={horizontalCategories}
          activeId={selectedCategoryId}
          onSelect={setSelectedCategoryId}
          ariaLabel="Filtrar itens por categoria"
          testId="admin-category-bar"
        />

        {firestoreItems.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar lanche, bebida ou ingrediente..."
              aria-label="Buscar item no cardápio"
              className="w-full sm:max-w-sm min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#111827] text-base sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
            />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Alterações aqui atualizam o cardápio público e o Atendente Arcon em tempo real.
            </p>
          </div>
        )}
      </div>

      {/* Menu Items List */}
      {loading ? (
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          Carregando cardápio...
        </div>
      ) : firestoreItems.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] p-6 sm:p-8 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Você também pode cadastrar um item manualmente ou enviar a foto de um cardápio para preencher com IA.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={openCreateItemModal}
              className="min-h-[46px] px-5 rounded-xl border border-[#FF5A00]/60 bg-[#FF5A00]/10 hover:bg-[#FF5A00] text-[#EA580C] dark:text-[#FF5A00] hover:text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Camera className="w-4 h-4 shrink-0" />
              <span>Novo Item ou Importar por Foto</span>
            </button>
          </div>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          Nenhum item encontrado nesta categoria ou busca.
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {filteredItems.map((item) => {
            const catLabel =
              categoryNameMap.get(item.categoriaId) || item.categoriaNome || 'Cardápio';
            const isBusy = togglingId === item.id;

            return (
              <article
                key={item.id}
                className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] card-brasa-gelo p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0"
              >
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  {item.imagemUrl ? (
                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden bg-[#090E1A] border border-slate-200 dark:border-white/10 shrink-0">
                      <img
                        src={item.imagemUrl}
                        alt={item.nome}
                        className="w-full h-full object-cover"
                        loading="lazy"
                        decoding="async"
                      />
                    </div>
                  ) : null}

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                          item.ativo
                            ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                            : 'border-slate-300 dark:border-white/15 bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {item.ativo ? 'Ativo' : 'Pausado'}
                      </span>
                      <span className="inline-flex items-center rounded-md border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.04] px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                        {catLabel}
                      </span>
                      {item.subgrupo === '100g' || item.subgrupo === '150g' ? (
                        <span className="inline-flex items-center rounded-md border border-[#FF5A00]/30 bg-[#FF5A00]/10 px-2 py-0.5 text-[11px] font-semibold text-[#EA580C] dark:text-[#FF5A00]">
                          {item.subgrupo}
                        </span>
                      ) : null}
                    </div>

                    <h3 className="mt-1 font-display text-xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white leading-tight truncate">
                      {item.nome}
                    </h3>

                    {item.descricao ? (
                      <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400 line-clamp-2">
                        {item.descricao}
                      </p>
                    ) : null}

                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      {item.variantes && item.variantes.length > 0 ? (
                        <span className="text-sm font-bold text-[#EA580C] dark:text-[#FF5A00] tabular-nums">
                          {item.variantes
                            .map((v) => `${v.label} ${formatBRL(v.price)}`)
                            .join(' • ')}
                        </span>
                      ) : (
                        <span className="text-sm sm:text-base font-bold text-[#EA580C] dark:text-[#FF5A00] tabular-nums">
                          {formatBRL(item.preco)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Quick Status Toggle + 3-Dot Portal Action Menu */}
                <div className="flex items-center justify-end gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-white/[0.06] shrink-0">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleToggleItemAtivo(item)}
                    aria-pressed={item.ativo}
                    className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 ${
                      item.ativo
                        ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                        : 'border-slate-300 dark:border-white/15 bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-200 hover:border-[#FF5A00]'
                    }`}
                  >
                    {isBusy ? 'Salvando...' : item.ativo ? 'Ativo' : 'Pausado'}
                  </button>

                  <button
                    type="button"
                    aria-label={`Mais ações para ${item.nome}`}
                    aria-haspopup="menu"
                    aria-expanded={menuTarget?.item.id === item.id}
                    onClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      setMenuTarget((prev) =>
                        prev?.item.id === item.id
                          ? null
                          : { item, anchorRect: rect }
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

      {/* 3-Dot Action Menu rendered in Portal z-[80] */}
      {menuTarget &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={`Opções para ${menuTarget.item.nome}`}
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
              onClick={() => openEditItemModal(menuTarget.item)}
              className="w-full min-h-[44px] px-3 rounded-lg text-left text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              Editar
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => void handleToggleItemAtivo(menuTarget.item)}
              className="w-full min-h-[44px] px-3 rounded-lg text-left text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              {menuTarget.item.ativo ? 'Pausar' : 'Ativar'}
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const target = menuTarget.item;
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

      {/* Create / Edit Menu Item & Photo AI Importer Modal (Portal z-[80]) */}
      {itemModalOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editingItem ? 'Editar item do cardápio' : 'Novo item do cardápio'}
            className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center sm:p-4"
          >
            <div
              onClick={() => {
                if (!savingItem) closeItemModal();
              }}
              className="fixed inset-0 bg-slate-950/75"
              aria-hidden="true"
            />
            <div className="sheet-panel-enter relative z-10 w-full sm:max-w-xl max-h-[92dvh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111827] shadow-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-3 shrink-0">
                <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
                  {editingItem ? 'Editar Item' : 'Novo Item / Importar por Foto'}
                </h2>
                <button
                  type="button"
                  disabled={savingItem}
                  onClick={closeItemModal}
                  aria-label="Fechar janela"
                  className="w-11 h-11 rounded-xl border border-slate-200 dark:border-white/15 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <CloseIcon className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-4">
                {/* Photo Upload + AI Extraction Block */}
                <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-3.5 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Foto do item ou cardápio (opcional)
                    </span>
                    {itemDraft.imagemUrl && (
                      <button
                        type="button"
                        disabled={compressingImage || extractingAI}
                        onClick={() => {
                          setItemDraft((prev) => ({ ...prev, imagemUrl: '' }));
                          setImageFeedback(null);
                          setAiFeedback(null);
                          setAiError(null);
                          setReviewItems([]);
                        }}
                        className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                      >
                        Remover foto
                      </button>
                    )}
                  </div>

                  {itemDraft.imagemUrl ? (
                    <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-white/10 bg-[#090E1A] max-h-44 flex items-center justify-center">
                      <img
                        src={itemDraft.imagemUrl}
                        alt="Prévia da foto selecionada"
                        className="w-full max-h-44 object-contain"
                      />
                    </div>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] hover:border-[#38BDF8] text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer">
                      <ImagePlus className="w-4 h-4 shrink-0 text-[#0284C7] dark:text-[#38BDF8]" />
                      <span>
                        {compressingImage
                          ? 'Comprimindo imagem...'
                          : itemDraft.imagemUrl
                          ? 'Trocar foto'
                          : 'Enviar foto do aparelho'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={compressingImage || extractingAI}
                        onChange={(e) => void handleImageFileChange(e)}
                        className="sr-only"
                      />
                    </label>

                    {itemDraft.imagemUrl && (
                      <button
                        type="button"
                        data-testid="admin-menu-extract-ai-btn"
                        disabled={compressingImage || extractingAI}
                        onClick={() => void handleExtractMenuWithAI()}
                        className="min-h-[44px] px-4 rounded-xl border border-[#38BDF8]/50 bg-[#38BDF8]/12 hover:bg-[#38BDF8]/22 disabled:opacity-60 text-xs sm:text-sm font-bold text-[#0284C7] dark:text-[#38BDF8] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <ScanText className="w-4 h-4 shrink-0" strokeWidth={1.8} />
                        <span>
                          {extractingAI ? 'Lendo cardápio com IA...' : 'Preencher com IA'}
                        </span>
                      </button>
                    )}

                    {extractingAI && (
                      <button
                        type="button"
                        onClick={cancelActiveAI}
                        className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-white/15 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        Cancelar
                      </button>
                    )}
                  </div>

                  {imageFeedback && (
                    <p className="text-xs text-emerald-700 dark:text-emerald-400">
                      {imageFeedback}
                    </p>
                  )}

                  {aiFeedback && (
                    <p className="text-xs font-medium text-[#0284C7] dark:text-[#38BDF8]">
                      {aiFeedback}
                    </p>
                  )}

                  {aiError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300"
                    >
                      {aiError}
                    </div>
                  )}
                </div>

                {/* Multi-Item AI Review List Mode */}
                {reviewItems.length > 0 ? (
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                        Revisar itens detectados ({selectedReviewCount} selecionados)
                      </p>
                      <button
                        type="button"
                        onClick={() => setReviewItems([])}
                        className="text-xs font-semibold text-slate-500 dark:text-slate-400 hover:underline cursor-pointer"
                      >
                        Voltar para item único
                      </button>
                    </div>

                    <div className="flex flex-col gap-3">
                      {reviewItems.map((rev, idx) => (
                        <div
                          key={rev.tempId}
                          className={`rounded-xl border p-3.5 flex flex-col gap-2.5 ${
                            rev.selected
                              ? 'border-[#38BDF8]/40 bg-white dark:bg-[#161F30]'
                              : 'border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-white/[0.02] opacity-60'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={rev.selected}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setReviewItems((prev) =>
                                    prev.map((item) =>
                                      item.tempId === rev.tempId
                                        ? { ...item, selected: checked }
                                        : item
                                    )
                                  );
                                }}
                                className="w-4 h-4 accent-[#FF5A00]"
                              />
                              <span>Item #{idx + 1}</span>
                            </label>

                            <button
                              type="button"
                              aria-label={`Remover item ${rev.nome}`}
                              onClick={() =>
                                setReviewItems((prev) =>
                                  prev.filter((item) => item.tempId !== rev.tempId)
                                )
                              }
                              className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <input
                              type="text"
                              value={rev.nome}
                              onChange={(e) => {
                                const val = e.target.value;
                                setReviewItems((prev) =>
                                  prev.map((item) =>
                                    item.tempId === rev.tempId
                                      ? { ...item, nome: val }
                                      : item
                                  )
                                );
                              }}
                              placeholder="Nome do item"
                              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
                            />

                            <input
                              type="text"
                              inputMode="decimal"
                              value={rev.precoText}
                              onChange={(e) => {
                                const val = e.target.value;
                                setReviewItems((prev) =>
                                  prev.map((item) =>
                                    item.tempId === rev.tempId
                                      ? { ...item, precoText: val }
                                      : item
                                  )
                                );
                              }}
                              placeholder="Preço (ex.: 24,00)"
                              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-base sm:text-sm text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
                            />
                          </div>

                          <CustomSelect
                            id={`review-cat-${rev.tempId}`}
                            label="Categoria"
                            value={rev.categoriaId}
                            options={categorySelectOptions}
                            onChange={(nextCat) => {
                              setReviewItems((prev) =>
                                prev.map((item) =>
                                  item.tempId === rev.tempId
                                    ? { ...item, categoriaId: nextCat }
                                    : item
                                )
                              );
                            }}
                          />

                          <input
                            type="text"
                            value={rev.descricao}
                            onChange={(e) => {
                              const val = e.target.value;
                              setReviewItems((prev) =>
                                prev.map((item) =>
                                  item.tempId === rev.tempId
                                    ? { ...item, descricao: val }
                                    : item
                                )
                              );
                            }}
                            placeholder="Descrição ou ingredientes (opcional)"
                            className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
                          />
                        </div>
                      ))}
                    </div>

                    {itemFormError && (
                      <div
                        role="alert"
                        className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-700 dark:text-rose-300"
                      >
                        {itemFormError}
                      </div>
                    )}

                    <div className="pt-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                      <button
                        type="button"
                        disabled={savingItem}
                        onClick={closeItemModal}
                        className="min-h-[46px] px-4 rounded-xl border border-slate-300 dark:border-white/15 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={savingItem || selectedReviewCount === 0}
                        onClick={() => void handleSaveReviewedItems()}
                        className="min-h-[46px] px-5 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] disabled:opacity-60 text-white text-sm font-bold shadow-md shadow-[#FF5A00]/25 transition-colors cursor-pointer"
                      >
                        {savingItem
                          ? 'Salvando itens...'
                          : `Salvar ${selectedReviewCount} ${
                              selectedReviewCount === 1 ? 'item' : 'itens'
                            } no cardápio`}
                      </button>
                    </div>
                  </div>
                ) : (
                  /* Single Item Form Mode */
                  <form
                    onSubmit={(e) => void handleSaveSingleItem(e)}
                    className="flex flex-col gap-4"
                    noValidate
                  >
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="menu-item-nome"
                        className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                      >
                        Nome do item
                      </label>
                      <input
                        id="menu-item-nome"
                        type="text"
                        value={itemDraft.nome}
                        onChange={(e) =>
                          setItemDraft((prev) => ({ ...prev, nome: e.target.value }))
                        }
                        placeholder="Ex.: R-410a, Batata Recheada, Coca Lata..."
                        className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <CustomSelect
                        id="menu-item-categoria"
                        label="Categoria"
                        value={itemDraft.categoriaId}
                        options={categorySelectOptions}
                        onChange={(nextCategoryId) =>
                          setItemDraft((prev) => ({
                            ...prev,
                            categoriaId: nextCategoryId,
                            subgrupo:
                              nextCategoryId === 'hamburgueres'
                                ? prev.subgrupo === '150g'
                                  ? '150g'
                                  : '100g'
                                : null,
                          }))
                        }
                      />

                      <div className="flex flex-col gap-1.5">
                        <label
                          htmlFor="menu-item-preco"
                          className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                        >
                          Preço (R$)
                        </label>
                        <input
                          id="menu-item-preco"
                          type="text"
                          inputMode="decimal"
                          value={itemDraft.precoText}
                          onChange={(e) =>
                            setItemDraft((prev) => ({
                              ...prev,
                              precoText: e.target.value,
                            }))
                          }
                          placeholder="24,00"
                          className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-base sm:text-sm text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
                        />
                      </div>
                    </div>

                    {itemDraft.categoriaId === 'hamburgueres' && (
                      <CustomSelect
                        id="menu-item-burger-line"
                        label="Linha do hambúrguer"
                        value={itemDraft.subgrupo === '150g' ? '150g' : '100g'}
                        options={BURGER_LINE_OPTIONS}
                        onChange={(line) =>
                          setItemDraft((prev) => ({
                            ...prev,
                            subgrupo: line,
                            pressao: prev.pressao ?? (line === '150g' ? 4 : 2),
                            sauceMode: prev.sauceMode ?? 'choice',
                            nameStyle: prev.nameStyle ?? 'r-gas',
                          }))
                        }
                      />
                    )}

                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="menu-item-descricao"
                        className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                      >
                        Descrição / Ingredientes
                      </label>
                      <textarea
                        id="menu-item-descricao"
                        rows={3}
                        value={itemDraft.descricao}
                        onChange={(e) =>
                          setItemDraft((prev) => ({
                            ...prev,
                            descricao: e.target.value,
                          }))
                        }
                        placeholder="Pão selado, blend 100g na brasa, queijo cheddar, bacon..."
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
                      />
                    </div>

                    <div className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-white/10 px-3.5 py-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          Status no cardápio
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Itens pausados ficam ocultos para clientes.
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={itemDraft.ativo}
                        onClick={() =>
                          setItemDraft((prev) => ({ ...prev, ativo: !prev.ativo }))
                        }
                        className={`min-h-[40px] px-4 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                          itemDraft.ativo
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'border-slate-300 dark:border-white/15 bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {itemDraft.ativo ? 'Ativo' : 'Pausado'}
                      </button>
                    </div>

                    {itemFormError && (
                      <div
                        role="alert"
                        className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-700 dark:text-rose-300"
                      >
                        {itemFormError}
                      </div>
                    )}

                    <div className="pt-1 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                      <button
                        type="button"
                        disabled={savingItem}
                        onClick={closeItemModal}
                        className="min-h-[46px] px-4 rounded-xl border border-slate-300 dark:border-white/15 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        disabled={savingItem || compressingImage || extractingAI}
                        className="min-h-[46px] px-6 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] disabled:opacity-60 text-white text-sm font-bold shadow-md shadow-[#FF5A00]/25 transition-colors cursor-pointer"
                      >
                        {savingItem
                          ? 'Salvando...'
                          : editingItem
                          ? 'Salvar alterações'
                          : 'Salvar no cardápio'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Manage Categories Modal (Portal z-[80]) */}
      {catModalOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Gerenciar categorias do cardápio"
            className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center sm:p-4"
          >
            <div
              onClick={() => {
                if (!savingCat) setCatModalOpen(false);
              }}
              className="fixed inset-0 bg-slate-950/75"
              aria-hidden="true"
            />
            <div className="sheet-panel-enter relative z-10 w-full sm:max-w-lg max-h-[90dvh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111827] shadow-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-3 shrink-0">
                <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
                  Categorias do Cardápio
                </h2>
                <button
                  type="button"
                  disabled={savingCat}
                  onClick={() => setCatModalOpen(false)}
                  aria-label="Fechar categorias"
                  className="w-11 h-11 rounded-xl border border-slate-200 dark:border-white/15 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <CloseIcon className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-5">
                {/* New Category Form */}
                <form
                  onSubmit={(e) => void handleCreateCategory(e)}
                  className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-3.5 flex flex-col gap-3"
                >
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Nova categoria
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                      placeholder="Ex.: Combos, Sobremesas..."
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
                    />
                    <CustomSelect
                      id="new-category-color"
                      label="Destaque"
                      value={newCatColor}
                      options={ACCENT_COLOR_OPTIONS}
                      onChange={setNewCatColor}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingCat}
                    className="min-h-[44px] px-4 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] disabled:opacity-60 text-white text-sm font-bold transition-colors cursor-pointer"
                  >
                    {savingCat ? 'Salvando...' : 'Criar categoria'}
                  </button>
                </form>

                {catFormError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-700 dark:text-rose-300"
                  >
                    {catFormError}
                  </div>
                )}

                {/* Existing Categories List */}
                <div className="flex flex-col gap-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Categorias cadastradas ({firestoreCategories.length})
                  </p>

                  {firestoreCategories.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
                      Importe o cardápio atual ou crie sua primeira categoria acima para personalizar a ordem.
                    </p>
                  ) : (
                    firestoreCategories.map((cat, idx) => {
                      const isEditing = editingCatId === cat.id;
                      const isConfirmDelete = deletingCatId === cat.id;

                      return (
                        <div
                          key={cat.id}
                          className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161F30] p-3 flex flex-col gap-2.5"
                        >
                          {isEditing ? (
                            <div className="flex flex-col gap-2.5">
                              <input
                                type="text"
                                value={editingCatName}
                                onChange={(e) => setEditingCatName(e.target.value)}
                                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
                              />
                              <CustomSelect
                                id={`edit-cat-color-${cat.id}`}
                                label="Destaque"
                                value={editingCatColor}
                                options={ACCENT_COLOR_OPTIONS}
                                onChange={setEditingCatColor}
                              />
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  disabled={savingCat}
                                  onClick={() => setEditingCatId(null)}
                                  className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-white/15 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="button"
                                  disabled={savingCat}
                                  onClick={() => void handleSaveEditCategory(cat)}
                                  className="min-h-[38px] px-3.5 rounded-lg bg-[#FF5A00] text-white text-xs font-bold cursor-pointer"
                                >
                                  Salvar
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                  {cat.nome}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  Posição #{idx + 1}
                                </p>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  disabled={savingCat || idx === 0}
                                  aria-label={`Mover ${cat.nome} para cima`}
                                  onClick={() => void handleMoveCategory(idx, -1)}
                                  className="w-9 h-9 rounded-lg border border-slate-200 dark:border-white/10 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 disabled:opacity-35 cursor-pointer"
                                >
                                  <ArrowUp className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    savingCat || idx === firestoreCategories.length - 1
                                  }
                                  aria-label={`Mover ${cat.nome} para baixo`}
                                  onClick={() => void handleMoveCategory(idx, 1)}
                                  className="w-9 h-9 rounded-lg border border-slate-200 dark:border-white/10 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 disabled:opacity-35 cursor-pointer"
                                >
                                  <ArrowDown className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  disabled={savingCat}
                                  onClick={() => {
                                    setEditingCatId(cat.id);
                                    setEditingCatName(cat.nome);
                                    setEditingCatColor(cat.cor);
                                    setDeletingCatId(null);
                                  }}
                                  className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#38BDF8] cursor-pointer"
                                >
                                  Renomear
                                </button>
                                <button
                                  type="button"
                                  disabled={savingCat}
                                  aria-label={`Excluir categoria ${cat.nome}`}
                                  onClick={() =>
                                    setDeletingCatId(isConfirmDelete ? null : cat.id)
                                  }
                                  className="w-9 h-9 rounded-lg border border-rose-500/25 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 inline-flex items-center justify-center cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          )}

                          {isConfirmDelete && (
                            <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 p-2.5 flex items-center justify-between gap-2">
                              <span className="text-xs text-rose-700 dark:text-rose-300">
                                Excluir categoria "{cat.nome}"?
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setDeletingCatId(null)}
                                  className="px-2.5 py-1 rounded-md text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                                >
                                  Não
                                </button>
                                <button
                                  type="button"
                                  disabled={savingCat}
                                  onClick={() => void handleDeleteCategoryConfirm(cat.id)}
                                  className="px-3 py-1 rounded-md bg-rose-600 text-white text-xs font-bold cursor-pointer"
                                >
                                  Excluir
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Delete Menu Item Confirmation Modal (Portal z-[80]) */}
      {deleteTarget &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirmar exclusão do item"
            className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center sm:p-4"
          >
            <div
              onClick={() => {
                if (!deletingItem) setDeleteTarget(null);
              }}
              className="fixed inset-0 bg-slate-950/75"
              aria-hidden="true"
            />
            <div className="sheet-panel-enter relative z-10 w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111827] p-5 sm:p-6 shadow-2xl">
              <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
                Excluir item?
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                Tem certeza que deseja excluir{' '}
                <strong className="text-slate-900 dark:text-white">
                  {deleteTarget.nome}
                </strong>{' '}
                do cardápio? Esta ação não pode ser desfeita.
              </p>

              {deleteError && (
                <div
                  role="alert"
                  className="mt-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-700 dark:text-rose-300"
                >
                  {deleteError}
                </div>
              )}

              <div className="mt-5 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                <button
                  type="button"
                  disabled={deletingItem}
                  onClick={() => setDeleteTarget(null)}
                  className="min-h-[46px] px-4 rounded-xl border border-slate-300 dark:border-white/15 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={deletingItem}
                  onClick={() => void handleConfirmDeleteItem()}
                  className="min-h-[46px] px-5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-sm font-bold transition-colors cursor-pointer"
                >
                  {deletingItem ? 'Excluindo...' : 'Sim, excluir'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
});
