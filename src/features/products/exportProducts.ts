import type { ProductDto, ProductListDto, ProductListQuery } from '../../contract';
import { formatDimensions } from '../../lib/format';
import { api } from '../../services/api';

/**
 * Produtos a exportar: todos (conforme «incluir B2B») ou só os de um catálogo (e, se indicado,
 * de um grupo desse catálogo). Percorre todas as páginas.
 */
export async function loadProductsForExport(
  includeB2B: boolean,
  list: (query: ProductListQuery) => Promise<ProductListDto> = api.products.list,
  scope: { catalogId?: string; groupId?: string } = {},
): Promise<ProductDto[]> {
  const products: ProductDto[] = [];
  const ids = new Set<string>();
  const pageSize = 200;
  let total: number | undefined;

  for (let page = 1; total === undefined || products.length < total; page++) {
    const result = await list({
      page,
      pageSize,
      sortBy: 'name',
      sortDir: 'asc',
      includeB2B,
      ...(scope.catalogId ? { catalogId: scope.catalogId } : {}),
      ...(scope.catalogId && scope.groupId ? { groupId: scope.groupId } : {}),
    });
    if (total !== undefined && result.total !== total) {
      throw new Error('A lista de produtos foi alterada durante a exportação. Tente novamente.');
    }
    total = result.total;
    for (const product of result.items) {
      if (ids.has(product.id)) {
        throw new Error('A lista de produtos foi alterada durante a exportação. Tente novamente.');
      }
      ids.add(product.id);
      products.push(product);
    }
    if (result.items.length === 0 && products.length < total) {
      throw new Error('Não foi possível carregar todos os produtos. Tente novamente.');
    }
  }
  return products;
}

/**
 * Nome do ficheiro CSV da exportação. O gerador do catálogo (gerar_catalogo.py) espera sempre o
 * mesmo nome: a organização fica dentro do próprio ficheiro.
 */
export const EXPORT_FILE_NAME = 'produtos.csv';

export function exportFileName(_scope: { catalogName?: string; groupName?: string } = {}): string {
  return EXPORT_FILE_NAME;
}

/**
 * CSV pronto para o gerador do catálogo (docs-catalogo/produtos_example.csv): uma linha de título
 * por grupo, com o nome do grupo na 1.ª coluna e as restantes vazias (`Arvores;;;`), seguida dos
 * produtos desse grupo. A 1.ª linha é o cabeçalho fixo.
 *
 * `sectionOf` diz a que grupo pertence cada produto (para a exportação por catálogo usa-se o
 * grupo escolhido no catálogo; para todos os produtos, o nome do catálogo onde está, ou o próprio
 * nome do produto quando não tem catálogo). Produtos do mesmo grupo ficam juntos e pela ordem em
 * que aparecem (a lista já vem ordenada por nome).
 */
export function productsCsv(products: ProductDto[], sectionOf?: (p: ProductDto) => string | null): string {
  const escape = (value: string) => {
    const safe = /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value;
    return /[;"\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
  };
  const price = (cents: number | null) =>
    cents === null ? '' : (cents / 100).toLocaleString('pt-PT', { useGrouping: false, maximumFractionDigits: 2 });
  const header = ['Nome', 'Tamanho (C × L × A)', 'Preço de venda (€)', 'URL da imagem'];
  const rows: string[][] = [header];

  // Agrupa pela secção mantendo a ordem de entrada dos grupos e dos produtos
  const groups = new Map<string, ProductDto[]>();
  for (const p of products) {
    const section = (sectionOf?.(p) ?? p.name).trim() || p.name;
    const list = groups.get(section) ?? [];
    list.push(p);
    groups.set(section, list);
  }
  // Linha de título do grupo: `Grupo;;;` (as restantes colunas vazias, para não parecer um produto)
  const sectionRow = (name: string) => [escape(name), '', '', ''];
  for (const [section, list] of groups) {
    rows.push(sectionRow(section));
    for (const p of list) {
      rows.push([
        escape(p.name),
        escape(p.dimensions ? formatDimensions(p.dimensions) : ''),
        escape(price(p.actualSalePriceCents)),
        escape(p.imageRef ?? ''),
      ]);
    }
  }
  return `\uFEFF${rows.map((row) => row.join(';')).join('\r\n')}\r\n`;
}
