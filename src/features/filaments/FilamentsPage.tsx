import AddRounded from '@mui/icons-material/AddRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import HistoryRounded from '@mui/icons-material/HistoryRounded';
import LayersOutlined from '@mui/icons-material/LayersOutlined';
import MoreHorizRounded from '@mui/icons-material/MoreHorizRounded';
import ReplayRounded from '@mui/icons-material/ReplayRounded';
import TaskAltRounded from '@mui/icons-material/TaskAltRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import ShoppingCartOutlined from '@mui/icons-material/ShoppingCartOutlined';
import SwapVertRounded from '@mui/icons-material/SwapVertRounded';
import { Box, Button, Card, Chip, Divider, IconButton, InputAdornment, Menu, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { catalogSpoolName, findCatalogColor, type FilamentDto, type StockStatus } from '../../contract';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { SelectAllCheckbox, SelectCheckbox, useSelection, type Selection } from '../../components/bulk';
import { ColorDot } from '../../components/color';
import { StockBar, StockStatusChip } from '../../components/status';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useToast } from '../../components/toast';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../../components/ui';
import { keys, useFilaments } from '../../hooks/queries';
import { formatCents, formatFactor, formatGrams } from '../../lib/format';
import { api, errorMessage } from '../../services/api';
import { PaidByCell } from '../../components/PaidByCell';
import type { SplitDraft } from '../../components/PersonSplitField';
import { FilamentDialog, StockHistoryDialog, StockMovementDialog } from './FilamentDialogs';
import { FilamentPurchaseDialog, FilamentsBulkBar } from './FilamentsBulk';

