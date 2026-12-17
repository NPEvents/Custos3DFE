import CalculateOutlined from '@mui/icons-material/CalculateOutlined';
import CategoryOutlined from '@mui/icons-material/CategoryOutlined';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import GridViewOutlined from '@mui/icons-material/GridViewOutlined';
import Inventory2Outlined from '@mui/icons-material/Inventory2Outlined';
import LayersOutlined from '@mui/icons-material/LayersOutlined';
import MenuRounded from '@mui/icons-material/MenuRounded';
import PercentRounded from '@mui/icons-material/PercentRounded';
import PaidOutlined from '@mui/icons-material/PaidOutlined';
import PeopleAltOutlined from '@mui/icons-material/PeopleAltOutlined';
import PrintOutlined from '@mui/icons-material/PrintOutlined';
import ReceiptLongOutlined from '@mui/icons-material/ReceiptLongOutlined';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import ShoppingBasketOutlined from '@mui/icons-material/ShoppingBasketOutlined';
import ViewInArOutlined from '@mui/icons-material/ViewInArOutlined';
import {
  Box,
  Breadcrumbs,
  ButtonBase,
  Drawer,
  IconButton,
  Link as MuiLink,
  Stack,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { useIsFetching, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type ReactElement } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { tokens } from '../theme/theme';

interface NavItem {
  to: string;
  label: string;
  icon: ReactElement;
  end?: boolean;
}

const mainNav: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: <GridViewOutlined />, end: true },
  { to: '/produtos', label: 'Produtos', icon: <ViewInArOutlined /> },
  { to: '/encomendas', label: 'Encomendas', icon: <ReceiptLongOutlined /> },
  { to: '/stock', label: 'Stock', icon: <Inventory2Outlined /> },
  { to: '/vendas', label: 'Vendas', icon: <PaidOutlined /> },
  { to: '/custos', label: 'Custos', icon: <ShoppingBasketOutlined /> },
  { to: '/catalogos', label: 'Catálogos', icon: <CategoryOutlined /> },
  { to: '/calculadora', label: 'Calculadora', icon: <CalculateOutlined /> },
];
const paramNav: NavItem[] = [
  { to: '/parametros/impressoras', label: 'Impressoras', icon: <PrintOutlined /> },
  { to: '/parametros/filamentos', label: 'Filamentos', icon: <LayersOutlined /> },
  { to: '/parametros/venda', label: 'Venda', icon: <PercentRounded /> },
  { to: '/parametros/pessoas', label: 'Pessoas', icon: <PeopleAltOutlined /> },
];

export function LogoMark({ size = 44 }: { size?: number }) {
  return (
    <Box sx={{ width: size, height: size, borderRadius: 2.5, bgcolor: 'primary.main', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
      <svg width={size * 0.55} height={size * 0.55} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.7" strokeLinejoin="round" aria-hidden>
        <path d="M12 3l4 2.3v4.6L12 12.2 8 9.9V5.3z" />
        <path d="M8 10l4 2.3v4.6L8 19.2 4 16.9v-4.6z" />
        <path d="M16 10l4 2.3v4.6l-4 2.3-4-2.3v-4.6z" />
      </svg>
    </Box>
  );
}

function NavButton({ item, collapsed, onNavigate }: { item: NavItem; collapsed: boolean; onNavigate?: () => void }) {
  const link = (
    <NavLink to={item.to} end={item.end} onClick={onNavigate} style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}>
      {({ isActive }) => (
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1.75,
            px: collapsed ? 0 : 1.5,
            justifyContent: collapsed ? 'center' : 'flex-start',
            height: 44,
            borderRadius: 2,
            color: isActive ? 'primary.main' : 'text.secondary',
            bgcolor: isActive ? tokens.primarySoft : 'transparent',
            fontWeight: isActive ? 600 : 500,
            transition: 'background-color .15s',
            '&:hover': { bgcolor: isActive ? tokens.primarySoft : '#f1f3f5', color: isActive ? 'primary.main' : 'text.primary' },
            '& svg': { fontSize: 21 },
          }}
          aria-current={isActive ? 'page' : undefined}
        >
          {item.icon}
          {!collapsed && (
            <>
              <Typography sx={{ flex: 1, fontWeight: 'inherit', fontSize: '0.975rem', color: isActive ? 'primary.main' : 'text.primary' }}>
                {item.label}
              </Typography>
              {isActive && <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: 'primary.main' }} />}
            </>
          )}
        </Box>
      )}
    </NavLink>
  );
  return collapsed ? (
    <Tooltip title={item.label} placement="right">
      <span>{link}</span>
    </Tooltip>
  ) : (
    link
  );
}

