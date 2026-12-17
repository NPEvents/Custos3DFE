import AddRounded from '@mui/icons-material/AddRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import HandshakeOutlined from '@mui/icons-material/HandshakeOutlined';
import HistoryRounded from '@mui/icons-material/HistoryRounded';
import PeopleAltOutlined from '@mui/icons-material/PeopleAltOutlined';
import { Box, Button, Card, CardActionArea, Divider, IconButton, LinearProgress, MenuItem, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Tooltip, Typography, useMediaQuery, useTheme } from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Pill, StatTile } from '../../components/status';
import { useToast } from '../../components/toast';
import { DecimalField, EmptyState, ErrorState, FormField, LoadingState, PageHeader, SectionCard } from '../../components/ui';
import {
  debtSettlementInputSchema,
  personInputSchema,
  type DebtSettlementDto,
  type PaymentCategory,
  type PersonSummaryDto,
} from '../../contract';
import { usePerson, usePersons } from '../../hooks/queries';
import { apiFieldErrors, numOrNaN, validate, type FieldErrors } from '../../lib/forms';
import { centsToInputText, eurosTextToCents, formatCents, formatDate, formatDateTime, matchesSearch } from '../../lib/format';
import { api, errorMessage } from '../../services/api';
import { tokens } from '../../theme/theme';
import { DialogShell } from '../filaments/FilamentDialogs';

export const PERSONS_PATH = '/parametros/pessoas';

export const CATEGORY_LABELS: Record<PaymentCategory, string> = {
  costs: 'Custos',
  filaments: 'Filamentos',
  printers: 'Máquinas',
  electricity: 'Eletricidade',
};

const CATEGORY_COLORS: Record<PaymentCategory, { bg: string; fg: string; border: string }> = {
  costs: { bg: '#f3eefb', fg: '#5a3d8a', border: '#d6c6ee' },
  filaments: { bg: tokens.successSoft, fg: tokens.success, border: '#b7e4cf' },
  printers: { bg: '#e8f1f8', fg: '#286b9f', border: '#bfd9ee' },
  electricity: { bg: tokens.warningSoft, fg: tokens.warning, border: tokens.warningBorder },
};

/** Saldo de uma pessoa: positivo = tem a receber, negativo = deve, zero = certo. */
export function BalancePill({ person }: { person: Pick<PersonSummaryDto, 'balanceCents'> }) {
  if (person.balanceCents > 0) {
    const text = `Tem a receber ${formatCents(person.balanceCents)}`;
    return <Pill {...CATEGORY_COLORS.filaments}>{text}</Pill>;
  }
  if (person.balanceCents < 0) {
    const text = `Deve ${formatCents(-person.balanceCents)}`;
    return <Pill {...CATEGORY_COLORS.electricity}>{text}</Pill>;
  }
  return <Pill bg="#f3f4f6" fg="#4b5563" border="#dcdfe4">Contas certas</Pill>;
}

