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
// Pessoas (quem paga as compras) e divisão de valores entre elas
// ---------------------------------------------------------------------------

/** Pessoa que pagou uma compra (ou uma parte dela). */
export const personRefSchema = z.object({
  personId: z.uuid('Pessoa inválida.'),
  /** Parte do valor paga por esta pessoa (cêntimos inteiros). */
  amountCents: money('O valor').refine((v) => v > 0, 'O valor tem de ser maior que zero.'),
});
export type PersonRef = z.infer<typeof personRefSchema>;

/** Quanto pagou cada pessoa: lista de pessoas distintas com valores positivos (vazio = sem pessoa). */
export const personSplitsSchema = z
  .array(personRefSchema)
  .max(20, 'Máximo de 20 pessoas.')
  .refine((list) => new Set(list.map((p) => p.personId)).size === list.length, 'A mesma pessoa aparece duas vezes.')
  .default([]);

/**
 * Eletricidade: quem paga e em quantas partes (peso). Ex.: Nelson 2 partes, Pedro 1 → 2/3 e 1/3.
 * `amountCents` é o número de partes (inteiro ≥ 1); o custo real é calculado na produção.
 */
export const electricityShareSchema = z
  .array(
    z
      .object({
        personId: z.uuid('Pessoa inválida.'),
        amountCents: z.number().int('As partes têm de ser um número inteiro.').min(1, 'Mínimo 1 parte.').max(1000, 'Máximo 1000 partes.').default(1),
        /** Também aceita `parts` (número de partes). */
        parts: z.number().int('As partes têm de ser um número inteiro.').min(1, 'Mínimo 1 parte.').max(1000, 'Máximo 1000 partes.').optional(),
      })
      .transform((v) => ({ personId: v.personId, amountCents: v.parts ?? v.amountCents }))
      .refine((v) => v.amountCents >= 1, { message: 'Mínimo 1 parte.', path: ['amountCents'] }),
  )
  .max(20, 'Máximo de 20 pessoas.')
  .refine((list) => new Set(list.map((p) => p.personId)).size === list.length, 'A mesma pessoa aparece duas vezes.')
  .default([]);

export const personInputSchema = z.object({
  name: trimmed('O nome', 80),
});
export type PersonInput = z.input<typeof personInputSchema>;

/** Abater dívida: uma pessoa paga a outra. */
export const debtSettlementInputSchema = z
  .object({
    fromPersonId: z.uuid('Escolha quem paga.'),
    toPersonId: z.uuid('Escolha quem recebe.'),
    amountCents: money('O valor'),
    notes: optionalText(500),
  })
  .refine((v) => v.amountCents > 0, { path: ['amountCents'], message: 'O valor tem de ser maior que zero.' })
  .refine((v) => v.fromPersonId !== v.toPersonId, { path: ['toPersonId'], message: 'Escolha duas pessoas diferentes.' });
export type DebtSettlementInput = z.input<typeof debtSettlementInputSchema>;

/** Salário / valor recebido por uma pessoa (não é gasto; conta como saldo/dívida). */
export const personIncomeInputSchema = z
  .object({
    personId: z.uuid('Escolha a pessoa.'),
    amountCents: money('O valor'),
    notes: optionalText(500),
  })
  .refine((v) => v.amountCents > 0, { path: ['amountCents'], message: 'O valor tem de ser maior que zero.' });
export type PersonIncomeInput = z.input<typeof personIncomeInputSchema>;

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
  /** Quem pagou a compra da máquina (pode ser dividida por várias pessoas). */
  paidBy: personSplitsSchema,
  /** Quem paga a energia elétrica desta máquina e em quantas partes (peso) cada um. */
  electricityPaidBy: electricityShareSchema,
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
  /** Quem pagou a bobina (pode ser dividida por várias pessoas). */
  paidBy: personSplitsSchema,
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
  /** Quem pagou a compra (pode ser dividida por várias pessoas). */
  paidBy: personSplitsSchema,
});
export type CostInput = z.input<typeof costInputSchema>;

