import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, ws: false }, appType: 'custom' });
after(() => vite.close());
const { DashboardPage } = await vite.ssrLoadModule('/src/features/dashboard/DashboardPage.tsx');
const { initialStockQuantities, validStockQuantities } = await vite.ssrLoadModule('/src/features/orders/useOrderActions.tsx');
const { StockAdjustDialog } = await vite.ssrLoadModule('/src/features/stock/StockAdjustDialog.tsx');
const { StockPage } = await vite.ssrLoadModule('/src/features/stock/StockPage.tsx');
const { DirectSaleDialog } = await vite.ssrLoadModule('/src/features/sales/DirectSaleDialog.tsx');
const { OrdersByProduct } = await vite.ssrLoadModule('/src/features/orders/OrdersPage.tsx');
const { OrderDetailPage } = await vite.ssrLoadModule('/src/features/orders/OrderDetailPage.tsx');
const { availableSpoolOptions, hasSpoolProblems } = await vite.ssrLoadModule('/src/features/orders/LineFilaments.tsx');
const { ToastProvider } = await vite.ssrLoadModule('/src/components/toast.tsx');

test('dashboard distingue vendas realizadas, stock, despesas e eletricidade parcial', () => {
  const client = new QueryClient();
  client.setQueryData(['dashboard'], {
    productCount: 0,
    unpaidOrders: 2,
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
    persons: [],
    recentSettlements: [],
  });

  const html = renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
    React.createElement(MemoryRouter, null, React.createElement(DashboardPage))));
  for (const text of ['Encomendas por pagar', 'Saldo estimado', 'Total realizado', 'Custo de produção', 'Falta para break-even', 'eletricidade estimada é parcial', 'Processamento e stock estimados não incluídos', 'Valores por pessoa', 'Abates recentes']) {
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
  for (const text of ['Nova venda', 'Cliente', 'Pesquisar produto em stock', 'Registar venda', 'Já foi paga', 'Ainda falta pagamento']) assert.ok(html.includes(text), text);
});

test('uma venda já paga pode ser marcada como por pagar no detalhe', () => {
  const client = new QueryClient();
  client.setQueryData(['orders', 'detail', 'sale'], {
    id: 'sale', number: 1, kind: 'order', status: 'sold', paid: true, customerName: 'Cliente',
    orderDate: '2026-12-01', contactSource: 'in_person', items: [], printedCount: 0, itemCount: 0,
    totalCents: 1000, costCents: 500, profitCents: 500, createdAt: '2026-12-01T00:00:00Z',
    readyAt: null, soldAt: '2026-12-01T00:00:00Z', notes: null, costs: [], extraCostsCents: 0,
  });
  const html = renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
    React.createElement(MemoryRouter, { initialEntries: ['/encomendas/sale'] },
      React.createElement(ToastProvider, null, React.createElement(Routes, null,
        React.createElement(Route, { path: '/encomendas/:id', element: React.createElement(OrderDetailPage) }))))));
  assert.ok(html.includes('Marcar como por pagar'));
  // A venda pode ser eliminada a partir do detalhe
  assert.ok(html.includes('Eliminar venda'));
});

