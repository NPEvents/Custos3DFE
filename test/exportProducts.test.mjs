import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true }, appType: 'custom' });
after(() => vite.close());
const { loadProductsForExport, productsCsv } = await vite.ssrLoadModule('/src/features/products/exportProducts.ts');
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

test('CSV segue o formato do catálogo: linha `Grupo;;;` e produtos por baixo, com o link da imagem', () => {
  const csv = productsCsv(
    [
      { name: 'Produto', dimensions: null, actualSalePriceCents: 500, modelUrl: 'https://example.com/modelo', imageRef: 'https://example.com/imagem' },
      { name: '=2+2', dimensions: null, actualSalePriceCents: 1250, modelUrl: null, imageRef: 'https://example.com/a;"b"' },
    ],
    () => 'Arvores',
  );
  assert.equal(
    csv,
    '\uFEFFNome;Tamanho (C × L × A);Preço de venda (€);URL da imagem\r\n' +
      'Arvores;;;\r\n' +
      'Produto;;5;https://example.com/imagem\r\n' +
      `'=2+2;;12,5;"https://example.com/a;""b"""` +
      '\r\n',
  );
  // Produtos juntos pelo grupo, cada grupo com a sua linha de título; sem grupo, uma secção por produto
  const byGroup = productsCsv(
    [
      { name: 'Pinheiro', dimensions: null, actualSalePriceCents: 500, imageRef: null },
      { name: 'Bola', dimensions: null, actualSalePriceCents: 300, imageRef: null },
      { name: 'Estrela', dimensions: null, actualSalePriceCents: 200, imageRef: null },
    ],
    (p) => ({ Pinheiro: 'Arvores', Estrela: 'Arvores', Bola: 'Enfeites' })[p.name],
  );
  assert.equal(
    byGroup,
    '\uFEFFNome;Tamanho (C × L × A);Preço de venda (€);URL da imagem\r\n' +
      'Arvores;;;\r\n' +
      'Pinheiro;;5;\r\n' +
      'Estrela;;2;\r\n' +
      'Enfeites;;;\r\n' +
      'Bola;;3;\r\n',
  );
  // Produto sem catálogo: o próprio nome abre a secção
  const noGroups = productsCsv([{ name: 'Sozimho', dimensions: null, actualSalePriceCents: 100, imageRef: null }]);
  assert.equal(
    noGroups,
    '\uFEFFNome;Tamanho (C × L × A);Preço de venda (€);URL da imagem\r\n' + 'Sozimho;;;\r\n' + 'Sozimho;;1;\r\n',
  );
});

test('exporta só os produtos de um catálogo (ou grupo) e dá nome ao ficheiro', async () => {
  const { exportFileName } = await vite.ssrLoadModule('/src/features/products/exportProducts.ts');
  const queries = [];
  const result = await loadProductsForExport(false, async (query) => {
    queries.push(query);
    return { items: [{ id: 'p1' }], total: 1 };
  }, { catalogId: 'cat-1', groupId: 'grp-1' });
  assert.deepEqual(result, [{ id: 'p1' }]);
  assert.deepEqual(queries, [{ page: 1, pageSize: 200, sortBy: 'name', sortDir: 'asc', includeB2B: false, catalogId: 'cat-1', groupId: 'grp-1' }]);
  // Sem catálogo: comportamento atual (todos os produtos)
  queries.length = 0;
  await loadProductsForExport(false, async (query) => {
    queries.push(query);
    return { items: [], total: 0 };
  });
  assert.equal('catalogId' in queries[0], false);
  // O ficheiro tem sempre o mesmo nome (a organização vai lá dentro)
  assert.equal(exportFileName(), 'produtos.csv');
  assert.equal(exportFileName({ catalogName: 'Natal 2026' }), 'produtos.csv');
  assert.equal(exportFileName({ catalogName: 'Natal', groupName: 'Decoração' }), 'produtos.csv');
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
