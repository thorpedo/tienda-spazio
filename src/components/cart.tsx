"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

export type CartLine = {
  variantId: string;
  productName: string;
  slug: string;
  options: string;
  priceCents: number;
  image?: string;
  quantity: number;
};

type Cart = {
  lines: CartLine[];
  count: number;
  add: (line: CartLine) => void;
  setQty: (variantId: string, qty: number) => void;
  clear: () => void;
};

const CartContext = createContext<Cart | null>(null);
const KEY = "spazio-cart";

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- hidratar desde localStorage
      if (saved) setLines(JSON.parse(saved));
    } catch {}
  }, []);

  const persist = useCallback((next: CartLine[]) => {
    setLines(next);
    localStorage.setItem(KEY, JSON.stringify(next));
  }, []);

  const value = useMemo<Cart>(
    () => ({
      lines,
      count: lines.reduce((s, l) => s + l.quantity, 0),
      add: (line) => {
        const existing = lines.find((l) => l.variantId === line.variantId);
        persist(
          existing
            ? lines.map((l) => (l.variantId === line.variantId ? { ...l, quantity: l.quantity + line.quantity } : l))
            : [...lines, line],
        );
      },
      setQty: (variantId, qty) =>
        persist(qty <= 0 ? lines.filter((l) => l.variantId !== variantId) : lines.map((l) => (l.variantId === variantId ? { ...l, quantity: qty } : l))),
      clear: () => persist([]),
    }),
    [lines, persist],
  );

  return <CartContext value={value}>{children}</CartContext>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart debe usarse dentro de CartProvider");
  return ctx;
}

export function CartCount() {
  const { count } = useCart();
  return <>{count > 0 ? `Carrito (${count})` : "Carrito"}</>;
}

export function ClearCart() {
  const { clear, lines } = useCart();
  useEffect(() => {
    if (lines.length) clear();
  }, [clear, lines.length]);
  return null;
}
