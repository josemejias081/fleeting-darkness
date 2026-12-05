/**
 * Tipos de los fenómenos, separados del motor para que el navegador pueda
 * usarlos sin descargar astronomy-engine.
 */
export type EventType = 'solar' | 'lunar' | 'meteor' | 'conjunction' | 'alignment';
export const EVENT_TYPES: EventType[] = ['solar', 'lunar', 'meteor', 'conjunction', 'alignment'];

export interface SkyEvent {
  /** Identificador estable, usado en la URL: p. ej. "solar-2027-08-02" */
  id: string;
  type: EventType;
  /** Subtipo: total, anular, parcial, penumbral… o el código de la lluvia */
  kind: string;
  /** Instante del máximo (UTC) */
  peak: Date;
  /** Datos extra según el tipo */
  meta: Record<string, number | string | undefined>;
}

/** Serializa un evento para pasarlo al navegador como JSON. */
export const toJSON = (e: SkyEvent) => ({ ...e, peak: e.peak.toISOString() });
export type SkyEventJSON = ReturnType<typeof toJSON>;
export const fromJSON = (e: SkyEventJSON): SkyEvent => ({ ...e, peak: new Date(e.peak) });