export const costLiquidatedSchema = z.object({ liquidated: z.boolean({ error: 'Indique se o custo está liquidado.' }) });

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

/** Gramas de um filamento: > 0, no máximo 2 casas decimais. */
const filamentGrams = (label: string) =>
  grams(label).pipe(z.number().gt(0, `${label} tem de ser maior que zero.`).max(100_000, `${label}: valor demasiado elevado.`));

export const MAX_FILAMENTS = 16;

const productFields = {
  printerId: z.uuid('Selecione uma impressora.'),
  /**
   * Filamentos que o produto usa (um por cor), com as gramas de cada um. A bobina não se escolhe
   * aqui: o custo do material é estimado com o filamento por omissão e o real fica na encomenda.
   */
  filaments: z
    .array(z.object({ grams: filamentGrams('O peso do filamento') }), { error: 'Indique os filamentos.' })
    .min(1, 'Adicione pelo menos um filamento.')
    .max(MAX_FILAMENTS, `Máximo de ${MAX_FILAMENTS} filamentos.`),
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

/** Uma medida em mm: opcional, > 0, no máximo 1 casa decimal. */
const dimensionMm = (label: string) =>
  z
    .number({ error: `${label}: indique um número.` })
    .positive(`${label} tem de ser maior que 0.`)
    .max(10_000, `${label}: máximo 10 000 mm.`)
    .refine((v) => Math.abs(v * 10 - Math.round(v * 10)) < 1e-9, `${label}: no máximo 1 casa decimal.`)
    .nullish()
    .transform((v) => v ?? null);

/** Comprimento × largura × altura (mm). Sem nenhuma medida fica null. */
const productDimensionsSchema = z
  .object({ lengthMm: dimensionMm('O comprimento'), widthMm: dimensionMm('A largura'), heightMm: dimensionMm('A altura') })
  .nullish()
  .transform((d) => (d && (d.lengthMm !== null || d.widthMm !== null || d.heightMm !== null) ? d : null));

const catalogGroupName = trimmed('O nome do grupo', 80);

/** Relação do produto com um catálogo: se existir catálogo, o grupo é obrigatório. */
const productCatalogRef = z.object({
  catalogId: z.uuid('Catálogo inválido.'),
  groupId: z.uuid('Escolha o grupo do catálogo.'),
});

const productCatalogsSchema = z
  .array(productCatalogRef)
  .max(50, 'Demasiados catálogos.')
  .default([])
  .refine((list) => new Set(list.map((c) => c.catalogId)).size === list.length, 'O mesmo catálogo aparece duas vezes.');

export const catalogInputSchema = z.object({
  name: trimmed('O nome do catálogo', 120),
  /** Grupos possíveis dentro do catálogo (pelo menos um). */
  groups: z
    .array(catalogGroupName)
    .min(1, 'Adicione pelo menos um grupo.')
    .max(100, 'Demasiados grupos.')
    .refine((names) => new Set(names.map((n) => n.toLowerCase())).size === names.length, 'Há grupos com o mesmo nome.'),
});
export type CatalogInput = z.input<typeof catalogInputSchema>;

export const productInputSchema = z.object({
  name: trimmed('O nome do produto', 200),
  isB2B: z.boolean().default(false),
  /** Catálogos a que o produto pertence (vazio = null: sem catálogo). */
  catalogs: productCatalogsSchema,
  ...productFields,
  /** Tamanho do modelo (mm). */
  dimensions: productDimensionsSchema,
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
  isB2B: z.boolean().optional(),
  /** Recalcular explicitamente com os parâmetros atuais (impressora, filamento por omissão, venda). */
  recalculate: z.boolean().default(false),
});
export type ProductUpdateInput = z.input<typeof productUpdateSchema>;

export const printStatusInputSchema = z.object({
  status: z.enum(PRINT_STATUSES, { error: 'Estado inválido. Valores permitidos: pending, successful, failed.' }),
});

export const productListQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  includeB2B: z.union([z.boolean(), z.enum(['true', 'false']).transform((v) => v === 'true')]).default(false),
  status: z.enum(PRINT_STATUSES).optional(),
  printerId: z.uuid().optional(),
  /** Só os produtos deste catálogo (exportação por catálogo). */
  catalogId: z.uuid().optional(),
  /** Só os produtos deste grupo (dentro do catálogo indicado). */
  groupId: z.uuid().optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  sortBy: z
    .enum(['name', 'createdAt', 'totalCost', 'actualSalePrice', 'valuePerPrintHour', 'profitPerPrintHour', 'printStatus', 'filamentGrams', 'duration', 'suggestedSale'])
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

/** order = encomenda de um cliente; stock = produtos impressos para ter em stock. */
export const ORDER_KINDS = ['order', 'stock'] as const;
export type OrderKind = (typeof ORDER_KINDS)[number];

/** Um stock só passa por «em impressão» e «em stock» (ready). */
export const STOCK_STATUSES = ['printing', 'ready'] as const satisfies readonly OrderStatus[];
export const STOCK_STATUS_LABELS: Record<(typeof STOCK_STATUSES)[number], string> = {
  printing: 'Em impressão',
  ready: 'Em stock',
};
/** Nome do estado conforme seja encomenda ou stock. */
export const statusLabel = (status: OrderStatus, kind: OrderKind = 'order'): string =>
  kind === 'stock' && (status === 'printing' || status === 'ready') ? STOCK_STATUS_LABELS[status] : ORDER_STATUS_LABELS[status];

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
  /**
   * Produto em stock de onde saem as unidades (só em encomendas). Não leva bobinas: o produto já
   * está impresso e o custo é o do stock.
   */
  stockItemId: z.uuid().nullish(),
  productId: z.uuid('Selecione um produto.'),
  quantity: z.number().int('Quantidade inteira.').min(1, 'A quantidade mínima é 1.').max(10_000, 'Quantidade demasiado elevada.').default(1),
  /** Preço unitário praticado (por omissão o preço do produto; editável para descontos). */
  unitPriceCents: money('O preço'),
  /** Valor final da linha (ex.: com desconto). Quando indicado, o preço unitário é calculado a partir dele. */
  lineTotalCents: money('O valor final').nullish(),
  /** Extras do produto que esta encomenda não leva (ids dos custos): são descontados no custo da linha. */
  excludedExtras: z.array(z.uuid()).max(50).default([]),
  /** Notas/observações deste produto nesta encomenda (independentes das notas da encomenda). */
  notes: optionalText(2000),
  /**
   * Bobinas de cada filamento do produto (pela mesma ordem). Para cada filamento, as gramas das
   * bobinas somam as gramas do produto × quantidade; se uma bobina não chegar, junta-se outra.
   * Só pode faltar nas linhas antigas (anteriores às bobinas na encomenda), que ficam como estão.
   */
  filaments: z
    .array(
      z.object({
        spools: z
          .array(z.object({ spoolId: z.uuid('Escolha a bobina.'), grams: filamentGrams('As gramas da bobina') }))
          .min(1, 'Escolha a bobina.')
          .max(10, 'Máximo de 10 bobinas por filamento.')
          .refine((v) => new Set(v.map((s) => s.spoolId)).size === v.length, 'A mesma bobina foi escolhida duas vezes.'),
      }),
    )
    .max(MAX_FILAMENTS)
    .nullish(),
});
export type OrderItemInput = z.input<typeof orderItemInputSchema>;

