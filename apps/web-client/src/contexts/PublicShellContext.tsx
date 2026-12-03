/**
 * PublicShellContext
 * Spec 015 (R-003) — Permite detectar si una ruta pública está montada bajo
 * el shell persistente de PublicLayout o en modo standalone (p. ej. 404 / tests aislados).
 */

import { createContext, type ReactNode, useContext } from 'react';

export interface PublicShellContextValue {
  hasPublicShell: boolean;
  setPageTitle: (title: string) => void;
}

const defaultPublicShellContext: PublicShellContextValue = {
  hasPublicShell: false,
  setPageTitle: () => {},
};

const PublicShellContext = createContext<PublicShellContextValue>(defaultPublicShellContext);

export interface PublicShellProviderProps {
  value: PublicShellContextValue;
  children: ReactNode;
}

export const PublicShellProvider = ({ value, children }: PublicShellProviderProps) => {
  return <PublicShellContext.Provider value={value}>{children}</PublicShellContext.Provider>;
};

// biome-ignore lint/style/useComponentExportOnlyModules: hook exportado junto a su provider para cohesión del contexto
export const usePublicShell = (): PublicShellContextValue => {
  return useContext(PublicShellContext);
};
