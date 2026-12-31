import { useCallback, useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { CartItem, CheckoutFormData } from '../utils/catalogLogic';
import {
  buildCombinedTableName,
  cartItemsToPedidoItems,
  computePedidoTotal,
  findPendingDeliveryDuplicate,
  formatBrazilWhatsAppMask,
  generateShortOrderCode,
  getNextTableNumber,
  MesaDoc,
  MesaTipo,
  normalizeBrazilWhatsApp,
  PedidoConfirmacaoStatus,
  PedidoCozinhaStatus,
  PedidoDoc,
  PedidoExtraItem,
  PedidoItem,
  PedidoTipo,
} from '../utils/comandasLogic';

const MESAS_COLLECTION = 'mesas';
const PEDIDOS_COLLECTION = 'pedidos';
const DELIVERY_PENDENTES_COLLECTION = 'delivery_pendentes';

function timestampToMs(val: unknown, fallback: number = Date.now()): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (
    val &&
    typeof val === 'object' &&
    'toMillis' in val &&
    typeof (val as { toMillis: unknown }).toMillis === 'function'
  ) {
    try {
      return (val as { toMillis: () => number }).toMillis();
    } catch {
      return fallback;
    }
  }
  return fallback;
}

function mapDocToMesa(id: string, data: Record<string, unknown>): MesaDoc {
  const tipo: MesaTipo = data.tipo === 'conjunta' ? 'conjunta' : 'individual';
  const numero =
    typeof data.numero === 'number' && Number.isFinite(data.numero)
      ? data.numero
      : null;
  const mesasOriginaisIds = Array.isArray(data.mesasOriginaisIds)
    ? data.mesasOriginaisIds.filter((v): v is string => typeof v === 'string')
    : [];
  const mesasOriginaisNomes = Array.isArray(data.mesasOriginaisNomes)
    ? data.mesasOriginaisNomes.filter((v): v is string => typeof v === 'string')
    : [];

  return {
    id,
    nome:
      typeof data.nome === 'string' && data.nome.trim()
        ? data.nome.trim()
        : numero !== null
        ? `Mesa ${numero}`
        : 'Mesa',
    numero,
    tipo,
    mesasOriginaisIds,
    mesasOriginaisNomes,
    ativa: data.ativa !== false,
    createdAtMs: timestampToMs(data.createdAt, 0),
  };
}

function mapRawPedidoItem(raw: unknown): PedidoItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const name = typeof obj.name === 'string' ? obj.name.trim() : '';
  if (!name) return null;
  const quantity =
    typeof obj.quantity === 'number' && obj.quantity > 0
      ? Math.round(obj.quantity)
      : 1;
  const unitBasePrice =
    typeof obj.unitBasePrice === 'number' && Number.isFinite(obj.unitBasePrice)
      ? obj.unitBasePrice
      : 0;
  const extras: PedidoExtraItem[] = Array.isArray(obj.extras)
    ? obj.extras
        .map((e) => {
          if (!e || typeof e !== 'object') return null;
          const eo = e as Record<string, unknown>;
          if (typeof eo.name !== 'string') return null;
          return {
            id: typeof eo.id === 'string' ? eo.id : eo.name,
            name: eo.name,
            price: typeof eo.price === 'number' && Number.isFinite(eo.price) ? eo.price : 0,
          };
        })
        .filter((v): v is PedidoExtraItem => v !== null)
    : [];

  const lineTotal =
    typeof obj.lineTotal === 'number' && Number.isFinite(obj.lineTotal)
      ? obj.lineTotal
      : Math.round(
          (unitBasePrice + extras.reduce((s, e) => s + e.price, 0)) * quantity * 100
        ) / 100;

  const mapped: PedidoItem = {
    itemId: typeof obj.itemId === 'string' ? obj.itemId : name,
    name,
    quantity,
    unitBasePrice,
    extras,
    lineTotal,
  };
  if (typeof obj.variantLabel === 'string' && obj.variantLabel.trim()) {
    mapped.variantLabel = obj.variantLabel.trim();
  }
  if (typeof obj.includedSauce === 'string' && obj.includedSauce.trim()) {
    mapped.includedSauce = obj.includedSauce.trim();
  }
  if (typeof obj.notes === 'string' && obj.notes.trim()) {
    mapped.notes = obj.notes.trim();
  }
  return mapped;
}

