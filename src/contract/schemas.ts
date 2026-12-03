// ⚠️ Ficheiro gerado por `npm run sync-contract` a partir de backend/src/contract. Não editar aqui.
/**
 * Schemas Zod partilhados entre API (validação definitiva) e frontend.
 *
 * Convenções do contrato da API:
 *  - Valores monetários em cêntimos inteiros (`...Cents`).
 *  - Percentagens como número em pontos percentuais (`...Percent`, ex.: 15 = 15%).
 *  - Pesos em gramas, com no máximo 2 casas decimais.
 *  - Fatores (eficiência, buffer) e €/kWh como números decimais.
 */
import { z } from 'zod';
import { findCatalogColor } from './filament-catalog.js';

export const PRINT_STATUSES = ['pending', 'successful', 'failed'] as const;
export type PrintStatus = (typeof PRINT_STATUSES)[number];

export const PRINT_STATUS_LABELS: Record<PrintStatus, string> = {
  pending: 'Pendente',
  successful: 'Bem-sucedida',
  failed: 'Falhada',
};

export const MOVEMENT_TYPES = ['initial', 'consumption', 'reversal', 'manual_in', 'manual_adjustment'] as const;
export type MovementType = (typeof MOVEMENT_TYPES)[number];

export const MOVEMENT_TYPE_LABELS: Record<MovementType, string> = {
  initial: 'Stock inicial',
  consumption: 'Consumo',
  reversal: 'Reposição',
  manual_in: 'Entrada de stock',
  manual_adjustment: 'Ajuste manual',
};

export const MANUAL_MOVEMENT_TYPES = ['manual_in', 'manual_adjustment'] as const;

export type StockStatus = 'available' | 'low' | 'empty';

const maxDecimals = (n: number, places: number) => {
  const f = 10 ** places;
  return Math.abs(Math.round(n * f) - n * f) < 1e-6;
};

const money = (label: string) =>
  z
    .number({ error: `${label}: valor inválido.` })
    .int(`${label}: indique um valor em cêntimos inteiros.`)
    .min(0, `${label} não pode ser negativo.`)
    .max(1_000_000_000, `${label}: valor demasiado elevado.`);

