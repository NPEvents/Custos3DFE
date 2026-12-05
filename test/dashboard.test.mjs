import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, ws: false }, appType: 'custom' });
after(() => vite.close());
const { DashboardPage } = await vite.ssrLoadModule('/src/features/dashboard/DashboardPage.tsx');
const { initialStockQuantities, validStockQuantities } = await vite.ssrLoadModule('/src/features/orders/useOrderActions.tsx');
const { StockAdjustDialog } = await vite.ssrLoadModule('/src/features/stock/StockAdjustDialog.tsx');
const { StockPage } = await vite.ssrLoadModule('/src/features/stock/StockPage.tsx');
const { DirectSaleDialog } = await vite.ssrLoadModule('/src/features/sales/DirectSaleDialog.tsx');
const { ToastProvider } = await vite.ssrLoadModule('/src/components/toast.tsx');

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

test('adicionar stock oferece registo sem descontar bobina', () => {
  const client = new QueryClient();
  client.setQueryData(['filaments'], []);
  const item = {
    id: 'item', productId: 'product', productName: 'Peça', imageUrl: null, colors: [], quantity: 1,
    unitCostCents: 194, priceCents: 500, filaments: [{ grams: 72 }], usedFilaments: null, extras: [],
    untrackedQuantity: 0, updatedAt: '2026-01-01',
  };
  const theme = createTheme({ components: { MuiModal: { defaultProps: { disablePortal: true } } } });
  const html = renderToStaticMarkup(React.createElement(ThemeProvider, { theme },
    React.createElement(QueryClientProvider, { client },
      React.createElement(ToastProvider, null, React.createElement(StockAdjustDialog, { item, mode: 'add', onClose: () => {} })))));
  assert.ok(html.includes('Peças já existentes, sem descontar bobina'));
});

test('stock apresenta o custo total das unidades em cada linha', () => {
  const client = new QueryClient();
  client.setQueryData(['orders', 'stock-items', 'page', { search: undefined, page: 1, pageSize: 25 }], {
    items: [{ id: 'item', productId: 'product', productName: 'Peça', imageUrl: null, colors: [], quantity: 2, unitCostCents: 194, priceCents: 500, filaments: [], usedFilaments: null, extras: [], untrackedQuantity: 0 }],
    total: 1, totalUnits: 2, totalCostCents: 388, page: 1, pageSize: 25,
  });
  const html = renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
    React.createElement(MemoryRouter, null, React.createElement(ToastProvider, null, React.createElement(StockPage)))));
  assert.ok(html.includes('Custo total'));
  assert.match(html, /1,94\s*€/);
  assert.match(html, /3,88\s*€/);
});

test('venda direta pede cliente e produtos do stock', () => {
  const client = new QueryClient();
  client.setQueryData(['orders', 'stock-items', { search: undefined, limit: 10 }], []);
  const theme = createTheme({ components: { MuiModal: { defaultProps: { disablePortal: true } } } });
  const html = renderToStaticMarkup(React.createElement(ThemeProvider, { theme },
    React.createElement(QueryClientProvider, { client },
      React.createElement(ToastProvider, null, React.createElement(DirectSaleDialog, { onClose: () => {} })))));
  for (const text of ['Nova venda', 'Cliente', 'Pesquisar produto em stock', 'Registar venda']) assert.ok(html.includes(text), text);
});