function mapDocToPedido(id: string, data: Record<string, unknown>): PedidoDoc {
  const tipo: PedidoTipo = data.tipo === 'local' ? 'local' : 'delivery';
  const rawConf = data.statusConfirmacao;
  const statusConfirmacao: PedidoConfirmacaoStatus =
    rawConf === 'confirmado' || rawConf === 'cancelado'
      ? rawConf
      : 'aguardando_confirmacao';

  const rawCoz = data.statusCozinha;
  const statusCozinha: PedidoCozinhaStatus =
    rawCoz === 'na_fila' ||
    rawCoz === 'preparando' ||
    rawCoz === 'pronto' ||
    rawCoz === 'entregue'
      ? rawCoz
      : 'aguardando';

  const itens = Array.isArray(data.itens)
    ? data.itens
        .map(mapRawPedidoItem)
        .filter((v): v is PedidoItem => v !== null)
    : [];

  const total =
    typeof data.total === 'number' && Number.isFinite(data.total)
      ? data.total
      : computePedidoTotal(itens);

  const mesaTipo: MesaTipo | null =
    data.mesaTipo === 'conjunta'
      ? 'conjunta'
      : data.mesaTipo === 'individual'
      ? 'individual'
      : null;

  const modalidadeDelivery =
    data.modalidadeDelivery === 'retirada'
      ? 'retirada'
      : data.modalidadeDelivery === 'delivery'
      ? 'delivery'
      : null;

  return {
    id,
    codigo:
      typeof data.codigo === 'string' && data.codigo.trim()
        ? data.codigo.trim()
        : `#${id.slice(0, 4).toUpperCase()}`,
    tipo,
    mesaId: typeof data.mesaId === 'string' ? data.mesaId : null,
    mesaNome: typeof data.mesaNome === 'string' ? data.mesaNome : null,
    mesaTipo,
    clienteNome: typeof data.clienteNome === 'string' ? data.clienteNome : '',
    whatsappCliente:
      typeof data.whatsappCliente === 'string' ? data.whatsappCliente : '',
    whatsappNormalizado:
      typeof data.whatsappNormalizado === 'string'
        ? data.whatsappNormalizado
        : '',
    modalidadeDelivery,
    endereco: typeof data.endereco === 'string' ? data.endereco : '',
    formaPagamento:
      typeof data.formaPagamento === 'string' ? data.formaPagamento : '',
    trocoPara: typeof data.trocoPara === 'string' ? data.trocoPara : '',
    itens,
    total,
    observacoesGerais:
      typeof data.observacoesGerais === 'string' ? data.observacoesGerais : '',
    statusConfirmacao,
    statusCozinha,
    solicitacaoAlteracao: data.solicitacaoAlteracao === true,
    solicitacaoAlteracaoEmMs: data.solicitacaoAlteracaoEm
      ? timestampToMs(data.solicitacaoAlteracaoEm, 0)
      : null,
    createdAtMs: timestampToMs(data.createdAt, Date.now()),
    finalizadoAtMs: data.finalizadoAt
      ? timestampToMs(data.finalizadoAt, 0)
      : null,
  };
}

export interface SubmitTableOrderResult {
  pedidoId: string;
  codigo: string;
  createdAtMs: number;
  mesaId: string;
  mesaNome: string;
  total: number;
}

export interface SubmitDeliveryOrderResult {
  pedidoId: string;
  codigo: string;
  updatedExisting: boolean;
}