const trimmed = (label: string, max: number) =>
  z
    .string({ error: `${label} é obrigatório.` })
    .trim()
    .min(1, `${label} é obrigatório.`)
    .max(max, `${label}: máximo ${max} caracteres.`);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo ${max} caracteres.`)
    .nullish()
    .transform((v) => (v ? v : null));

const grams = (label: string) =>
  z
    .number({ error: `${label}: valor inválido.` })
    .finite()
    .refine((v) => maxDecimals(v, 2), `${label}: no máximo 2 casas decimais.`);

export const idParamSchema = z.object({ id: z.uuid('Identificador inválido.') });

// ---------------------------------------------------------------------------
// Impressoras
// ---------------------------------------------------------------------------

export const printerInputSchema = z.object({
  name: trimmed('O nome', 120),
  purchasePriceCents: money('O preço da impressora'),
  initialExtraCostCents: money('O custo extra inicial').default(0),
  lifespanYears: z.number().gt(0, 'A vida útil tem de ser maior que zero.').max(100, 'Vida útil demasiado elevada.'),
  uptimePercent: z.number().gt(0, 'O uptime tem de ser superior a 0%.').max(100, 'O uptime não pode exceder 100%.'),
  annualMaintenanceCents: money('A manutenção anual').default(0),
  powerWatts: z.number().min(0, 'A potência não pode ser negativa.').max(100_000, 'Potência demasiado elevada.'),
  electricityPricePerKwh: z
    .number()
    .min(0, 'O preço da eletricidade não pode ser negativo.')
    .max(100, 'Preço da eletricidade demasiado elevado.')
    .refine((v) => maxDecimals(v, 6), 'No máximo 6 casas decimais.'),
  bufferFactor: z.number().gt(0, 'O fator buffer tem de ser positivo.').max(100, 'Fator buffer demasiado elevado.'),
  isActive: z.boolean().default(true),
});
export type PrinterInput = z.input<typeof printerInputSchema>;

export const activeInputSchema = z.object({ isActive: z.boolean({ error: 'Indique true ou false.' }) });

// ---------------------------------------------------------------------------
// Configuração de venda
// ---------------------------------------------------------------------------

export const salesSettingsInputSchema = z.object({
  vatPercent: z.number().min(0, 'O IVA não pode ser negativo.').max(100, 'O IVA não pode exceder 100%.'),
  marginPercent: z.number().min(0, 'A margem não pode ser negativa.').lt(100, 'A margem tem de ser inferior a 100%.'),
  laborHourlyRateCents: money('O valor de mão de obra'),
});
export type SalesSettingsInput = z.input<typeof salesSettingsInputSchema>;

// ---------------------------------------------------------------------------
// Filamentos / bobinas
// ---------------------------------------------------------------------------

const filamentBase = {
  name: trimmed('O nome', 120),
  brand: optionalText(80),
  materialType: optionalText(40),
  color: optionalText(40),
  /**
   * Código (SKU) do catálogo Bambu Lab. Quando indicado, o servidor preenche a partir dele a marca,
   * o tipo, o nome da cor e o HEX. null = bobina anterior ao catálogo, que mantém os seus valores.
   */
  colorCode: optionalText(20).refine((v) => v === null || !!findCatalogColor(v), 'Código de cor desconhecido.'),
  /** Cor visual da bobina (#RRGGBB). */
  colorHex: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Cor inválida (formato #RRGGBB).')
    .nullish()
    .transform((v) => (v ? v.toUpperCase() : null)),
  pricePerKgCents: money('O preço por kg'),
  efficiencyFactor: z.number().gt(0, 'O fator de eficiência tem de ser positivo.').max(10, 'Fator de eficiência demasiado elevado.'),
  lowStockThresholdGrams: grams('O aviso de stock baixo').pipe(z.number().min(0, 'O aviso de stock baixo não pode ser negativo.')).default(100),
  isActive: z.boolean().default(true),
};

export const filamentCreateSchema = z.object({
  ...filamentBase,
  initialWeightGrams: grams('O peso inicial')
    .pipe(z.number().gt(0, 'O peso inicial tem de ser maior que zero.').max(100_000, 'Peso inicial demasiado elevado.'))
    .default(1000),
});
export type FilamentCreateInput = z.input<typeof filamentCreateSchema>;

/** O peso inicial não é editável após a criação: corrige-se com movimentos de stock. */
export const filamentUpdateSchema = z.object(filamentBase);
export type FilamentUpdateInput = z.input<typeof filamentUpdateSchema>;

export const stockMovementInputSchema = z
  .object({
    movementType: z.enum(MANUAL_MOVEMENT_TYPES, { error: 'Tipo de movimento inválido.' }),
    /** Convenção de sinal: positivo = entrada, negativo = saída. */
    quantityGrams: grams('A quantidade').refine((v) => v !== 0, 'A quantidade não pode ser zero.'),
    reason: z.string({ error: 'O motivo é obrigatório.' }).trim().min(3, 'Indique o motivo do movimento.').max(500),
  })
  .refine((v) => v.movementType !== 'manual_in' || v.quantityGrams > 0, {
    message: 'Uma entrada de stock tem de ter quantidade positiva.',
    path: ['quantityGrams'],
  });
export type StockMovementInput = z.input<typeof stockMovementInputSchema>;

// ---------------------------------------------------------------------------
// Custos (material de apoio às impressões: sacas, caixas, cola, velas…)
// ---------------------------------------------------------------------------

export const costInputSchema = z.object({
  name: trimmed('O nome', 120),
  quantity: z
    .number({ error: 'Indique a quantidade comprada.' })
    .gt(0, 'A quantidade tem de ser maior que zero.')
    .max(1_000_000, 'Quantidade demasiado elevada.')
    .refine((v) => maxDecimals(v, 2), 'No máximo 2 casas decimais.'),
  /** Onde foi comprado (texto livre). */
  store: optionalText(200),
  /** Valor final pago pela quantidade toda. */
  totalCents: money('O valor final'),
});
export type CostInput = z.input<typeof costInputSchema>;

/** Extras de um produto (custos associados). */
const extrasField = z
  .array(
    z.object({
      costId: z.uuid('Extra inválido.'),
      quantity: z
        .number({ error: 'Quantidade do extra inválida.' })
        .gt(0, 'A quantidade do extra tem de ser maior que zero.')
        .max(10_000, 'Quantidade do extra demasiado elevada.')
        .refine((v) => maxDecimals(v, 4), 'Quantidade do extra: no máximo 4 casas decimais.'),
    }),
  )
  .max(50, 'Máximo de 50 extras.')
  .refine((v) => new Set(v.map((e) => e.costId)).size === v.length, 'Cada extra só pode ser adicionado uma vez.')
  .default([]);

// ---------------------------------------------------------------------------
// Produtos
// ---------------------------------------------------------------------------

const productFields = {
  spoolId: z.uuid('Selecione uma bobina.'),
  printerId: z.uuid('Selecione uma impressora.'),
  filamentGrams: grams('O peso consumido').pipe(
    z.number().gt(0, 'O peso consumido tem de ser maior que zero.').max(100_000, 'Peso demasiado elevado.'),
  ),
  printHours: z.number().int('As horas têm de ser um número inteiro.').min(0, 'As horas não podem ser negativas.').max(10_000),
  printMinutes: z.number().int('Os minutos têm de ser um número inteiro.').min(0, 'Minutos entre 0 e 59.').max(59, 'Minutos entre 0 e 59.'),
  additionalCostCents: money('O custo adicional').default(0),
  extras: extrasField,
  laborMinutes: z.number().int('Minutos inteiros.').min(0, 'O tempo de mão de obra não pode ser negativo.').max(100_000).default(0),
  actualSalePriceCents: money('O preço de venda').nullish().transform((v) => v ?? null),
};

/** Só endereços web (http/https) com domínio: o valor é usado num link clicável. */
const isWebUrl = (v: string) => {
  try {
    const u = new URL(v);
    return /^https?:$/.test(u.protocol) && u.hostname.includes('.') && !/\s/.test(v);
  } catch {
    return false;
  }
};

export const productInputSchema = z.object({
  name: trimmed('O nome do produto', 200),
  ...productFields,
  printStatus: z.enum(PRINT_STATUSES, { error: 'Estado inválido.' }).default('pending'),
  notes: optionalText(2000),
  /**
   * Imagem do produto: link de partilha da Google Drive (partilhado como «Qualquer pessoa
   * com o link») ou outro URL http(s) de imagem.
   */
  imageRef: optionalText(1000).refine((v) => v === null || /^https?:\/\/\S+$/i.test(v), {
    message: 'Indique um link (ex.: link de partilha da Google Drive).',
  }),
  /** Link do modelo no MakerWorld ou noutra plataforma. Sem «https://» no início, é acrescentado. */
  modelUrl: optionalText(1000)
    .transform((v) => (v && !/^[a-z][a-z\d+.-]*:\/\//i.test(v) ? `https://${v}` : v))
    .refine((v) => v === null || isWebUrl(v), { message: 'Indique um link válido (ex.: https://makerworld.com/…).' }),
});
export type ProductInput = z.input<typeof productInputSchema>;

