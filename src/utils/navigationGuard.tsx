import React, { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';

interface GuardEntry {
  isDirty: boolean;
  message?: string;
}

interface NavigationGuardContextValue {
  registerGuard: (id: string, isDirty: boolean, message?: string) => void;
  unregisterGuard: (id: string) => void;
  getActiveGuard: () => GuardEntry | null;
}

const NavigationGuardContext = createContext<NavigationGuardContextValue | null>(null);

export const NavigationGuardProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const guardsRef = useRef<Map<string, GuardEntry>>(new Map());
  const [, setRevision] = useState(0);

  const registerGuard = useCallback(
    (id: string, isDirty: boolean, message?: string) => {
      const prev = guardsRef.current.get(id);
      if (prev && prev.isDirty === isDirty && prev.message === message) {
        return;
      }
      if (!isDirty && !prev) return;
      if (!isDirty) {
        guardsRef.current.delete(id);
      } else {
        guardsRef.current.set(id, { isDirty, message });
      }
      setRevision((r) => r + 1);
    },
    []
  );

  const unregisterGuard = useCallback((id: string) => {
    if (guardsRef.current.has(id)) {
      guardsRef.current.delete(id);
      setRevision((r) => r + 1);
    }
  }, []);

  const getActiveGuard = useCallback((): GuardEntry | null => {
    for (const entry of guardsRef.current.values()) {
      if (entry.isDirty) return entry;
    }
    return null;
  }, []);

  return (
    <NavigationGuardContext.Provider
      value={{ registerGuard, unregisterGuard, getActiveGuard }}
    >
      {children}
    </NavigationGuardContext.Provider>
  );
};

export function useNavigationGuardContext(): NavigationGuardContextValue | null {
  return useContext(NavigationGuardContext);
}

export function useUnsavedChangesGuard(
  isDirty: boolean,
  customMessage = 'لديك تغييرات غير محفوظة، هل تريد الخروج؟'
): void {
  const ctx = useContext(NavigationGuardContext);
  const id = useId();

  useEffect(() => {
    if (!ctx) return;
    ctx.registerGuard(id, isDirty, customMessage);
  }, [ctx, id, isDirty, customMessage]);

  useEffect(() => {
    if (!ctx) return;
    return () => {
      ctx.unregisterGuard(id);
    };
  }, [ctx, id]);
}