function SpoolCard({
  s,
  selection,
  onEdit,
  onMovement,
  onHistory,
}: {
  s: FilamentDto;
  selection: Selection;
  onEdit: () => void;
  onMovement: () => void;
  onHistory: () => void;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [confirmDone, setConfirmDone] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const qc = useQueryClient();
  const toast = useToast();
  const toggle = useMutation({
    mutationFn: () => api.filaments.setActive(s.id, !s.isActive),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: keys.filaments });
      qc.invalidateQueries({ queryKey: keys.dashboard });
      setConfirmDone(false);
      toast.success(r.isActive ? 'Bobina reaberta.' : 'Bobina concluída.');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: () => api.filaments.remove(s.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.filaments });
      qc.invalidateQueries({ queryKey: keys.dashboard });
      setConfirmDelete(false);
      toast.success('Bobina eliminada.');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const saveSpoolPaidBy = async (spool: FilamentDto, splits: SplitDraft[]) => {
    await api.filaments.update(spool.id, {
      name: spool.name,
      brand: spool.brand,
      materialType: spool.materialType,
      color: spool.color,
      colorHex: spool.colorHex,
      colorCode: spool.colorCode,
      pricePerKgCents: spool.pricePerKgCents,
      efficiencyFactor: spool.efficiencyFactor,
      lowStockThresholdGrams: spool.lowStockThresholdGrams,
      isActive: spool.isActive,
      paidBy: splits,
    });
    toast.success('Quem pagou atualizado.');
    await Promise.all([qc.invalidateQueries({ queryKey: keys.filaments }), qc.invalidateQueries({ queryKey: keys.dashboard }), qc.invalidateQueries({ queryKey: keys.persons })]);
  };
  const close = (fn?: () => void) => () => {
    setAnchor(null);
    fn?.();
  };
  const pct = s.initialWeightGrams > 0 ? Math.round((s.currentStockGrams / s.initialWeightGrams) * 100) : 0;
  // Com o nome automático («PLA Matte Plum — Bobina 2»), o tipo e a cor já estão no título.
  const catalogColor = findCatalogColor(s.colorCode);
  const autoNamed = !!catalogColor && s.name.startsWith(catalogSpoolName(catalogColor));
  const subtitle = [!autoNamed && s.materialType, !autoNamed && s.color, s.colorCode, s.brand].filter(Boolean).join(' · ');

  return (
    <Card sx={{ p: 2.5, opacity: s.isActive ? 1 : 0.65, ...(selection.has(s.id) && { borderColor: 'primary.main', boxShadow: (t) => `0 0 0 1px ${t.palette.primary.main}` }) }}>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <Stack direction="row" spacing={1.25} sx={{ minWidth: 0, alignItems: 'center' }}>
          <Box sx={{ ml: -1, mr: -1 }}>
            <SelectCheckbox selection={selection} id={s.id} label={s.name} />
          </Box>
          <ColorDot hex={s.colorHex} size={22} title={s.color ?? undefined} />
          <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontWeight: 600, lineHeight: 1.3, overflowWrap: 'anywhere' }}>
            {s.name}
          </Typography>
          <Typography variant="caption" sx={{ fontSize: '0.8125rem', overflowWrap: 'anywhere' }} component="div">
            {subtitle || 'Sem material/cor'}
            {!s.isActive && ' · Concluída'}
          </Typography>
          </Box>
        </Stack>
        <IconButton onClick={(e) => setAnchor(e.currentTarget)} aria-label={`Ações para ${s.name}`} aria-haspopup="menu" size="small">
          <MoreHorizRounded />
        </IconButton>
        <Menu anchorEl={anchor} open={!!anchor} onClose={close()} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
          <MenuItem onClick={close(onEdit)}>
            <EditOutlined fontSize="small" /> Editar
          </MenuItem>
          <MenuItem onClick={close(onMovement)} disabled={!s.isActive}>
            <SwapVertRounded fontSize="small" /> Movimento de stock
          </MenuItem>
          <MenuItem onClick={close(onHistory)}>
            <HistoryRounded fontSize="small" /> Histórico
          </MenuItem>
          <Divider />
          <MenuItem onClick={close(() => (s.isActive ? setConfirmDone(true) : toggle.mutate()))}>
            {s.isActive ? <TaskAltRounded fontSize="small" /> : <ReplayRounded fontSize="small" />} {s.isActive ? 'Marcar como concluída' : 'Reabrir bobina'}
          </MenuItem>
          {/* Só se elimina uma bobina por usar (ex.: criada por engano); as usadas ficam para o histórico */}
          <MenuItem onClick={close(() => setConfirmDelete(true))} disabled={!s.unused} sx={{ color: 'error.main' }}>
            <DeleteOutlineRounded fontSize="small" />
            <Box>
              Eliminar
              {!s.unused && (
                <Typography variant="caption" component="div">
                  Só bobinas ainda por usar
                </Typography>
              )}
            </Box>
          </MenuItem>
        </Menu>
        <ConfirmDialog open={confirmDelete} title="Eliminar bobina?" confirmLabel="Eliminar" danger busy={remove.isPending} onClose={() => setConfirmDelete(false)} onConfirm={() => remove.mutate()}>
          <b>«{s.name}»</b> ainda não foi usada ({formatGrams(s.currentStockGrams)}) e vai ser eliminada. Use isto para bobinas criadas por engano.
        </ConfirmDialog>
        <ConfirmDialog open={confirmDone} title="Marcar bobina como concluída?" confirmLabel="Sim, está concluída" busy={toggle.isPending} onClose={() => setConfirmDone(false)} onConfirm={() => toggle.mutate()}>
          <b>«{s.name}»</b> passa a 0 g (tem {formatGrams(s.currentStockGrams)}) e deixa de aparecer ao criar produtos. Se a reabrir, volta ao stock que tinha.
        </ConfirmDialog>
      </Stack>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mt: 1.5 }}>
        {s.isActive ? (
          <StockStatusChip status={s.stockStatus} />
        ) : (
          <Chip size="small" variant="outlined" icon={<TaskAltRounded />} label="Concluída" />
        )}
        <Typography variant="body2" color="text.secondary" className="tabular">
          {formatCents(s.pricePerKgCents)}/kg
        </Typography>
      </Stack>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', mt: 2, mb: 1 }}>
        <Typography className="tabular" sx={{ fontWeight: 600, fontSize: '1.05rem' }}>
          {formatGrams(s.currentStockGrams)}
          <Typography component="span" variant="caption" sx={{ ml: 1 }}>
            {pct} %
          </Typography>
        </Typography>
        <Typography variant="caption" className="tabular">
          de {formatGrams(s.initialWeightGrams)}
        </Typography>
      </Stack>
      <StockBar current={s.currentStockGrams} initial={s.initialWeightGrams} status={s.stockStatus} />
      <Divider sx={{ my: 2 }} />
      <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
        <Typography variant="body2" color="text.secondary">
          Fator de eficiência
        </Typography>
        <Typography variant="body2" className="tabular" sx={{ fontWeight: 500 }}>
          {formatFactor(s.efficiencyFactor)}
        </Typography>
      </Stack>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mt: 0.5 }}>
        <Typography variant="body2" color="text.secondary">
          Pago por
        </Typography>
        <PaidByCell paidBy={s.paidBy} totalCents={Math.round((s.pricePerKgCents * s.initialWeightGrams) / 1000)} label={s.name} save={(splits) => saveSpoolPaidBy(s, splits)} />
      </Stack>
    </Card>
  );
}

