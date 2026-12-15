import AddRounded from '@mui/icons-material/AddRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import EuroRounded from '@mui/icons-material/EuroRounded';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import MoreHorizRounded from '@mui/icons-material/MoreHorizRounded';
import ReceiptLongOutlined from '@mui/icons-material/ReceiptLongOutlined';
import SearchRounded from '@mui/icons-material/SearchRounded';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import {
  Box,
  Button,
  ButtonBase,
  Card,
  Checkbox,
  CircularProgress,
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
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { useQueryClient } from '@tanstack/react-query';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ORDER_STATUS_LABELS, type OrderDto, type OrderListQuery, type OrderProductGroupDto, type OrderStatus } from '../../contract';
import { SelectAllCheckbox, SelectCheckbox, useSelection } from '../../components/bulk';
import { DateField } from '../../components/DateField';
import { ProductImage } from '../../components/ProductImage';
import { ContactSourceLabel, ItemPrintedChip, OrderStatusChip, orderStatusColors, PrintProgress } from '../../components/orderStatus';
import { useToast } from '../../components/toast';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../../components/ui';
import { keys, useOrders, useOrdersByProduct } from '../../hooks/queries';
import { formatCents, formatOrderNumber, formatYmd } from '../../lib/format';
import { api, errorMessage } from '../../services/api';
import { tokens } from '../../theme/theme';
import { OrderItemsChecklist } from './OrderItemsChecklist';
import { OrdersBulkBar } from './OrdersBulkBar';
import { StockColors } from '../stock/StockColors';
import { statusMenuItems, useOrderActions } from './useOrderActions';
import { usePrintedToggle } from './usePrintedToggle';

type SortKey = NonNullable<OrderListQuery['sortBy']>;
const ACTIVE: OrderStatus[] = ['pending', 'printing', 'ready'];

/**
 * Vista «Por produto»: cada linha mostra o estado do produto nessa encomenda (impresso / por
 * imprimir), não o da encomenda, e pode marcar-se como impresso (com a mesma confirmação do detalhe).
 */
export function OrdersByProduct({ groups }: { groups: OrderProductGroupDto[] }) {
  const qc = useQueryClient();
  const toast = useToast();
  const { ask, dialog, busyItemId } = usePrintedToggle();
  const [loading, setLoading] = useState<string | null>(null);
  /** A confirmação precisa da encomenda inteira (último por imprimir? fluxo de stock?). */
  const toggle = async (orderId: string, itemId: string, printed: boolean) => {
    setLoading(itemId);
    try {
      const order = await qc.fetchQuery({ queryKey: keys.order(orderId), queryFn: () => api.orders.get(orderId), staleTime: 0 });
      const item = order.items.find((i) => i.id === itemId);
      if (item) ask(order, item, printed);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setLoading(null);
    }
  };
  if (groups.length === 0) return <Typography color="text.secondary" sx={{ py: 6, textAlign: 'center' }}>Nenhum produto corresponde aos filtros.</Typography>;
  return (
    <Stack divider={<Divider />}>
      {groups.map((group) => (
        <Box key={group.productId ?? group.lines[0]!.item.id} sx={{ p: 2 }}>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 1 }}>
            <ProductImage url={group.productImageUrl} alt={group.productName} size={40} />
            <Box>
              <Typography sx={{ fontWeight: 600 }}>{group.productName}</Typography>
              <Typography variant="caption">{group.totalQuantity} {group.totalQuantity === 1 ? 'unidade' : 'unidades'}</Typography>
            </Box>
          </Stack>
          <Stack divider={<Divider />} sx={{ pl: { xs: 0, sm: 7 } }}>
            {group.lines.map(({ orderId, orderNumber, customerName, orderDate, status, item }) => {
              const busy = loading === item.id || busyItemId === item.id;
              const sold = status === 'sold';
              return (
              <Stack key={item.id} direction="row" spacing={1} sx={{ py: 1, alignItems: 'flex-start' }}>
                <Tooltip title={sold ? 'Encomenda vendida' : item.printed ? 'Marcar como por imprimir' : 'Marcar como impresso'}>
                  <span>
                    {busy ? (
                      <Box sx={{ width: 38, height: 38, display: 'grid', placeItems: 'center' }}>
                        <CircularProgress size={18} />
                      </Box>
                    ) : (
                      <Checkbox
                        size="small"
                        checked={item.printed}
                        disabled={sold}
                        onChange={() => toggle(orderId, item.id, !item.printed)}
                        slotProps={{ input: { 'aria-label': `${item.productName} da encomenda ${formatOrderNumber(orderNumber)}: ${item.printed ? 'impresso' : 'por imprimir'}` } }}
                        sx={{ '&.Mui-checked': { color: tokens.success } }}
                      />
                    )}
                  </span>
                </Tooltip>
                <Box sx={{ minWidth: 0, pt: 0.5 }}>
                <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                  <Typography variant="body2">
                    <b>{item.quantity}×</b> da encomenda{' '}
                    <Link to={`/encomendas/${orderId}`}>{formatOrderNumber(orderNumber)}</Link> · {customerName} · {formatYmd(orderDate)}
                  </Typography>
                  <ItemPrintedChip printed={item.printed} />
                </Stack>
                {item.stockColors && item.stockColors.length > 0 && <StockColors colors={item.stockColors} />}
                {item.filaments && item.filaments.length > 0 && (
                  <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                    <StockColors colors={item.filaments.flatMap((f) => f.spools.map((s) => ({ name: s.name, colorHex: s.colorHex })))} />
                    <Typography variant="caption">{item.filaments.flatMap((f) => f.spools.map((s) => s.name)).join(' + ')}</Typography>
                  </Stack>
                )}
                </Box>
              </Stack>
              );
            })}
          </Stack>
        </Box>
      ))}
      {dialog}
    </Stack>
  );
}

