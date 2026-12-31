import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  DEFAULT_PROMOTIONS,
  getVisiblePromotions,
  Promotion,
  ValidatedPromotionPayload,
} from '../utils/promotionsLogic';

const COLLECTION_PATH = 'promocoes';

function mapDocToPromotion(id: string, data: Record<string, unknown>): Promotion {
  const criadoEmRaw = data.criadoEm;
  const criadoEm =
    criadoEmRaw instanceof Timestamp
      ? criadoEmRaw.toMillis()
      : typeof criadoEmRaw === 'number'
      ? criadoEmRaw
      : 0;

  return {
    id,
    titulo: typeof data.titulo === 'string' ? data.titulo : '',
    descricao: typeof data.descricao === 'string' ? data.descricao : '',
    precoOriginal:
      typeof data.precoOriginal === 'number' && Number.isFinite(data.precoOriginal)
        ? data.precoOriginal
        : null,
    precoPromocional:
      typeof data.precoPromocional === 'number' && Number.isFinite(data.precoPromocional)
        ? data.precoPromocional
        : 0,
    imagemUrl: typeof data.imagemUrl === 'string' ? data.imagemUrl : '',
    ativa: Boolean(data.ativa),
    agendada: Boolean(data.agendada),
    dataInicio: typeof data.dataInicio === 'string' ? data.dataInicio : null,
    dataFim: typeof data.dataFim === 'string' ? data.dataFim : null,
    ordem: typeof data.ordem === 'number' && Number.isFinite(data.ordem) ? data.ordem : 1,
    criadoEm,
    isFallback: false,
  };
}

export function usePromotions() {
  const [firestorePromotions, setFirestorePromotions] = useState<Promotion[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoadedFromCloud, setHasLoadedFromCloud] = useState(false);
  const [nowTick, setNowTick] = useState<Date>(() => new Date());

  // Re-evaluate Brasilia scheduled promotion windows every 30s
  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowTick(new Date());
    }, 30_000);
    return () => window.clearInterval(interval);
  }, []);

  // Real-time Firestore listener bounded by limit(50)
  useEffect(() => {
    const q = query(
      collection(db, COLLECTION_PATH),
      orderBy('ordem', 'asc'),
      limit(50)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const mapped = snapshot.docs.map((docSnap) =>
          mapDocToPromotion(docSnap.id, docSnap.data() as Record<string, unknown>)
        );
        setFirestorePromotions(mapped);
        setHasLoadedFromCloud(true);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        try {
          handleFirestoreError(error, OperationType.LIST, COLLECTION_PATH);
        } catch {
          // Keep storefront functional with initial default promotions if offline/denied
        }
      }
    );

    return unsubscribe;
  }, []);

  // Public storefront uses live Firestore promotions once any exist; falls back to the 2 initial examples while empty
  const effectivePromotions = useMemo(() => {
    if (firestorePromotions.length > 0) return firestorePromotions;
    return DEFAULT_PROMOTIONS;
  }, [firestorePromotions]);

  const activePromotions = useMemo(
    () => getVisiblePromotions(effectivePromotions, nowTick),
    [effectivePromotions, nowTick]
  );

  const createPromocao = useCallback(async (payload: ValidatedPromotionPayload) => {
    try {
      await addDoc(collection(db, COLLECTION_PATH), {
        titulo: payload.titulo,
        descricao: payload.descricao,
        precoOriginal: payload.precoOriginal,
        precoPromocional: payload.precoPromocional,
        imagemUrl: payload.imagemUrl,
        ativa: payload.ativa,
        agendada: payload.agendada,
        dataInicio: payload.dataInicio,
        dataFim: payload.dataFim,
        ordem: payload.ordem,
        criadoEm: serverTimestamp(),
        atualizadoEm: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, COLLECTION_PATH);
    }
  }, []);

  const updatePromocao = useCallback(
    async (id: string, payload: ValidatedPromotionPayload) => {
      const path = `${COLLECTION_PATH}/${id}`;
      try {
        await updateDoc(doc(db, COLLECTION_PATH, id), {
          titulo: payload.titulo,
          descricao: payload.descricao,
          precoOriginal: payload.precoOriginal,
          precoPromocional: payload.precoPromocional,
          imagemUrl: payload.imagemUrl,
          ativa: payload.ativa,
          agendada: payload.agendada,
          dataInicio: payload.dataInicio,
          dataFim: payload.dataFim,
          ordem: payload.ordem,
          atualizadoEm: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    []
  );

  const togglePromocaoAtiva = useCallback(async (id: string, nextAtiva: boolean) => {
    const path = `${COLLECTION_PATH}/${id}`;
    try {
      await updateDoc(doc(db, COLLECTION_PATH, id), {
        ativa: nextAtiva,
        atualizadoEm: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }, []);

  const deletePromocao = useCallback(async (id: string) => {
    const path = `${COLLECTION_PATH}/${id}`;
    try {
      await deleteDoc(doc(db, COLLECTION_PATH, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }, []);

  const seedDefaultPromotions = useCallback(async () => {
    for (const item of DEFAULT_PROMOTIONS) {
      await createPromocao({
        titulo: item.titulo,
        descricao: item.descricao,
        precoOriginal: item.precoOriginal,
        precoPromocional: item.precoPromocional,
        imagemUrl: item.imagemUrl,
        ativa: item.ativa,
        agendada: item.agendada,
        dataInicio: item.dataInicio,
        dataFim: item.dataFim,
        ordem: item.ordem,
      });
    }
  }, [createPromocao]);

  return {
    firestorePromotions,
    activePromotions,
    loading,
    hasLoadedFromCloud,
    nowTick,
    createPromocao,
    updatePromocao,
    togglePromocaoAtiva,
    deletePromocao,
    seedDefaultPromotions,
  };
}
