import AddRounded from '@mui/icons-material/AddRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import EuroRounded from '@mui/icons-material/EuroRounded';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import MoreHorizRounded from '@mui/icons-material/MoreHorizRounded';
import PrintOutlined from '@mui/icons-material/PrintOutlined';
import ReceiptLongOutlined from '@mui/icons-material/ReceiptLongOutlined';
import SearchRounded from '@mui/icons-material/SearchRounded';
import TaskAltRounded from '@mui/icons-material/TaskAltRounded';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import {
  Box,
  Button,
  ButtonBase,
  Card,
  Collapse,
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
import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ORDER_STATUS_LABELS, type OrderDto, type OrderListQuery, type OrderStatus } from '../../contract';
import { SelectAllCheckbox, SelectCheckbox, useSelection } from '../../components/bulk';
import { DateField } from '../../components/DateField';
import { ContactSourceLabel, OrderStatusChip, orderStatusColors, PrintProgress } from '../../components/orderStatus';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../../components/ui';
import { useOrders } from '../../hooks/queries';
import { formatCents, formatOrderNumber, formatYmd } from '../../lib/format';
import { errorMessage } from '../../services/api';
import { tokens } from '../../theme/theme';
import { OrderItemsChecklist } from './OrderItemsChecklist';
import { OrdersBulkBar } from './OrdersBulkBar';
import { useOrderActions } from './useOrderActions';

type SortKey = NonNullable<OrderListQuery['sortBy']>;
const ACTIVE: OrderStatus[] = ['pending', 'printing', 'ready'];

function RowActions({ o, ask }: { o: OrderDto; ask: ReturnType<typeof useOrderActions>['ask'] }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const navigate = useNavigate();
  const run = (fn: () => void) => () => {
    setAnchor(null);
    fn();
  };
  const allPrinted = o.itemCount > 0 && o.printedCount === o.itemCount;
  return (
    <>
      <IconButton
        size="small"
        aria-label={`Ações da encomenda ${formatOrderNumber(o.number)}`}
        aria-haspopup="menu"
        onClick={(e) => {
          e.stopPropagation();
          setAnchor(e.currentTarget);
        }}
      >
        <MoreHorizRounded />
      </IconButton>
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)} onClick={(e) => e.stopPropagation()} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <MenuItem onClick={run(() => navigate(`/encomendas/${o.id}`))}>
          <VisibilityOutlined fontSize="small" /> Consultar
        </MenuItem>
        <MenuItem onClick={run(() => navigate(`/encomendas/${o.id}/editar`))}>
          <EditOutlined fontSize="small" /> Editar
        </MenuItem>
        {o.status === 'pending' && (
          <MenuItem onClick={run(() => ask('start', o))}>
            <PrintOutlined fontSize="small" /> Pôr em impressão
          </MenuItem>
        )}
        {o.status !== 'ready' && allPrinted && (
          <MenuItem onClick={run(() => ask('ready', o))}>
            <TaskAltRounded fontSize="small" /> Marcar como pronta
          </MenuItem>
        )}
        {o.status === 'ready' && (
          <MenuItem onClick={run(() => ask('sell', o))} sx={{ color: orderStatusColors.sold.fg }}>
            <EuroRounded fontSize="small" /> Marcar como vendida
          </MenuItem>
        )}
        <Divider />
        <MenuItem onClick={run(() => ask('delete', o))} sx={{ color: 'error.main' }}>
          <DeleteOutlineRounded fontSize="small" /> Eliminar
        </MenuItem>
      </Menu>
    </>
  );
}