export const productUpdateSchema = productInputSchema.extend({
  /** Recalcular explicitamente com os parâmetros atuais (impressora, bobina, venda). */
  recalculate: z.boolean().default(false),
});
export type ProductUpdateInput = z.input<typeof productUpdateSchema>;

export const productPreviewSchema = z.object({
  ...productFields,
  // Na pré-visualização aceita-se 0 g (formulário ainda incompleto).
  filamentGrams: grams('O peso consumido').pipe(z.number().min(0, 'O peso não pode ser negativo.').max(100_000)),
  /** Quando presente, usa os snapshots deste produto (pré-visualização de edição). */
  productId: z.uuid().nullish(),
  recalculate: z.boolean().default(false),
});
export type ProductPreviewInput = z.input<typeof productPreviewSchema>;

export const printStatusInputSchema = z.object({
  status: z.enum(PRINT_STATUSES, { error: 'Estado inválido. Valores permitidos: pending, successful, failed.' }),
});

export const productListQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  status: z.enum(PRINT_STATUSES).optional(),
  spoolId: z.uuid().optional(),
  printerId: z.uuid().optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  sortBy: z
    .enum(['name', 'createdAt', 'totalCost', 'actualSalePrice', 'valuePerPrintHour', 'printStatus', 'filamentGrams', 'duration', 'suggestedSale'])
    .default('createdAt'),
  sortDir: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
});
export type ProductListQuery = z.input<typeof productListQuerySchema>;
export type ProductListParams = z.output<typeof productListQuerySchema>;