/** Botão/atalho para abater uma dívida, usado no dashboard e na página de pessoas. */
export function SettleDebtDialog({ open, fromPersonId, toPersonId, persons, onClose, onDone }: { open: boolean; fromPersonId?: string; toPersonId?: string; persons: PersonSummaryDto[]; onClose: () => void; onDone?: () => void }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const toast = useToast();
  const qc = useQueryClient();

  useEffect(() => {
    if (!open) return;
    setFrom(fromPersonId ?? '');
    setTo(toPersonId ?? '');
    setAmount('');
    setNotes('');
    setErrors({});
  }, [open, fromPersonId, toPersonId]);

  const mutation = useMutation({
    mutationFn: (b: { fromPersonId: string; toPersonId: string; amountCents: number; notes: string | null }) => api.persons.settle(b),
    onSuccess: async (s) => {
      toast.success(`Abate registado: ${s.fromName} pagou ${formatCents(s.amountCents)} a ${s.toName}.`);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['persons'] }),
        qc.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);
      onDone?.();
      onClose();
    },
    onError: (e) => {
      setErrors(apiFieldErrors(e));
      toast.error(errorMessage(e));
    },
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const b = { fromPersonId: from, toPersonId: to, amountCents: numOrNaN(eurosTextToCents(amount)), notes: notes.trim() || null };
    const { errors: errs } = validate(debtSettlementInputSchema, b);
    setErrors(errs);
    if (Object.keys(errs).length === 0) mutation.mutate(b);
  };

  return (
    <DialogShell
      open={open}
      onClose={onClose}
      busy={mutation.isPending}
      onSubmit={submit}
      maxWidth="xs"
      title="Abater dívida"
      subtitle="Registe um pagamento entre pessoas. Fica guardado no histórico e atualiza os saldos."
      actions={
        <>
          <Button variant="outlined" onClick={onClose} disabled={mutation.isPending}>
            Cancelar
          </Button>
          <Button type="submit" variant="contained" disabled={mutation.isPending}>
            {mutation.isPending ? 'A registar…' : 'Registar abate'}
          </Button>
        </>
      }
    >
      <Stack spacing={2.5}>
        <FormField label="Quem paga" select value={from} onChange={(e) => setFrom(e.target.value)} error={!!errors.fromPersonId} helperText={errors.fromPersonId}>
          {persons.map((p) => (
            <MenuItem key={p.id} value={p.id}>
              {p.name}
              {p.payableCents > 0 ? ` — deve ${formatCents(p.payableCents)}` : ''}
            </MenuItem>
          ))}
        </FormField>
        <FormField label="Quem recebe" select value={to} onChange={(e) => setTo(e.target.value)} error={!!errors.toPersonId} helperText={errors.toPersonId}>
          {persons.map((p) => (
            <MenuItem key={p.id} value={p.id} disabled={p.id === from}>
              {p.name}
              {p.receivableCents > 0 ? ` — tem a receber ${formatCents(p.receivableCents)}` : ''}
            </MenuItem>
          ))}
        </FormField>
        <DecimalField label="Valor (€)" placeholder="0,00" value={amount} onChange={(e) => setAmount(e.target.value)} error={!!errors.amountCents} helperText={errors.amountCents} />
        <FormField label="Nota (opcional)" placeholder="Ex.: transferência MB Way" value={notes} onChange={(e) => setNotes(e.target.value)} error={!!errors.notes} helperText={errors.notes} />
      </Stack>
    </DialogShell>
  );
}