export function OrdersPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const isMobile = useMediaQuery(useTheme().breakpoints.down('md'));
  const [expanded, setExpanded] = useState<string | null>(null);
  const { ask, dialog } = useOrderActions();

  const query: OrderListQuery = useMemo(
    () => ({
      search: params.get('q') || undefined,
      status: (params.get('estado') as OrderStatus) || undefined,
      from: params.get('de') || undefined,
      to: params.get('ate') || undefined,
      sortBy: (params.get('ordem') as SortKey) || 'orderDate',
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

  const { data, isLoading, isFetching, error, refetch } = useOrders(query);
  const selection = useSelection((data?.items ?? []).map((o) => o.id));
  const counts = data?.statusCounts;
  const activeTotal = counts ? counts.pending + counts.printing + counts.ready : 0;
  const hasFilters = !!(query.search || query.from || query.to);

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

  const StatusTab = ({ value, label, count, color }: { value: OrderStatus | undefined; label: string; count: number; color?: string }) => {
    const active = query.status === value;
    return (
      <ButtonBase
        onClick={() => setParam({ estado: value })}
        aria-pressed={active}
        sx={{
          px: 1.75,
          py: 1,
          borderRadius: 2,
          gap: 1,
          border: `1px solid ${active ? (color ?? tokens.text) : tokens.border}`,
          bgcolor: active ? 'background.paper' : 'transparent',
          boxShadow: active ? '0 1px 2px rgba(16,24,40,0.06)' : 'none',
          fontWeight: active ? 600 : 500,
          fontSize: '0.875rem',
          color: active ? 'text.primary' : 'text.secondary',
          '&:hover': { bgcolor: 'background.paper' },
        }}
      >
        {color && <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: color }} />}
        {label}
        <Box component="span" className="tabular" sx={{ px: 0.75, borderRadius: 999, bgcolor: tokens.surfaceMuted, fontSize: '0.75rem', fontWeight: 600, color: 'text.secondary' }}>
          {count}
        </Box>
      </ButtonBase>
    );
  };

  return (
    <>
      <PageHeader
        title="Encomendas"
        subtitle="Acompanha as encomendas dos clientes, da impressão até à venda."
        actions={
          <Button variant="contained" startIcon={<AddRounded />} component={Link} to="/encomendas/nova">
            Nova encomenda
          </Button>
        }
      />

      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, mb: 2 }} role="group" aria-label="Filtrar por estado">
        <StatusTab value={undefined} label="Todas" count={activeTotal} />
        {ACTIVE.map((s) => (
          <StatusTab key={s} value={s} label={ORDER_STATUS_LABELS[s]} count={counts?.[s] ?? 0} color={orderStatusColors[s].fg} />
        ))}
      </Stack>

      <Card sx={{ p: 2, mb: 2 }}>
        <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: '2fr 1fr 1fr' }, alignItems: 'end' }}>
          <TextField
            size="small"
            fullWidth
            placeholder="Pesquisar por cliente ou nº da encomenda…"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            slotProps={{
              htmlInput: { 'aria-label': 'Pesquisar encomendas' },
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchRounded fontSize="small" />
                  </InputAdornment>
                ),
              },
            }}
          />
          <DateField aria-label="Encomendas desde" placeholder="Desde" value={query.from ?? ''} max={query.to} onChange={(v) => setParam({ de: v || undefined })} />
          <DateField aria-label="Encomendas até" placeholder="Até" value={query.to ?? ''} min={query.from} onChange={(v) => setParam({ ate: v || undefined })} />
        </Box>
      </Card>

      {isLoading && <LoadingState />}
      {error && <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />}

      {data && data.total === 0 && !hasFilters && !query.status && (
        <EmptyState
          icon={<ReceiptLongOutlined />}
          title="Sem encomendas em curso"
          description="Registe a próxima encomenda de um cliente e acompanhe a impressão de cada produto."
          action={
            <Button variant="contained" startIcon={<AddRounded />} component={Link} to="/encomendas/nova">
              Nova encomenda
            </Button>
          }
        />
      )}

      {data && (data.total > 0 || hasFilters || query.status) && (
        <Card sx={{ position: 'relative' }}>
          {isFetching && <LinearProgress sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, borderRadius: 0 }} />}
          {data.items.length === 0 ? (
            <Typography color="text.secondary" sx={{ py: 6, textAlign: 'center' }}>
              Nenhuma encomenda corresponde aos filtros.
            </Typography>
          ) : isMobile ? (
            <Stack divider={<Divider />}>
              {data.items.map((o) => (
                <Box key={o.id} sx={{ p: 2 }}>
                  <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1 }} onClick={() => navigate(`/encomendas/${o.id}`)}>
                    <SelectCheckbox selection={selection} id={o.id} label={`encomenda ${formatOrderNumber(o.number)}`} />
                    <Box sx={{ minWidth: 0, flex: 1 }}>
                      <Typography sx={{ fontWeight: 600 }} noWrap>
                        {formatOrderNumber(o.number)} · {o.customerName}
                      </Typography>
                      <Typography variant="caption" component="div">
                        {formatYmd(o.orderDate)} · {formatCents(o.totalCents)}
                      </Typography>
                    </Box>
                    <Box onClick={(e) => e.stopPropagation()}>
                      <RowActions o={o} ask={ask} />
                    </Box>
                  </Stack>
                  <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mt: 1.25, gap: 2 }}>
                    <OrderStatusChip status={o.status} />
                    <PrintProgress printed={o.printedCount} total={o.itemCount} />
                  </Stack>
                  <Box sx={{ mt: 1 }}>
                    <OrderItemsChecklist order={o} dense />
                  </Box>
                </Box>
              ))}
            </Stack>
          ) : (
            <TableContainer>
              <Table aria-label="Lista de encomendas" sx={{ minWidth: 900, '& th, & td': { px: 1.25 } }}>
                <TableHead>
                  <TableRow>
                    <TableCell padding="checkbox">
                      <SelectAllCheckbox selection={selection} label="Selecionar todas as encomendas da página" />
                    </TableCell>
                    <TableCell sx={{ width: 44 }} />
                    {header('number', 'Nº')}
                    {header('customerName', 'Cliente')}
                    {header('orderDate', 'Data')}
                    {header(null, 'Produtos')}
                    {header('total', 'Total', 'right')}
                    {header('status', 'Estado')}
                    <TableCell align="right" sx={{ width: 56 }} />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.items.map((o) => {
                    const open = expanded === o.id;
                    return (
                      <Fragment key={o.id}>
                        <TableRow hover selected={selection.has(o.id)} sx={{ cursor: 'pointer', '& > td': { borderBottom: open ? 0 : undefined } }} onClick={() => setExpanded(open ? null : o.id)}>
                          <TableCell padding="checkbox" onClick={(e) => e.stopPropagation()}>
                            <SelectCheckbox selection={selection} id={o.id} label={`encomenda ${formatOrderNumber(o.number)}`} />
                          </TableCell>
                          <TableCell>
                            <IconButton
                              size="small"
                              aria-label={open ? 'Esconder produtos' : 'Mostrar produtos'}
                              aria-expanded={open}
                              sx={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}
                            >
                              <KeyboardArrowDownRounded />
                            </IconButton>
                          </TableCell>
                          <TableCell className="tabular" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                            <Link to={`/encomendas/${o.id}`} onClick={(e) => e.stopPropagation()} style={{ color: 'inherit', textDecoration: 'none' }}>
                              {formatOrderNumber(o.number)}
                            </Link>
                          </TableCell>
                          <TableCell sx={{ maxWidth: 240 }}>
                            <Typography variant="body2" sx={{ fontWeight: 500 }} noWrap>
                              {o.customerName}
                            </Typography>
                            <ContactSourceLabel source={o.contactSource} variant="caption" />
                          </TableCell>
                          <TableCell className="tabular" sx={{ whiteSpace: 'nowrap', color: 'text.secondary' }}>
                            {formatYmd(o.orderDate)}
                          </TableCell>
                          <TableCell>
                            <PrintProgress printed={o.printedCount} total={o.itemCount} />
                          </TableCell>
                          <TableCell align="right" className="tabular" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                            {formatCents(o.totalCents)}
                          </TableCell>
                          <TableCell>
                            <OrderStatusChip status={o.status} />
                          </TableCell>
                          <TableCell align="right" onClick={(e) => e.stopPropagation()}>
                            <RowActions o={o} ask={ask} />
                          </TableCell>
                        </TableRow>
                        <TableRow>
                          <TableCell colSpan={9} sx={{ py: 0, bgcolor: '#fafbfc' }}>
                            <Collapse in={open} timeout="auto" unmountOnExit>
                              <Box sx={{ py: 1.5, pl: 6, pr: 2 }}>
                                <OrderItemsChecklist order={o} dense />
                                {o.status === 'ready' && (
                                  <Stack direction="row" sx={{ justifyContent: 'flex-end', mt: 1 }}>
                                    <Button size="small" variant="outlined" startIcon={<EuroRounded />} onClick={() => ask('sell', o)}>
                                      Marcar como vendida
                                    </Button>
                                  </Stack>
                                )}
                              </Box>
                            </Collapse>
                          </TableCell>
                        </TableRow>
                      </Fragment>
                    );
                  })}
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
      <OrdersBulkBar orders={data?.items ?? []} selection={selection} />
      {dialog}
    </>
  );
}
