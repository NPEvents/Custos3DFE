import AddRounded from '@mui/icons-material/AddRounded';
import RemoveRounded from '@mui/icons-material/RemoveRounded';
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
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { useEffect, useState } from 'react';
import { ProductImage } from '../../components/ProductImage';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../../components/ui';
import type { StockItemDto } from '../../contract';
import { useStockItems } from '../../hooks/queries';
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
 */
export function StockPage() {
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setSearch(input.trim()), 250);
    return () => clearTimeout(t);
  }, [input]);
  const available = useStockItems({ search: search || undefined, limit: 200 });
  const [adjust, setAdjust] = useState<{ item: StockItemDto; mode: 'add' | 'remove' } | null>(null);
  /** Diálogo de criar (item null) ou editar. */
  const [form, setForm] = useState<{ item: StockItemDto | null } | null>(null);
  const newButton = (
    <Button variant="contained" startIcon={<AddRounded />} onClick={() => setForm({ item: null })}>
      Novo stock
    </Button>
  );

  const totalUnits = (available.data ?? []).reduce((s, i) => s + i.quantity, 0);
  const totalValue = (available.data ?? []).reduce((s, i) => s + i.quantity * i.unitCostCents, 0);

  return (
    <>
      <PageHeader
        title="Stock"
        subtitle="Produtos impressos sem encomenda, por produto e cores. Ao criar uma encomenda, escolha-os no separador «Stock»: saem daqui e não voltam a gastar filamento."
        actions={newButton}
      />

      {available.isLoading && <LoadingState />}
      {available.error && <ErrorState message={errorMessage(available.error)} onRetry={() => available.refetch()} />}

      {available.data && available.data.length === 0 && !search ? (
        <EmptyState
          icon={<Inventory2Outlined />}
          title="Ainda não há stock"
          description="Ponha no stock os produtos que imprimiu sem encomenda: escolha o produto e, por cor, as bobinas e a quantidade. O filamento é descontado das bobinas."
          action={newButton}
        />
      ) : (
        available.data && (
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
                  Nenhum produto em stock com «{search}».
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
                        <TableCell sx={{ width: 56 }} />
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
                            <StockColors colors={s.colors} />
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
            </Card>

          </Stack>
        )
      )}
      <StockFormDialog open={!!form} item={form?.item ?? null} onClose={() => setForm(null)} />
      <StockAdjustDialog item={adjust?.item ?? null} mode={adjust?.mode ?? 'add'} onClose={() => setAdjust(null)} />
    </>
  );
}
