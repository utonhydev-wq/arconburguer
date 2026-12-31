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
import { QRCodeSVG } from 'qrcode.react';
import { formatBRL } from '../utils/catalogLogic';
import {
  buildCombinedTableName,
  buildDirectCustomerWhatsAppUrl,
  buildTableLinkUrl,
  computePedidoTotal,
  formatOrderTimeHHMM,
  getActiveLocalOrders,
  getConfirmedDeliveryOrders,
  getKitchenQueueOrders,
  getKitchenStatusMeta,
  getNextTableNumber,
  getOriginLabel,
  getPendingDeliveryOrders,
  getPendingEditAlertOrders,
  MesaDoc,
  PedidoCozinhaStatus,
  PedidoDoc,
  PedidoItem,
  recalculatePedidoItemLineTotal,
} from '../utils/comandasLogic';
import { MenuItemDoc } from '../utils/menuAdminLogic';
import { CheckIcon, CloseIcon, CopyIcon, PlusIcon, WhatsAppIcon } from './BrandGraphics';
import { CustomSelect, CustomSelectOption } from './CustomSelect';
import { PrintJob } from './PrintTicketPortal';

type ComandasSubTab = 'cozinha' | 'local' | 'delivery';

function PlugIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 22v-5" />
      <path d="M9 8V2" />
      <path d="M15 8V2" />
      <path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z" />
    </svg>
  );
}

function QrCodeIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <path d="M14 14h3v3h-3z" />
      <path d="M20 14v3h-3" />
      <path d="M14 20h7" />
    </svg>
  );
}

function PrinterIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <polyline points="6 9 6 2 18 2 18 9" />
      <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
      <rect x="6" y="14" width="12" height="8" />
    </svg>
  );
}

function AlertBellIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}

interface AdminComandasManagerProps {
  mesas: MesaDoc[];
  loadingMesas: boolean;
  pedidos: PedidoDoc[];
  loadingPedidos: boolean;
  effectiveMenuItems: MenuItemDoc[];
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

export const AdminComandasManager = memo(function AdminComandasManager({
  mesas,
  loadingMesas,
  pedidos,
  loadingPedidos,
  effectiveMenuItems,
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
}: AdminComandasManagerProps) {
  const [subTab, setSubTab] = useState<ComandasSubTab>('cozinha');
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Create Table Modal
  const [createMesaOpen, setCreateMesaOpen] = useState(false);
  const [newMesaName, setNewMesaName] = useState('');
  const [creatingMesa, setCreatingMesa] = useState(false);

  // Join Tables (Plug-in) Modal
  const [joinModalOpen, setJoinModalOpen] = useState(false);
  const [selectedJoinIds, setSelectedJoinIds] = useState<string[]>([]);
  const [joiningMesas, setJoiningMesas] = useState(false);

  // QR Code & Link Modal
  const [qrMesa, setQrMesa] = useState<MesaDoc | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Delete Mesa Confirmation Modal
  const [deleteMesaTarget, setDeleteMesaTarget] = useState<MesaDoc | null>(null);
  const [deletingMesa, setDeletingMesa] = useState(false);

  // Cancel Order Confirmation Modal
  const [cancelOrderTarget, setCancelOrderTarget] = useState<PedidoDoc | null>(null);
  const [cancelingOrder, setCancelingOrder] = useState(false);

  // Order Editor Modal (for 5-min edit requests or direct edits)
  const [editingOrder, setEditingOrder] = useState<PedidoDoc | null>(null);
  const [editItems, setEditItems] = useState<PedidoItem[]>([]);
  const [editObservacoes, setEditObservacoes] = useState('');
  const [addItemSelectId, setAddItemSelectId] = useState('');
  const [savingOrderEdit, setSavingOrderEdit] = useState(false);

  // 3-dot Portal menu for tables
  const [tableMenuTarget, setTableMenuTarget] = useState<{
    mesa: MesaDoc;
    anchorRect: DOMRect;
  } | null>(null);
  const tableMenuRef = useRef<HTMLDivElement | null>(null);
  const [tableMenuCoords, setTableMenuCoords] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });

  const individualMesas = useMemo(
    () => mesas.filter((m) => m.tipo === 'individual'),
    [mesas]
  );
  const combinedMesas = useMemo(
    () => mesas.filter((m) => m.tipo === 'conjunta'),
    [mesas]
  );

  const kitchenOrders = useMemo(() => getKitchenQueueOrders(pedidos), [pedidos]);
  const activeLocalOrders = useMemo(() => getActiveLocalOrders(pedidos), [pedidos]);
  const pendingDeliveryOrders = useMemo(
    () => getPendingDeliveryOrders(pedidos),
    [pedidos]
  );
  const confirmedDeliveryOrders = useMemo(
    () => getConfirmedDeliveryOrders(pedidos),
    [pedidos]
  );
  const editAlertOrders = useMemo(() => getPendingEditAlertOrders(pedidos), [pedidos]);

  // Map individual mesa ID -> combined mesa name (if currently joined)
  const joinedMap = useMemo(() => {
    const map = new Map<string, MesaDoc>();
    for (const cm of combinedMesas) {
      for (const origId of cm.mesasOriginaisIds) {
        map.set(origId, cm);
      }
    }
    return map;
  }, [combinedMesas]);

  const activeOrdersCountByMesa = useMemo(() => {
    const counts = new Map<string, number>();
    for (const o of activeLocalOrders) {
      if (o.mesaId) {
        counts.set(o.mesaId, (counts.get(o.mesaId) ?? 0) + 1);
      }
    }
    return counts;
  }, [activeLocalOrders]);

  const menuSelectOptions = useMemo<CustomSelectOption<string>[]>(() => {
    const active = effectiveMenuItems.filter((i) => i.ativo);
    return active.map((item) => ({
      value: item.id,
      label: `${item.nome} — ${formatBRL(item.preco)}`,
      hint: item.categoriaNome || undefined,
    }));
  }, [effectiveMenuItems]);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://arconburguer.com.br';

  // Position 3-dot Portal menu
  useLayoutEffect(() => {
    if (!tableMenuTarget) return;
    const { anchorRect } = tableMenuTarget;
    const menuWidth = 196;
    const menuHeight = 112;
    const margin = 12;

    const left = Math.max(
      margin,
      Math.min(anchorRect.right - menuWidth, window.innerWidth - menuWidth - margin)
    );
    const fitsBelow = anchorRect.bottom + 6 + menuHeight <= window.innerHeight - margin;
    const top = fitsBelow
      ? anchorRect.bottom + 6
      : Math.max(margin, anchorRect.top - menuHeight - 6);

    setTableMenuCoords({ top, left });
  }, [tableMenuTarget]);

