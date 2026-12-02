import type { ZodType } from 'zod';
import { ApiError } from '../services/api';

export type FieldErrors = Record<string, string>;

/** Valida com o schema partilhado e devolve erros por campo (primeiro erro de cada). */
export function validate<T>(schema: ZodType<T>, data: unknown): { data?: T; errors: FieldErrors } {
  const r = schema.safeParse(data);
  if (r.success) return { data: r.data, errors: {} };
  const errors: FieldErrors = {};
  for (const issue of r.error.issues) {
    const k = String(issue.path[0] ?? '_');
    if (!errors[k]) errors[k] = issue.message;
  }
  return { errors };
}

/** Erros de campo devolvidos pela API (400/409/422). */
export const apiFieldErrors = (e: unknown): FieldErrors => (e instanceof ApiError && e.fields ? e.fields : {});

/** Converte texto para número para enviar ao schema (NaN → força erro de validação). */
export const numOrNaN = (n: number | null): number => (n === null ? Number.NaN : n);