export function FilamentsPage() {
  const { data, isLoading, error, refetch } = useFilaments();
  const [search, setSearch] = useState('');
  const [material, setMaterial] = useState('all');
  const [stock, setStock] = useState<'in_use' | 'all' | StockStatus | 'inactive'>('in_use');
  const [editing, setEditing] = useState<{ open: boolean; filament: FilamentDto | null }>({ open: false, filament: null });
  const [movementFor, setMovementFor] = useState<FilamentDto | null>(null);
  const [historyFor, setHistoryFor] = useState<FilamentDto | null>(null);

  const materials = useMemo(() => [...new Set((data ?? []).map((f) => f.materialType).filter((m): m is string => !!m))].sort(), [data]);
  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('pt-PT');
    // Por concluir primeiro, das mais recentes para as mais antigas; as concluídas ficam no fim.
    const sorted = [...(data ?? [])].sort(
      (a, b) => Number(b.isActive) - Number(a.isActive) || b.createdAt.localeCompare(a.createdAt) || a.name.localeCompare(b.name, 'pt-PT', { numeric: true }),
    );
    return sorted.filter((f) => {
      if (q && ![f.name, f.brand, f.materialType, f.color, f.colorCode].some((v) => v?.toLocaleLowerCase('pt-PT').includes(q))) return false;
      if (material !== 'all' && f.materialType !== material) return false;
      // Em uso (por omissão): as gastas (0 g) e as concluídas não aparecem, mas ficam guardadas
      if (stock === 'in_use') return f.isActive && f.stockStatus !== 'empty';
      if (stock === 'inactive') return !f.isActive;
      if (stock !== 'all' && (!f.isActive || f.stockStatus !== stock)) return false;
      return true;
    });
  }, [data, search, material, stock]);

  const create = () => setEditing({ open: true, filament: null });
  const [purchase, setPurchase] = useState(false);
  const selection = useSelection(filtered.map((f) => f.id));

  return (
    <>
      <PageHeader
        title="Filamentos"
        subtitle="Cada bobina é um registo individual com o seu próprio stock em gramas."
        actions={
          <>
            <Button variant="outlined" startIcon={<ShoppingCartOutlined />} onClick={() => setPurchase(true)}>
              Registar compra
            </Button>
            <Button variant="contained" startIcon={<AddRounded />} onClick={create}>
              Nova bobina
            </Button>
          </>
        }
      />
      {isLoading && <LoadingState />}
      {error && <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />}
      {data && data.length === 0 && (
        <EmptyState
          icon={<LayersOutlined />}
          title="Ainda não há bobinas"
          description="Crie a primeira bobina com o preço por kg e o fator de eficiência para começar a registar produtos."
          action={
            <Button variant="contained" startIcon={<AddRounded />} onClick={create}>
              Nova bobina
            </Button>
          }
        />
      )}
      {data && data.length > 0 && (
        <>
          <Card sx={{ p: 2, mb: 2.5 }}>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5}>
              <TextField
                size="small"
                fullWidth
                placeholder="Pesquisar por nome, marca, material, cor ou código…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                slotProps={{
                  htmlInput: { 'aria-label': 'Pesquisar bobinas' },
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchRounded fontSize="small" />
                      </InputAdornment>
                    ),
                  },
                }}
              />
              <TextField select size="small" value={material} onChange={(e) => setMaterial(e.target.value)} sx={{ minWidth: 200 }} slotProps={{ htmlInput: { 'aria-label': 'Filtrar por material' } }}>
                <MenuItem value="all">Todos os materiais</MenuItem>
                {materials.map((m) => (
                  <MenuItem key={m} value={m}>
                    {m}
                  </MenuItem>
                ))}
              </TextField>
              <TextField select size="small" value={stock} onChange={(e) => setStock(e.target.value as typeof stock)} sx={{ minWidth: 190 }} slotProps={{ htmlInput: { 'aria-label': 'Filtrar por stock' } }}>
                <MenuItem value="in_use">Em uso</MenuItem>
                <MenuItem value="available">Disponível</MenuItem>
                <MenuItem value="low">Stock baixo</MenuItem>
                <MenuItem value="empty">Gastas (0 g)</MenuItem>
                <MenuItem value="inactive">Concluídas</MenuItem>
                <MenuItem value="all">Todas</MenuItem>
              </TextField>
            </Stack>
          </Card>
          {filtered.length > 0 && (
            <Stack direction="row" sx={{ alignItems: 'center', mb: 1, ml: -0.5 }}>
              <SelectAllCheckbox selection={selection} label="Selecionar todas as bobinas visíveis" />
              <Typography variant="body2" color="text.secondary">
                Selecionar todas ({filtered.length})
              </Typography>
            </Stack>
          )}
          {filtered.length === 0 ? (
            <Typography color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
              Nenhuma bobina corresponde aos filtros.
            </Typography>
          ) : (
            <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(3, 1fr)', xl: 'repeat(4, 1fr)' } }}>
              {filtered.map((s) => (
                <SpoolCard
                  key={s.id}
                  s={s}
                  selection={selection}
                  onEdit={() => setEditing({ open: true, filament: s })}
                  onMovement={() => setMovementFor(s)}
                  onHistory={() => setHistoryFor(s)}
                />
              ))}
            </Box>
          )}
        </>
      )}
      <FilamentDialog open={editing.open} filament={editing.filament} onClose={() => setEditing((e) => ({ ...e, open: false }))} />
      <StockMovementDialog filament={movementFor} onClose={() => setMovementFor(null)} />
      <FilamentPurchaseDialog open={purchase} onClose={() => setPurchase(false)} />
      <FilamentsBulkBar filaments={data ?? []} selection={selection} />
      <StockHistoryDialog filament={historyFor} onClose={() => setHistoryFor(null)} />
    </>
  );
}