function SidebarContent({ collapsed, onToggle, onNavigate }: { collapsed: boolean; onToggle?: () => void; onNavigate?: () => void }) {
  return (
    <Stack sx={{ height: '100%' }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1.5, px: collapsed ? 0 : 2.25, justifyContent: collapsed ? 'center' : 'flex-start', height: 88 }}>
        <LogoMark />
        {!collapsed && (
          <Box>
            <Typography sx={{ fontWeight: 600, fontSize: '1.1rem', lineHeight: 1.2 }}>Custos 3D</Typography>
            <Typography variant="caption" sx={{ fontSize: '0.8125rem' }}>
              Gestão de impressão
            </Typography>
          </Box>
        )}
      </Stack>
      <Box component="nav" aria-label="Navegação principal" sx={{ px: 1.25, flex: 1 }}>
        <Stack spacing={0.5}>
          {mainNav.map((i) => (
            <NavButton key={i.to} item={i} collapsed={collapsed} onNavigate={onNavigate} />
          ))}
        </Stack>
        {collapsed ? (
          <Box sx={{ borderTop: `1px solid ${tokens.border}`, my: 2, mx: 1 }} />
        ) : (
          <Typography variant="overline" sx={{ display: 'block', px: 1.5, mt: 3.5, mb: 1 }}>
            Parâmetros
          </Typography>
        )}
        <Stack spacing={0.5}>
          {paramNav.map((i) => (
            <NavButton key={i.to} item={i} collapsed={collapsed} onNavigate={onNavigate} />
          ))}
        </Stack>
      </Box>
      {onToggle && (
        <ButtonBase
          onClick={onToggle}
          sx={{
            borderTop: `1px solid ${tokens.border}`,
            height: 56,
            justifyContent: collapsed ? 'center' : 'flex-start',
            px: collapsed ? 0 : 2.5,
            gap: 1.5,
            color: 'text.secondary',
            '&:hover': { color: 'text.primary', bgcolor: '#f8f9fa' },
          }}
          aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'}
        >
          {collapsed ? <ChevronRightRounded /> : <ChevronLeftRounded />}
          {!collapsed && <Typography sx={{ fontSize: '0.95rem', color: 'text.primary' }}>Recolher menu</Typography>}
        </ButtonBase>
      )}
    </Stack>
  );
}

const UUID = /^[0-9a-f-]{36}$/i;

function useCrumbs(): Array<{ label: string; to?: string }> {
  const { pathname } = useLocation();
  const parts = pathname.split('/').filter(Boolean);
  if (parts.length === 0) return [{ label: 'Dashboard' }];
  if (parts[0] === 'produtos') {
    if (parts.length === 1) return [{ label: 'Produtos' }];
    if (parts[1] === 'novo') return [{ label: 'Produtos', to: '/produtos' }, { label: 'Novo produto' }];
    if (UUID.test(parts[1]) && parts[2] === 'editar')
      return [{ label: 'Produtos', to: '/produtos' }, { label: 'Detalhe', to: `/produtos/${parts[1]}` }, { label: 'Editar' }];
    return [{ label: 'Produtos', to: '/produtos' }, { label: 'Detalhe' }];
  }
  if (parts[0] === 'encomendas') {
    if (parts.length === 1) return [{ label: 'Encomendas' }];
    if (parts[1] === 'nova') return [{ label: 'Encomendas', to: '/encomendas' }, { label: 'Nova encomenda' }];
    if (UUID.test(parts[1]) && parts[2] === 'editar')
      return [{ label: 'Encomendas', to: '/encomendas' }, { label: 'Detalhe', to: `/encomendas/${parts[1]}` }, { label: 'Editar' }];
    return [{ label: 'Encomendas', to: '/encomendas' }, { label: 'Detalhe' }];
  }
  if (parts[0] === 'stock') {
    return [{ label: 'Stock' }];
  }
  if (parts[0] === 'vendas') return [{ label: 'Vendas' }];
  if (parts[0] === 'custos' && parts.length === 1) return [{ label: 'Custos' }];
  if (parts[0] === 'catalogos' && parts.length === 1) return [{ label: 'Catálogos' }];
  if (parts[0] === 'calculadora' && parts.length === 1) return [{ label: 'Calculadora' }];
  if (parts[0] === 'parametros') {
    const names: Record<string, string> = { impressoras: 'Impressoras', filamentos: 'Filamentos', venda: 'Venda', pessoas: 'Pessoas' };
    if (parts[1] === 'pessoas' && parts.length > 2) return [{ label: 'Parâmetros' }, { label: 'Pessoas', to: '/parametros/pessoas' }, { label: 'Detalhe' }];
    return [{ label: 'Parâmetros' }, { label: names[parts[1] ?? ''] ?? '' }];
  }
  return [{ label: 'Página não encontrada' }];
}