test('detalhe mostra as notas de cada produto e permite editá-las enquanto não está vendida', () => {
  const order = {
    id: 'pending', number: 7, kind: 'order', status: 'printing', paid: true, customerName: 'Cliente',
    orderDate: '2026-12-01', contactSource: 'in_person', printedCount: 0, itemCount: 2,
    totalCents: 1800, costCents: 500, profitCents: 1300, createdAt: '2026-12-01T00:00:00Z',
    readyAt: null, soldAt: null, notes: 'nota da encomenda',
    items: [
      { id: 'a', productId: 'p1', productName: 'Pinha', productImageUrl: null, quantity: 1, unitPriceCents: 800, unitCostCents: 200, lineCostCents: 200, catalogPriceCents: 800, lineTotalCents: 800, extras: [], filaments: null, baseUnitCostCents: null, stockItemId: null, stockColors: null, notes: 'cor preta', printed: false, printedAt: null },
      { id: 'b', productId: 'p2', productName: 'Vaso', productImageUrl: null, quantity: 1, unitPriceCents: 1000, unitCostCents: 300, lineCostCents: 300, catalogPriceCents: 1000, lineTotalCents: 1000, extras: [], filaments: null, baseUnitCostCents: null, stockItemId: null, stockColors: null, notes: null, printed: false, printedAt: null },
    ],
  };
  const client = new QueryClient();
  client.setQueryData(['orders', 'detail', 'pending'], order);
  const render = () => renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
    React.createElement(MemoryRouter, { initialEntries: ['/encomendas/pending'] },
      React.createElement(ToastProvider, null, React.createElement(Routes, null,
        React.createElement(Route, { path: '/encomendas/:id', element: React.createElement(OrderDetailPage) }))))));
  const html = render();
  assert.ok(html.includes('cor preta'));
  assert.ok(html.includes('nota da encomenda'));
  assert.ok(html.includes('Editar notas de Pinha'));
  assert.ok(html.includes('Adicionar notas a Vaso'));
  client.setQueryData(['orders', 'detail', 'pending'], { ...order, status: 'sold', items: order.items.map((item) => ({ ...item, printed: true })) });
  const soldHtml = render();
  assert.ok(soldHtml.includes('cor preta'));
  assert.ok(!soldHtml.includes('Editar notas de Pinha'));
});

test('detalhe mostra os custos adicionais da encomenda e o custo total', () => {
  const order = {
    id: 'with-costs', number: 9, kind: 'order', status: 'ready', paid: true, customerName: 'Cliente',
    orderDate: '2026-12-01', contactSource: 'in_person', printedCount: 1, itemCount: 1,
    totalCents: 1200, costCents: 700, profitCents: 500, extraCostsCents: 150, createdAt: '2026-12-01T00:00:00Z',
    readyAt: null, soldAt: null, notes: null,
    costs: [{ costId: 'c1', name: 'Caixa', quantity: 2, unitCostCents: 50 }, { costId: 'c2', name: 'Fita', quantity: 1, unitCostCents: 50 }],
    items: [],
  };
  const client = new QueryClient();
  client.setQueryData(['orders', 'detail', 'with-costs'], order);
  const html = renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
    React.createElement(MemoryRouter, { initialEntries: ['/encomendas/with-costs'] },
      React.createElement(ToastProvider, null, React.createElement(Routes, null,
        React.createElement(Route, { path: '/encomendas/:id', element: React.createElement(OrderDetailPage) }))))));
  assert.ok(html.includes('Custos adicionais'));
  assert.ok(html.includes('Caixa × 2'));
  assert.ok(html.includes('Custo total'));
  assert.ok(html.includes('Custo de produção'));
});

test('nota do produto aparece à frente das cores na listagem', async () => {
  const { OrderItemsChecklist } = await vite.ssrLoadModule('/src/features/orders/OrderItemsChecklist.tsx');
  const order = {
    id: 'list', number: 8, kind: 'order', status: 'printing', paid: true, customerName: 'Cliente',
    orderDate: '2026-12-01', contactSource: 'in_person', printedCount: 0, itemCount: 1,
    totalCents: 800, costCents: 200, profitCents: 600, createdAt: '2026-12-01T00:00:00Z',
    readyAt: null, soldAt: null, notes: null,
    items: [{
      id: 'a', productId: 'p1', productName: 'Pinha', productImageUrl: null, quantity: 1, unitPriceCents: 800, unitCostCents: 200,
      lineCostCents: 200, catalogPriceCents: 800, lineTotalCents: 800, extras: [], filaments: null, baseUnitCostCents: null,
      stockItemId: 'stock-1', stockColors: [{ name: 'PLA Azul', colorHex: '#0055FF' }, { name: 'PLA Branco', colorHex: '#FFFFFF' }],
      notes: 'Gravar nome', printed: true, printedAt: null,
    }],
  };
  const html = renderToStaticMarkup(React.createElement(QueryClientProvider, { client: new QueryClient() },
    React.createElement(MemoryRouter, null, React.createElement(ToastProvider, null,
      React.createElement(OrderItemsChecklist, { order, dense: true })))));
  const colorsAt = html.indexOf('aria-label="Cores:');
  const notesAt = html.indexOf('data-item-notes');
  assert.ok(colorsAt > -1, 'cores presentes');
  assert.ok(notesAt > -1, 'nota do produto presente');
  assert.ok(notesAt > colorsAt, 'nota depois das cores');
  assert.match(html.slice(notesAt, notesAt + 520), /Gravar nome/);
});