/** Custo adicional escolhido numa encomenda/venda (custo de Custos + quantidade usada). */
export const orderCostInputSchema = z.object({
  costId: z.uuid('Custo inválido.'),
  quantity: z
    .number({ error: 'Indique a quantidade.' })
    .positive('A quantidade tem de ser maior que 0.')
    .max(10_000, 'Quantidade demasiado elevada.')
    .refine((v) => Math.abs(v * 1e6 - Math.round(v * 1e6)) < 1e-6, 'No máximo 6 casas decimais.')
    .default(1),
  /** Preço por unidade (cêntimos) alterado nesta encomenda/venda; omitido = preço do custo em Custos. */
  unitCostCents: z
    .number({ error: 'Indique o custo unitário.' })
    .min(0, 'O custo unitário não pode ser negativo.')
    .max(100_000_000, 'Custo unitário demasiado elevado.')
    .refine((v) => maxDecimals(v, 6), 'No máximo 6 casas decimais.')
    .nullish(),
});
export type OrderCostInput = z.input<typeof orderCostInputSchema>;

const orderCostsListSchema = z
  .array(orderCostInputSchema)
  .max(50, 'Demasiados custos.')
  .default([])
  .refine((list) => new Set(list.map((c) => c.costId)).size === list.length, 'O mesmo custo aparece duas vezes.');

