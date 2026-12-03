import AddRounded from '@mui/icons-material/AddRounded';
import RemoveRounded from '@mui/icons-material/RemoveRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import Inventory2Outlined from '@mui/icons-material/Inventory2Outlined';
import SearchRounded from '@mui/icons-material/SearchRounded';
import {
  Box,
  Button,
  Card,
  IconButton,
  InputAdornment,
  LinearProgress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { OrderStatusChip, PrintProgress } from '../../components/orderStatus';
import { ProductImage } from '../../components/ProductImage';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../../components/ui';
import type { StockItemDto } from '../../contract';
import { useOrders, useStockItems } from '../../hooks/queries';
import { formatCents, formatOrderNumber, formatYmd } from '../../lib/format';
import { errorMessage } from '../../services/api';
import { tokens } from '../../theme/theme';
import { useOrderActions } from '../orders/useOrderActions';
import { StockAdjustDialog } from './StockAdjustDialog';
import { StockColors } from './StockColors';

const units = (n: number) => (n === 1 ? '1 unidade' : `${n} unidades`);

/**
 * Stock. Em cima, «Produtos em stock»: uma linha por produto + cores, com +/− para ajustar (o +
 * imprime mais e gasta as bobinas). Em baixo, os stocks criados (produção: em impressão → em stock).
 */
export function StockPage() {
  const navigate = useNavigate();
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setSearch(input.trim()), 250);
    return () => clearTimeout(t);
  }, [input]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const available = useStockItems({ search: search || undefined, limit: 200 });
  const [adjust, setAdjust] = useState<{ item: StockItemDto; mode: 'add' | 'remove' } | null>(null);
  const stocks = useOrders({ kind: 'stock', page, pageSize, sortBy: 'orderDate', sortDir: 'desc' });
  const { ask, dialog } = useOrderActions();

  const totalUnits = (available.data ?? []).reduce((s, i) => s + i.quantity, 0);
  const totalValue = (available.data ?? []).reduce((s, i) => s + i.quantity * i.unitCostCents, 0);

  return (
    <>
      <PageHeader
        title="Stock"
        subtitle="Produtos impressos sem encomenda, por produto e cores. Ao criar uma encomenda, escolha-os no separador «Stock»: saem daqui e não voltam a gastar filamento."
        actions={
          <Button variant="contained" startIcon={<AddRounded />} component={Link} to="/stock/novo">
            Novo stock
          </Button>
        }
      />

      {(available.isLoading || stocks.isLoading) && <LoadingState />}
      {stocks.error && <ErrorState message={errorMessage(stocks.error)} onRetry={() => stocks.refetch()} />}

      {stocks.data && stocks.data.total === 0 && !search && (available.data ?? []).length === 0 ? (
        <EmptyState
          icon={<Inventory2Outlined />}
          title="Ainda não há stock"
          description="Crie um stock com os produtos que imprimiu (ou vai imprimir) sem encomenda. O filamento é descontado das bobinas."
          action={
            <Button variant="contained" startIcon={<AddRounded />} component={Link} to="/stock/novo">
              Novo stock
            </Button>
          }
        />
      ) : (
        stocks.data && (
          <Stack spacing={2.5}>
            <Card sx={{ position: 'relative' }}>
              {available.isFetching && <LinearProgress sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, borderRadius: 0 }} />}
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ p: 2.5, pb: 1.5, justifyContent: 'space-between', alignItems: { sm: 'center' } }}>
                <Box>
                  <Typography variant="h3" component="h2">
                    Produtos em stock
                  </Typography>
                  <Typography variant="subtitle2" sx={{ mt: 0.5 }} className="tabular">
                    {units(totalUnits)} disponíveis · custo {formatCents(totalValue)}
                  </Typography>
                </Box>
                <TextField
                  size="small"
                  placeholder="Pesquisar produto…"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  slotProps={{
                    htmlInput: { 'aria-label': 'Pesquisar produto em stock' },
                    input: {
                      startAdornment: (
                        <InputAdornment position="start">
                          <SearchRounded fontSize="small" />
                        </InputAdornment>
                      ),
                    },
                  }}
                  sx={{ width: { xs: '100%', sm: 280 } }}
                />
              </Stack>
              {(available.data ?? []).length === 0 ? (
                <Typography color="text.secondary" sx={{ py: 5, textAlign: 'center' }} variant="body2">
                  {search ? `Nenhum produto em stock com «${search}».` : 'Nenhum produto em stock. Os produtos aparecem aqui quando um stock é marcado como impresso.'}
                </Typography>
              ) : (
                <TableContainer>
                  <Table size="small" aria-label="Produtos em stock" sx={{ minWidth: 640 }}>
                    <TableHead>
                      <TableRow>
                        <TableCell sx={{ width: 56 }} />
                        <TableCell>Produto</TableCell>
                        <TableCell>Cores</TableCell>
                        <TableCell align="center">Quantidade</TableCell>
                        <TableCell align="right">Custo/un.</TableCell>
                        <TableCell align="right">Preço</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {available.data!.map((s) => (
                        <TableRow key={s.id} hover>
                          <TableCell>
                            <ProductImage url={s.imageUrl} alt={s.productName} size={36} />
                          </TableCell>
                          <TableCell sx={{ fontWeight: 500 }}>{s.productName}</TableCell>
                          <TableCell>
                            <StockColors colors={s.colors} variant="body2" />
                          </TableCell>
                          <TableCell align="center" sx={{ whiteSpace: 'nowrap' }}>
                            <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', justifyContent: 'center' }}>
                              <Tooltip title="Retirar do stock">
                                <IconButton size="small" aria-label={`Retirar ${s.productName} do stock`} onClick={() => setAdjust({ item: s, mode: 'remove' })}>
                                  <RemoveRounded fontSize="small" />
                                </IconButton>
                              </Tooltip>
                              <Typography className="tabular" sx={{ fontWeight: 600, color: tokens.success, minWidth: 28, textAlign: 'center' }}>
                                {s.quantity}
                              </Typography>
                              <Tooltip title="Adicionar ao stock (imprimir mais)">
                                <IconButton size="small" aria-label={`Adicionar ${s.productName} ao stock`} onClick={() => setAdjust({ item: s, mode: 'add' })}>
                                  <AddRounded fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            </Stack>
                          </TableCell>
                          <TableCell align="right" className="tabular">
                            {formatCents(s.unitCostCents)}
                          </TableCell>
                          <TableCell align="right" className="tabular">
                            {formatCents(s.priceCents)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </Card>

            <Card sx={{ position: 'relative' }}>
              {stocks.isFetching && <LinearProgress sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, borderRadius: 0 }} />}
              <Box sx={{ p: 2.5, pb: 1.5 }}>
                <Typography variant="h3" component="h2">
                  Stocks criados
                </Typography>
                <Typography variant="subtitle2" sx={{ mt: 0.5 }}>
                  Marque os produtos como impressos no detalhe de cada stock; quando estão todos, o stock fica «Em stock».
                </Typography>
              </Box>
              <TableContainer>
                <Table aria-label="Stocks criados" sx={{ minWidth: 760, '& th, & td': { px: 1.25 } }}>
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ pl: '20px !important' }}>Nº</TableCell>
                      <TableCell>Data</TableCell>
                      <TableCell>Produtos</TableCell>
                      <TableCell>Impressão</TableCell>
                      <TableCell align="right">Unidades</TableCell>
                      <TableCell align="right">Custo</TableCell>
                      <TableCell>Estado</TableCell>
                      <TableCell align="right" sx={{ width: 96 }} />
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {stocks.data.items.map((o) => {
                      const qty = o.items.reduce((s, i) => s + i.quantity, 0);
                      // Impressos já estão em «Produtos em stock»: o stock não se elimina
                      const used = o.items.filter((i) => i.printed).length;
                      return (
                        <TableRow key={o.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/stock/${o.id}`)}>
                          <TableCell className="tabular" sx={{ fontWeight: 600, whiteSpace: 'nowrap', pl: '20px !important' }}>
                            {formatOrderNumber(o.number)}
                          </TableCell>
                          <TableCell className="tabular" sx={{ whiteSpace: 'nowrap', color: 'text.secondary' }}>
                            {formatYmd(o.orderDate)}
                          </TableCell>
                          <TableCell sx={{ maxWidth: 280 }}>
                            <Typography variant="body2" noWrap>
                              {o.items.map((i) => `${i.quantity}× ${i.productName}`).join(', ')}
                            </Typography>
                            {o.notes && (
                              <Typography variant="caption" component="div" noWrap>
                                {o.notes}
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell>
                            <PrintProgress printed={o.printedCount} total={o.itemCount} />
                          </TableCell>
                          <TableCell align="right" className="tabular" sx={{ whiteSpace: 'nowrap' }}>
                            {qty}
                          </TableCell>
                          <TableCell align="right" className="tabular" sx={{ whiteSpace: 'nowrap' }}>
                            {formatCents(o.costCents)}
                          </TableCell>
                          <TableCell>
                            <OrderStatusChip status={o.status} kind="stock" />
                          </TableCell>
                          <TableCell align="right" onClick={(e) => e.stopPropagation()} sx={{ whiteSpace: 'nowrap' }}>
                            <Tooltip title="Editar">
                              <IconButton size="small" aria-label={`Editar stock ${formatOrderNumber(o.number)}`} component={Link} to={`/stock/${o.id}/editar`}>
                                <EditOutlined fontSize="small" />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title={used > 0 ? 'Os produtos impressos já estão em «Produtos em stock»' : 'Eliminar'}>
                              <span>
                                <IconButton
                                  size="small"
                                  aria-label={`Eliminar stock ${formatOrderNumber(o.number)}`}
                                  disabled={used > 0}
                                  onClick={() => ask('delete', o)}
                                  sx={{ color: 'error.main' }}
                                >
                                  <DeleteOutlineRounded fontSize="small" />
                                </IconButton>
                              </span>
                            </Tooltip>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
              <TablePagination
                component="div"
                count={stocks.data.total}
                page={page - 1}
                rowsPerPage={pageSize}
                rowsPerPageOptions={[10, 25, 50, 100]}
                onPageChange={(_, p) => setPage(p + 1)}
                onRowsPerPageChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                labelRowsPerPage="Por página:"
                labelDisplayedRows={({ from, to, count }) => `${from}–${to} de ${count}`}
                sx={{ borderTop: (t) => `1px solid ${t.palette.divider}` }}
              />
            </Card>
          </Stack>
        )
      )}
      {dialog}
      <StockAdjustDialog item={adjust?.item ?? null} mode={adjust?.mode ?? 'add'} onClose={() => setAdjust(null)} />
    </>
  );
}
