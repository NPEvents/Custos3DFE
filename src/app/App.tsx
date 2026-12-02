import { Button } from '@mui/material';
import { createBrowserRouter, Link, RouterProvider } from 'react-router-dom';
import { EmptyState } from '../components/ui';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { FilamentsPage } from '../features/filaments/FilamentsPage';
import { PrintersPage } from '../features/printers/PrintersPage';
import { ProductDetailPage } from '../features/products/ProductDetailPage';
import { ProductFormPage } from '../features/products/ProductFormPage';
import { ProductsPage } from '../features/products/ProductsPage';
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
      { path: '/produtos/:id/editar', element: <ProductFormPage /> },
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
