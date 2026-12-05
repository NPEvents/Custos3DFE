import type { SheetData } from 'write-excel-file/browser';
import type { ProductDto, ProductListDto, ProductListQuery } from '../../contract';
import { formatDimensions } from '../../lib/format';
import { api } from '../../services/api';

export async function loadProductsForExport(
  includeB2B: boolean,
  list: (query: ProductListQuery) => Promise<ProductListDto> = api.products.list,
): Promise<ProductDto[]> {
  const products: ProductDto[] = [];
  const ids = new Set<string>();
  const pageSize = 200;
  let total: number | undefined;

  for (let page = 1; total === undefined || products.length < total; page++) {
    const result = await list({ page, pageSize, sortBy: 'name', sortDir: 'asc', includeB2B });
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

export function productsCsv(products: ProductDto[]): string {
  const escape = (value: string) => {
    const safe = /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  const rows = [
    ['Nome', 'Tamanho (C × L × A)', 'Preço de venda (€)', 'URL do modelo', 'URL da imagem'],
    ...products.map((p) => [
      p.name,
      p.dimensions ? formatDimensions(p.dimensions) : '',
      p.actualSalePriceCents === null ? '' : (p.actualSalePriceCents / 100).toFixed(2).replace('.', ','),
      p.modelUrl ?? '',
      p.imageRef ?? '',
    ]),
  ];
  return `\uFEFF${rows.map((row) => row.map(escape).join(';')).join('\r\n')}\r\n`;
}

export function productsSheetData(products: ProductDto[]): SheetData {
  return [
    ['Nome', 'Tamanho (C × L × A)', 'Preço de venda (€)', 'URL do modelo', 'URL da imagem'],
    ...products.map((p) => [
      p.name,
      p.dimensions ? formatDimensions(p.dimensions) : null,
      p.actualSalePriceCents === null ? null : { value: p.actualSalePriceCents / 100, format: '#,##0.00' },
      p.modelUrl,
      p.imageRef,
    ]),
  ];
}
