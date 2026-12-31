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
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  buildDefaultCatalogSeed,
  CategoryAccentColor,
  MenuCategoryDoc,
  MenuCategoryDraft,
  MenuItemDoc,
  MenuItemDraft,
  MenuItemVariant,
  slugifyCategory,
  validateCategoryDraft,
  validateMenuItemDraft,
} from '../utils/menuAdminLogic';

const CATEGORIES_COLLECTION = 'categorias';
const MENU_ITEMS_COLLECTION = 'cardapio';

function parseAccentColor(raw: unknown): CategoryAccentColor {
  if (raw === 'blue' || raw === 'slate') return raw;
  return 'orange';
}

function parseVariants(raw: unknown): MenuItemVariant[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const result: MenuItemVariant[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const label = typeof obj.label === 'string' ? obj.label.trim() : '';
    const price = typeof obj.price === 'number' && Number.isFinite(obj.price) ? obj.price : NaN;
    if (label && price > 0) {
      result.push({ label, price });
    }
  }
  return result.length > 0 ? result : null;
}

function mapDocToCategory(id: string, data: Record<string, unknown>): MenuCategoryDoc {
  const nome = typeof data.nome === 'string' && data.nome.trim() ? data.nome.trim() : id;
  const slug =
    typeof data.slug === 'string' && data.slug.trim()
      ? data.slug.trim()
      : slugifyCategory(nome);
  const ordem =
    typeof data.ordem === 'number' && Number.isFinite(data.ordem) ? data.ordem : 0;

  return {
    id,
    nome,
    slug,
    cor: parseAccentColor(data.cor),
    ordem,
    criadoEm: data.criadoEm instanceof Timestamp ? data.criadoEm.toMillis() : data.criadoEm,
  };
}

function mapDocToMenuItem(id: string, data: Record<string, unknown>): MenuItemDoc {
  const nome = typeof data.nome === 'string' ? data.nome.trim() : '';
  const descricao = typeof data.descricao === 'string' ? data.descricao.trim() : '';
  const preco =
    typeof data.preco === 'number' && Number.isFinite(data.preco) ? data.preco : 0;
  const categoriaId =
    typeof data.categoriaId === 'string' && data.categoriaId.trim()
      ? data.categoriaId.trim()
      : 'hamburgueres';
  const categoriaNome =
    typeof data.categoriaNome === 'string' ? data.categoriaNome.trim() : '';
  const imagemUrl = typeof data.imagemUrl === 'string' ? data.imagemUrl : '';
  const ativo = data.ativo !== false;
  const ordem =
    typeof data.ordem === 'number' && Number.isFinite(data.ordem) ? data.ordem : 0;

  const subgrupo = typeof data.subgrupo === 'string' ? data.subgrupo : null;
  const pressao =
    typeof data.pressao === 'number' && Number.isFinite(data.pressao)
      ? data.pressao
      : null;
  const sauceMode =
    data.sauceMode === 'choice' || data.sauceMode === 'cheddar' || data.sauceMode === 'none'
      ? data.sauceMode
      : null;
  const sauceHighlight =
    typeof data.sauceHighlight === 'string' ? data.sauceHighlight : null;
  const nameStyle =
    data.nameStyle === 'r-gas' || data.nameStyle === 'psi' || data.nameStyle === 'gradient'
      ? data.nameStyle
      : null;
  const featuredFullWidth = Boolean(data.featuredFullWidth);
  const variantes = parseVariants(data.variantes);

  return {
    id,
    nome,
    descricao,
    preco,
    categoriaId,
    categoriaNome,
    imagemUrl,
    ativo,
    ordem,
    subgrupo,
    pressao,
    sauceMode,
    sauceHighlight,
    nameStyle,
    featuredFullWidth,
    variantes,
    criadoEm: data.criadoEm instanceof Timestamp ? data.criadoEm.toMillis() : data.criadoEm,
  };
}

