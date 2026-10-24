export interface NumberSequence {
  key: string;
  prefix: string;
  year: number;
  nextValue: number;
}

export interface NumberReservation {
  sequenceKey: string;
  documentNumber: string;
  reservedAt: string;
}

/**
 * Formatting is deterministic; allocation must be performed atomically by the
 * server/database in production. This module deliberately does not pretend
 * localStorage can provide company-wide uniqueness.
 */
export function formatDocumentNumber(prefix: string, year: number, value: number): string {
  return `${prefix}-${year}-${String(value).padStart(6, "0")}`;
}

export function sequenceKey(formId: string, year: number): string {
  return `${formId}:${year}`;
}

export function buildReservation(sequence: NumberSequence, now = new Date().toISOString()): NumberReservation {
  return {
    sequenceKey: sequence.key,
    documentNumber: formatDocumentNumber(sequence.prefix, sequence.year, sequence.nextValue),
    reservedAt: now,
  };
}