// ---------------------------------------------------------------------------
// Encomendas e vendas
// ---------------------------------------------------------------------------

export const ORDER_STATUSES = ['pending', 'printing', 'ready', 'sold'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'Por imprimir',
  printing: 'Em impressão',
  ready: 'Pronta para venda',
  sold: 'Vendida',
};

export const CONTACT_SOURCES = ['instagram', 'kiosk', 'in_person', 'other'] as const;
export type ContactSource = (typeof CONTACT_SOURCES)[number];

export const CONTACT_SOURCE_LABELS: Record<ContactSource, string> = {
  instagram: 'Instagram',
  kiosk: 'Quiosque',
  in_person: 'Pessoalmente / via amigo',
  other: 'Outro',
};

export const orderItemInputSchema = z.object({
  /** Linha já existente (edição): mantém o estado «impresso». */
  id: z.uuid().nullish(),
  productId: z.uuid('Selecione um produto.'),
  quantity: z.number().int('Quantidade inteira.').min(1, 'A quantidade mínima é 1.').max(10_000, 'Quantidade demasiado elevada.').default(1),
  /** Preço unitário praticado (por omissão o preço do produto; editável para descontos). */
  unitPriceCents: money('O preço'),
  /** Valor final da linha (ex.: com desconto). Quando indicado, o preço unitário é calculado a partir dele. */
  lineTotalCents: money('O valor final').nullish(),
  /** Extras do produto que esta encomenda não leva (ids dos custos): são descontados no custo da linha. */
  excludedExtras: z.array(z.uuid()).max(50).default([]),
});
export type OrderItemInput = z.input<typeof orderItemInputSchema>;

export const orderInputSchema = z.object({
  customerName: trimmed('O nome do cliente', 160),
  contactSource: z.enum(CONTACT_SOURCES, { error: 'Indique a fonte de contacto.' }),
  orderDate: z.iso.date('Data inválida.'),
  notes: optionalText(2000),
  items: z.array(orderItemInputSchema).min(1, 'Adicione pelo menos um produto.').max(200, 'Demasiados produtos.'),
});
export type OrderInput = z.input<typeof orderInputSchema>;

export const orderItemPrintedSchema = z.object({ printed: z.boolean({ error: 'Indique true ou false.' }) });

export const orderStatusInputSchema = z.object({
  status: z.enum(ORDER_STATUSES, { error: 'Estado inválido. Valores permitidos: pending, printing, ready, sold.' }),
});

export const orderListQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  status: z.enum(ORDER_STATUSES).optional(),
  /** Por omissão a lista de encomendas exclui as vendidas (essas aparecem em Vendas). */
  includeSold: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  sortBy: z.enum(['number', 'orderDate', 'customerName', 'total', 'status', 'soldAt']).default('orderDate'),
  sortDir: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
});
export type OrderListQuery = z.input<typeof orderListQuerySchema>;
export type OrderListParams = z.output<typeof orderListQuerySchema>;