test('lista de encomendas mostra as notas da encomenda antes dos produtos', async () => {
  const { OrdersPage, OrderListDetails } = await vite.ssrLoadModule('/src/features/orders/OrdersPage.tsx');
  // As linhas da tabela só existem com o ecrã largo (como no computador)
  const prevMatchMedia = globalThis.matchMedia;
  globalThis.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  try {
  const order = {
    id: 'o1', number: 12, kind: 'order', inventoryFlow: true, customerName: 'Ana', contactSource: 'instagram',
    orderDate: '2026-12-01', status: 'pending', paid: true, notes: 'Entregar até sexta', costs: [], extraCostsCents: 0,
    itemCount: 1, printedCount: 0, totalCents: 800, costCents: 200, profitCents: 600,
    createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', readyAt: null, soldAt: null,
    items: [{ id: 'i1', productId: 'p1', productName: 'Pinha', productImageUrl: null, quantity: 1, unitPriceCents: 800, unitCostCents: 200, lineCostCents: 200, catalogPriceCents: 800, lineTotalCents: 800, extras: [], filaments: null, baseUnitCostCents: null, stockItemId: null, stockColors: null, notes: null, printed: false, printedAt: null }],
  };
  const client = new QueryClient();
  client.setQueryData(['orders', 'list', { status: undefined, from: undefined, to: undefined, sortBy: 'orderDate', sortDir: 'desc', page: 1, pageSize: 25 }], {
    items: [order], total: 1, unpaidCount: 0, unpaidCents: 0, page: 1, pageSize: 25,
    statusCounts: { pending: 1, printing: 0, ready: 0, sold: 0 },
    totalCents: 800, statusTotalCents: { pending: 800, printing: 0, ready: 0, sold: 0 },
  });
  const html = renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
    React.createElement(MemoryRouter, { initialEntries: ['/encomendas'] },
      React.createElement(ToastProvider, null, React.createElement(Routes, null,
        React.createElement(Route, { path: '/encomendas', element: React.createElement(OrdersPage) }))))));
  // Na lista a tabela só aparece com ecrã largo: o bloco das notas + produtos é testado diretamente
  const details = renderToStaticMarkup(React.createElement(QueryClientProvider, { client: new QueryClient() },
    React.createElement(MemoryRouter, null, React.createElement(ToastProvider, null,
      React.createElement(OrderListDetails, { order })))));
  const notesAt = details.indexOf('Notas da encomenda');
  const productAt = details.indexOf('Pinha');
  assert.ok(notesAt > -1, 'notas da encomenda presentes');
  assert.ok(productAt > -1, 'produtos presentes');
  assert.ok(notesAt < productAt, 'notas antes dos produtos');
  assert.ok(details.includes('Entregar até sexta'));
  // Sem notas, os produtos aparecem logo
  const noNotes = renderToStaticMarkup(React.createElement(QueryClientProvider, { client: new QueryClient() },
    React.createElement(MemoryRouter, null, React.createElement(ToastProvider, null,
      React.createElement(OrderListDetails, { order: { ...order, notes: null } })))));
  assert.ok(!noNotes.includes('Notas da encomenda'));
  assert.ok(noNotes.includes('Pinha'));
  void OrdersPage; void html;
  } finally {
    globalThis.matchMedia = prevMatchMedia;
  }
});

