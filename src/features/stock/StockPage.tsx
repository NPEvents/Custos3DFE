import AddRounded from '@mui/icons-material/AddRounded';
import RemoveRounded from '@mui/icons-material/RemoveRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import Inventory2Outlined from '@mui/icons-material/Inventory2Outlined';
import SearchRounded from '@mui/icons-material/SearchRounded';
import {
  Box,
  Button,
  ButtonBase,
  Card,
  Chip,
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
import { useSearchParams } from 'react-router-dom';
import { ProductImage } from '../../components/ProductImage';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../../components/ui';
import type { StockItemDto } from '../../contract';
import { useStockPage } from '../../hooks/queries';
import { formatCents } from '../../lib/format';
import { errorMessage } from '../../services/api';
import { tokens } from '../../theme/theme';
import { StockAdjustDialog } from './StockAdjustDialog';
import { StockColors } from './StockColors';
import { StockFormDialog } from './StockFormDialog';

const units = (n: number) => (n === 1 ? '1 unidade' : `${n} unidades`);

/**
 * Stock: uma linha por produto + cores, com +/− para ajustar (o + imprime mais e gasta as bobinas) e
 * editar (corrige quantidade e bobinas). «Novo stock» põe um produto no stock, cor a cor.
 *
 * O filtro «Só o que está livre» tira as unidades já pedidas por encomendas por imprimir / em
 * impressão: a lista e os totais passam a mostrar só o que sobra depois de as servir.
 */
export function StockPage() {
  const [params, setParams] = useSearchParams();
  const onlyFree = params.get('livre') === '1';
  const setOnlyFree = (value: boolean) => {
    const next = new URLSearchParams(params);
    if (value) next.set('livre', '1');
    else next.delete('livre');
    setParams(next, { replace: true });
  };
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setSearch(input.trim()), 250);
    return () => clearTimeout(t);
  }, [input]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  // Nova pesquisa volta à 1.ª página
  useEffect(() => setPage(1), [search]);
  // Mudar o filtro também volta à 1.ª página
  useEffect(() => setPage(1), [onlyFree]);
  const available = useStockPage({ search: search || undefined, page, pageSize, available: onlyFree ? 'true' : undefined });
  const data = available.data;
  // Ao retirar o último de uma página (deixa de aparecer), volta à última página com linhas
  useEffect(() => {
    if (data && data.items.length === 0 && data.total > 0 && page > 1) setPage(Math.ceil(data.total / pageSize));
  }, [data, page, pageSize]);
  const [adjust, setAdjust] = useState<{ item: StockItemDto; mode: 'add' | 'remove' } | null>(null);
  /** Diálogo de criar (item null) ou editar. */
  const [form, setForm] = useState<{ item: StockItemDto | null } | null>(null);
  const newButton = (
    <Button variant="contained" startIcon={<AddRounded />} onClick={() => setForm({ item: null })}>
      Novo stock
    </Button>
  );


  return (
    <>
      <PageHeader
        title="Stock"
        subtitle="Produtos disponíveis por produto e cor. Ao vender uma encomenda, as unidades escolhidas saem do stock sem voltar a gastar filamento."
        actions={newButton}
      />

      {available.isLoading && <LoadingState />}
      {available.error && <ErrorState message={errorMessage(available.error)} onRetry={() => available.refetch()} />}

      {data && data.total === 0 && !search && !onlyFree ? (
        <EmptyState
          icon={<Inventory2Outlined />}
          title="Ainda não há stock"
          description="Ponha no stock os produtos que imprimiu sem encomenda: escolha o produto e, por cor, as bobinas e a quantidade. O filamento é descontado das bobinas."
          action={newButton}
        />
      ) : data && data.total === 0 && onlyFree && !search ? (
        <EmptyState
          icon={<Inventory2Outlined />}
          title="Tudo o que está em stock está pedido"
          description="As unidades em stock já estão reservadas a encomendas por imprimir ou em impressão. Desligue o filtro para ver o stock todo."
          action={
            <Button variant="outlined" onClick={() => setOnlyFree(false)}>
              Ver o stock todo
            </Button>
          }
        />
      ) : (
        data && (
          <Stack spacing={2.5}>
            <Card sx={{ position: 'relative' }}>
              {available.isFetching && <LinearProgress sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, borderRadius: 0 }} />}
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ p: 2.5, pb: 1.5, justifyContent: 'space-between', alignItems: { sm: 'center' } }}>
                <Box>
                  <Typography variant="h3" component="h2">
                    Produtos em stock
                  </Typography>
                  <Typography variant="subtitle2" sx={{ mt: 0.5 }} className="tabular">
                    {units(data.totalUnits)} {onlyFree ? 'livres' : 'disponíveis'} · custo {formatCents(data.totalCostCents)}
                  </Typography>
                  <Typography variant="caption" component="div">
                    {onlyFree
                      ? 'Sem as unidades já pedidas por encomendas (por imprimir ou em impressão).'
                      : 'Lucro estimado por unidade: preço de venda (ou sugerido) menos custo do stock.'}
                  </Typography>
                </Box>
                <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
                  <Tooltip title="Tira as unidades já pedidas por encomendas e mostra só o que sobra">
                    <ButtonBase
                      onClick={() => setOnlyFree(!onlyFree)}
                      aria-pressed={onlyFree}
                      sx={{
                        px: 1.75,
                        py: 1,
                        borderRadius: 2,
                        border: `1px solid ${onlyFree ? tokens.text : tokens.border}`,
                        bgcolor: onlyFree ? 'background.paper' : 'transparent',
                        fontWeight: onlyFree ? 600 : 500,
                        fontSize: '0.875rem',
                        color: onlyFree ? 'text.primary' : 'text.secondary',
                        whiteSpace: 'nowrap',
                        '&:hover': { bgcolor: 'background.paper' },
                      }}
                    >
                      Só o que está livre
                    </ButtonBase>
                  </Tooltip>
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
              </Stack>
              {data.total === 0 ? (
                <Typography color="text.secondary" sx={{ py: 5, textAlign: 'center' }} variant="body2">
                  {onlyFree ? 'Nada em stock sobra depois de servir as encomendas.' : `Nenhum produto em stock com «${search}».`}
                </Typography>
              ) : (
                <TableContainer>
                  <Table size="small" aria-label="Produtos em stock" sx={{ minWidth: 740 }}>
                    <TableHead>
                      <TableRow>
                        <TableCell sx={{ width: 56 }} />
                        <TableCell>Produto</TableCell>
                        <TableCell>Cores</TableCell>
                        <TableCell align="center">{onlyFree ? 'Livres' : 'Quantidade'}</TableCell>
                        {!onlyFree && <TableCell align="center">Reservado</TableCell>}
                        <TableCell align="right">Custo/un.</TableCell>
                        <TableCell align="right">Custo total</TableCell>
                        <TableCell align="right">Preço</TableCell>
                        <TableCell align="right">Lucro estimado/un.</TableCell>
                        <TableCell sx={{ width: 56 }} />
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {data.items.map((s) => (
                        <TableRow key={s.id} hover>
                          <TableCell>
                            <ProductImage url={s.imageUrl} alt={s.productName} size={36} />
                          </TableCell>
                          <TableCell sx={{ fontWeight: 500 }}>{s.productName}</TableCell>
                          <TableCell>
                            <StockColors colors={s.colors} />
                          </TableCell>
                          <TableCell align="center" sx={{ whiteSpace: 'nowrap' }}>
                            <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', justifyContent: 'center' }}>
                              <Tooltip title="Retirar do stock">
                                <IconButton size="small" aria-label={`Retirar ${s.productName} do stock`} onClick={() => setAdjust({ item: s, mode: 'remove' })}>
                                  <RemoveRounded fontSize="small" />
                                </IconButton>
                              </Tooltip>
                              <Typography className="tabular" sx={{ fontWeight: 600, color: s.available > 0 ? tokens.success : tokens.warning, minWidth: 28, textAlign: 'center' }}>
                                {onlyFree ? s.available : s.quantity}
                              </Typography>
                              <Tooltip title="Adicionar ao stock (imprimir mais)">
                                <IconButton size="small" aria-label={`Adicionar ${s.productName} ao stock`} onClick={() => setAdjust({ item: s, mode: 'add' })}>
                                  <AddRounded fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            </Stack>
                          </TableCell>
                          {!onlyFree && (
                            <TableCell align="center" sx={{ whiteSpace: 'nowrap' }}>
                              {s.orderedUnits > 0 ? (
                                <Tooltip title={`${units(s.orderedUnits)} pedidas por encomendas · ${units(Math.max(0, s.available))} livres depois de as servir`}>
                                  <Chip
                                    size="small"
                                    variant="outlined"
                                    label={`−${Math.min(s.orderedUnits, s.quantity)} · ${Math.max(0, s.available)} livres`}
                                    sx={{ fontWeight: 600, color: s.available === 0 ? 'warning.main' : 'text.secondary' }}
                                  />
                                </Tooltip>
                              ) : (
                                <Typography variant="caption" color="text.secondary">—</Typography>
                              )}
                            </TableCell>
                          )}
                          <TableCell align="right" className="tabular">
                            {formatCents(s.unitCostCents)}
                          </TableCell>
                          <TableCell align="right" className="tabular">
                            {formatCents(s.unitCostCents * s.quantity)}
                          </TableCell>
                          <TableCell align="right" className="tabular">
                            {formatCents(s.priceCents)}
                          </TableCell>
                          <TableCell align="right" className="tabular" sx={{ whiteSpace: 'nowrap', fontWeight: 600, color: s.priceCents === null ? 'text.secondary' : s.priceCents - s.unitCostCents < 0 ? 'error.main' : 'success.main' }}>
                            {formatCents(s.priceCents === null ? null : s.priceCents - s.unitCostCents)}
                          </TableCell>
                          <TableCell align="right">
                            <Tooltip title="Editar (quantidade e bobinas)">
                              <IconButton size="small" aria-label={`Editar ${s.productName} no stock`} onClick={() => setForm({ item: s })}>
                                <EditOutlined fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
              {data.total > 0 && (
                <TablePagination
                  component="div"
                  count={data.total}
                  page={Math.min(page - 1, Math.max(0, Math.ceil(data.total / pageSize) - 1))}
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
              )}
            </Card>

          </Stack>
        )
      )}
      <StockFormDialog open={!!form} item={form?.item ?? null} onClose={() => setForm(null)} />
      <StockAdjustDialog item={adjust?.item ?? null} mode={adjust?.mode ?? 'add'} onClose={() => setAdjust(null)} />
    </>
  );
}