export const salesQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  /** Período pela data da venda (AAAA-MM-DD, inclusivo). */
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  sortBy: z.enum(['soldAt', 'number', 'customerName', 'total', 'profit']).default('soldAt'),
  sortDir: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
});
export type SalesQuery = z.input<typeof salesQuerySchema>;
export type SalesParams = z.output<typeof salesQuerySchema>;

// ---------------------------------------------------------------------------
// Operações em massa (um pedido e um nº fixo de queries, seja qual for a quantidade)
// ---------------------------------------------------------------------------

export const BULK_MAX = 200;

const bulkIds = z
  .array(z.uuid('Identificador inválido.'))
  .min(1, 'Selecione pelo menos um registo.')
  .max(BULK_MAX, `Máximo de ${BULK_MAX} registos de cada vez.`)
  .transform((ids) => [...new Set(ids)]);

const atLeastOneChange = (v: Record<string, unknown>) => Object.values(v).some((x) => x !== undefined);
const NO_CHANGES = 'Indique pelo menos uma alteração.';

export const bulkIdsSchema = z.object({ ids: bulkIds });

export const orderBulkCreateSchema = z.object({
  order: orderInputSchema,
  /** Nº de encomendas iguais a criar (cada uma com o seu número). */
  copies: z.number().int('Número inteiro.').min(1, 'Mínimo 1.').max(50, 'Máximo de 50 encomendas iguais de cada vez.'),
});
export type OrderBulkCreateInput = z.input<typeof orderBulkCreateSchema>;

export const orderBulkStatusSchema = z.object({ ids: bulkIds, status: z.enum(ORDER_STATUSES, { error: 'Estado inválido.' }) });

export const orderBulkUpdateSchema = z.object({
  ids: bulkIds,
  changes: z
    .object({
      contactSource: z.enum(CONTACT_SOURCES).optional(),
      orderDate: z.iso.date('Data inválida.').optional(),
      notes: z.string().trim().max(2000).optional(),
    })
    .refine(atLeastOneChange, NO_CHANGES),
});
export type OrderBulkChanges = z.input<typeof orderBulkUpdateSchema>['changes'];

export const productBulkStatusSchema = z.object({ ids: bulkIds, status: z.enum(PRINT_STATUSES, { error: 'Estado inválido.' }) });

export const productBulkUpdateSchema = z.object({
  ids: bulkIds,
  changes: z.object({ actualSalePriceCents: money('O preço de venda') }),
});

export const filamentBulkCreateSchema = z.object({
  items: z
    .array(
      filamentCreateSchema.extend({
        /** Nº de bobinas iguais. Com mais de uma, o nome recebe « — Bobina N». */
        quantity: z.number({ error: 'Quantidade inválida.' }).int('Quantidade inteira.').min(1, 'Mínimo 1.').max(50, 'Máximo 50.').default(1),
      }),
    )
    .min(1, 'Adicione pelo menos uma cor.')
    .max(50, 'Máximo de 50 linhas.')
    .refine((items) => items.reduce((s, i) => s + i.quantity, 0) <= BULK_MAX, `Máximo de ${BULK_MAX} bobinas de cada vez.`),
});
export type FilamentBulkCreateInput = z.input<typeof filamentBulkCreateSchema>;

export const filamentBulkUpdateSchema = z.object({
  ids: bulkIds,
  changes: z
    .object({
      pricePerKgCents: filamentBase.pricePerKgCents.optional(),
      efficiencyFactor: filamentBase.efficiencyFactor.optional(),
      lowStockThresholdGrams: grams('O aviso de stock baixo').pipe(z.number().min(0, 'O aviso de stock baixo não pode ser negativo.')).optional(),
      isActive: z.boolean().optional(),
    })
    .refine(atLeastOneChange, NO_CHANGES),
});
export type FilamentBulkChanges = z.input<typeof filamentBulkUpdateSchema>['changes'];

/** O mesmo movimento manual aplicado a várias bobinas. */
export const bulkStockMovementSchema = z.object({ ids: bulkIds, movement: stockMovementInputSchema });