export const orderInputSchema = z
  .object({
    kind: z.enum(ORDER_KINDS).default('order'),
    customerName: z.string().trim().max(160, 'Máximo 160 caracteres.').default(''),
    /** Obrigatório nas encomendas; ignorado num stock. */
    contactSource: z.enum(CONTACT_SOURCES, { error: 'Indique a fonte de contacto.' }).nullish(),
    orderDate: z.iso.date('Data inválida.'),
    notes: optionalText(2000),
    /** Custos adicionais da encomenda (como os extras do produto, mas para toda a encomenda). */
    costs: orderCostsListSchema,
    items: z.array(orderItemInputSchema).min(1, 'Adicione pelo menos um produto.').max(200, 'Demasiados produtos.'),
  })
  .superRefine((v, ctx) => {
    // Os produtos em stock criam-se e corrigem-se na página Stock (/api/stock/items)
    if (v.kind === 'stock') {
      ctx.addIssue({ code: 'custom', path: ['kind'], message: 'O stock cria-se na página Stock.' });
      return;
    }
    if (!v.customerName) ctx.addIssue({ code: 'custom', path: ['customerName'], message: 'O nome do cliente é obrigatório.' });
    if (!v.contactSource) ctx.addIssue({ code: 'custom', path: ['contactSource'], message: 'Indique a fonte de contacto.' });
  });
export type OrderInput = z.input<typeof orderInputSchema>;

export const directSaleInputSchema = z.object({
  customerName: z.string().trim().min(1, 'O nome do cliente é obrigatório.').max(160, 'Máximo 160 caracteres.'),
  contactSource: z.enum(CONTACT_SOURCES, { error: 'Indique a fonte de contacto.' }),
  orderDate: z.iso.date('Data inválida.'),
  paid: z.boolean().default(true),
  notes: optionalText(2000),
  /** Custos adicionais da venda (somam ao custo de produção). */
  costs: orderCostsListSchema,
  items: z.array(z.object({
    stockItemId: z.uuid('Selecione um produto em stock.'),
    quantity: z.number().int().min(1).max(10_000),
    unitPriceCents: money('O preço'),
    notes: optionalText(2000),
  })).min(1, 'Adicione pelo menos um produto.').max(200, 'Demasiados produtos.'),
});
export type DirectSaleInput = z.input<typeof directSaleInputSchema>;

/**
 * Editar uma venda: as linhas com `id` são as da venda (pode mudar a quantidade e o preço; o que sai
 * volta ao stock); as linhas com `stockItemId` são produtos novos, tirados do stock.
 */
export const saleUpdateInputSchema = directSaleInputSchema.omit({ paid: true }).extend({
  items: z.array(z.object({
    id: z.uuid('Linha inválida.').optional(),
    stockItemId: z.uuid('Selecione um produto em stock.').optional(),
    quantity: z.number().int().min(1).max(10_000),
    unitPriceCents: money('O preço'),
    notes: optionalText(2000),
  }).refine((item) => !!item.id !== !!item.stockItemId, 'Cada linha é da venda (id) ou nova do stock (stockItemId).'))
    .min(1, 'Adicione pelo menos um produto.').max(200, 'Demasiados produtos.'),
});
export type SaleUpdateInput = z.input<typeof saleUpdateInputSchema>;

