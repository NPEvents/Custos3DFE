/** Formatação PT-PT. Os valores chegam da API em cêntimos / gramas / percentagens. */

const eur = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = (min: number, max: number) => new Intl.NumberFormat('pt-PT', { minimumFractionDigits: min, maximumFractionDigits: max, useGrouping: 'always' as any });
const dateFmt = new Intl.DateTimeFormat('pt-PT', { day: '2-digit', month: '2-digit', year: '2-digit' });
const dateTimeFmt = new Intl.DateTimeFormat('pt-PT', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });

export const formatCents = (cents: number | null | undefined): string => (cents === null || cents === undefined ? '—' : eur.format(cents / 100));
/** Preço por unidade em cêntimos com casas decimais (3,5 → «0,035 €»): 2 a 4 casas. */
export const formatUnitCost = (cents: number): string => `${num(2, 4).format(cents / 100)} €`;

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
/** Pesquisa local que ignora maiúsculas, acentos, hífenes e a ordem das palavras. */
export const matchesSearch = (text: string, search: string): boolean =>
  fold(search)
    .split(/[\s-]+/)
    .every((w) => fold(text).includes(w));
export const formatEuros = (euros: number): string => eur.format(euros);
export const formatNumber = (n: number, min = 0, max = 2): string => num(min, max).format(n);
/** A API guarda as medidas em mm; a interface apresenta-as em cm. */
export const formatDimensions = (d: { lengthMm: number | null; widthMm: number | null; heightMm: number | null }): string =>
  `${[d.lengthMm, d.widthMm, d.heightMm].map((v) => (v === null ? '—' : num(0, 2).format(v / 10))).join(' × ')} cm`;
export const formatGrams = (g: number): string => `${num(0, 2).format(g)} g`;
export const formatPercent = (p: number): string => `${num(0, 2).format(p)} %`;
export const formatFactor = (f: number): string => num(2, 4).format(f);
/** Custo máquina/hora com 4 casas (string decimal de precisão total). */
export const formatPerHour = (v: string | number): string => `${num(4, 4).format(Number(v))} €/h`;
export const formatDate = (iso: string): string => dateFmt.format(new Date(iso));
export const formatDateTime = (iso: string): string => dateTimeFmt.format(new Date(iso));

export function formatDuration(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h === 0 && m === 0) return '0 h';
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${m} min`;
}

/**
 * Converte texto introduzido pelo utilizador ("1 234,56", "10.5", "10,5") num número.
 * Devolve null se vazio, NaN se inválido.
 */
export function parseDecimal(input: string): number | null {
  const s = input.trim().replace(/\s| /g, '');
  if (s === '') return null;
  // Se tiver vírgula, é o separador decimal e os pontos são separadores de milhares.
  const normalized = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s;
  if (!/^-?\d*(\.\d*)?$/.test(normalized) || normalized === '-' || normalized === '.') return NaN;
  return Number(normalized);
}

export function dimensionCmError(input: string): string | null {
  const cm = parseDecimal(input);
  if (cm === null) return null;
  if (!Number.isFinite(cm)) return 'Indique um número válido.';
  if (cm <= 0) return 'A medida tem de ser maior que 0 cm.';
  if (cm > 1000) return 'A medida não pode exceder 1 000 cm.';
  if (Math.abs(cm * 100 - Math.round(cm * 100)) >= 1e-7) return 'No máximo 2 casas decimais em cm.';
  return null;
}

export function dimensionCmToMm(input: string): number | null {
  const cm = parseDecimal(input);
  return cm === null ? null : Number((cm * 10).toPrecision(15));
}

export function dimensionMmToInput(mm: number | null | undefined): string {
  return mm == null ? '' : toInputText(Number((mm / 10).toFixed(2)));
}

/** Euros (texto) → cêntimos inteiros. */
export function eurosTextToCents(input: string): number | null {
  const n = parseDecimal(input);
  if (n === null || Number.isNaN(n)) return n;
  return Math.round(n * 100);
}

/** Número → texto para um campo de formulário em PT-PT (vírgula decimal, sem milhares). */
export function toInputText(n: number | null | undefined, decimals?: number): string {
  if (n === null || n === undefined) return '';
  const s = decimals !== undefined ? n.toFixed(decimals) : String(n);
  return s.replace('.', ',');
}

export const centsToInputText = (cents: number | null | undefined): string => (cents === null || cents === undefined ? '' : toInputText(cents / 100, 2));

/** Campo vazio → valor por omissão (o que o placeholder mostra); texto inválido → NaN. */
export function decimalOr(input: string, fallback: number): number {
  const n = parseDecimal(input);
  return n === null ? fallback : n;
}

/** Euros em texto → cêntimos; campo vazio → valor por omissão (em cêntimos); inválido → NaN. */
export function centsOr(input: string, fallbackCents: number): number {
  const n = eurosTextToCents(input);
  return n === null ? fallbackCents : n;
}

/** Número de encomenda legível: 12 → «#0012». */
export const formatOrderNumber = (n: number): string => `#${String(n).padStart(4, '0')}`;

/** Data AAAA-MM-DD (sem horas) → dd/mm/aa, sem efeitos de fuso horário. */
export function formatYmd(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  return m ? `${m[3]}/${m[2]}/${m[1]!.slice(2)}` : ymd;
}

/** Hoje em AAAA-MM-DD (hora local). */
export function todayYmd(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** «1 filamento» / «3 filamentos». */
export const formatFilamentCount = (n: number): string => (n === 1 ? '1 filamento' : `${n} filamentos`);
