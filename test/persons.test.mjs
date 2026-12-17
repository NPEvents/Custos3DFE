import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, ws: false }, appType: 'custom' });
after(() => vite.close());
const { DashboardPage } = await vite.ssrLoadModule('/src/features/dashboard/DashboardPage.tsx');
const { PersonsPage } = await vite.ssrLoadModule('/src/features/persons/PersonsPage.tsx');
const { divideEquallyCents } = await vite.ssrLoadModule('/src/components/PersonSplitField.tsx');
const { ToastProvider } = await vite.ssrLoadModule('/src/components/toast.tsx');

const PERSONS = [
  { id: 'p1', name: 'Nelson', paidTotalCents: 5000, paidToOthersCents: 0, receivedCents: 0, receivableCents: 5000, payableCents: 0, balanceCents: 5000, byCategory: { costsCents: 2000, filamentsCents: 3000, printersCents: 0, electricityCents: 0 } },
  { id: 'p2', name: 'Pedro', paidTotalCents: 1000, paidToOthersCents: 0, receivedCents: 0, receivableCents: 1000, payableCents: 0, balanceCents: 1000, byCategory: { costsCents: 1000, filamentsCents: 0, printersCents: 0, electricityCents: 0 } },
];

test('dividir por igual: a soma é sempre o total (resto no primeiro)', () => {
  assert.deepEqual(divideEquallyCents(1000, ['a', 'b', 'c']), [
    { personId: 'a', amountCents: 334 },
    { personId: 'b', amountCents: 333 },
    { personId: 'c', amountCents: 333 },
  ]);
  const sum = divideEquallyCents(1001, ['a', 'b']).reduce((s, x) => s + x.amountCents, 0);
  assert.equal(sum, 1001);
  assert.deepEqual(divideEquallyCents(500, []), []);
});

test('dashboard mostra no fim o valor que cada pessoa pagou e o saldo', () => {
  const client = new QueryClient();
  client.setQueryData(['dashboard'], {
    productCount: 0, unpaidOrders: 0,
    sales: { soldCents: 0, processingCents: 0, totalCents: 0 },
    profit: { soldCents: 0, processingCents: 0, totalCents: 0 },
    stock: { totalUnits: 0, totalCostCents: 0, estimatedSaleCents: 0, estimatedProfitCents: 0, unpricedUnits: 0 },
    overallCost: { costsCents: 0, printersCents: 0, filamentsCents: 0, productionCents: 0, totalCents: 0 },
    balance: { expensesCents: 0, energyCostCents: 0, receivedCents: 0, balanceCents: 0, breakEvenCents: 0 },
    statusCounts: { pending: 0, successful: 0, failed: 0 }, topProduct: null, recentProducts: [], spools: [], stockAlerts: [],
    persons: PERSONS,
    recentSettlements: [{ id: 's1', fromPersonId: 'p2', fromName: 'Pedro', toPersonId: 'p1', toName: 'Nelson', amountCents: 250, notes: 'MB Way', createdAt: '2026-12-17T10:00:00Z' }],
  });
  const html = renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
    React.createElement(MemoryRouter, null, React.createElement(ToastProvider, null, React.createElement(DashboardPage)))));
  assert.ok(html.includes('Valores por pessoa'), 'secção de pessoas');
  assert.ok(html.includes('Nelson'));
  assert.ok(html.includes('Pedro'));
  assert.ok(html.includes('50,00'), 'total pago pelo Nelson');
  assert.ok(html.includes('Tem a receber'), 'saldo');
  assert.ok(html.includes('Abates recentes'));
  assert.ok(html.includes('Pedro → Nelson'), 'histórico de abates');
  assert.ok(html.includes('MB Way'));
  assert.ok(html.includes('Abater dívida'));
});

test('página de pessoas lista os nomes, totais e o link para o detalhe', () => {
  const client = new QueryClient();
  client.setQueryData(['persons'], PERSONS);
  const html = renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
    React.createElement(MemoryRouter, { initialEntries: ['/parametros/pessoas'] },
      React.createElement(ToastProvider, null, React.createElement(Routes, null, React.createElement(Route, { path: '/parametros/pessoas', element: React.createElement(PersonsPage) }))))));
  for (const text of ['Nelson', 'Pedro', 'Nova pessoa', 'Abater dívida', 'Histórico de abates', '50,00', 'Pago', 'Custos', 'Filamentos', 'Máquinas', 'Eletricidade']) {
    assert.ok(html.includes(text), `falta: ${text}`);
  }
  assert.ok(html.includes('href="/parametros/pessoas/p1"'));
});

test('detalhe de uma pessoa mostra tudo o que ela pagou (com divisão)', () => {
  const client = new QueryClient();
  client.setQueryData(['persons'], PERSONS);
  client.setQueryData(['persons', 'detail', 'p1'], {
    person: PERSONS[0],
    payments: [
      { id: 'c1:p1', category: 'costs', label: 'Saca', amountCents: 600, splitCount: 2, totalItemCents: 1000, sharedWith: [{ personId: 'p2', name: 'Pedro', amountCents: 400 }], reference: null, createdAt: '2026-12-17T10:00:00Z' },
      { id: 'f1:p1', category: 'filaments', label: 'PLA — Bobina 1', amountCents: 3000, splitCount: 1, totalItemCents: 0, sharedWith: [], reference: null, createdAt: '2026-12-16T10:00:00Z' },
    ],
    settlements: [{ id: 's1', fromPersonId: 'p2', fromName: 'Pedro', toPersonId: 'p1', toName: 'Nelson', amountCents: 250, notes: 'MB Way', createdAt: '2026-12-17T10:00:00Z' }],
  });
  const html = renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
    React.createElement(MemoryRouter, { initialEntries: ['/parametros/pessoas/p1'] },
      React.createElement(ToastProvider, null, React.createElement(Routes, null, React.createElement(Route, { path: '/parametros/pessoas/:id', element: React.createElement(PersonsPage) }))))));
  for (const text of ['Nelson', 'Tudo o que esta pessoa pagou', 'Saca', 'PLA — Bobina 1', 'Pedro (4,00', 'Abates em que participou', 'Pedro → Nelson', '6,00', '30,00', '2,50']) {
    assert.ok(html.includes(text), `falta: ${text}`);
  }
});
