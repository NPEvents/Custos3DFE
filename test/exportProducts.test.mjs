import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';
import readExcelFile from 'read-excel-file/node';
import writeExcelFile from 'write-excel-file/node';

const vite = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true }, appType: 'custom' });
after(() => vite.close());
const { loadProductsForExport, productsCsv, productsSheetData } = await vite.ssrLoadModule('/src/features/products/exportProducts.ts');
const { dimensionCmError, dimensionCmToMm, dimensionMmToInput, formatDimensions } = await vite.ssrLoadModule('/src/lib/format.ts');

test('converte centímetros sem alterar a precisão das medidas guardadas em milímetros', () => {
  assert.equal(dimensionMmToInput(120.5), '12,05');
  assert.equal(dimensionCmToMm('12,05'), 120.5);
  assert.equal(dimensionMmToInput(0.1), '0,01');
  assert.equal(dimensionCmToMm('0,01'), 0.1);
  assert.equal(dimensionCmToMm(''), null);
  assert.equal(dimensionCmError('1000'), null);
  assert.match(dimensionCmError('1000,01'), /1 000 cm/);
  assert.match(dimensionCmError('0'), /maior que 0 cm/);
  assert.match(dimensionCmError('1,001'), /2 casas decimais/);
  assert.equal(formatDimensions({ lengthMm: 120.5, widthMm: 0.1, heightMm: null }), '12,05 × 0,01 × — cm');
});

test('exporta todos os produtos de todas as páginas com o filtro B2B escolhido', async () => {
  const products = Array.from({ length: 201 }, (_, id) => ({ id: String(id) }));
  const queries = [];
  const result = await loadProductsForExport(true, async (query) => {
    queries.push(query);
    return { items: products.slice((query.page - 1) * query.pageSize, query.page * query.pageSize), total: products.length };
  });

  assert.deepEqual(result, products);
  assert.deepEqual(queries, [
    { page: 1, pageSize: 200, sortBy: 'name', sortDir: 'asc', includeB2B: true },
    { page: 2, pageSize: 200, sortBy: 'name', sortDir: 'asc', includeB2B: true },
  ]);

  await loadProductsForExport(false, async (query) => {
    assert.equal(query.includeB2B, false);
    return { items: [], total: 0 };
  });
});

test('CSV protege fórmulas, escapa campos e conserva os preços', () => {
  const csv = productsCsv([{ name: '=2+2', dimensions: null, actualSalePriceCents: 1250, modelUrl: 'https://example.com/a;"b"', imageRef: null }]);
  assert.match(csv, /^\uFEFF"Nome";/);
  assert.ok(csv.includes(`"'=2+2";"";"12,50";"https://example.com/a;""b""";""`));
});

test('interrompe a exportação se os produtos mudarem durante a paginação', async () => {
  await assert.rejects(
    loadProductsForExport(false, async ({ page }) => ({
      items: page === 1 ? Array.from({ length: 200 }, (_, id) => ({ id: String(id) })) : [],
      total: page === 1 ? 201 : 200,
    })),
    /alterada durante a exportação/,
  );
});

test('gera um ficheiro Excel com as colunas pedidas, preços e campos opcionais', async () => {
  const rows = productsSheetData([
    {
      name: 'Peça',
      dimensions: { lengthMm: 97, widthMm: 98, heightMm: null },
      actualSalePriceCents: 1250,
      modelUrl: 'https://example.com/modelo',
      imageRef: 'https://drive.google.com/file/d/image/view',
    },
    { name: 'Outra', dimensions: null, actualSalePriceCents: 0, modelUrl: null, imageRef: null },
    { name: 'Sem preço', dimensions: null, actualSalePriceCents: null, modelUrl: null, imageRef: null },
  ]);

  assert.deepEqual(rows, [
    ['Nome', 'Tamanho (C × L × A)', 'Preço de venda (€)', 'URL do modelo', 'URL da imagem'],
    ['Peça', '9,7 × 9,8 × — cm', { value: 12.5, format: '#,##0.00' }, 'https://example.com/modelo', 'https://drive.google.com/file/d/image/view'],
    ['Outra', null, { value: 0, format: '#,##0.00' }, null, null],
    ['Sem preço', null, null, null, null],
  ]);
  const file = await writeExcelFile(rows, { sheet: 'Produtos' }).toBuffer();
  assert.deepEqual(await readExcelFile(file), [{ sheet: 'Produtos', data: [
    ['Nome', 'Tamanho (C × L × A)', 'Preço de venda (€)', 'URL do modelo', 'URL da imagem'],
    ['Peça', '9,7 × 9,8 × — cm', 12.5, 'https://example.com/modelo', 'https://drive.google.com/file/d/image/view'],
    ['Outra', null, 0, null, null],
    ['Sem preço', null, null, null, null],
  ] }]);
});