function RowActions({ o, ask }: { o: OrderDto; ask: ReturnType<typeof useOrderActions>['ask'] }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const navigate = useNavigate();
  const run = (fn: () => void) => () => {
    setAnchor(null);
    fn();
  };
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
        <Divider />
        {statusMenuItems(o, (s) => run(() => ask(s, o))())}
        <Divider />
        <MenuItem onClick={run(() => ask('delete', o))} sx={{ color: 'error.main' }}>
          <DeleteOutlineRounded fontSize="small" /> Eliminar
        </MenuItem>
      </Menu>
    </>
  );
}

/** Detalhe da encomenda na lista: notas da encomenda (se houver) e, por baixo, os produtos. */
export function OrderListDetails({ order }: { order: OrderDto }) {
  return (
    <>
      {order.notes && (
        <Box sx={{ mb: 1.25 }}>
          <Typography variant="caption" component="div" sx={{ fontWeight: 600, mb: 0.25 }}>
            Notas da encomenda
          </Typography>
          <Typography variant="caption" component="div" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', color: 'text.secondary' }}>
            {order.notes}
          </Typography>
        </Box>
      )}
      <OrderItemsChecklist order={order} dense />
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
  const byProduct = params.get('vista') === 'produtos';
  const groupedQuery = useMemo(() => ({ search: query.search, status: query.status, from: query.from, to: query.to }), [query.search, query.status, query.from, query.to]);
  const grouped = useOrdersByProduct(groupedQuery, byProduct);
  const selection = useSelection((data?.items ?? []).map((o) => o.id));
  const counts = data?.statusCounts;
  const statusCents = data?.statusTotalCents;
  const activeTotal = counts ? counts.pending + counts.printing + counts.ready + (data?.unpaidCount ?? 0) : 0;
  /** Total em € com os filtros da página (pesquisa, período e estado). */
  const shownTotalCents = data?.totalCents ?? 0;
  const shownCount = query.status ? (counts?.[query.status] ?? 0) : (data?.total ?? 0);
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

  const StatusTab = ({ value, label, count, cents, color }: { value: OrderStatus | undefined; label: string; count: number; cents: number | undefined; color?: string }) => {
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
        <Box component="span" sx={{ display: 'inline-flex', alignItems: 'baseline', gap: 0.75, flexWrap: 'wrap' }}>
          {label}
          {cents !== undefined && (
            <Box component="span" className="tabular" sx={{ fontSize: '0.8125rem', fontWeight: 500, color: 'text.secondary' }}>
              {formatCents(cents)}
            </Box>
          )}
        </Box>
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

      <Tabs value={byProduct ? 'produtos' : 'encomendas'} onChange={(_, value: string) => setParam({ vista: value === 'produtos' ? value : undefined }, false)} aria-label="Vista de encomendas" sx={{ mb: 2 }}>
        <Tab value="encomendas" label="Encomendas" />
        <Tab value="produtos" label="Por produto" />
      </Tabs>

      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, mb: 2 }} role="group" aria-label="Filtrar por estado">
        <StatusTab value={undefined} label="Todas" count={activeTotal} cents={statusCents && statusCents.pending + statusCents.printing + statusCents.ready + (data?.unpaidCents ?? 0)} />
        {ACTIVE.map((s) => (
          <StatusTab key={s} value={s} label={ORDER_STATUS_LABELS[s]} count={counts?.[s] ?? 0} cents={statusCents?.[s]} color={orderStatusColors[s].fg} />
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

      {(isLoading || (byProduct && grouped.isLoading)) && <LoadingState />}
      {error && <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />}
      {byProduct && grouped.error && <ErrorState message={errorMessage(grouped.error)} onRetry={() => grouped.refetch()} />}

      {!byProduct && data && data.total === 0 && !hasFilters && !query.status && (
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

      {byProduct && grouped.data && <Card><OrdersByProduct groups={grouped.data} /></Card>}

      {!byProduct && data && (data.total > 0 || hasFilters || query.status) && (
        <Card sx={{ position: 'relative' }}>
          {isFetching && <LinearProgress sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, borderRadius: 0 }} />}
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1}
            sx={{ px: 2, py: 1.5, alignItems: { sm: 'center' }, justifyContent: 'space-between', borderBottom: (t) => `1px solid ${t.palette.divider}` }}
          >
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {shownCount === 1 ? '1 encomenda' : `${shownCount} encomendas`}
              {query.status ? ` · ${ORDER_STATUS_LABELS[query.status]}` : ''}
              {hasFilters ? ' · com os filtros atuais' : ''}
            </Typography>
            <Typography variant="body2" className="tabular" sx={{ fontWeight: 700 }} aria-label="Total em euros">
              Total: {formatCents(shownTotalCents)}
            </Typography>
          </Stack>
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
                    <OrderStatusChip status={o.status} paid={o.paid} />
                    <PrintProgress printed={o.printedCount} total={o.itemCount} />
                  </Stack>
                  <Box sx={{ mt: 1 }}>
                    <OrderListDetails order={o} />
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
                            <OrderStatusChip status={o.status} paid={o.paid} />
                          </TableCell>
                          <TableCell align="right" onClick={(e) => e.stopPropagation()}>
                            <RowActions o={o} ask={ask} />
                          </TableCell>
                        </TableRow>
                        <TableRow>
                          <TableCell colSpan={9} sx={{ py: 0, bgcolor: '#fafbfc' }}>
                            <Collapse in={open} timeout="auto" unmountOnExit>
                              <Box sx={{ py: 1.5, pl: 6, pr: 2 }}>
                                <OrderListDetails order={o} />
                                {o.status === 'ready' && (
                                  <Stack direction="row" sx={{ justifyContent: 'flex-end', mt: 1 }}>
                                    <Button size="small" variant="outlined" startIcon={<EuroRounded />} onClick={() => ask('sold', o)}>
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
      {!byProduct && <OrdersBulkBar orders={data?.items ?? []} selection={selection} />}
      {dialog}
    </>
  );
}
