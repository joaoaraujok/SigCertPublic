"use client";

import { useEffect, useState } from "react";

/**
 * Retorna uma versão atrasada (debounced) do valor para reduzir requisições em campos de busca.
 */
export function useDebouncedValue<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(value);
    }, delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