export const orderItemNotesSchema = z.object({
  notes: optionalText(2000),
});
export type OrderItemNotesInput = z.input<typeof orderItemNotesSchema>;

/** Atualiza os custos adicionais de uma encomenda/venda. */
export const orderCostsSchema = z.object({
  costs: orderCostsListSchema,
});
export type OrderCostsInput = z.input<typeof orderCostsSchema>;

export const orderItemPrintedSchema = z.object({
  printed: z.boolean({ error: 'Indique true ou false.' }),
  source: z.enum(['new', 'stock']).optional(),
});

export const orderStatusInputSchema = z.object({
  status: z.enum(ORDER_STATUSES, { error: 'Estado inválido. Valores permitidos: pending, printing, ready, sold.' }),
  paid: z.boolean().optional(),
  stockQuantities: z.array(z.object({ itemId: z.uuid(), quantity: z.number().int().min(0) })).max(200).optional(),
});

export const orderListQuerySchema = z.object({
  /** Encomendas (por omissão) ou stocks. */
  kind: z.enum(ORDER_KINDS).default('order'),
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

/** Produtos em stock (por vender) para escolher numa encomenda. */
export const stockAvailableQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(20),
});
export type StockAvailableQuery = z.input<typeof stockAvailableQuerySchema>;

/** Tabela «Produtos em stock»: pesquisa e paginação. */
export const stockListQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  /** true = tira o que está pedido por encomendas: só o que sobra fica (quantidades livres). */
  available: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
});
export type StockListQuery = z.input<typeof stockListQuerySchema>;

/**
 * Ajustar a quantidade de um produto em stock: +N imprime mais (bobinas das mesmas cores, gastas
 * já); também pode registar peças existentes sem consumo de bobina. −N retira unidades.
 */
export const stockAdjustSchema = z
  .object({
    delta: z.number({ error: 'Indique a quantidade.' }).int('Quantidade inteira.').min(-10_000).max(10_000).refine((v) => v !== 0, 'A quantidade não pode ser 0.'),
    filaments: orderItemInputSchema.shape.filaments,
    existing: z.boolean().optional(),
  })
  .refine((v) => v.delta < 0 || v.existing || (v.filaments?.length ?? 0) > 0, { path: ['filaments'], message: 'Escolha as bobinas de cada filamento.' })
  .refine((v) => !v.existing || (v.delta > 0 && (v.filaments?.length ?? 0) === 0), { path: ['existing'], message: 'Peças existentes não consomem bobinas.' });
export type StockAdjustInput = z.input<typeof stockAdjustSchema>;

const stockQuantity = z.number({ error: 'Indique a quantidade.' }).int('Quantidade inteira.').min(1, 'A quantidade mínima é 1.').max(10_000, 'Quantidade demasiado elevada.');
const stockFilaments = orderItemInputSchema.shape.filaments.refine((v) => (v?.length ?? 0) > 0, 'Escolha as bobinas de cada filamento.');

/**
 * Pôr um produto no stock: por cada cor (bobinas de cada filamento), quantas unidades há. O
 * filamento é descontado das bobinas; a mesma cor de um produto já em stock junta-se a ele.
 */
export const stockCreateSchema = z.object({
  productId: z.uuid('Selecione um produto.'),
  entries: z
    .array(z.object({ quantity: stockQuantity, filaments: stockFilaments }))
    .min(1, 'Indique pelo menos uma cor.')
    .max(50, 'Demasiadas cores.'),
});
export type StockCreateInput = z.input<typeof stockCreateSchema>;

/**
 * Corrigir um produto em stock (quantidade e bobinas/cor). As bobinas acertam-se: devolve-se o
 * filamento das unidades que lá estavam e desconta-se o das novas. Uma redução mantém o custo de
 * produção salvo pedido em contrário.
 */
export const stockEditSchema = z.object({ quantity: stockQuantity, filaments: stockFilaments });
export type StockEditInput = z.input<typeof stockEditSchema>;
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