export function useComandas(options: { listenOrders: boolean }) {
  const { listenOrders } = options;
  const [mesas, setMesas] = useState<MesaDoc[]>([]);
  const [loadingMesas, setLoadingMesas] = useState(true);
  const [pedidos, setPedidos] = useState<PedidoDoc[]>([]);
  const [loadingPedidos, setLoadingPedidos] = useState(listenOrders);

  // Real-time listener for `mesas` (publicly readable so table QR links work instantly)
  useEffect(() => {
    const q = query(
      collection(db, MESAS_COLLECTION),
      orderBy('createdAt', 'asc'),
      limit(120)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) =>
          mapDocToMesa(d.id, d.data() as Record<string, unknown>)
        );
        list.sort((a, b) => {
          if (a.tipo !== b.tipo) return a.tipo === 'conjunta' ? -1 : 1;
          const na = a.numero ?? Number.MAX_SAFE_INTEGER;
          const nb = b.numero ?? Number.MAX_SAFE_INTEGER;
          if (na !== nb) return na - nb;
          return a.createdAtMs - b.createdAtMs;
        });
        setMesas(list);
        setLoadingMesas(false);
      },
      () => {
        // Silently degrade if rules aren't deployed yet on external Firebase project
        setLoadingMesas(false);
      }
    );

    return unsubscribe;
  }, []);

  // Real-time listener for `pedidos` (enabled for Admin view)
  useEffect(() => {
    if (!listenOrders) {
      setLoadingPedidos(false);
      return;
    }

    setLoadingPedidos(true);
    const q = query(
      collection(db, PEDIDOS_COLLECTION),
      orderBy('createdAt', 'desc'),
      limit(500)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) =>
          mapDocToPedido(d.id, d.data() as Record<string, unknown>)
        );
        setPedidos(list);
        setLoadingPedidos(false);
      },
      () => {
        setLoadingPedidos(false);
      }
    );

    return unsubscribe;
  }, [listenOrders]);

  const fetchMesaById = useCallback(async (mesaId: string): Promise<MesaDoc | null> => {
    try {
      const snap = await getDoc(doc(db, MESAS_COLLECTION, mesaId));
      if (!snap.exists()) return null;
      return mapDocToMesa(snap.id, snap.data() as Record<string, unknown>);
    } catch {
      return null;
    }
  }, []);

  // --- ADMIN: MESAS CRUD & PLUG-IN JOIN ---
  const createMesa = useCallback(
    async (customName?: string): Promise<MesaDoc> => {
      const nextNum = getNextTableNumber(mesas);
      const trimmed = customName?.trim() || '';
      const nome = trimmed || `Mesa ${nextNum}`;
      const nowMs = Date.now();
      const docRef = await addDoc(collection(db, MESAS_COLLECTION), {
        nome,
        numero: trimmed ? null : nextNum,
        tipo: 'individual',
        mesasOriginaisIds: [],
        mesasOriginaisNomes: [],
        ativa: true,
        createdAt: serverTimestamp(),
      });
      return {
        id: docRef.id,
        nome,
        numero: trimmed ? null : nextNum,
        tipo: 'individual',
        mesasOriginaisIds: [],
        mesasOriginaisNomes: [],
        ativa: true,
        createdAtMs: nowMs,
      };
    },
    [mesas]
  );

  const deleteMesa = useCallback(async (mesaId: string): Promise<void> => {
    await deleteDoc(doc(db, MESAS_COLLECTION, mesaId));
  }, []);

  const joinMesas = useCallback(
    async (selectedMesas: MesaDoc[]): Promise<MesaDoc> => {
      if (selectedMesas.length < 2) {
        throw new Error('Selecione pelo menos 2 mesas para juntar.');
      }
      const nome = buildCombinedTableName(selectedMesas);
      const origIds = selectedMesas.map((m) => m.id);
      const origNomes = selectedMesas.map((m) => m.nome);
      const nowMs = Date.now();

      const docRef = await addDoc(collection(db, MESAS_COLLECTION), {
        nome,
        numero: null,
        tipo: 'conjunta',
        mesasOriginaisIds: origIds,
        mesasOriginaisNomes: origNomes,
        ativa: true,
        createdAt: serverTimestamp(),
      });

      return {
        id: docRef.id,
        nome,
        numero: null,
        tipo: 'conjunta',
        mesasOriginaisIds: origIds,
        mesasOriginaisNomes: origNomes,
        ativa: true,
        createdAtMs: nowMs,
      };
    },
    []
  );

  const separateCombinedMesa = useCallback(async (combinedMesaId: string): Promise<void> => {
    await deleteDoc(doc(db, MESAS_COLLECTION, combinedMesaId));
  }, []);

  // --- CUSTOMER: LOCAL TABLE ORDER + 5-MIN EDIT REQUEST ---
  const submitTableOrder = useCallback(
    async (params: {
      mesa: MesaDoc;
      clienteNome: string;
      cartItems: CartItem[];
      observacoesGerais: string;
    }): Promise<SubmitTableOrderResult> => {
      const itens = cartItemsToPedidoItems(params.cartItems);
      const total = computePedidoTotal(itens);
      const nowMs = Date.now();
      const codigo = generateShortOrderCode(nowMs);

      const docRef = await addDoc(collection(db, PEDIDOS_COLLECTION), {
        codigo,
        tipo: 'local',
        mesaId: params.mesa.id,
        mesaNome: params.mesa.nome,
        mesaTipo: params.mesa.tipo,
        clienteNome: params.clienteNome.trim() || params.mesa.nome,
        whatsappCliente: '',
        whatsappNormalizado: '',
        modalidadeDelivery: null,
        endereco: '',
        formaPagamento: 'Na mesa',
        trocoPara: '',
        itens,
        total,
        observacoesGerais: params.observacoesGerais.trim(),
        statusConfirmacao: 'confirmado',
        statusCozinha: 'na_fila',
        solicitacaoAlteracao: false,
        solicitacaoAlteracaoEm: null,
        createdAt: serverTimestamp(),
        atualizadoEm: serverTimestamp(),
      });

      return {
        pedidoId: docRef.id,
        codigo,
        createdAtMs: nowMs,
        mesaId: params.mesa.id,
        mesaNome: params.mesa.nome,
        total,
      };
    },
    []
  );

  const requestTableOrderEdit = useCallback(async (pedidoId: string): Promise<void> => {
    await updateDoc(doc(db, PEDIDOS_COLLECTION, pedidoId), {
      solicitacaoAlteracao: true,
      solicitacaoAlteracaoEm: serverTimestamp(),
      atualizadoEm: serverTimestamp(),
    });
  }, []);

  // --- CUSTOMER: DELIVERY ORDER WITH ANTI-DUPLICATION ---
  const submitDeliveryOrder = useCallback(
    async (params: {
      form: CheckoutFormData;
      cartItems: CartItem[];
    }): Promise<SubmitDeliveryOrderResult> => {
      const itens = cartItemsToPedidoItems(params.cartItems);
      const total = computePedidoTotal(itens);
      const rawPhone = params.form.customerWhatsapp ?? '';
      const whatsappNormalizado = normalizeBrazilWhatsApp(rawPhone);
      const whatsappCliente = formatBrazilWhatsAppMask(rawPhone);
      const trocoPara =
        params.form.paymentMethod === 'Dinheiro' && params.form.needsChange
          ? params.form.changeFor.trim()
          : '';

      // Privacy-safe, zero-index anti-duplication check via delivery_pendentes/{whatsappNormalizado}
      let existingPending: PedidoDoc | null = null;
      if (whatsappNormalizado) {
        try {
          const lockSnap = await getDoc(
            doc(db, DELIVERY_PENDENTES_COLLECTION, whatsappNormalizado)
          );
          const linkedPedidoId =
            lockSnap.exists() && typeof lockSnap.data()?.pedidoId === 'string'
              ? (lockSnap.data().pedidoId as string)
              : null;

          if (linkedPedidoId) {
            const pedidoSnap = await getDoc(
              doc(db, PEDIDOS_COLLECTION, linkedPedidoId)
            );
            if (pedidoSnap.exists()) {
              const candidate = mapDocToPedido(
                pedidoSnap.id,
                pedidoSnap.data() as Record<string, unknown>
              );
              existingPending = findPendingDeliveryDuplicate(
                [candidate],
                whatsappNormalizado
              );
            }
          }
        } catch {
          // If lookup fails due to offline/rules, proceed to create
          existingPending = null;
        }
      }

      if (existingPending) {
        await updateDoc(doc(db, PEDIDOS_COLLECTION, existingPending.id), {
          clienteNome: params.form.customerName.trim(),
          whatsappCliente,
          modalidadeDelivery: params.form.fulfillment,
          endereco:
            params.form.fulfillment === 'delivery' ? params.form.address.trim() : '',
          formaPagamento: params.form.paymentMethod,
          trocoPara,
          itens,
          total,
          atualizadoEm: serverTimestamp(),
        });

        return {
          pedidoId: existingPending.id,
          codigo: existingPending.codigo,
          updatedExisting: true,
        };
      }

      const codigo = generateShortOrderCode(Date.now());
      const docRef = await addDoc(collection(db, PEDIDOS_COLLECTION), {
        codigo,
        tipo: 'delivery',
        mesaId: null,
        mesaNome: null,
        mesaTipo: null,
        clienteNome: params.form.customerName.trim(),
        whatsappCliente,
        whatsappNormalizado,
        modalidadeDelivery: params.form.fulfillment,
        endereco:
          params.form.fulfillment === 'delivery' ? params.form.address.trim() : '',
        formaPagamento: params.form.paymentMethod,
        trocoPara,
        itens,
        total,
        observacoesGerais: '',
        statusConfirmacao: 'aguardando_confirmacao',
        statusCozinha: 'aguardando',
        solicitacaoAlteracao: false,
        solicitacaoAlteracaoEm: null,
        createdAt: serverTimestamp(),
        atualizadoEm: serverTimestamp(),
      });

      if (whatsappNormalizado) {
        try {
          await setDoc(doc(db, DELIVERY_PENDENTES_COLLECTION, whatsappNormalizado), {
            pedidoId: docRef.id,
            atualizadoEm: serverTimestamp(),
          });
        } catch {
          // Non-fatal if lock write fails
        }
      }

      return {
        pedidoId: docRef.id,
        codigo,
        updatedExisting: false,
      };
    },
    []
  );

  // --- ADMIN: ORDER WORKFLOW ACTIONS ---
  const confirmDeliveryOrder = useCallback(async (pedidoId: string): Promise<void> => {
    await updateDoc(doc(db, PEDIDOS_COLLECTION, pedidoId), {
      statusConfirmacao: 'confirmado',
      statusCozinha: 'na_fila',
      atualizadoEm: serverTimestamp(),
    });
  }, []);

  const cancelOrder = useCallback(async (pedidoId: string): Promise<void> => {
    await deleteDoc(doc(db, PEDIDOS_COLLECTION, pedidoId));
  }, []);

  const advanceKitchenStatus = useCallback(
    async (pedidoId: string, nextStatus: PedidoCozinhaStatus): Promise<void> => {
      const payload: Record<string, unknown> = {
        statusCozinha: nextStatus,
        atualizadoEm: serverTimestamp(),
      };
      if (nextStatus === 'pronto' || nextStatus === 'entregue') {
        payload.finalizadoAt = serverTimestamp();
      }
      await updateDoc(doc(db, PEDIDOS_COLLECTION, pedidoId), payload);
    },
    []
  );

  const updateOrderItemsAndResolveEdit = useCallback(
    async (
      pedidoId: string,
      nextItems: PedidoItem[],
      nextObservacoes: string
    ): Promise<void> => {
      const cleanTotal = computePedidoTotal(nextItems);
      await updateDoc(doc(db, PEDIDOS_COLLECTION, pedidoId), {
        itens: nextItems,
        total: cleanTotal,
        observacoesGerais: nextObservacoes.trim(),
        solicitacaoAlteracao: false,
        atualizadoEm: serverTimestamp(),
      });
    },
    []
  );

  const dismissEditAlert = useCallback(async (pedidoId: string): Promise<void> => {
    await updateDoc(doc(db, PEDIDOS_COLLECTION, pedidoId), {
      solicitacaoAlteracao: false,
      atualizadoEm: serverTimestamp(),
    });
  }, []);

  return {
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
  };
}