  // Close 3-dot menu on outside click / Escape / scroll
  useEffect(() => {
    if (!tableMenuTarget) return;
    const onPointerDown = (e: MouseEvent) => {
      if (tableMenuRef.current && tableMenuRef.current.contains(e.target as Node)) return;
      setTableMenuTarget(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTableMenuTarget(null);
    };
    const onScrollOrResize = () => setTableMenuTarget(null);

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
  }, [tableMenuTarget]);

  // Escape closes modals
  useEffect(() => {
    const hasModal =
      createMesaOpen ||
      joinModalOpen ||
      Boolean(qrMesa) ||
      Boolean(deleteMesaTarget) ||
      Boolean(cancelOrderTarget) ||
      Boolean(editingOrder);
    if (!hasModal) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (deleteMesaTarget && !deletingMesa) setDeleteMesaTarget(null);
      else if (cancelOrderTarget && !cancelingOrder) setCancelOrderTarget(null);
      else if (editingOrder && !savingOrderEdit) setEditingOrder(null);
      else if (qrMesa) setQrMesa(null);
      else if (joinModalOpen && !joiningMesas) setJoinModalOpen(false);
      else if (createMesaOpen && !creatingMesa) setCreateMesaOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    createMesaOpen,
    creatingMesa,
    joinModalOpen,
    joiningMesas,
    qrMesa,
    deleteMesaTarget,
    deletingMesa,
    cancelOrderTarget,
    cancelingOrder,
    editingOrder,
    savingOrderEdit,
  ]);

  const handleOpenCreateMesa = useCallback(() => {
    const nextNum = getNextTableNumber(mesas);
    setNewMesaName(`Mesa ${nextNum}`);
    setActionError(null);
    setCreateMesaOpen(true);
  }, [mesas]);

  const handleSubmitCreateMesa = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setCreatingMesa(true);
      setActionError(null);
      try {
        const nextNum = getNextTableNumber(mesas);
        const trimmed = newMesaName.trim();
        const isDefaultName = trimmed === '' || trimmed === `Mesa ${nextNum}`;
        const created = await onCreateMesa(isDefaultName ? undefined : trimmed);
        setCreateMesaOpen(false);
        setQrMesa(created);
        onNotify(`${created.nome} criada com QR Code pronto!`);
      } catch {
        setActionError('Não foi possível criar a mesa agora. Verifique sua conexão.');
      } finally {
        setCreatingMesa(false);
      }
    },
    [mesas, newMesaName, onCreateMesa, onNotify]
  );

  const handleConfirmDeleteMesa = useCallback(async () => {
    if (!deleteMesaTarget) return;
    setDeletingMesa(true);
    setActionError(null);
    try {
      await onDeleteMesa(deleteMesaTarget.id);
      const removedName = deleteMesaTarget.nome;
      setDeleteMesaTarget(null);
      onNotify(`${removedName} excluída.`);
    } catch {
      setActionError('Não foi possível excluir a mesa agora.');
    } finally {
      setDeletingMesa(false);
    }
  }, [deleteMesaTarget, onDeleteMesa, onNotify]);

  const handleOpenJoinModal = useCallback(() => {
    setSelectedJoinIds([]);
    setActionError(null);
    setJoinModalOpen(true);
  }, []);

  const toggleJoinSelection = useCallback((mesaId: string) => {
    setSelectedJoinIds((prev) =>
      prev.includes(mesaId) ? prev.filter((id) => id !== mesaId) : [...prev, mesaId]
    );
  }, []);

  const selectedJoinMesas = useMemo(
    () => individualMesas.filter((m) => selectedJoinIds.includes(m.id)),
    [individualMesas, selectedJoinIds]
  );

  const handleConfirmJoinMesas = useCallback(async () => {
    if (selectedJoinMesas.length < 2) return;
    setJoiningMesas(true);
    setActionError(null);
    try {
      const created = await onJoinMesas(selectedJoinMesas);
      setJoinModalOpen(false);
      setSelectedJoinIds([]);
      setQrMesa(created);
      onNotify(`${created.nome} criada com link e QR Code exclusivos!`);
    } catch {
      setActionError('Não foi possível juntar as mesas agora.');
    } finally {
      setJoiningMesas(false);
    }
  }, [selectedJoinMesas, onJoinMesas, onNotify]);

  const handleSeparateCombined = useCallback(
    async (mesa: MesaDoc) => {
      setBusyOrderId(mesa.id);
      setActionError(null);
      try {
        await onSeparateCombinedMesa(mesa.id);
        onNotify(`${mesa.nome} desconectada e mesas liberadas.`);
      } catch {
        setActionError('Não foi possível separar a mesa conjunta agora.');
      } finally {
        setBusyOrderId(null);
      }
    },
    [onSeparateCombinedMesa, onNotify]
  );

  const handleCopyTableLink = useCallback(
    async (mesa: MesaDoc) => {
      const url = buildTableLinkUrl(origin, mesa);
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(url);
        } else {
          const ta = document.createElement('textarea');
          ta.value = url;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
        }
        setCopiedLink(true);
        onNotify('Link da mesa copiado!');
        window.setTimeout(() => setCopiedLink(false), 2400);
      } catch {
        onNotify('Copie o link exibido abaixo do QR Code.');
      }
    },
    [origin, onNotify]
  );

  const handleAdvanceStatus = useCallback(
    async (order: PedidoDoc, nextStatus: PedidoCozinhaStatus) => {
      setBusyOrderId(order.id);
      setActionError(null);
      try {
        await onAdvanceKitchenStatus(order.id, nextStatus);
        const meta = getKitchenStatusMeta(nextStatus);
        onNotify(`Pedido ${order.codigo} atualizado para: ${meta.label}.`);
      } catch {
        setActionError('Não foi possível atualizar o status do pedido.');
      } finally {
        setBusyOrderId(null);
      }
    },
    [onAdvanceKitchenStatus, onNotify]
  );

  const handleConfirmDelivery = useCallback(
    async (order: PedidoDoc) => {
      setBusyOrderId(order.id);
      setActionError(null);
      try {
        await onConfirmDeliveryOrder(order.id);
        onNotify(`Pedido ${order.codigo} confirmado e enviado para a Cozinha!`);
      } catch {
        setActionError('Não foi possível confirmar o pedido agora.');
      } finally {
        setBusyOrderId(null);
      }
    },
    [onConfirmDeliveryOrder, onNotify]
  );

  const handleConfirmCancelOrder = useCallback(async () => {
    if (!cancelOrderTarget) return;
    setCancelingOrder(true);
    setActionError(null);
    try {
      const code = cancelOrderTarget.codigo;
      await onCancelOrder(cancelOrderTarget.id);
      setCancelOrderTarget(null);
      onNotify(`Pedido ${code} cancelado.`);
    } catch {
      setActionError('Não foi possível cancelar o pedido agora.');
    } finally {
      setCancelingOrder(false);
    }
  }, [cancelOrderTarget, onCancelOrder, onNotify]);

  const openOrderEditor = useCallback(
    (order: PedidoDoc) => {
      setEditingOrder(order);
      setEditItems(order.itens.map((it) => ({ ...it, extras: [...it.extras] })));
      setEditObservacoes(order.observacoesGerais);
      setAddItemSelectId(menuSelectOptions[0]?.value ?? '');
      setActionError(null);
    },
    [menuSelectOptions]
  );

  const handleEditItemQty = useCallback((idx: number, delta: number) => {
    setEditItems((prev) =>
      prev
        .map((it, i) => {
          if (i !== idx) return it;
          const nextQty = it.quantity + delta;
          if (nextQty <= 0) return null;
          return {
            ...it,
            quantity: nextQty,
            lineTotal: recalculatePedidoItemLineTotal({ ...it, quantity: nextQty }),
          };
        })
        .filter((v): v is PedidoItem => v !== null)
    );
  }, []);

  const handleEditItemNotes = useCallback((idx: number, notes: string) => {
    setEditItems((prev) =>
      prev.map((it, i) => (i === idx ? { ...it, notes } : it))
    );
  }, []);

  const handleAddItemToOrderEditor = useCallback(() => {
    if (!addItemSelectId) return;
    const found = effectiveMenuItems.find((i) => i.id === addItemSelectId);
    if (!found) return;
    const newItem: PedidoItem = {
      itemId: found.id,
      name: found.nome,
      quantity: 1,
      unitBasePrice: found.preco,
      extras: [],
      lineTotal: found.preco,
    };
    setEditItems((prev) => [...prev, newItem]);
  }, [addItemSelectId, effectiveMenuItems]);

  const handleSaveOrderEdit = useCallback(async () => {
    if (!editingOrder || editItems.length === 0) return;
    setSavingOrderEdit(true);
    setActionError(null);
    try {
      await onUpdateOrderItemsAndResolveEdit(
        editingOrder.id,
        editItems,
        editObservacoes
      );
      const code = editingOrder.codigo;
      setEditingOrder(null);
      onNotify(`Pedido ${code} atualizado com sucesso!`);
    } catch {
      setActionError('Não foi possível salvar as alterações do pedido.');
    } finally {
      setSavingOrderEdit(false);
    }
  }, [editingOrder, editItems, editObservacoes, onUpdateOrderItemsAndResolveEdit, onNotify]);

  const handleDismissEdit = useCallback(
    async (order: PedidoDoc) => {
      setBusyOrderId(order.id);
      try {
        await onDismissEditAlert(order.id);
        onNotify(`Solicitação de alteração do pedido ${order.codigo} marcada como atendida.`);
      } catch {
        setActionError('Não foi possível limpar o alerta agora.');
      } finally {
        setBusyOrderId(null);
      }
    },
    [onDismissEditAlert, onNotify]
  );

  const editPreviewTotal = useMemo(() => computePedidoTotal(editItems), [editItems]);

  const renderOrderItemsList = (order: PedidoDoc) => (
    <ul className="mt-3 flex flex-col gap-1.5 border-t border-slate-100 dark:border-white/[0.06] pt-3">
      {order.itens.map((item, idx) => (
        <li
          key={`${order.id}-${item.itemId}-${idx}`}
          className="text-sm text-slate-800 dark:text-slate-100"
        >
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-bold">
              {item.quantity}x {item.name}
              {item.variantLabel ? ` (${item.variantLabel})` : ''}
            </span>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
              {formatBRL(item.lineTotal)}
            </span>
          </div>
          {item.includedSauce && (
            <p className="text-xs text-[#0284C7] dark:text-[#38BDF8] pl-3">
              • Molho: {item.includedSauce}
            </p>
          )}
          {item.extras.length > 0 && (
            <p className="text-xs text-slate-600 dark:text-slate-300 pl-3">
              • Extras: {item.extras.map((e) => e.name).join(', ')}
            </p>
          )}
          {item.notes && (
            <p className="text-xs font-semibold text-amber-700 dark:text-amber-300 pl-3">
              ★ Obs.: {item.notes}
            </p>
          )}
        </li>
      ))}
    </ul>
  );

  const getStatusBadgeCls = (status: PedidoCozinhaStatus) => {
    switch (status) {
      case 'na_fila':
        return 'border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300';
      case 'preparando':
        return 'border-[#FF5A00]/45 bg-[#FF5A00]/15 text-[#EA580C] dark:text-[#FF5A00]';
      case 'pronto':
        return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
      default:
        return 'border-slate-300 dark:border-white/15 bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300';
    }
  };

  return (
    <div
      key="comandas-tab"
      data-testid="admin-comandas-panel"
      className="admin-tab-panel-enter flex flex-col gap-5 min-w-0"
    >
      {/* Top Pulsing Alert Banner for 5-Min Table Order Modification Requests */}
      {editAlertOrders.length > 0 && (
        <div
          role="alert"
          data-testid="admin-edit-alerts-banner"
          className="rounded-2xl border-2 border-amber-500/70 bg-amber-500/12 dark:bg-amber-500/15 px-4 py-3.5 flex flex-col gap-3 shadow-lg shadow-amber-500/10"
        >
          {editAlertOrders.map((order) => (
            <div
              key={order.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <span className="mt-0.5 inline-flex items-center justify-center w-8 h-8 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-300 shrink-0 animate-status-dot">
                  <AlertBellIcon className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-amber-900 dark:text-amber-200 leading-tight">
                    {getOriginLabel(order)} solicitou alteração no pedido ({order.codigo})
                  </p>
                  <p className="mt-0.5 text-xs text-amber-800/90 dark:text-amber-200/80">
                    Confirme com a mesa e edite os itens diretamente antes do preparo avançar.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openOrderEditor(order)}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                >
                  Editar Pedido
                </button>
                <button
                  type="button"
                  disabled={busyOrderId === order.id}
                  onClick={() => void handleDismissEdit(order)}
                  className="min-h-[40px] px-3 rounded-xl border border-amber-500/40 bg-white/80 dark:bg-[#111827] text-amber-900 dark:text-amber-200 text-xs font-semibold hover:border-amber-500 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  Marcar atendida
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300"
        >
          {actionError}
        </div>
      )}

      {/* 3 Sub-Tabs: Cozinha (Ordem Geral) | Local (Mesas) | Delivery */}
      <div
        role="tablist"
        aria-label="Sub-abas de Comandas"
        data-testid="comandas-subtabs"
        className="flex flex-wrap items-center gap-2"
      >
        <button
          type="button"
          role="tab"
          data-testid="comandas-subtab-cozinha"
          aria-selected={subTab === 'cozinha'}
          onClick={() => setSubTab('cozinha')}
          className={`min-h-[42px] px-4 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-[background-color,border-color,color,transform] duration-200 cursor-pointer ${
            subTab === 'cozinha'
              ? 'border-[#FF5A00] bg-[#FF5A00] text-white shadow-sm shadow-[#FF5A00]/25'
              : 'border-slate-200 dark:border-white/12 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:border-[#FF5A00]/60'
          }`}
        >
          <span>Cozinha (Ordem Geral)</span>
          <span
            className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold tabular-nums ${
              subTab === 'cozinha'
                ? 'bg-white/20 text-white'
                : 'bg-slate-100 dark:bg-white/[0.08] text-slate-700 dark:text-slate-200'
            }`}
          >
            {kitchenOrders.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          data-testid="comandas-subtab-local"
          aria-selected={subTab === 'local'}
          onClick={() => setSubTab('local')}
          className={`min-h-[42px] px-4 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-[background-color,border-color,color,transform] duration-200 cursor-pointer ${
            subTab === 'local'
              ? 'border-[#FF5A00] bg-[#FF5A00] text-white shadow-sm shadow-[#FF5A00]/25'
              : 'border-slate-200 dark:border-white/12 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:border-[#FF5A00]/60'
          }`}
        >
          <span>Local (Mesas)</span>
          <span
            className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold tabular-nums ${
              subTab === 'local'
                ? 'bg-white/20 text-white'
                : 'bg-slate-100 dark:bg-white/[0.08] text-slate-700 dark:text-slate-200'
            }`}
          >
            {individualMesas.length}
          </span>
          {editAlertOrders.length > 0 && (
            <span
              className="w-2 h-2 rounded-full bg-amber-400 animate-status-dot"
              aria-label="Mesa solicitou alteração"
            />
          )}
        </button>

        <button
          type="button"
          role="tab"
          data-testid="comandas-subtab-delivery"
          aria-selected={subTab === 'delivery'}
          onClick={() => setSubTab('delivery')}
          className={`min-h-[42px] px-4 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-[background-color,border-color,color,transform] duration-200 cursor-pointer ${
            subTab === 'delivery'
              ? 'border-[#FF5A00] bg-[#FF5A00] text-white shadow-sm shadow-[#FF5A00]/25'
              : 'border-slate-200 dark:border-white/12 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:border-[#FF5A00]/60'
          }`}
        >
          <span>Delivery</span>
          <span
            className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold tabular-nums ${
              subTab === 'delivery'
                ? 'bg-white/20 text-white'
                : pendingDeliveryOrders.length > 0
                ? 'bg-amber-500 text-white'
                : 'bg-slate-100 dark:bg-white/[0.08] text-slate-700 dark:text-slate-200'
            }`}
          >
            {pendingDeliveryOrders.length + confirmedDeliveryOrders.length}
          </span>
        </button>
      </div>

      {/* SUB-TAB 1: COZINHA (ORDEM GERAL) */}
      {subTab === 'cozinha' && (
        <div
          key="subtab-cozinha"
          data-testid="comandas-cozinha-view"
          className="admin-tab-panel-enter flex flex-col gap-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
                Fila da Cozinha — Ordem de Chegada
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Todos os pedidos confirmados (Mesas e Delivery) organizados na ordem exata de entrada.
              </p>
            </div>
          </div>

          {loadingPedidos ? (
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Sincronizando fila da cozinha...
            </div>
          ) : kitchenOrders.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] card-brasa-gelo p-8 text-center">
              <p className="font-display text-xl font-extrabold uppercase text-slate-900 dark:text-white">
                Cozinha livre no momento
              </p>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                Assim que um cliente fizer pedido pela mesa ou você confirmar um Delivery, ele aparecerá aqui em tempo real.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              {kitchenOrders.map((order, idx) => {
                const statusMeta = getKitchenStatusMeta(order.statusCozinha);
                const isBusy = busyOrderId === order.id;
                const isLocal = order.tipo === 'local';

                return (
                  <article
                    key={order.id}
                    className={`rounded-2xl border bg-white dark:bg-[#111827] card-brasa-gelo p-4 flex flex-col justify-between gap-3 ${
                      order.solicitacaoAlteracao
                        ? 'border-amber-500/80 ring-1 ring-amber-500/30'
                        : 'border-slate-200 dark:border-white/10'
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center rounded-md bg-slate-900 dark:bg-white/12 px-2 py-0.5 text-xs font-extrabold text-white tabular-nums">
                            {idx + 1}º • {order.codigo}
                          </span>
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-bold ${
                              isLocal
                                ? order.mesaTipo === 'conjunta'
                                  ? 'border-amber-500/45 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                  : 'border-[#FF5A00]/40 bg-[#FF5A00]/12 text-[#EA580C] dark:text-[#FF5A00]'
                                : 'border-[#38BDF8]/40 bg-[#38BDF8]/12 text-[#0284C7] dark:text-[#38BDF8]'
                            }`}
                          >
                            {getOriginLabel(order)}
                          </span>
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${getStatusBadgeCls(
                              order.statusCozinha
                            )}`}
                          >
                            {statusMeta.label}
                          </span>
                        </div>

                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                          {formatOrderTimeHHMM(order.createdAtMs)}
                        </span>
                      </div>

                      {order.clienteNome && order.clienteNome !== order.mesaNome && (
                        <p className="mt-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                          Cliente: <strong className="text-slate-900 dark:text-white">{order.clienteNome}</strong>
                        </p>
                      )}

                      {order.solicitacaoAlteracao && (
                        <div className="mt-2 rounded-lg border border-amber-500/45 bg-amber-500/12 px-2.5 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-200 flex items-center justify-between gap-2">
                          <span>Alteração solicitada pelo cliente</span>
                          <button
                            type="button"
                            onClick={() => openOrderEditor(order)}
                            className="underline font-bold cursor-pointer"
                          >
                            Editar
                          </button>
                        </div>
                      )}

                      {renderOrderItemsList(order)}

                      {order.observacoesGerais && (
                        <div className="mt-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
                          <strong>Obs. geral:</strong> {order.observacoesGerais}
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onPrintJob({ kind: 'cozinha', order })}
                          className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#1B2436] hover:border-[#38BDF8] text-xs font-bold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <PrinterIcon className="w-4 h-4 shrink-0" />
                          <span>Imprimir Cozinha</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openOrderEditor(order)}
                          className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#1B2436] hover:border-[#FF5A00] text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                        >
                          Editar
                        </button>
                      </div>

                      {statusMeta.nextStatus && statusMeta.nextButtonLabel && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleAdvanceStatus(order, statusMeta.nextStatus!)
                          }
                          className={`min-h-[42px] px-4 rounded-xl text-xs font-bold text-white transition-colors cursor-pointer disabled:opacity-60 ${
                            order.statusCozinha === 'pronto'
                              ? 'bg-emerald-600 hover:bg-emerald-500'
                              : 'bg-[#FF5A00] hover:bg-[#EA580C]'
                          }`}
                        >
                          {isBusy ? 'Atualizando...' : statusMeta.nextButtonLabel}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: LOCAL (MESAS) */}
      {subTab === 'local' && (
        <div
          key="subtab-local"
          data-testid="comandas-local-view"
          className="admin-tab-panel-enter flex flex-col gap-6"
        >
          {/* Header Actions */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
                Gestão de Mesas & QR Codes
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Crie mesas, gere QR Codes individuais ou conecte mesas em uma mesa conjunta exclusiva.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="admin-join-mesas-btn"
                disabled={individualMesas.length < 2}
                onClick={handleOpenJoinModal}
                title={
                  individualMesas.length < 2
                    ? 'Cadastre ao menos 2 mesas para juntar'
                    : 'Juntar 2 ou mais mesas em uma mesa única'
                }
                className="min-h-[44px] px-4 rounded-xl border border-[#38BDF8]/45 bg-[#38BDF8]/12 hover:bg-[#38BDF8]/20 disabled:opacity-45 disabled:cursor-not-allowed text-xs sm:text-sm font-bold text-[#0284C7] dark:text-[#38BDF8] inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <PlugIcon className="w-4 h-4 shrink-0" />
                <span>Juntar Mesas</span>
              </button>

              <button
                type="button"
                data-testid="admin-create-mesa-btn"
                onClick={handleOpenCreateMesa}
                className="min-h-[44px] px-4 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-md shadow-[#FF5A00]/25 transition-colors cursor-pointer whitespace-nowrap"
              >
                <PlusIcon className="w-4 h-4 shrink-0" />
                <span>Nova Mesa</span>
              </button>
            </div>
          </div>

          {/* Combined Tables ("Mesas Conjuntas") */}
          {combinedMesas.length > 0 && (
            <div className="flex flex-col gap-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                <PlugIcon className="w-3.5 h-3.5" />
                <span>Mesas Conjuntas Ativas ({combinedMesas.length})</span>
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {combinedMesas.map((cm) => {
                  const activeCount = activeOrdersCountByMesa.get(cm.id) ?? 0;
                  return (
                    <div
                      key={cm.id}
                      className="rounded-2xl border border-amber-500/40 bg-amber-500/[0.06] dark:bg-[#111827] p-4 flex flex-col gap-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300 shrink-0">
                              <PlugIcon className="w-4 h-4" />
                            </span>
                            <div className="min-w-0">
                              <h4 className="font-display text-xl font-extrabold uppercase text-slate-900 dark:text-white truncate">
                                {cm.nome}
                              </h4>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {activeCount > 0
                                  ? `${activeCount} pedido(s) ativo(s)`
                                  : 'Link e QR Code exclusivos ativos'}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setCopiedLink(false);
                            setQrMesa(cm);
                          }}
                          className="min-h-[42px] flex-1 px-3.5 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <QrCodeIcon className="w-4 h-4 shrink-0" />
                          <span>QR Code & Link</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyOrderId === cm.id}
                          onClick={() => void handleSeparateCombined(cm)}
                          className="min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] hover:border-rose-500/60 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-rose-600 dark:hover:text-rose-300 transition-colors cursor-pointer disabled:opacity-60"
                        >
                          {busyOrderId === cm.id ? 'Separando...' : 'Separar Mesas'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Individual Tables Grid */}
          {loadingMesas ? (
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Carregando mesas...
            </div>
          ) : individualMesas.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] card-brasa-gelo p-8 text-center">
              <p className="font-display text-xl font-extrabold uppercase text-slate-900 dark:text-white">
                Nenhuma mesa cadastrada
              </p>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                Crie suas mesas (Mesa 1, Mesa 2, Mesa 3...) para gerar QR Codes e receber pedidos direto na cozinha.
              </p>
              <button
                type="button"
                onClick={handleOpenCreateMesa}
                className="mt-4 min-h-[46px] px-5 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] text-white text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <PlusIcon className="w-4 h-4" />
                <span>Criar Primeira Mesa</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {individualMesas.map((mesa) => {
                const activeCount = activeOrdersCountByMesa.get(mesa.id) ?? 0;
                const joinedParent = joinedMap.get(mesa.id);
                return (
                  <div
                    key={mesa.id}
                    className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] card-brasa-gelo p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-display text-xl font-extrabold uppercase text-slate-900 dark:text-white truncate">
                          {mesa.nome}
                        </h3>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                              activeCount > 0
                                ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                : 'border-slate-200 dark:border-white/12 bg-slate-100 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {activeCount > 0
                              ? `${activeCount} pedido(s) ativo(s)`
                              : 'Livre'}
                          </span>
                          {joinedParent && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/12 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                              <PlugIcon className="w-3 h-3" />
                              <span>Conectada</span>
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        aria-label={`Opções da ${mesa.nome}`}
                        onClick={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          setTableMenuTarget((prev) =>
                            prev?.mesa.id === mesa.id
                              ? null
                              : { mesa, anchorRect: rect }
                          );
                        }}
                        className="w-10 h-10 rounded-xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#1B2436] text-slate-600 dark:text-slate-300 hover:border-[#38BDF8] inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                      >
                        <svg
                          viewBox="0 0 24 24"
                          fill="currentColor"
                          className="w-4 h-4"
                          aria-hidden="true"
                        >
                          <circle cx="12" cy="5" r="2" />
                          <circle cx="12" cy="12" r="2" />
                          <circle cx="12" cy="19" r="2" />
                        </svg>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setCopiedLink(false);
                        setQrMesa(mesa);
                      }}
                      className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#1B2436] hover:border-[#FF5A00] text-xs font-bold text-slate-800 dark:text-white inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <QrCodeIcon className="w-4 h-4 shrink-0 text-[#FF5A00]" />
                      <span>QR Code & Link</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Active Table Orders Section */}
          <div className="flex flex-col gap-3 pt-2 border-t border-slate-200 dark:border-white/10">
            <h3 className="font-display text-xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
              Pedidos Ativos nas Mesas ({activeLocalOrders.length})
            </h3>

            {activeLocalOrders.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                Nenhum pedido local ativo no momento.
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {activeLocalOrders.map((order) => {
                  const statusMeta = getKitchenStatusMeta(order.statusCozinha);
                  const isBusy = busyOrderId === order.id;

                  return (
                    <article
                      key={order.id}
                      className={`rounded-2xl border bg-white dark:bg-[#111827] card-brasa-gelo p-4 flex flex-col gap-3 ${
                        order.solicitacaoAlteracao
                          ? 'border-amber-500/80 ring-1 ring-amber-500/30'
                          : 'border-slate-200 dark:border-white/10'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-lg font-extrabold uppercase text-slate-900 dark:text-white">
                            {getOriginLabel(order)}
                          </span>
                          <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                            {order.codigo} • {formatOrderTimeHHMM(order.createdAtMs)}
                          </span>
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${getStatusBadgeCls(
                              order.statusCozinha
                            )}`}
                          >
                            {statusMeta.label}
                          </span>
                          {order.solicitacaoAlteracao && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/60 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-200 animate-status-dot">
                              Alteração solicitada
                            </span>
                          )}
                        </div>

                        <span className="text-base font-extrabold text-[#EA580C] dark:text-[#FF5A00] tabular-nums">
                          {formatBRL(order.total)}
                        </span>
                      </div>

                      {order.clienteNome && order.clienteNome !== order.mesaNome && (
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          Cliente: <strong>{order.clienteNome}</strong>
                        </p>
                      )}

                      {renderOrderItemsList(order)}

                      {order.observacoesGerais && (
                        <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-500/10 rounded-lg px-3 py-2">
                          <strong>Obs.:</strong> {order.observacoesGerais}
                        </p>
                      )}

                      <div className="pt-2 border-t border-slate-100 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openOrderEditor(order)}
                            className="min-h-[42px] px-3.5 rounded-xl border border-[#FF5A00]/45 bg-[#FF5A00]/10 hover:bg-[#FF5A00]/20 text-xs font-bold text-[#EA580C] dark:text-[#FF5A00] transition-colors cursor-pointer"
                          >
                            Editar Pedido
                          </button>
                          <button
                            type="button"
                            onClick={() => onPrintJob({ kind: 'cozinha', order })}
                            className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#1B2436] hover:border-[#38BDF8] text-xs font-bold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <PrinterIcon className="w-4 h-4 shrink-0" />
                            <span>Imprimir Cozinha</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setCancelOrderTarget(order)}
                            className="min-h-[42px] px-3 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-xs font-semibold text-rose-700 dark:text-rose-300 transition-colors cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>

                        {statusMeta.nextStatus && statusMeta.nextButtonLabel && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleAdvanceStatus(order, statusMeta.nextStatus!)
                            }
                            className="min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
                          >
                            {isBusy ? 'Atualizando...' : statusMeta.nextButtonLabel}
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: DELIVERY */}
      {subTab === 'delivery' && (
        <div
          key="subtab-delivery"
          data-testid="comandas-delivery-view"
          className="admin-tab-panel-enter flex flex-col gap-6"
        >
          {/* Pending Confirmation Section */}
          <div className="flex flex-col gap-3">
            <div>
              <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
                Aguardando Confirmação no WhatsApp ({pendingDeliveryOrders.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Pedidos vindos do site com proteção anti-duplicação por WhatsApp. Confirme após validar com o cliente.
              </p>
            </div>

            {loadingPedidos ? (
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                Sincronizando pedidos Delivery...
              </div>
            ) : pendingDeliveryOrders.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                Nenhum pedido Delivery aguardando confirmação no momento.
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {pendingDeliveryOrders.map((order) => {
                  const isBusy = busyOrderId === order.id;
                  return (
                    <article
                      key={order.id}
                      className="rounded-2xl border-2 border-amber-500/45 bg-white dark:bg-[#111827] card-brasa-gelo p-4 flex flex-col gap-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center rounded-md border border-amber-500/45 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                              Aguardando confirmação no WhatsApp
                            </span>
                            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                              {order.codigo} • {formatOrderTimeHHMM(order.createdAtMs)}
                            </span>
                          </div>
                          <h3 className="mt-1.5 text-base font-bold text-slate-900 dark:text-white">
                            {order.clienteNome || 'Cliente'}
                          </h3>
                          {order.whatsappCliente && (
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                              <span className="font-semibold tabular-nums">
                                WhatsApp: {order.whatsappCliente}
                              </span>
                              {order.whatsappNormalizado && (
                                <a
                                  href={buildDirectCustomerWhatsAppUrl(
                                    order.whatsappNormalizado,
                                    `Olá ${order.clienteNome || ''}! Recebemos seu pedido ${order.codigo} na Arcon Burguer. Podemos confirmar o preparo?`
                                  )}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold hover:underline"
                                >
                                  <WhatsAppIcon className="w-3.5 h-3.5" />
                                  <span>Abrir conversa</span>
                                </a>
                              )}
                            </div>
                          )}
                        </div>

                        <span className="text-lg font-extrabold text-[#EA580C] dark:text-[#FF5A00] tabular-nums shrink-0">
                          {formatBRL(order.total)}
                        </span>
                      </div>

                      <div className="rounded-xl bg-slate-50 dark:bg-[#1B2436]/60 px-3 py-2 text-xs text-slate-700 dark:text-slate-200 flex flex-col gap-1">
                        <div>
                          <strong>Modalidade:</strong>{' '}
                          {order.modalidadeDelivery === 'retirada'
                            ? 'Retirada no Local'
                            : 'Delivery (Entrega)'}
                        </div>
                        {order.modalidadeDelivery !== 'retirada' && order.endereco && (
                          <div>
                            <strong>Endereço:</strong> {order.endereco}
                          </div>
                        )}
                        <div>
                          <strong>Pagamento:</strong> {order.formaPagamento || 'A combinar'}
                          {order.formaPagamento === 'Dinheiro' &&
                            (order.trocoPara
                              ? ` (Troco para R$ ${order.trocoPara})`
                              : ' (Sem troco)')}
                        </div>
                      </div>

                      {renderOrderItemsList(order)}

                      <div className="pt-2 border-t border-slate-100 dark:border-white/[0.06] flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setCancelOrderTarget(order)}
                          className="min-h-[44px] px-4 rounded-xl border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 text-xs sm:text-sm font-bold text-rose-700 dark:text-rose-300 transition-colors cursor-pointer disabled:opacity-60"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleConfirmDelivery(order)}
                          className="min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-md shadow-emerald-600/25 transition-colors cursor-pointer disabled:opacity-60"
                        >
                          <CheckIcon className="w-4 h-4 shrink-0" />
                          <span>
                            {isBusy ? 'Confirmando...' : 'Confirmar Pedido'}
                          </span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* Confirmed Delivery Orders Section */}
          <div className="flex flex-col gap-3 pt-2 border-t border-slate-200 dark:border-white/10">
            <h3 className="font-display text-xl font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
              Delivery Confirmado na Cozinha ({confirmedDeliveryOrders.length})
            </h3>

            {confirmedDeliveryOrders.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                Nenhum pedido Delivery confirmado em andamento.
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {confirmedDeliveryOrders.map((order) => {
                  const statusMeta = getKitchenStatusMeta(order.statusCozinha);
                  const isBusy = busyOrderId === order.id;

                  return (
                    <article
                      key={order.id}
                      className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] card-brasa-gelo p-4 flex flex-col gap-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center rounded-md border border-[#38BDF8]/40 bg-[#38BDF8]/12 px-2 py-0.5 text-[11px] font-bold text-[#0284C7] dark:text-[#38BDF8]">
                              {order.modalidadeDelivery === 'retirada'
                                ? 'Retirada'
                                : 'Delivery'}
                            </span>
                            <span
                              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${getStatusBadgeCls(
                                order.statusCozinha
                              )}`}
                            >
                              {statusMeta.label}
                            </span>
                            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                              {order.codigo} • {formatOrderTimeHHMM(order.createdAtMs)}
                            </span>
                          </div>
                          <h4 className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                            {order.clienteNome}
                            {order.whatsappCliente ? ` • ${order.whatsappCliente}` : ''}
                          </h4>
                          {order.modalidadeDelivery !== 'retirada' && order.endereco && (
                            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                              {order.endereco}
                            </p>
                          )}
                        </div>

                        <span className="text-base font-extrabold text-[#EA580C] dark:text-[#FF5A00] tabular-nums shrink-0">
                          {formatBRL(order.total)}
                        </span>
                      </div>

                      {renderOrderItemsList(order)}

                      <div className="pt-2 border-t border-slate-100 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onPrintJob({ kind: 'cozinha', order })}
                            className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#1B2436] hover:border-[#38BDF8] text-xs font-bold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <PrinterIcon className="w-4 h-4 shrink-0" />
                            <span>Imprimir Cozinha</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              onPrintJob({
                                kind: 'delivery',
                                order,
                                siteUrl: origin,
                              })
                            }
                            className="min-h-[42px] px-3 rounded-xl border border-[#FF5A00]/45 bg-[#FF5A00]/12 hover:bg-[#FF5A00]/20 text-xs font-bold text-[#EA580C] dark:text-[#FF5A00] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <PrinterIcon className="w-4 h-4 shrink-0" />
                            <span>Imprimir Delivery</span>
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            aria-label={`Cancelar pedido ${order.codigo}`}
                            onClick={() => setCancelOrderTarget(order)}
                            className="min-h-[42px] px-3.5 rounded-xl border border-red-500/40 text-red-600 dark:text-red-400 hover:bg-red-500/15 text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
                          >
                            Cancelar
                          </button>

                          {statusMeta.nextStatus && statusMeta.nextButtonLabel && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleAdvanceStatus(order, statusMeta.nextStatus!)
                              }
                              className="min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
                            >
                              {isBusy ? 'Atualizando...' : statusMeta.nextButtonLabel}
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3-Dot Portal Action Menu for Individual Tables (z-[80]) */}
      {tableMenuTarget &&
        createPortal(
          <div
            ref={tableMenuRef}
            role="menu"
            style={{
              position: 'fixed',
              top: `${tableMenuCoords.top}px`,
              left: `${tableMenuCoords.left}px`,
              width: '196px',
            }}
            className="z-[80] rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#1B2436] shadow-2xl p-1.5 flex flex-col gap-0.5"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setCopiedLink(false);
                setQrMesa(tableMenuTarget.mesa);
                setTableMenuTarget(null);
              }}
              className="w-full min-h-[42px] px-3 rounded-lg text-left text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              Ver QR Code & Link
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setDeleteMesaTarget(tableMenuTarget.mesa);
                setTableMenuTarget(null);
              }}
              className="w-full min-h-[42px] px-3 rounded-lg text-left text-sm font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
            >
              Excluir Mesa
            </button>
          </div>,
          document.body
        )}

      {/* Modal: Create New Mesa */}
      {createMesaOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Criar nova mesa"
            className="fixed inset-0 z-[76] flex items-center justify-center p-4"
          >
            <div
              onClick={() => !creatingMesa && setCreateMesaOpen(false)}
              aria-hidden="true"
              className="fixed inset-0 bg-slate-950/75"
            />
            <div className="sheet-panel-enter relative z-10 w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#111827] shadow-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
                <h3 className="font-display text-xl font-extrabold uppercase text-slate-900 dark:text-white">
                  Nova Mesa
                </h3>
                <button
                  type="button"
                  disabled={creatingMesa}
                  onClick={() => setCreateMesaOpen(false)}
                  aria-label="Fechar"
                  className="w-10 h-10 rounded-xl border border-slate-200 dark:border-white/12 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <CloseIcon className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleSubmitCreateMesa} className="p-5 flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="new-mesa-name"
                    className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                  >
                    Nome da Mesa
                  </label>
                  <input
                    id="new-mesa-name"
                    type="text"
                    value={newMesaName}
                    onChange={(e) => setNewMesaName(e.target.value)}
                    placeholder="Ex.: Mesa 1 ou Varanda 2"
                    className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
                  />
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={creatingMesa}
                    onClick={() => setCreateMesaOpen(false)}
                    className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-white/15 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={creatingMesa}
                    className="min-h-[44px] px-5 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] text-white text-sm font-bold cursor-pointer disabled:opacity-60"
                  >
                    {creatingMesa ? 'Criando...' : 'Criar e Gerar QR'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Modal: Join Tables (Plug-in) */}
      {joinModalOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Juntar mesas em mesa única"
            className="fixed inset-0 z-[76] flex items-center justify-center p-4"
          >
            <div
              onClick={() => !joiningMesas && setJoinModalOpen(false)}
              aria-hidden="true"
              className="fixed inset-0 bg-slate-950/75"
            />
            <div className="sheet-panel-enter relative z-10 w-full max-w-md max-h-[88dvh] rounded-2xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#111827] shadow-2xl flex flex-col overflow-hidden">
              <div className="shrink-0 px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-[#38BDF8]/15 text-[#0284C7] dark:text-[#38BDF8] shrink-0">
                    <PlugIcon className="w-4 h-4" />
                  </span>
                  <h3 className="font-display text-xl font-extrabold uppercase text-slate-900 dark:text-white truncate">
                    Juntar Mesas
                  </h3>
                </div>
                <button
                  type="button"
                  disabled={joiningMesas}
                  onClick={() => setJoinModalOpen(false)}
                  aria-label="Fechar"
                  className="w-10 h-10 rounded-xl border border-slate-200 dark:border-white/12 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <CloseIcon className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 flex flex-col gap-3">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Selecione 2 ou mais mesas para unir em uma única comanda com link e QR Code exclusivos.
                </p>

                <div className="grid grid-cols-2 gap-2">
                  {individualMesas.map((mesa) => {
                    const checked = selectedJoinIds.includes(mesa.id);
                    return (
                      <button
                        key={mesa.id}
                        type="button"
                        aria-pressed={checked}
                        onClick={() => toggleJoinSelection(mesa.id)}
                        className={`min-h-[48px] px-3.5 py-2.5 rounded-xl border text-left text-sm font-bold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          checked
                            ? 'border-[#FF5A00] bg-[#FF5A00]/15 text-[#EA580C] dark:text-[#FF5A00]'
                            : 'border-slate-200 dark:border-white/15 bg-white dark:bg-[#1B2436] text-slate-800 dark:text-slate-100'
                        }`}
                      >
                        <span className="truncate">{mesa.nome}</span>
                        {checked && <CheckIcon className="w-4 h-4 shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                {selectedJoinMesas.length >= 2 && (
                  <div className="rounded-xl border border-[#38BDF8]/35 bg-[#38BDF8]/10 px-3.5 py-2.5 text-xs text-slate-800 dark:text-sky-200">
                    Será criada: <strong>{buildCombinedTableName(selectedJoinMesas)}</strong>
                  </div>
                )}
              </div>

              <div className="shrink-0 px-5 py-4 border-t border-slate-200 dark:border-white/10 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={joiningMesas}
                  onClick={() => setJoinModalOpen(false)}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-white/15 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={joiningMesas || selectedJoinMesas.length < 2}
                  onClick={() => void handleConfirmJoinMesas()}
                  className="min-h-[44px] px-5 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] disabled:opacity-50 text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <PlugIcon className="w-4 h-4" />
                  <span>{joiningMesas ? 'Conectando...' : 'Criar Mesa Conjunta'}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Modal: QR Code & Link da Mesa */}
      {qrMesa &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`QR Code da ${qrMesa.nome}`}
            className="fixed inset-0 z-[76] flex items-center justify-center p-4"
          >
            <div
              onClick={() => setQrMesa(null)}
              aria-hidden="true"
              className="fixed inset-0 bg-slate-950/75"
            />
            <div className="sheet-panel-enter relative z-10 w-full max-w-md max-h-[90dvh] rounded-2xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#111827] shadow-2xl flex flex-col overflow-hidden">
              <div className="shrink-0 px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-display text-2xl font-extrabold uppercase text-slate-900 dark:text-white truncate">
                    {qrMesa.nome}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {qrMesa.tipo === 'conjunta'
                      ? 'QR Code exclusivo para esta mesa conjunta'
                      : 'QR Code exclusivo para pedidos nesta mesa'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setQrMesa(null)}
                  aria-label="Fechar"
                  className="w-10 h-10 rounded-xl border border-slate-200 dark:border-white/12 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
                >
                  <CloseIcon className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 flex flex-col items-center gap-4 text-center">
                <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-md">
                  <QRCodeSVG
                    value={buildTableLinkUrl(origin, qrMesa)}
                    size={200}
                    level="M"
                    bgColor="#FFFFFF"
                    fgColor="#090E1A"
                  />
                </div>

                <div className="w-full rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#090E1A] px-3.5 py-2.5 text-xs font-mono text-slate-700 dark:text-slate-300 break-all select-all">
                  {buildTableLinkUrl(origin, qrMesa)}
                </div>

                <div className="w-full flex flex-col sm:flex-row items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handleCopyTableLink(qrMesa)}
                    className="w-full sm:flex-1 min-h-[46px] px-4 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] hover:border-[#38BDF8] text-sm font-bold text-slate-800 dark:text-white inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    {copiedLink ? (
                      <>
                        <CheckIcon className="w-4 h-4 text-emerald-500" />
                        <span>Link Copiado!</span>
                      </>
                    ) : (
                      <>
                        <CopyIcon className="w-4 h-4" />
                        <span>Copiar Link</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onPrintJob({
                        kind: 'mesa-qr',
                        mesa: qrMesa,
                        tableUrl: buildTableLinkUrl(origin, qrMesa),
                      })
                    }
                    className="w-full sm:flex-1 min-h-[46px] px-4 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-md shadow-[#FF5A00]/25 transition-colors cursor-pointer"
                  >
                    <PrinterIcon className="w-4 h-4" />
                    <span>Imprimir QR Code</span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Modal: Edit Order (for 5-min modification requests or manual adjustment) */}
      {editingOrder &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Editar pedido ${editingOrder.codigo}`}
            className="fixed inset-0 z-[76] flex items-center justify-center p-4"
          >
            <div
              onClick={() => !savingOrderEdit && setEditingOrder(null)}
              aria-hidden="true"
              className="fixed inset-0 bg-slate-950/75"
            />
            <div className="sheet-panel-enter relative z-10 w-full max-w-lg max-h-[90dvh] rounded-2xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#111827] shadow-2xl flex flex-col overflow-hidden">
              <div className="shrink-0 px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-display text-2xl font-extrabold uppercase text-slate-900 dark:text-white truncate">
                    Editar Pedido {editingOrder.codigo}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {getOriginLabel(editingOrder)}
                    {editingOrder.solicitacaoAlteracao
                      ? ' • Alteração solicitada pelo cliente'
                      : ''}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingOrderEdit}
                  onClick={() => setEditingOrder(null)}
                  aria-label="Fechar"
                  className="w-10 h-10 rounded-xl border border-slate-200 dark:border-white/12 inline-flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <CloseIcon className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 flex flex-col gap-4">
                {editItems.length === 0 ? (
                  <p className="text-sm text-rose-600 dark:text-rose-400 font-medium">
                    Adicione ao menos 1 item para salvar ou cancele o pedido.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    {editItems.map((item, idx) => (
                      <div
                        key={`${item.itemId}-${idx}`}
                        className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2436]/60 p-3 flex flex-col gap-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {item.name}
                              {item.variantLabel ? ` (${item.variantLabel})` : ''}
                            </p>
                            <p className="text-xs text-[#EA580C] dark:text-[#FF5A00] font-semibold tabular-nums">
                              {formatBRL(item.lineTotal)}
                            </p>
                          </div>

                          <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#090E1A] shrink-0">
                            <button
                              type="button"
                              onClick={() => handleEditItemQty(idx, -1)}
                              aria-label="Diminuir quantidade"
                              className="min-h-[36px] min-w-[36px] font-bold text-slate-700 dark:text-slate-200 hover:text-rose-500 cursor-pointer"
                            >
                              −
                            </button>
                            <span className="min-w-[24px] text-center text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleEditItemQty(idx, 1)}
                              aria-label="Aumentar quantidade"
                              className="min-h-[36px] min-w-[36px] font-bold text-slate-700 dark:text-slate-200 hover:text-[#FF5A00] cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        </div>

                        <input
                          type="text"
                          value={item.notes ?? ''}
                          onChange={(e) => handleEditItemNotes(idx, e.target.value)}
                          placeholder="Observação do item (ex.: sem cebola)"
                          className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-[#090E1A] text-base sm:text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {menuSelectOptions.length > 0 && (
                  <div className="rounded-xl border border-slate-200 dark:border-white/10 p-3.5 flex flex-col gap-2.5">
                    <CustomSelect
                      id="order-editor-add-item"
                      label="Adicionar item do cardápio"
                      value={addItemSelectId}
                      options={menuSelectOptions}
                      onChange={setAddItemSelectId}
                    />
                    <button
                      type="button"
                      onClick={handleAddItemToOrderEditor}
                      className="min-h-[40px] px-3.5 rounded-xl border border-[#38BDF8]/45 bg-[#38BDF8]/12 hover:bg-[#38BDF8]/20 text-xs font-bold text-[#0284C7] dark:text-[#38BDF8] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <PlusIcon className="w-4 h-4" />
                      <span>Adicionar ao Pedido</span>
                    </button>
                  </div>
                )}

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="order-editor-notes"
                    className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                  >
                    Observações Gerais
                  </label>
                  <textarea
                    id="order-editor-notes"
                    rows={2}
                    value={editObservacoes}
                    onChange={(e) => setEditObservacoes(e.target.value)}
                    placeholder="Observações extras para a cozinha..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2436] text-base sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF5A00]"
                  />
                </div>
              </div>

              <div className="shrink-0 px-5 py-4 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block">
                    Novo total
                  </span>
                  <span className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">
                    {formatBRL(editPreviewTotal)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={savingOrderEdit}
                    onClick={() => setEditingOrder(null)}
                    className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-white/15 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={savingOrderEdit || editItems.length === 0}
                    onClick={() => void handleSaveOrderEdit()}
                    className="min-h-[44px] px-5 rounded-xl bg-[#FF5A00] hover:bg-[#EA580C] disabled:opacity-50 text-white text-sm font-bold cursor-pointer"
                  >
                    {savingOrderEdit ? 'Salvando...' : 'Salvar Alterações'}
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Modal: Delete Mesa Confirmation */}
      {deleteMesaTarget &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirmar exclusão da mesa"
            className="fixed inset-0 z-[76] flex items-center justify-center p-4"
          >
            <div
              onClick={() => !deletingMesa && setDeleteMesaTarget(null)}
              aria-hidden="true"
              className="fixed inset-0 bg-slate-950/75"
            />
            <div className="sheet-panel-enter relative z-10 w-full max-w-sm rounded-2xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#111827] p-5 shadow-2xl">
              <h3 className="font-display text-xl font-extrabold uppercase text-slate-900 dark:text-white">
                Excluir {deleteMesaTarget.nome}?
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                O link e o QR Code desta mesa deixarão de funcionar imediatamente.
              </p>
              <div className="mt-5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={deletingMesa}
                  onClick={() => setDeleteMesaTarget(null)}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-white/15 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Voltar
                </button>
                <button
                  type="button"
                  disabled={deletingMesa}
                  onClick={() => void handleConfirmDeleteMesa()}
                  className="min-h-[44px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-bold cursor-pointer disabled:opacity-60"
                >
                  {deletingMesa ? 'Excluindo...' : 'Excluir Mesa'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Modal: Cancel Order Confirmation */}
      {cancelOrderTarget &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirmar cancelamento do pedido"
            className="fixed inset-0 z-[76] flex items-center justify-center p-4"
          >
            <div
              onClick={() => !cancelingOrder && setCancelOrderTarget(null)}
              aria-hidden="true"
              className="fixed inset-0 bg-slate-950/75"
            />
            <div className="sheet-panel-enter relative z-10 w-full max-w-sm rounded-2xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#111827] p-5 shadow-2xl">
              <h3 className="font-display text-xl font-extrabold uppercase text-slate-900 dark:text-white">
                Cancelar pedido {cancelOrderTarget.codigo}?
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                O pedido de{' '}
                <strong>
                  {cancelOrderTarget.clienteNome || getOriginLabel(cancelOrderTarget)}
                </strong>{' '}
                {cancelOrderTarget.tipo === 'delivery' &&
                cancelOrderTarget.statusConfirmacao === 'confirmado'
                  ? 'será cancelado e removido imediatamente do Delivery e da fila da Cozinha.'
                  : 'será removido imediatamente da fila.'}
              </p>
              <div className="mt-5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={cancelingOrder}
                  onClick={() => setCancelOrderTarget(null)}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-white/15 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Manter
                </button>
                <button
                  type="button"
                  disabled={cancelingOrder}
                  onClick={() => void handleConfirmCancelOrder()}
                  className="min-h-[44px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-bold cursor-pointer disabled:opacity-60"
                >
                  {cancelingOrder ? 'Cancelando...' : 'Sim, cancelar'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
});
