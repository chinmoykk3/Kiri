import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

const STORAGE_KEY = 'kiri_cart_v1';
const CartContext = createContext(null);

function loadCart() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function CartProvider({ children }) {
  const [items, setItems] = useState(loadCart);
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback((payload) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), ...payload });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors
    }
  }, [items]);

  function addItem(product, store, qty = 1) {
    const existing = items.find((item) => item.productId === product.id);
    const maxQty = Math.max(1, product.available ?? existing?.available ?? 99);
    const atMax = existing && existing.qty >= maxQty;

    setItems((prev) => {
      const idx = prev.findIndex((item) => item.productId === product.id);
      if (idx >= 0) {
        const next = [...prev];
        const limit = Math.max(1, product.available ?? next[idx].available ?? 99);
        next[idx] = {
          ...next[idx],
          qty: Math.min(limit, next[idx].qty + qty),
          pricePaise: product.pricePaise,
          available: product.available,
        };
        return next;
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          pricePaise: product.pricePaise,
          imageUrl: product.imageUrl || '',
          available: product.available,
          qty: Math.min(Math.max(1, product.available || 1), qty),
          storeId: store.id,
          storeName: store.name,
          storeSlug: store.slug,
        },
      ];
    });

    showToast({
      productName: product.name,
      storeName: store.name,
      status: atMax ? 'max' : 'added',
    });
  }

  function updateQty(productId, qty) {
    setItems((prev) => {
      if (qty <= 0) return prev.filter((item) => item.productId !== productId);
      return prev.map((item) =>
        item.productId === productId ? { ...item, qty: Math.floor(qty) } : item
      );
    });
  }

  function removeItem(productId) {
    setItems((prev) => prev.filter((item) => item.productId !== productId));
  }

  function clearCart() {
    setItems([]);
  }

  const summary = useMemo(() => {
    const groupsMap = new Map();
    let totalItems = 0;
    let totalPaise = 0;

    for (const item of items) {
      totalItems += item.qty;
      totalPaise += item.pricePaise * item.qty;
      if (!groupsMap.has(item.storeId)) {
        groupsMap.set(item.storeId, {
          storeId: item.storeId,
          storeName: item.storeName,
          storeSlug: item.storeSlug,
          items: [],
          subtotalPaise: 0,
        });
      }
      const group = groupsMap.get(item.storeId);
      group.items.push(item);
      group.subtotalPaise += item.pricePaise * item.qty;
    }

    return {
      groups: Array.from(groupsMap.values()),
      totalItems,
      totalPaise,
    };
  }, [items]);

  return (
    <CartContext.Provider
      value={{
        items,
        groups: summary.groups,
        totalItems: summary.totalItems,
        totalPaise: summary.totalPaise,
        toast,
        dismissToast,
        addItem,
        updateQty,
        removeItem,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
