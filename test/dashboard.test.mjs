import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, ws: false }, appType: 'custom' });
after(() => vite.close());
const { DashboardPage } = await vite.ssrLoadModule('/src/features/dashboard/DashboardPage.tsx');
const { initialStockQuantities, validStockQuantities } = await vite.ssrLoadModule('/src/features/orders/useOrderActions.tsx');

test('dashboard distingue vendas realizadas, stock, despesas e eletricidade parcial', () => {
  const client = new QueryClient();
  client.setQueryData(['dashboard'], {
    productCount: 0,
    sales: { soldCents: 500, processingCents: 300, totalCents: 500 },
    profit: { soldCents: 200, processingCents: 100, totalCents: 200 },
    stock: { totalUnits: 2, totalCostCents: 345, estimatedSaleCents: 800, estimatedProfitCents: 455, unpricedUnits: 0 },
    overallCost: { costsCents: 100, printersCents: 200, filamentsCents: 300, productionCents: 600, totalCents: 620 },
    balance: { expensesCents: 620, energyCostCents: 20, receivedCents: 500, balanceCents: -120, breakEvenCents: 120 },
    statusCounts: { pending: 0, successful: 0, failed: 0 },
    topProduct: null,
    recentProducts: [],
    spools: [],
    stockAlerts: [],
  });

  const html = renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
    React.createElement(MemoryRouter, null, React.createElement(DashboardPage))));
  for (const text of ['Saldo estimado', 'Total realizado', 'Custo de produção', 'Falta para break-even', 'eletricidade estimada é parcial', 'Processamento e stock estimados não incluídos']) {
    assert.ok(html.includes(text), `Falta no dashboard: ${text}`);
  }
  const expensesCard = html.slice(html.indexOf('Despesas registadas'), html.indexOf('Total de vendas'));
  assert.match(expensesCard, /Stock atual \(não somado às despesas\): 3,45\s*€/);
  assert.match(expensesCard, /6,20\s*€/);
});

test('distribuição da venda respeita stock partilhado e permite escolher impressão direta', () => {
  const items = [
    { itemId: 'a', productName: 'Peça', quantity: 2, available: 3, stockKey: 'blue' },
    { itemId: 'b', productName: 'Peça', quantity: 2, available: 3, stockKey: 'blue' },
    { itemId: 'c', productName: 'Peça', quantity: 1, available: 1, stockKey: 'red' },
  ];
  assert.deepEqual(initialStockQuantities(items), { a: 2, b: 1, c: 1 });
  assert.equal(validStockQuantities(items, { a: 1, b: 2, c: 0 }), true);
  assert.equal(validStockQuantities(items, { a: 2, b: 2, c: 1 }), false);
  assert.equal(validStockQuantities(items, { a: 1, b: -1, c: 1 }), false);
});