function PersonDialog({ open, person, onClose }: { open: boolean; person: PersonSummaryDto | null; onClose: () => void }) {
  const [name, setName] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const toast = useToast();
  const qc = useQueryClient();

  useEffect(() => {
    if (!open) return;
    setName(person?.name ?? '');
    setErrors({});
  }, [open, person]);

  const mutation = useMutation({
    mutationFn: (b: { name: string }) => (person ? api.persons.update(person.id, b) : api.persons.create(b)),
    onSuccess: async () => {
      toast.success(person ? 'Pessoa atualizada.' : 'Pessoa criada.');
      await Promise.all([qc.invalidateQueries({ queryKey: ['persons'] }), qc.invalidateQueries({ queryKey: ['dashboard'] })]);
      onClose();
    },
    onError: (e) => {
      setErrors(apiFieldErrors(e));
      toast.error(errorMessage(e));
    },
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const b = { name };
    const { errors: errs } = validate(personInputSchema, b);
    setErrors(errs);
    if (Object.keys(errs).length === 0) mutation.mutate(b);
  };

  return (
    <DialogShell
      open={open}
      onClose={onClose}
      busy={mutation.isPending}
      onSubmit={submit}
      maxWidth="xs"
      title={person ? 'Editar pessoa' : 'Nova pessoa'}
      actions={
        <>
          <Button variant="outlined" onClick={onClose} disabled={mutation.isPending}>
            Cancelar
          </Button>
          <Button type="submit" variant="contained" disabled={mutation.isPending}>
            {mutation.isPending ? 'A guardar…' : person ? 'Guardar' : 'Criar pessoa'}
          </Button>
        </>
      }
    >
      <FormField label="Nome" placeholder="Ex.: Ana" value={name} onChange={(e) => setName(e.target.value)} error={!!errors.name} helperText={errors.name} autoFocus />
    </DialogShell>
  );
}

function SettlementHistoryDialog({ title, settlements, open, onClose }: { title: string; settlements?: DebtSettlementDto[]; open: boolean; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [removing, setRemoving] = useState<DebtSettlementDto | null>(null);
  // Sem lista vinda do pai (página de pessoas), lê o histórico completo à API.
  const remote = useQuery({ queryKey: ['persons', 'settlements'], queryFn: api.persons.settlements, enabled: open && settlements === undefined });
  const rows = settlements ?? remote.data ?? [];
  const remove = useMutation({
    mutationFn: (id: string) => api.persons.removeSettlement(id),
    onSuccess: async () => {
      toast.success('Abate removido.');
      await Promise.all([qc.invalidateQueries({ queryKey: ['persons'] }), qc.invalidateQueries({ queryKey: ['dashboard'] })]);
      setRemoving(null);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <>
      <DialogShell
        open={open}
        onClose={onClose}
        title={title}
        actions={
          <Button variant="outlined" onClick={onClose}>
            Fechar
          </Button>
        }
      >
        {remote.isLoading ? (
          <LoadingState />
        ) : rows.length === 0 ? (
          <Typography color="text.secondary" sx={{ py: 2 }}>
            Ainda não há abates registados.
          </Typography>
        ) : (
          <Stack divider={<Divider />} sx={{ pb: 1 }}>
            {rows.map((s) => (
              <Stack key={s.id} direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-start', py: 1.5, gap: 2 }}>
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>
                    {s.fromName} → {s.toName}
                  </Typography>
                  {s.notes && (
                    <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
                      {s.notes}
                    </Typography>
                  )}
                  <Typography variant="caption">{formatDateTime(s.createdAt)}</Typography>
                </Box>
                <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', flexShrink: 0 }}>
                  <Typography className="tabular" sx={{ fontWeight: 600 }}>
                    {formatCents(s.amountCents)}
                  </Typography>
                  <Tooltip title="Remover abate (volta aos saldos anteriores)">
                    <IconButton size="small" aria-label="Remover abate" onClick={() => setRemoving(s)}>
                      <DeleteOutlineRounded fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </Stack>
              </Stack>
            ))}
          </Stack>
        )}
      </DialogShell>
      <ConfirmDialog
        open={!!removing}
        title="Remover abate?"
        confirmLabel="Remover"
        danger
        busy={remove.isPending}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && remove.mutate(removing.id)}
      >
        {removing && (
          <>
            O abate de <b>{formatCents(removing.amountCents)}</b> de <b>{removing.fromName}</b> a <b>{removing.toName}</b> é removido do histórico e os saldos voltam ao que eram antes.
          </>
        )}
      </ConfirmDialog>
    </>
  );
}

/** Detalhe de uma pessoa: tudo o que ela pagou e os abates em que participou. */
function PersonDetail({ id }: { id: string }) {
  const { data, isLoading, error, refetch } = usePerson(id);
  const { data: persons } = usePersons();
  const navigate = useNavigate();
  const [settle, setSettle] = useState<{ from?: string; to?: string } | null>(null);
  const [history, setHistory] = useState(false);
  const [category, setCategory] = useState<'all' | PaymentCategory>('all');
  const [search, setSearch] = useState('');

  const payments = useMemo(() => {
    const list = data?.payments ?? [];
    return list
      .filter((p) => category === 'all' || p.category === category)
      .filter((p) => matchesSearch(`${p.label} ${p.reference ?? ''}`, search));
  }, [data, category, search]);
  const shownTotal = payments.reduce((s, p) => s + p.amountCents, 0);

  return (
    <>
      <PageHeader
        title={
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <Box component="span">{data?.person.name ?? 'Pessoa'}</Box>
            {data && <BalancePill person={data.person} />}
          </Stack>
        }
        subtitle={
          data
            ? `Pagou ${formatCents(data.person.paidTotalCents)} no total${
                data.person.paidToOthersCents > 0 ? `, abateu ${formatCents(data.person.paidToOthersCents)} a outras pessoas` : ''
              }${data.person.receivedCents > 0 ? ` e recebeu ${formatCents(data.person.receivedCents)} de abates` : ''}.`
            : undefined
        }
        actions={
          <>
            <Button variant="outlined" startIcon={<HistoryRounded />} onClick={() => setHistory(true)} disabled={!data}>
              Histórico de abates
            </Button>
            <Button variant="contained" startIcon={<HandshakeOutlined />} onClick={() => setSettle({ from: data?.person.payableCents ? id : undefined, to: data?.person.receivableCents ? id : undefined })} disabled={!data}>
              Abater dívida
            </Button>
          </>
        }
      />
      {isLoading && <LoadingState />}
      {error && <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />}
      {data && (
        <Stack spacing={2.5}>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' } }}>
            {(
              [
                ['Custos', data.person.byCategory.costsCents],
                ['Filamentos', data.person.byCategory.filamentsCents],
                ['Máquinas', data.person.byCategory.printersCents],
                ['Eletricidade', data.person.byCategory.electricityCents],
              ] as const
            ).map(([label, value]) => (
              <Card key={label} sx={{ p: 2.5 }}>
                <StatTile label={label} value={formatCents(value)} hint="Pago por esta pessoa" icon={<PeopleAltOutlined fontSize="small" />} />
              </Card>
            ))}
          </Box>

          <SectionCard title="Tudo o que esta pessoa pagou" subtitle={`${data.payments.length === 1 ? '1 pagamento' : `${data.payments.length} pagamentos`} · ${formatCents(data.person.paidTotalCents)}`}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 2 }}>
              <TextField
                size="small"
                placeholder="Pesquisar por nome…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                sx={{ flex: 1, maxWidth: { sm: 360 } }}
                slotProps={{
                  htmlInput: { 'aria-label': 'Pesquisar pagamentos' },
                  input: { startAdornment: null },
                }}
              />
              <TextField select size="small" value={category} onChange={(e) => setCategory(e.target.value as typeof category)} sx={{ minWidth: 180 }} slotProps={{ htmlInput: { 'aria-label': 'Filtrar por categoria' } }}>
                <MenuItem value="all">Todas as categorias</MenuItem>
                {(Object.keys(CATEGORY_LABELS) as PaymentCategory[]).map((c) => (
                  <MenuItem key={c} value={c}>
                    {CATEGORY_LABELS[c]}
                  </MenuItem>
                ))}
              </TextField>
              <Typography variant="body2" color="text.secondary" sx={{ alignSelf: 'center', ml: 'auto' }}>
                {payments.length === 1 ? '1 pagamento' : `${payments.length} pagamentos`} · Total:{' '}
                <Box component="b" className="tabular" sx={{ color: 'text.primary' }}>
                  {formatCents(category === 'all' && !search ? data.person.paidTotalCents : shownTotal)}
                </Box>
              </Typography>
            </Stack>
            {data.payments.length === 0 ? (
              <Typography color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
                Esta pessoa ainda não pagou nenhuma compra.
              </Typography>
            ) : payments.length === 0 ? (
              <Typography color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
                Nenhum pagamento corresponde aos filtros.
              </Typography>
            ) : (
              <TableContainer>
                <Table aria-label={`Pagamentos de ${data.person.name}`} sx={{ minWidth: 760 }}>
                  <TableHead>
                    <TableRow>
                      <TableCell>Item</TableCell>
                      <TableCell>Categoria</TableCell>
                      <TableCell>Dividido com</TableCell>
                      <TableCell>Data</TableCell>
                      <TableCell align="right">Valor pago</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {payments.map((p) => (
                      <TableRow key={p.id} hover sx={{ '&:last-child td': { border: 0 } }}>
                        <TableCell sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>
                          {p.category === 'costs' ? (
                            <Link to="/custos" style={{ color: 'inherit' }}>
                              {p.label}
                            </Link>
                          ) : p.category === 'filaments' ? (
                            <Link to="/parametros/filamentos" style={{ color: 'inherit' }}>
                              {p.label}
                            </Link>
                          ) : p.category === 'printers' ? (
                            <Link to="/parametros/impressoras" style={{ color: 'inherit' }}>
                              {p.label}
                            </Link>
                          ) : (
                            p.label
                          )}
                          {p.reference ? <Typography variant="caption" component="div" color="text.secondary">{p.reference}</Typography> : null}
                        </TableCell>
                        <TableCell>
                          <Pill {...CATEGORY_COLORS[p.category]}>{CATEGORY_LABELS[p.category]}</Pill>
                        </TableCell>
                        <TableCell sx={{ color: 'text.secondary', overflowWrap: 'anywhere' }}>
                          {p.sharedWith.length === 0 ? '—' : p.sharedWith.map((s) => `${s.name} (${formatCents(s.amountCents)})`).join(', ')}
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(p.createdAt)}</TableCell>
                        <TableCell align="right" className="tabular" sx={{ fontWeight: 600 }}>
                          {formatCents(p.amountCents)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </SectionCard>

          <SectionCard title="Abates em que participou" subtitle="Pagamentos entre pessoas que alteram os saldos.">
            {data.settlements.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                Sem abates registados para esta pessoa.
              </Typography>
            ) : (
              <Stack divider={<Divider />}>
                {data.settlements.map((s) => (
                  <Stack key={s.id} direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', py: 1.25, gap: 2 }}>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>
                        {s.fromName} → {s.toName}
                      </Typography>
                      {s.notes && (
                        <Typography variant="caption" component="div" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
                          {s.notes}
                        </Typography>
                      )}
                    </Box>
                    <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
                      <Typography className="tabular" variant="body2" sx={{ fontWeight: 600 }}>
                        {formatCents(s.amountCents)}
                      </Typography>
                      <Typography variant="caption">{formatDate(s.createdAt)}</Typography>
                    </Box>
                  </Stack>
                ))}
              </Stack>
            )}
          </SectionCard>
        </Stack>
      )}
      {settle && <SettleDebtDialog open fromPersonId={settle.from} toPersonId={settle.to} persons={persons ?? []} onClose={() => setSettle(null)} />}
      {history && <SettlementHistoryDialog title={`Histórico de abates — ${data?.person.name ?? ''}`} settlements={data?.settlements ?? []} open onClose={() => setHistory(false)} />}
      <Box sx={{ mt: 2 }}>
        <Button size="small" onClick={() => navigate(PERSONS_PATH)}>
          ← Voltar às pessoas
        </Button>
      </Box>
    </>
  );
}

export function PersonsPage() {
  const { id } = useParams();
  const { data, isLoading, error, refetch } = usePersons();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<{ open: boolean; person: PersonSummaryDto | null }>({ open: false, person: null });
  const [removing, setRemoving] = useState<PersonSummaryDto | null>(null);
  const [settling, setSettling] = useState<{ from?: string; to?: string } | null>(null);
  const [history, setHistory] = useState(false);
  const navigate = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));

  const remove = useMutation({
    mutationFn: (pid: string) => api.persons.remove(pid),
    onSuccess: async () => {
      setRemoving(null);
      toast.success('Pessoa eliminada.');
      await Promise.all([qc.invalidateQueries({ queryKey: ['persons'] }), qc.invalidateQueries({ queryKey: ['dashboard'] })]);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (id) return <PersonDetail id={id} />;

  const rows = (data ?? []).filter((p) => matchesSearch(p.name, search));
  const totalPaid = (data ?? []).reduce((s, p) => s + p.paidTotalCents, 0);
  const toReceive = (data ?? []).reduce((s, p) => s + p.receivableCents, 0);
  const toPay = (data ?? []).reduce((s, p) => s + p.payableCents, 0);
  const maxPaid = Math.max(1, ...(data ?? []).map((p) => p.paidTotalCents));
  const create = (
    <Button variant="contained" startIcon={<AddRounded />} onClick={() => setEditing({ open: true, person: null })}>
      Nova pessoa
    </Button>
  );

  return (
    <>
      <PageHeader
        title="Pessoas"
        subtitle="Quem pagou cada compra (custos, filamentos, máquinas e eletricidade), quanto gastou e quem deve a quem."
        actions={
          <>
            <Button variant="outlined" startIcon={<HistoryRounded />} onClick={() => setHistory(true)} disabled={!data}>
              Histórico de abates
            </Button>
            <Button variant="outlined" startIcon={<HandshakeOutlined />} onClick={() => setSettling({})} disabled={!data || data.length < 2}>
              Abater dívida
            </Button>
            {create}
          </>
        }
      />
      {isLoading && <LoadingState />}
      {error && <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />}
      {data && data.length === 0 && <EmptyState icon={<PeopleAltOutlined />} title="Ainda não há pessoas" description="Crie as pessoas que pagam as compras (Pedro, Nelson, Rita…)." action={create} />}
      {data && data.length > 0 && (
        <>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' }, mb: 2.5 }}>
            <Card sx={{ p: 2.5 }}>
              <StatTile label="Pago por todos" value={formatCents(totalPaid)} hint={`${data.length === 1 ? '1 pessoa' : `${data.length} pessoas`} · custos + filamentos + máquinas + eletricidade`} icon={<PeopleAltOutlined fontSize="small" />} />
            </Card>
            <Card sx={{ p: 2.5 }}>
              <StatTile label="Total a receber" value={formatCents(toReceive)} hint="Soma dos saldos positivos (quem pagou mais do que gastou)" icon={<HandshakeOutlined fontSize="small" />} color={tokens.success} />
            </Card>
            <Card sx={{ p: 2.5 }}>
              <StatTile label="Total a dever" value={formatCents(toPay)} hint="Soma dos saldos negativos (quem pagou menos)" icon={<HandshakeOutlined fontSize="small" />} color={tokens.warning} />
            </Card>
          </Box>
          <Card>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ p: 2, alignItems: { sm: 'center' }, justifyContent: 'space-between' }}>
              <TextField
                size="small"
                placeholder="Pesquisar por nome…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                sx={{ flex: 1, maxWidth: { sm: 420 } }}
                slotProps={{ htmlInput: { 'aria-label': 'Pesquisar pessoas' } }}
              />
              <Typography variant="body2" color="text.secondary">
                {rows.length === 1 ? '1 pessoa' : `${rows.length} pessoas`}
              </Typography>
            </Stack>
            <Divider />
            {rows.length === 0 ? (
              <Typography color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
                Nenhuma pessoa corresponde à pesquisa.
              </Typography>
            ) : isMobile ? (
              <Stack divider={<Divider />}>
                {rows.map((p) => (
                  <CardActionArea key={p.id} component={Link} to={`${PERSONS_PATH}/${p.id}`} sx={{ p: 2, display: 'block', textAlign: 'left' }}>
                    <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                      <Typography sx={{ fontWeight: 600 }}>{p.name}</Typography>
                      <BalancePill person={p} />
                    </Stack>
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                      Pagou {formatCents(p.paidTotalCents)}
                    </Typography>
                  </CardActionArea>
                ))}
              </Stack>
            ) : (
              <TableContainer>
                <Table aria-label="Pessoas" sx={{ minWidth: 860 }}>
                  <TableHead>
                    <TableRow>
                      <TableCell>Pessoa</TableCell>
                      <TableCell align="right">Pago</TableCell>
                      <TableCell align="right">Custos</TableCell>
                      <TableCell align="right">Filamentos</TableCell>
                      <TableCell align="right">Máquinas</TableCell>
                      <TableCell align="right">Eletricidade</TableCell>
                      <TableCell>Saldo</TableCell>
                      <TableCell sx={{ width: 170 }} />
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {rows.map((p) => (
                      <TableRow
                        key={p.id}
                        hover
                        sx={{ cursor: 'pointer', '&:last-child td': { border: 0 } }}
                        onClick={(e) => {
                          if ((e.target as HTMLElement).closest('button')) return;
                          navigate(`${PERSONS_PATH}/${p.id}`);
                        }}
                      >
                        <TableCell sx={{ fontWeight: 600 }}>
                          <Link to={`${PERSONS_PATH}/${p.id}`} style={{ color: 'inherit', textDecoration: 'none' }}>
                            {p.name}
                          </Link>
                          <LinearProgress variant="determinate" value={(p.paidTotalCents / maxPaid) * 100} sx={{ mt: 0.75, maxWidth: 180, '& .MuiLinearProgress-bar': { backgroundColor: tokens.primary } }} />
                        </TableCell>
                        <TableCell align="right" className="tabular" sx={{ fontWeight: 600 }}>
                          {formatCents(p.paidTotalCents)}
                        </TableCell>
                        <TableCell align="right" className="tabular">{formatCents(p.byCategory.costsCents)}</TableCell>
                        <TableCell align="right" className="tabular">{formatCents(p.byCategory.filamentsCents)}</TableCell>
                        <TableCell align="right" className="tabular">{formatCents(p.byCategory.printersCents)}</TableCell>
                        <TableCell align="right" className="tabular">{formatCents(p.byCategory.electricityCents)}</TableCell>
                        <TableCell>
                          <BalancePill person={p} />
                        </TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                          <Tooltip title="Abater dívida">
                            <IconButton size="small" aria-label={`Abater dívida de ${p.name}`} onClick={() => setSettling({ from: p.payableCents > 0 ? p.id : undefined, to: p.receivableCents > 0 ? p.id : undefined })}>
                              <HandshakeOutlined fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Editar nome">
                            <IconButton size="small" aria-label={`Editar ${p.name}`} onClick={() => setEditing({ open: true, person: p })}>
                              <EditOutlined fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Eliminar (só sem pagamentos)">
                            <IconButton size="small" aria-label={`Eliminar ${p.name}`} onClick={() => setRemoving(p)}>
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
        </>
      )}
      {editing.open && <PersonDialog open person={editing.person} onClose={() => setEditing((e) => ({ ...e, open: false }))} />}
      {settling && <SettleDebtDialog open fromPersonId={settling.from} toPersonId={settling.to} persons={data ?? []} onClose={() => setSettling(null)} />}
      {history && <SettlementHistoryDialog title="Histórico de abates" open onClose={() => setHistory(false)} />}
      <ConfirmDialog
        open={!!removing}
        title="Eliminar pessoa?"
        confirmLabel="Eliminar"
        danger
        busy={remove.isPending}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && remove.mutate(removing.id)}
      >
        <b>«{removing?.name}»</b> é eliminada. Só é possível eliminar pessoas sem pagamentos nem abates (para não perder o histórico).
      </ConfirmDialog>
    </>
  );
}

/** Lista de abates recentes (usada no dashboard). */
export function RecentSettlements({ settlements, persons }: { settlements: DebtSettlementDto[]; persons: PersonSummaryDto[] }) {
  const [history, setHistory] = useState(false);
  const [settle, setSettle] = useState(false);
  if (settlements.length === 0) {
    return (
      <Stack spacing={1}>
        <Typography variant="body2" color="text.secondary">
          Ainda não há abates registados.
        </Typography>
        <Box>
          <Button size="small" startIcon={<HandshakeOutlined />} onClick={() => setSettle(true)} disabled={persons.length < 2}>
            Abater dívida
          </Button>
        </Box>
        {settle && <SettleDebtDialog open persons={persons} onClose={() => setSettle(false)} />}
      </Stack>
    );
  }
  return (
    <>
      <Stack divider={<Divider />}>
        {settlements.slice(0, 5).map((s) => (
          <Stack key={s.id} direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', py: 1, gap: 2 }}>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>
                {s.fromName} → {s.toName}
              </Typography>
              {s.notes && (
                <Typography variant="caption" component="div" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
                  {s.notes}
                </Typography>
              )}
            </Box>
            <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
              <Typography className="tabular" variant="body2" sx={{ fontWeight: 600 }}>
                {formatCents(s.amountCents)}
              </Typography>
              <Typography variant="caption">{formatDate(s.createdAt)}</Typography>
            </Box>
          </Stack>
        ))}
      </Stack>
      <Stack direction="row" spacing={1} sx={{ mt: 1.5, flexWrap: 'wrap', rowGap: 1 }}>
        <Button size="small" startIcon={<HandshakeOutlined />} onClick={() => setSettle(true)} disabled={persons.length < 2}>
          Abater dívida
        </Button>
        <Button size="small" startIcon={<HistoryRounded />} onClick={() => setHistory(true)}>
          Histórico
        </Button>
      </Stack>
      {settle && <SettleDebtDialog open persons={persons} onClose={() => setSettle(false)} />}
      {history && <SettlementHistoryDialog title="Histórico de abates" open onClose={() => setHistory(false)} />}
    </>
  );
}
