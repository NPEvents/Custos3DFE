import AddRounded from '@mui/icons-material/AddRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import SearchRounded from '@mui/icons-material/SearchRounded';
import ShoppingBasketOutlined from '@mui/icons-material/ShoppingBasketOutlined';
import { Box, Button, Card, Divider, IconButton, InputAdornment, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Tooltip, Typography } from '@mui/material';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useToast } from '../../components/toast';
import { DecimalField, EmptyState, ErrorState, FormField, LoadingState, PageHeader } from '../../components/ui';
import { costInputSchema, unitCostCents, type CostDto } from '../../contract';
import { useCosts, useInvalidateCosts } from '../../hooks/queries';
import { apiFieldErrors, numOrNaN, validate, type FieldErrors } from '../../lib/forms';
import { centsToInputText, eurosTextToCents, formatCents, formatNumber, formatUnitCost, matchesSearch, parseDecimal, toInputText } from '../../lib/format';
import { api, errorMessage } from '../../services/api';
import { tokens } from '../../theme/theme';
import { DialogShell } from '../filaments/FilamentDialogs';

const blank = { name: '', quantity: '', store: '', total: '' };

function CostDialog({ open, cost, onClose }: { open: boolean; cost: CostDto | null; onClose: () => void }) {
  const [f, setF] = useState(blank);
  const [errors, setErrors] = useState<FieldErrors>({});
  const toast = useToast();
  const refresh = useInvalidateCosts();

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setF(cost ? { name: cost.name, quantity: toInputText(cost.quantity), store: cost.store ?? '', total: centsToInputText(cost.totalCents) } : blank);
  }, [open, cost]);

  const payload = () => ({
    name: f.name,
    quantity: numOrNaN(parseDecimal(f.quantity)),
    store: f.store || null,
    totalCents: numOrNaN(eurosTextToCents(f.total)),
  });
  const { quantity, totalCents } = payload();
  const unit = quantity > 0 && totalCents >= 0 ? unitCostCents(totalCents, quantity) : null;

  const mutation = useMutation({
    mutationFn: (b: ReturnType<typeof payload>) => (cost ? api.costs.update(cost.id, b) : api.costs.create(b)),
    onSuccess: async () => {
      toast.success(cost ? 'Custo atualizado.' : 'Custo criado.');
      onClose();
      await refresh();
    },
    onError: (e) => {
      setErrors(apiFieldErrors(e));
      toast.error(errorMessage(e));
    },
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const b = payload();
    const { errors: errs } = validate(costInputSchema, b);
    if (Number.isNaN(b.quantity)) errs.quantity = 'Indique a quantidade comprada.';
    if (Number.isNaN(b.totalCents)) errs.totalCents = 'Indique o valor final.';
    setErrors(errs);
    if (Object.keys(errs).length === 0) mutation.mutate(b);
  };

  const field = (k: keyof typeof f, apiKey: string = k) => ({
    name: `cost-${k}`,
    value: f[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF((s) => ({ ...s, [k]: e.target.value })),
    error: !!errors[apiKey],
    helperText: errors[apiKey],
  });

  return (
    <DialogShell
      open={open}
      onClose={onClose}
      busy={mutation.isPending}
      onSubmit={submit}
      title={cost ? 'Editar custo' : 'Novo custo'}
      subtitle={cost ? 'Os produtos já registados mantêm o preço anterior até serem recalculados.' : 'Sacas, caixas, marcadores, cola, velas, peças para porta-chaves…'}
      actions={
        <>
          <Button variant="outlined" onClick={onClose} disabled={mutation.isPending}>
            Cancelar
          </Button>
          <Button type="submit" variant="contained" disabled={mutation.isPending}>
            {mutation.isPending ? 'A guardar…' : cost ? 'Guardar alterações' : 'Criar custo'}
          </Button>
        </>
      }
    >
      <Stack spacing={2.5}>
        <FormField label="Nome" placeholder="Ex.: Argolas para porta-chaves" autoFocus {...field('name')} />
        <FormField label="Onde foi comprado (opcional)" placeholder="Ex.: Amazon, loja do bairro…" {...field('store')} />
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr' } }}>
          <DecimalField label="Quantidade" placeholder="0" {...field('quantity')} />
          <DecimalField label="Valor final (€)" placeholder="0,00" {...field('total', 'totalCents')} />
          <Box>
            <Typography component="div" variant="body2" sx={{ fontWeight: 500, mb: 0.75 }}>
              Preço por unidade
            </Typography>
            <Box
              role="status"
              aria-label="Preço por unidade"
              className="tabular"
              sx={{ height: 45, px: 1.75, display: 'flex', alignItems: 'center', borderRadius: 2, border: `1px solid ${tokens.border}`, bgcolor: tokens.surfaceMuted, fontWeight: 600 }}
            >
              {unit === null ? '—' : formatUnitCost(unit)}
            </Box>
          </Box>
        </Box>
      </Stack>
    </DialogShell>
  );
}

export function CostsPage() {
  const { data, isLoading, error, refetch } = useCosts();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<{ open: boolean; cost: CostDto | null }>({ open: false, cost: null });
  const [removing, setRemoving] = useState<CostDto | null>(null);
  const toast = useToast();
  const refresh = useInvalidateCosts();
  const remove = useMutation({
    mutationFn: (id: string) => api.costs.remove(id),
    onSuccess: async () => {
      setRemoving(null);
      toast.success('Custo eliminado.');
      await refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const rows = (data ?? []).filter((c) => matchesSearch(`${c.name} ${c.store ?? ''}`, search));
  const total = rows.reduce((s, c) => s + c.totalCents, 0);
  const create = (
    <Button variant="contained" startIcon={<AddRounded />} onClick={() => setEditing({ open: true, cost: null })}>
      Novo custo
    </Button>
  );

  return (
    <>
      <PageHeader title="Custos" subtitle="Material de apoio às impressões. Pode ser associado aos produtos como extra." actions={data && data.length > 0 ? create : undefined} />
      {isLoading && <LoadingState />}
      {error && <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />}
      {data && data.length === 0 && (
        <EmptyState
          icon={<ShoppingBasketOutlined />}
          title="Ainda não há custos"
          description="Registe o que compra para as impressões: sacas, caixas, marcadores, cola, velas…"
          action={create}
        />
      )}
      {data && data.length > 0 && (
        <Card>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ p: 2, alignItems: { sm: 'center' }, justifyContent: 'space-between' }}>
            <TextField
              size="small"
              placeholder="Pesquisar por nome ou loja…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              sx={{ flex: 1, maxWidth: { sm: 420 } }}
              slotProps={{
                htmlInput: { 'aria-label': 'Pesquisar custos' },
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchRounded fontSize="small" />
                    </InputAdornment>
                  ),
                },
              }}
            />
            <Typography variant="body2" color="text.secondary">
              {rows.length === 1 ? '1 custo' : `${rows.length} custos`} · Total:{' '}
              <Box component="b" className="tabular" sx={{ color: 'text.primary' }}>
                {formatCents(total)}
              </Box>
            </Typography>
          </Stack>
          <Divider />
          {rows.length === 0 ? (
            <Typography color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
              Nenhum custo corresponde à pesquisa.
            </Typography>
          ) : (
            <TableContainer>
              <Table aria-label="Custos" sx={{ minWidth: 720 }}>
                <TableHead>
                  <TableRow>
                    <TableCell>Nome</TableCell>
                    <TableCell>Onde foi comprado</TableCell>
                    <TableCell align="right">Quantidade</TableCell>
                    <TableCell align="right">Valor final</TableCell>
                    <TableCell align="right">Preço por unidade</TableCell>
                    <TableCell sx={{ width: 104 }} />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {rows.map((c) => (
                    <TableRow key={c.id} hover sx={{ '&:last-child td': { border: 0 } }}>
                      <TableCell sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{c.name}</TableCell>
                      <TableCell sx={{ color: 'text.secondary', overflowWrap: 'anywhere' }}>{c.store ?? '—'}</TableCell>
                      <TableCell align="right" className="tabular">
                        {formatNumber(c.quantity)}
                      </TableCell>
                      <TableCell align="right" className="tabular">
                        {formatCents(c.totalCents)}
                      </TableCell>
                      <TableCell align="right" className="tabular" sx={{ fontWeight: 600 }}>
                        {formatUnitCost(c.unitCostCents)}
                      </TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                        <Tooltip title="Editar">
                          <IconButton size="small" aria-label={`Editar ${c.name}`} onClick={() => setEditing({ open: true, cost: c })}>
                            <EditOutlined fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Eliminar">
                          <IconButton size="small" aria-label={`Eliminar ${c.name}`} onClick={() => setRemoving(c)}>
                            <DeleteOutlineRounded fontSize="small" />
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
      )}
      <CostDialog open={editing.open} cost={editing.cost} onClose={() => setEditing((e) => ({ ...e, open: false }))} />
      <ConfirmDialog
        open={!!removing}
        title="Eliminar custo?"
        confirmLabel="Eliminar"
        danger
        busy={remove.isPending}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && remove.mutate(removing.id)}
      >
        <b>«{removing?.name}»</b> deixa de contar no custo total e de estar disponível como extra. Os produtos e as encomendas que já o usam mantêm o valor registado.
      </ConfirmDialog>
    </>
  );
}