const COLLAPSE_KEY = 'custos3d.sidebarCollapsed';

export function Layout() {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const crumbs = useCrumbs();
  const qc = useQueryClient();
  const fetching = useIsFetching();
  const { pathname } = useLocation();

  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0');
    } catch {
      /* armazenamento indisponível */
    }
  }, [collapsed]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
    const last = crumbs[crumbs.length - 1]?.label;
    document.title = last ? `${last} · Custos 3D` : 'Custos 3D';
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const width = collapsed ? tokens.sidebarCollapsed : tokens.sidebarWidth;

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      {isDesktop ? (
        <Box
          component="aside"
          sx={{
            width,
            flexShrink: 0,
            borderRight: `1px solid ${tokens.border}`,
            bgcolor: 'background.paper',
            position: 'sticky',
            top: 0,
            height: '100vh',
            transition: 'width .2s ease',
            overflow: 'hidden',
          }}
        >
          <SidebarContent collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} />
        </Box>
      ) : (
        <Drawer open={mobileOpen} onClose={() => setMobileOpen(false)} slotProps={{ paper: { sx: { width: tokens.sidebarWidth } } }}>
          <SidebarContent collapsed={false} onNavigate={() => setMobileOpen(false)} />
        </Drawer>
      )}

      <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <Box
          component="header"
          sx={{
            height: tokens.topbarHeight,
            borderBottom: `1px solid ${tokens.border}`,
            display: 'flex',
            alignItems: 'center',
            px: { xs: 1.5, md: 5 },
            gap: 1,
            position: 'sticky',
            top: 0,
            zIndex: 10,
            bgcolor: 'rgba(245,246,248,0.88)',
            backdropFilter: 'blur(8px)',
          }}
        >
          {!isDesktop && (
            <IconButton onClick={() => setMobileOpen(true)} aria-label="Abrir menu" edge="start">
              <MenuRounded />
            </IconButton>
          )}
          <Breadcrumbs separator={<ChevronRightRounded sx={{ fontSize: 18 }} />} aria-label="Localização" sx={{ minWidth: 0 }}>
            {crumbs.map((c, i) =>
              c.to ? (
                <MuiLink key={i} component={Link} to={c.to} underline="hover" color="text.secondary" sx={{ fontSize: '0.95rem' }}>
                  {c.label}
                </MuiLink>
              ) : (
                <Typography key={i} sx={{ fontSize: '0.95rem', color: i === crumbs.length - 1 ? 'text.primary' : 'text.secondary', fontWeight: i === crumbs.length - 1 ? 500 : 400 }}>
                  {c.label}
                </Typography>
              ),
            )}
          </Breadcrumbs>
          <Box sx={{ flex: 1 }} />
          <Tooltip title="Atualizar dados">
            <span>
              <IconButton size="small" aria-label="Atualizar dados" disabled={fetching > 0} onClick={() => void qc.invalidateQueries()}>
                <RefreshRounded fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
        </Box>
        <Box component="main" sx={{ flex: 1, px: { xs: 2, sm: 3, md: 5 }, py: { xs: 3, md: 5 }, maxWidth: 1680, width: '100%', mx: 'auto' }}>
          <Outlet />
        </Box>
      </Box>
    </Box>
  );
}
