import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import EuroRounded from '@mui/icons-material/EuroRounded';
import InventoryOutlined from '@mui/icons-material/Inventory2Outlined';
import LayersOutlined from '@mui/icons-material/LayersOutlined';
import MoreHorizRounded from '@mui/icons-material/MoreHorizRounded';
import PaidOutlined from '@mui/icons-material/PaidOutlined';
import SearchRounded from '@mui/icons-material/SearchRounded';
import TrendingUpRounded from '@mui/icons-material/TrendingUpRounded';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import {
  Box,
  Button,
  ButtonBase,
  Card,
  Divider,
  IconButton,
  InputAdornment,
  LinearProgress,
  Menu,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TableSortLabel,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { OrderDto, SalesQuery } from '../../contract';
import { DateField } from '../../components/DateField';
import { ContactSourceLabel } from '../../components/orderStatus';
import { StatTile } from '../../components/status';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../../components/ui';
import { useSales } from '../../hooks/queries';
import { formatCents, formatDate, formatOrderNumber, todayYmd } from '../../lib/format';
import { errorMessage } from '../../services/api';
import { tokens } from '../../theme/theme';
import { statusMenuItems, useOrderActions } from '../orders/useOrderActions';
import { usePaymentAction } from '../orders/usePaymentAction';
import { DirectSaleDialog } from './DirectSaleDialog';

type SortKey = NonNullable<SalesQuery['sortBy']>;

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Atalhos de período (pela data da venda). */
const PRESETS: Array<{ key: string; label: string; range: () => [string, string] | null }> = [
  { key: 'tudo', label: 'Sempre', range: () => null },
  {
    key: 'mes',
    label: 'Este mês',
    range: () => {
      const d = new Date();
      return [ymd(new Date(d.getFullYear(), d.getMonth(), 1)), todayYmd()];
    },
  },
  {
    key: 'mes-anterior',
    label: 'Mês anterior',
    range: () => {
      const d = new Date();
      return [ymd(new Date(d.getFullYear(), d.getMonth() - 1, 1)), ymd(new Date(d.getFullYear(), d.getMonth(), 0))];
    },
  },
  {
    key: 'ano',
    label: 'Este ano',
    range: () => [ymd(new Date(new Date().getFullYear(), 0, 1)), todayYmd()],
  },
];

function RowActions({ o, ask, askPayment, onEdit }: { o: OrderDto; ask: ReturnType<typeof useOrderActions>['ask']; askPayment: (order: OrderDto) => void; onEdit: (o: OrderDto) => void }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const navigate = useNavigate();
  return (
    <>
      <IconButton size="small" aria-label={`Ações da venda ${formatOrderNumber(o.number)}`} aria-haspopup="menu" onClick={(e) => setAnchor(e.currentTarget)}>
        <MoreHorizRounded />
      </IconButton>
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <MenuItem
          onClick={() => {
            setAnchor(null);
            navigate(`/encomendas/${o.id}`);
          }}
        >
          <VisibilityOutlined fontSize="small" /> Consultar
        </MenuItem>
        <MenuItem
          onClick={() => {
            setAnchor(null);
            onEdit(o);
          }}
        >
          <EditOutlined fontSize="small" /> Editar venda
        </MenuItem>
        <MenuItem onClick={() => { setAnchor(null); askPayment(o); }}>
          <EuroRounded fontSize="small" /> {o.paid ? 'Marcar como por pagar' : 'Marcar como paga'}
        </MenuItem>
        <Divider />
        {statusMenuItems(o, (s) => {
          setAnchor(null);
          ask(s, o);
        })}
        <MenuItem onClick={() => { setAnchor(null); ask('delete', o); }} sx={{ color: 'error.main' }}>
          <DeleteOutlineRounded fontSize="small" /> Eliminar venda
        </MenuItem>
      </Menu>
    </>
  );
}

export function SalesPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const isMobile = useMediaQuery(useTheme().breakpoints.down('md'));
  const { ask, dialog } = useOrderActions();
  const { askPayment, paymentDialog } = usePaymentAction();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<OrderDto | null>(null);

  const query: SalesQuery = useMemo(
    () => ({
      search: params.get('q') || undefined,
      from: params.get('de') || undefined,
      to: params.get('ate') || undefined,
      sortBy: (params.get('ordem') as SortKey) || 'soldAt',
      sortDir: (params.get('dir') as 'asc' | 'desc') || 'desc',
      page: Number(params.get('pagina') || 1),
      pageSize: Number(params.get('n') || 25),
    }),
    [params],
  );
  const setParam = (updates: Record<string, string | undefined>, resetPage = true) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(updates)) (v ? next.set(k, v) : next.delete(k));
    if (resetPage) next.delete('pagina');
    setParams(next, { replace: true });
  };
  const [searchText, setSearchText] = useState(query.search ?? '');
  useEffect(() => {
    const t = setTimeout(() => {
      if ((query.search ?? '') !== searchText.trim()) setParam({ q: searchText.trim() || undefined });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchText]);

  const { data, isLoading, isFetching, error, refetch } = useSales(query);
  const s = data?.summary;
  const activePreset = PRESETS.find((p) => {
    const r = p.range();
    return r ? r[0] === query.from && r[1] === query.to : !query.from && !query.to;
  })?.key;
  const margin = s && s.revenueCents > 0 ? Math.round((s.profitCents / s.revenueCents) * 100) : null;

  const sortBy = (key: SortKey) => setParam({ ordem: key, dir: query.sortBy === key && query.sortDir === 'asc' ? 'desc' : 'asc' }, false);
  const header = (key: SortKey | null, label: string, align?: 'right') => (
    <TableCell align={align} sortDirection={key && query.sortBy === key ? query.sortDir : false}>
      {key ? (
        <TableSortLabel active={query.sortBy === key} direction={query.sortBy === key ? query.sortDir : 'asc'} onClick={() => sortBy(key)}>
          {label}
        </TableSortLabel>
      ) : (
        label
      )}
    </TableCell>
  );

  return (
    <>
      <PageHeader
        title="Vendas"
        subtitle="Encomendas vendidas e ganhos. O ganho é o valor de venda menos o custo de produção dos produtos."
        actions={
          <>
            <Button variant="outlined" component={Link} to="/encomendas">
              Ver encomendas
            </Button>
            <Button variant="contained" onClick={() => setCreating(true)}>Nova venda</Button>
          </>
        }
      />

      {/* Período */}
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ mb: 2.5, alignItems: { md: 'center' }, justifyContent: 'space-between' }}>
        <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }} role="group" aria-label="Período">
          {PRESETS.map((p) => {
            const active = activePreset === p.key;
            return (
              <ButtonBase
                key={p.key}
                aria-pressed={active}
                onClick={() => {
                  const r = p.range();
                  setParam({ de: r?.[0], ate: r?.[1] });
                }}
                sx={{
                  px: 1.75,
                  py: 1,
                  borderRadius: 2,
                  border: `1px solid ${active ? tokens.text : tokens.border}`,
                  bgcolor: active ? 'background.paper' : 'transparent',
                  fontWeight: active ? 600 : 500,
                  fontSize: '0.875rem',
                  color: active ? 'text.primary' : 'text.secondary',
                  '&:hover': { bgcolor: 'background.paper' },
                }}
              >
                {p.label}
              </ButtonBase>
            );
          })}
        </Stack>
        <Stack direction="row" spacing={1} sx={{ width: { xs: '100%', md: 380 } }}>
          <DateField aria-label="Vendas desde" placeholder="Desde" value={query.from ?? ''} max={query.to} onChange={(v) => setParam({ de: v || undefined })} />
          <DateField aria-label="Vendas até" placeholder="Até" value={query.to ?? ''} min={query.from} onChange={(v) => setParam({ ate: v || undefined })} />
        </Stack>
      </Stack>

      {isLoading && <LoadingState />}
      {error && <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />}

      {data && s && (
        <>
          {/* Ganhos */}
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', lg: 'repeat(4, 1fr)' }, mb: 2.5 }}>
            <Card sx={{ p: 2.5 }}>
              <StatTile label="Total vendido" value={formatCents(s.revenueCents)} hint={`${s.salesCount === 1 ? '1 venda' : `${s.salesCount} vendas`}`} icon={<PaidOutlined fontSize="small" />} />
            </Card>
            <Card sx={{ p: 2.5 }}>
              <StatTile label="Custo de produção" value={formatCents(s.costCents)} hint="Material, máquina e mão de obra" icon={<LayersOutlined fontSize="small" />} />
            </Card>
            <Card sx={{ p: 2.5 }}>
              <StatTile
                label="Ganho"
                value={formatCents(s.profitCents)}
                hint={margin === null ? 'Total vendido − custo' : `${margin}% do total vendido`}
                icon={<TrendingUpRounded fontSize="small" />}
                color={s.profitCents < 0 ? tokens.error : tokens.success}
              />
            </Card>
            <Card sx={{ p: 2.5 }}>
              <StatTile
                label="Valor médio por venda"
                value={formatCents(s.averageTicketCents)}
                hint={`${s.itemsSold === 1 ? '1 artigo vendido' : `${s.itemsSold} artigos vendidos`}`}
                icon={<InventoryOutlined fontSize="small" />}
              />
            </Card>
          </Box>

          <Card sx={{ p: 2, mb: 2 }}>
            <TextField
              size="small"
              fullWidth
              placeholder="Pesquisar por cliente ou nº da encomenda…"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              slotProps={{
                htmlInput: { 'aria-label': 'Pesquisar vendas' },
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchRounded fontSize="small" />
                    </InputAdornment>
                  ),
                },
              }}
            />
          </Card>

          {data.total === 0 ? (
            <EmptyState
              icon={<EuroRounded />}
              title={query.from || query.to || query.search ? 'Sem vendas neste filtro' : 'Ainda não há vendas'}
              description="Registe uma venda a partir do stock ou marque uma encomenda como «Vendida»."
              action={
                <Button variant="contained" component={Link} to="/encomendas?estado=ready">
                  Ver encomendas prontas
                </Button>
              }
            />
          ) : (
            <Card sx={{ position: 'relative' }}>
              {isFetching && <LinearProgress sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, borderRadius: 0 }} />}
              {isMobile ? (
                <Stack divider={<Divider />}>
                  {data.items.map((o) => (
                    <Stack key={o.id} direction="row" sx={{ p: 2, justifyContent: 'space-between', gap: 1, alignItems: 'center' }} onClick={() => navigate(`/encomendas/${o.id}`)}>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography sx={{ fontWeight: 600 }} noWrap>
                          {formatOrderNumber(o.number)} · {o.customerName}
                        </Typography>
                        <Typography variant="caption" component="div">
                          Vendida a {o.soldAt ? formatDate(o.soldAt) : '—'} · {o.itemCount === 1 ? '1 produto' : `${o.itemCount} produtos`}
                        </Typography>
                        {!o.paid && <Typography variant="caption" color="warning.main">Falta pagamento</Typography>}
                      </Box>
                      <Stack direction="row" sx={{ alignItems: 'center', gap: 1 }}>
                        <Box sx={{ textAlign: 'right' }}>
                          <Typography className="tabular" sx={{ fontWeight: 600 }}>
                            {formatCents(o.totalCents)}
                          </Typography>
                          <Typography variant="caption" className="tabular" sx={{ color: o.profitCents < 0 ? 'error.main' : 'success.main' }}>
                            ganho {formatCents(o.profitCents)}
                          </Typography>
                        </Box>
                        <Box onClick={(e) => e.stopPropagation()}>
                          <RowActions o={o} ask={ask} askPayment={askPayment} onEdit={setEditing} />
                        </Box>
                      </Stack>
                    </Stack>
                  ))}
                </Stack>
              ) : (
                <TableContainer>
                  <Table aria-label="Vendas" sx={{ minWidth: 900, '& th, & td': { px: 1.25 }, '& th:first-of-type, & td:first-of-type': { pl: 2.5 } }}>
                    <TableHead>
                      <TableRow>
                        {header('number', 'Nº')}
                        {header('customerName', 'Cliente')}
                        {header('soldAt', 'Data da venda')}
                        {header(null, 'Produtos')}
                        {header('total', 'Total', 'right')}
                        {header(null, 'Custo', 'right')}
                        {header('profit', 'Ganho', 'right')}
                        <TableCell sx={{ width: 56 }} />
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {data.items.map((o) => (
                        <TableRow key={o.id} hover sx={{ cursor: 'pointer', '&:last-child td': { border: 0 } }} onClick={() => navigate(`/encomendas/${o.id}`)}>
                          <TableCell className="tabular" sx={{ fontWeight: 600 }}>
                            {formatOrderNumber(o.number)}
                          </TableCell>
                          <TableCell sx={{ maxWidth: 220 }}>
                            <Typography variant="body2" sx={{ fontWeight: 500 }} noWrap>
                              {o.customerName}
                            </Typography>
                            <ContactSourceLabel source={o.contactSource} variant="caption" />
                            {!o.paid && <Typography variant="caption" component="div" color="warning.main">Falta pagamento</Typography>}
                          </TableCell>
                          <TableCell className="tabular" sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>
                            {o.soldAt ? formatDate(o.soldAt) : '—'}
                          </TableCell>
                          <TableCell sx={{ maxWidth: { xs: 200, xl: 260 } }}>
                            <Typography variant="body2" noWrap title={o.items.map((i) => `${i.quantity}× ${i.productName}`).join(', ')}>
                              {o.items.map((i) => (i.quantity > 1 ? `${i.quantity}× ${i.productName}` : i.productName)).join(', ')}
                            </Typography>
                          </TableCell>
                          <TableCell align="right" className="tabular" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                            {formatCents(o.totalCents)}
                          </TableCell>
                          <TableCell align="right" className="tabular" sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>
                            {formatCents(o.costCents)}
                          </TableCell>
                          <TableCell align="right" className="tabular" sx={{ fontWeight: 600, whiteSpace: 'nowrap', color: o.profitCents < 0 ? 'error.main' : 'success.main' }}>
                            {formatCents(o.profitCents)}
                          </TableCell>
                          <TableCell align="right" onClick={(e) => e.stopPropagation()}>
                            <RowActions o={o} ask={ask} askPayment={askPayment} onEdit={setEditing} />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
              <TablePagination
                component="div"
                count={data.total}
                page={Math.max(0, Number(query.page ?? 1) - 1)}
                rowsPerPage={Number(query.pageSize ?? 25)}
                rowsPerPageOptions={[10, 25, 50, 100]}
                onPageChange={(_, page) => setParam({ pagina: String(page + 1) }, false)}
                onRowsPerPageChange={(e) => setParam({ n: e.target.value })}
                labelRowsPerPage="Por página:"
                labelDisplayedRows={({ from, to, count }) => `${from}–${to} de ${count}`}
                sx={{ borderTop: (t) => `1px solid ${t.palette.divider}` }}
              />
            </Card>
          )}
        </>
      )}
      {dialog}
      {paymentDialog}
      {creating && <DirectSaleDialog onClose={() => setCreating(false)} />}
      {editing && <DirectSaleDialog key={editing.id} sale={editing} onClose={() => setEditing(null)} />}
    </>
  );
}
