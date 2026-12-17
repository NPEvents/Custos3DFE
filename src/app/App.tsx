import { Button } from '@mui/material';
import { createBrowserRouter, Link, RouterProvider } from 'react-router-dom';
import { EmptyState } from '../components/ui';
import { CalculatorPage } from '../features/calculator/CalculatorPage';
import { CatalogsPage } from '../features/catalogs/CatalogsPage';
import { CostsPage } from '../features/costs/CostsPage';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { FilamentsPage } from '../features/filaments/FilamentsPage';
import { PrintersPage } from '../features/printers/PrintersPage';
import { ProductDetailPage } from '../features/products/ProductDetailPage';
import { ProductFormPage } from '../features/products/ProductFormPage';
import { ProductsPage } from '../features/products/ProductsPage';
import { OrderDetailPage } from '../features/orders/OrderDetailPage';
import { OrderFormPage } from '../features/orders/OrderFormPage';
import { OrdersPage } from '../features/orders/OrdersPage';
import { SalesPage } from '../features/sales/SalesPage';
import { StockPage } from '../features/stock/StockPage';
import { PersonsPage } from '../features/persons/PersonsPage';
import { SalesSettingsPage } from '../features/settings/SalesSettingsPage';
import { Layout } from './Layout';
import SearchOffRounded from '@mui/icons-material/SearchOffRounded';

function NotFound() {
  return (
    <EmptyState
      icon={<SearchOffRounded />}
      title="Página não encontrada"
      description="O endereço que abriu não existe."
      action={
        <Button variant="contained" component={Link} to="/">
          Ir para o Dashboard
        </Button>
      }
    />
  );
}

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <DashboardPage /> },
      { path: '/produtos', element: <ProductsPage /> },
      { path: '/produtos/novo', element: <ProductFormPage /> },
      { path: '/produtos/:id', element: <ProductDetailPage /> },
      { path: '/produtos/:id/duplicar', element: <ProductFormPage duplicate /> },
      { path: '/produtos/:id/editar', element: <ProductFormPage /> },
      { path: '/encomendas', element: <OrdersPage /> },
      { path: '/encomendas/nova', element: <OrderFormPage /> },
      { path: '/encomendas/:id', element: <OrderDetailPage /> },
      { path: '/encomendas/:id/editar', element: <OrderFormPage /> },
      { path: '/stock', element: <StockPage /> },
      { path: '/vendas', element: <SalesPage /> },
      { path: '/custos', element: <CostsPage /> },
      { path: '/parametros/pessoas', element: <PersonsPage /> },
      { path: '/parametros/pessoas/:id', element: <PersonsPage /> },
      { path: '/catalogos', element: <CatalogsPage /> },
      { path: '/calculadora', element: <CalculatorPage /> },
      { path: '/parametros/impressoras', element: <PrintersPage /> },
      { path: '/parametros/filamentos', element: <FilamentsPage /> },
      { path: '/parametros/venda', element: <SalesSettingsPage /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]);

export function App() {
  return <RouterProvider router={router} />;
}
