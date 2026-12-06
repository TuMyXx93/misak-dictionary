/**
 * GetSemanticFieldsUseCase
 * Spec 003 — Dictionary API
 * Caso de uso para obtener la jerarquía semántica completa
 */

import type {
  CampoSemanticoRepository,
  CampoSemanticoSummaryItem,
} from '../../../infrastructure/repositories/CampoSemanticoRepository.js';

export class GetSemanticFieldsUseCase {
  constructor(private readonly campoSemanticoRepository: CampoSemanticoRepository) {}

  /**
   * Obtener todos los campos semánticos con su jerarquía completa
   */
  async execute() {
    return this.campoSemanticoRepository.findAllWithHierarchy();
  }

  /**
   * Obtener vista ligera de campos semánticos (?view=summary) sin sentidos
   */
  async executeSummary(): Promise<CampoSemanticoSummaryItem[]> {
    return this.campoSemanticoRepository.findSummary();
  }

  /**
   * Obtener un campo semántico específico con su jerarquía
   */
  async executeById(id: bigint) {
    return this.campoSemanticoRepository.findByIdWithHierarchy(id);
  }

  /**
   * Spec 003: obtener un campo por slug (derivado del término Namtrik)
   */
  async executeBySlug(slug: string) {
    return this.campoSemanticoRepository.findBySlugWithHierarchy(slug);
  }
}