export function useMenuCatalog() {
  const [firestoreCategories, setFirestoreCategories] = useState<MenuCategoryDoc[]>([]);
  const [firestoreItems, setFirestoreItems] = useState<MenuItemDoc[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [loadingItems, setLoadingItems] = useState(true);

  const defaultSeed = useMemo(() => buildDefaultCatalogSeed(), []);

  // Real-time Firestore listener for `categorias`
  useEffect(() => {
    const q = query(
      collection(db, CATEGORIES_COLLECTION),
      orderBy('ordem', 'asc'),
      limit(50)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const mapped = snapshot.docs.map((docSnap) =>
          mapDocToCategory(docSnap.id, docSnap.data() as Record<string, unknown>)
        );
        setFirestoreCategories(mapped);
        setLoadingCategories(false);
      },
      (error) => {
        setLoadingCategories(false);
        const code = (error as { code?: string })?.code;
        if (code !== 'permission-denied') {
          try {
            handleFirestoreError(error, OperationType.LIST, CATEGORIES_COLLECTION);
          } catch {
            // Keep storefront running with default static menu when offline
          }
        }
      }
    );

    return unsubscribe;
  }, []);

  // Real-time Firestore listener for `cardapio`
  useEffect(() => {
    const q = query(
      collection(db, MENU_ITEMS_COLLECTION),
      orderBy('ordem', 'asc'),
      limit(200)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const mapped = snapshot.docs.map((docSnap) =>
          mapDocToMenuItem(docSnap.id, docSnap.data() as Record<string, unknown>)
        );
        setFirestoreItems(mapped);
        setLoadingItems(false);
      },
      (error) => {
        setLoadingItems(false);
        const code = (error as { code?: string })?.code;
        if (code !== 'permission-denied') {
          try {
            handleFirestoreError(error, OperationType.LIST, MENU_ITEMS_COLLECTION);
          } catch {
            // Keep storefront running with default static menu when offline
          }
        }
      }
    );

    return unsubscribe;
  }, []);

  // Smart fallback: while Firestore `cardapio` is empty, storefront keeps showing default catalog
  const isUsingDefaultCatalog = firestoreItems.length === 0;

  const effectiveCategories = useMemo<MenuCategoryDoc[]>(() => {
    if (firestoreCategories.length > 0) {
      return [...firestoreCategories].sort((a, b) => a.ordem - b.ordem);
    }
    return defaultSeed.categories;
  }, [firestoreCategories, defaultSeed.categories]);

  const effectiveActiveItems = useMemo<MenuItemDoc[]>(() => {
    const source = isUsingDefaultCatalog ? defaultSeed.items : firestoreItems;
    return source
      .filter((item) => item.ativo)
      .sort((a, b) => a.ordem - b.ordem);
  }, [isUsingDefaultCatalog, defaultSeed.items, firestoreItems]);

  const loading = loadingCategories || loadingItems;

  /**
   * 1-click migration: writes the current static menu categories and items
   * into Firestore using deterministic IDs so it never creates duplicates.
   */
  const importCurrentMenuToFirestore = useCallback(async () => {
    try {
      const seed = buildDefaultCatalogSeed();
      const batch = writeBatch(db);

      for (const cat of seed.categories) {
        const catRef = doc(db, CATEGORIES_COLLECTION, cat.id);
        batch.set(catRef, {
          nome: cat.nome,
          slug: cat.slug,
          cor: cat.cor,
          ordem: cat.ordem,
          criadoEm: serverTimestamp(),
          atualizadoEm: serverTimestamp(),
        });
      }

      for (const item of seed.items) {
        const itemRef = doc(db, MENU_ITEMS_COLLECTION, item.id);
        batch.set(itemRef, {
          nome: item.nome,
          descricao: item.descricao,
          preco: item.preco,
          categoriaId: item.categoriaId,
          categoriaNome: item.categoriaNome,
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
          criadoEm: serverTimestamp(),
          atualizadoEm: serverTimestamp(),
        });
      }

      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, MENU_ITEMS_COLLECTION);
    }
  }, []);

  const createCategory = useCallback(
    async (draft: MenuCategoryDraft) => {
      const validation = validateCategoryDraft(draft);
      if (!validation.valid || !validation.nome || !validation.slug) {
        throw new Error(validation.error ?? 'Categoria inválida.');
      }

      try {
        const baseSlug = validation.slug;
        const existingIds = new Set(firestoreCategories.map((c) => c.id));
        const uniqueSlug = existingIds.has(baseSlug)
          ? `${baseSlug}-${Date.now().toString(36).slice(-4)}`
          : baseSlug;

        await addDoc(collection(db, CATEGORIES_COLLECTION), {
          nome: validation.nome,
          slug: uniqueSlug,
          cor: draft.cor,
          ordem: draft.ordem,
          criadoEm: serverTimestamp(),
          atualizadoEm: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, CATEGORIES_COLLECTION);
      }
    },
    [firestoreCategories]
  );

  const updateCategory = useCallback(
    async (id: string, draft: MenuCategoryDraft) => {
      const validation = validateCategoryDraft(draft);
      if (!validation.valid || !validation.nome || !validation.slug) {
        throw new Error(validation.error ?? 'Categoria inválida.');
      }

      const path = `${CATEGORIES_COLLECTION}/${id}`;
      try {
        await updateDoc(doc(db, CATEGORIES_COLLECTION, id), {
          nome: validation.nome,
          slug: validation.slug,
          cor: draft.cor,
          ordem: draft.ordem,
          atualizadoEm: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    []
  );

  const reorderCategories = useCallback(async (orderedCategories: MenuCategoryDoc[]) => {
    try {
      const batch = writeBatch(db);
      orderedCategories.forEach((cat, idx) => {
        batch.update(doc(db, CATEGORIES_COLLECTION, cat.id), {
          ordem: idx,
          atualizadoEm: serverTimestamp(),
        });
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, CATEGORIES_COLLECTION);
    }
  }, []);

  const deleteCategory = useCallback(async (id: string) => {
    const path = `${CATEGORIES_COLLECTION}/${id}`;
    try {
      await deleteDoc(doc(db, CATEGORIES_COLLECTION, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }, []);

  const createMenuItem = useCallback(
    async (draft: MenuItemDraft, categories: MenuCategoryDoc[]) => {
      const validation = validateMenuItemDraft(draft, categories);
      if (!validation.valid || validation.preco === undefined || !validation.categoriaNome) {
        throw new Error(validation.error ?? 'Dados do item inválidos.');
      }

      try {
        // Ensure default categories exist in Firestore if user creates first item without running migration
        if (firestoreCategories.length === 0) {
          const batch = writeBatch(db);
          for (const cat of defaultSeed.categories) {
            batch.set(doc(db, CATEGORIES_COLLECTION, cat.id), {
              nome: cat.nome,
              slug: cat.slug,
              cor: cat.cor,
              ordem: cat.ordem,
              criadoEm: serverTimestamp(),
              atualizadoEm: serverTimestamp(),
            });
          }
          await batch.commit();
        }

        await addDoc(collection(db, MENU_ITEMS_COLLECTION), {
          nome: draft.nome.replace(/\s+/g, ' ').trim(),
          descricao: draft.descricao.trim(),
          preco: validation.preco,
          categoriaId: draft.categoriaId,
          categoriaNome: validation.categoriaNome,
          imagemUrl: draft.imagemUrl || '',
          ativo: draft.ativo,
          ordem: draft.ordem,
          subgrupo: draft.subgrupo ?? null,
          pressao: draft.pressao ?? null,
          sauceMode: draft.sauceMode ?? null,
          sauceHighlight: draft.sauceHighlight ?? null,
          nameStyle: draft.nameStyle ?? null,
          featuredFullWidth: Boolean(draft.featuredFullWidth),
          variantes: draft.variantes ?? null,
          criadoEm: serverTimestamp(),
          atualizadoEm: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, MENU_ITEMS_COLLECTION);
      }
    },
    [firestoreCategories.length, defaultSeed.categories]
  );

  const createManyMenuItems = useCallback(
    async (drafts: MenuItemDraft[], categories: MenuCategoryDoc[]) => {
      if (drafts.length === 0) return;

      const validatedPayloads = drafts.map((draft, index) => {
        const validation = validateMenuItemDraft(draft, categories);
        if (!validation.valid || validation.preco === undefined || !validation.categoriaNome) {
          throw new Error(
            `Item #${index + 1} (${draft.nome || 'sem nome'}): ${validation.error ?? 'inválido'}`
          );
        }
        return {
          draft,
          preco: validation.preco,
          categoriaNome: validation.categoriaNome,
        };
      });

      try {
        const batch = writeBatch(db);

        if (firestoreCategories.length === 0) {
          for (const cat of defaultSeed.categories) {
            batch.set(doc(db, CATEGORIES_COLLECTION, cat.id), {
              nome: cat.nome,
              slug: cat.slug,
              cor: cat.cor,
              ordem: cat.ordem,
              criadoEm: serverTimestamp(),
              atualizadoEm: serverTimestamp(),
            });
          }
        }

        for (const entry of validatedPayloads) {
          const itemRef = doc(collection(db, MENU_ITEMS_COLLECTION));
          batch.set(itemRef, {
            nome: entry.draft.nome.replace(/\s+/g, ' ').trim(),
            descricao: entry.draft.descricao.trim(),
            preco: entry.preco,
            categoriaId: entry.draft.categoriaId,
            categoriaNome: entry.categoriaNome,
            imagemUrl: entry.draft.imagemUrl || '',
            ativo: entry.draft.ativo,
            ordem: entry.draft.ordem,
            subgrupo: entry.draft.subgrupo ?? null,
            pressao: entry.draft.pressao ?? null,
            sauceMode: entry.draft.sauceMode ?? null,
            sauceHighlight: entry.draft.sauceHighlight ?? null,
            nameStyle: entry.draft.nameStyle ?? null,
            featuredFullWidth: Boolean(entry.draft.featuredFullWidth),
            variantes: entry.draft.variantes ?? null,
            criadoEm: serverTimestamp(),
            atualizadoEm: serverTimestamp(),
          });
        }

        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, MENU_ITEMS_COLLECTION);
      }
    },
    [firestoreCategories.length, defaultSeed.categories]
  );

  const updateMenuItem = useCallback(
    async (id: string, draft: MenuItemDraft, categories: MenuCategoryDoc[]) => {
      const validation = validateMenuItemDraft(draft, categories);
      if (!validation.valid || validation.preco === undefined || !validation.categoriaNome) {
        throw new Error(validation.error ?? 'Dados do item inválidos.');
      }

      const path = `${MENU_ITEMS_COLLECTION}/${id}`;
      try {
        await updateDoc(doc(db, MENU_ITEMS_COLLECTION, id), {
          nome: draft.nome.replace(/\s+/g, ' ').trim(),
          descricao: draft.descricao.trim(),
          preco: validation.preco,
          categoriaId: draft.categoriaId,
          categoriaNome: validation.categoriaNome,
          imagemUrl: draft.imagemUrl || '',
          ativo: draft.ativo,
          ordem: draft.ordem,
          subgrupo: draft.subgrupo ?? null,
          pressao: draft.pressao ?? null,
          sauceMode: draft.sauceMode ?? null,
          sauceHighlight: draft.sauceHighlight ?? null,
          nameStyle: draft.nameStyle ?? null,
          featuredFullWidth: Boolean(draft.featuredFullWidth),
          variantes: draft.variantes ?? null,
          atualizadoEm: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    []
  );

  const toggleMenuItemAtivo = useCallback(async (id: string, nextAtivo: boolean) => {
    const path = `${MENU_ITEMS_COLLECTION}/${id}`;
    try {
      await updateDoc(doc(db, MENU_ITEMS_COLLECTION, id), {
        ativo: nextAtivo,
        atualizadoEm: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }, []);

  const deleteMenuItem = useCallback(async (id: string) => {
    const path = `${MENU_ITEMS_COLLECTION}/${id}`;
    try {
      await deleteDoc(doc(db, MENU_ITEMS_COLLECTION, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }, []);

  return {
    firestoreCategories,
    firestoreItems,
    effectiveCategories,
    effectiveActiveItems,
    isUsingDefaultCatalog,
    loading,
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
  };
}
