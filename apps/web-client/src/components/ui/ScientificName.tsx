/**
 * ScientificName — Spec 021 R-004
 *
 * Renderiza directamente `nombreCientifico` en `<i lang="la" className="italic">`,
 * cubriendo binomios, autoridades, infraespecies y rangos superiores sin listas cerradas.
 */

import { cn } from '@/utils/cn';

export interface ScientificNameProps {
  value: string;
  className?: string;
}

export const ScientificName = ({ value, className }: ScientificNameProps) => {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  return (
    <i lang="la" className={cn('italic', className)}>
      {trimmed}
    </i>
  );
};