test('vista por produto apresenta quantidade e ligação de cada encomenda', () => {
  const groups = [{
    productId: 'product', productName: 'Pinha', productImageUrl: null, totalQuantity: 3,
    lines: [
      { orderId: 'first', orderNumber: 1, customerName: 'Ana', orderDate: '2026-12-01', status: 'pending', item: { id: 'a', quantity: 2, printed: false, filaments: null, stockColors: null } },
      { orderId: 'second', orderNumber: 2, customerName: 'Bruno', orderDate: '2026-12-02', status: 'ready', item: { id: 'b', quantity: 1, printed: true, filaments: null, stockColors: null } },
    ],
  }];
  // A linha pode ser marcada como impressa: precisa do cliente de queries e das notificações
  const html = renderToStaticMarkup(React.createElement(QueryClientProvider, { client: new QueryClient() },
    React.createElement(MemoryRouter, null, React.createElement(ToastProvider, null, React.createElement(OrdersByProduct, { groups })))));
  assert.match(html, /Pinha/);
  assert.match(html, /3 unidades/);
  assert.match(html, /2×/);
  assert.match(html, /1×/);
  assert.match(html, /href="\/encomendas\/first"/);
  assert.match(html, /href="\/encomendas\/second"/);
  assert.match(html, /Por imprimir/);
  assert.match(html, /Impresso/);
});

test('seletor de stock inclui bobinas ativas vazias e concluídas (que são reabertas ao usar)', () => {
  const activeEmpty = { id: 'empty', name: 'Bobina vazia ativa', colorHex: null, isActive: true, currentStockGrams: 0 };
  const inactiveEmpty = { id: 'inactive', name: 'Bobina concluída', colorHex: null, isActive: false, currentStockGrams: 0 };
  const activeFull = { id: 'full', name: 'Bobina com filamento', colorHex: null, isActive: true, currentStockGrams: 100 };
  const options = [activeEmpty, inactiveEmpty, activeFull];
  const available = (id) => options.find((s) => s.id === id)?.currentStockGrams ?? 0;
  // Ordem: ativas com filamento primeiro, ativas vazias depois, concluídas no fim
  assert.deepEqual(availableSpoolOptions(options, '', new Set(), available, true).map((s) => s.id), ['full', 'empty', 'inactive']);
  assert.deepEqual(availableSpoolOptions(options, '', new Set(), available).map((s) => s.id), ['full', 'inactive']);
  assert.deepEqual(availableSpoolOptions(options, '', new Set(['empty']), available, true).map((s) => s.id), ['full', 'inactive']);
  assert.deepEqual(availableSpoolOptions(options, 'inactive', new Set(), available, true).map((s) => s.id), ['full', 'empty', 'inactive']);
  // Dentro das que têm filamento: mais gramas primeiro
  const lots = { id: 'lots', name: 'Muita', colorHex: null, isActive: true, currentStockGrams: 500 };
  const some = { id: 'some', name: 'Alguma', colorHex: null, isActive: true, currentStockGrams: 50 };
  const all = [lots, activeEmpty, inactiveEmpty, some, activeFull];
  const avail2 = (id) => all.find((s) => s.id === id)?.currentStockGrams ?? 0;
  assert.deepEqual(availableSpoolOptions(all, '', new Set(), avail2, true).map((s) => s.id), ['lots', 'full', 'some', 'empty', 'inactive']);
});

test('stock aceita bobinas escolhidas sem filamento, mas não uma seleção incompleta', () => {
  const short = { need: 50, byId: new Map([['empty', 50]]), missing: 50, incomplete: false, lastAvailable: 0 };
  assert.equal(hasSpoolProblems([short], true), false);
  assert.equal(hasSpoolProblems([short]), true);
  assert.equal(hasSpoolProblems([{ ...short, incomplete: true }], true), true);
});
