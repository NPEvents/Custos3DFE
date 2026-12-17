import CloseRounded from '@mui/icons-material/CloseRounded';
import GroupsOutlined from '@mui/icons-material/GroupsOutlined';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, MenuItem, Popover, Tooltip, Typography, useMediaQuery, useTheme } from '@mui/material';
import { useEffect, useState } from 'react';
import type { PersonRefDto } from '../contract';
import { PersonSplitField, draftFromRefs, type SplitDraft } from './PersonSplitField';
import { formatCents } from '../lib/format';
import { errorMessage } from '../services/api';
import { useToast } from './toast';
import { usePersons } from '../hooks/queries';
import { tokens } from '../theme/theme';

/**
 * Célula «quem pagou» com troca rápida na listagem:
 * - Clica → menu para escolher logo a pessoa (o valor todo fica com ela);
 * - «Dividir por várias pessoas…» → abre o campo de divisão (com o total do item).
 *
 * `save(splits)` grava e devolve uma promessa; o componente só chama e mostra o erro.
 */
export function PaidByCell({
  paidBy,
  totalCents,
  save,
  label,
  mode = 'amount',
}: {
  paidBy: PersonRefDto[];
  /** Total do item (para dividir entre várias pessoas). null = usa o total dos splits atuais. */
  totalCents?: number | null;
  save: (splits: SplitDraft[]) => Promise<unknown>;
  /** Nome do item para os aria-labels. */
  label: string;
  /** share = partes iguais (eletricidade): sem valores, só quem entra na divisão. */
  mode?: 'amount' | 'share';
}) {
  const { data: persons } = usePersons();
  const list = persons ?? [];
  const toast = useToast();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [editing, setEditing] = useState(false);
  const [splits, setSplits] = useState<SplitDraft[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));

  useEffect(() => {
    if (!editing) return;
    setSplits(draftFromRefs(paidBy));
    setError(undefined);
  }, [editing, paidBy]);

  const total = totalCents ?? paidBy.reduce((s, p) => s + p.amountCents, 0);
  const single = paidBy.length === 1 ? paidBy[0]!.personId : paidBy.length === 0 ? '' : '__multi__';
  const isMulti = paidBy.length > 1;

  const commit = async (next: SplitDraft[]) => {
    setBusy(true);
    try {
      await save(next);
      setAnchor(null);
      setEditing(false);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const chooseSingle = (personId: string) => {
    if (!personId) return void commit([]);
    // A pessoa escolhida paga tudo: o valor do item, ou 1 parte (a eletricidade toda fica com ela).
    const amount = mode === 'share' ? 1 : total > 0 ? total : (paidBy[0]?.amountCents ?? 0);
    void commit([{ personId, amountCents: amount }]);
  };

  const text =
    paidBy.length === 0
      ? 'Sem pessoa'
      : paidBy.length === 1
        ? paidBy[0]!.name
        : mode === 'share'
          ? paidBy.map((p) => `${p.name} ${Math.max(1, p.amountCents)}p`).join(' + ')
          : paidBy.map((p) => `${p.name} ${formatCents(p.amountCents)}`).join(' + ');

  return (
    <>
      <Tooltip title="Clique para trocar quem pagou">
        <Button
          size="small"
          variant="text"
          onClick={(e) => setAnchor(e.currentTarget)}
          disabled={busy}
          aria-label={`Quem pagou: ${text}. Trocar`}
          sx={{ textTransform: 'none', color: paidBy.length === 0 ? 'text.secondary' : 'text.primary', fontWeight: 400, px: 0.75, minWidth: 0, maxWidth: '100%', justifyContent: 'flex-start', '&:hover': { bgcolor: tokens.surfaceMuted } }}
        >
          {isMulti && <GroupsOutlined sx={{ fontSize: 16, mr: 0.5, color: 'text.secondary' }} />}
          <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {text}
          </Box>
        </Button>
      </Tooltip>
      <Popover
        open={!!anchor}
        anchorEl={anchor}
        onClose={() => (busy ? undefined : setAnchor(null))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        slotProps={{ paper: { sx: { p: 1, minWidth: 220, borderRadius: 2 } } }}
      >
        <Typography variant="caption" sx={{ display: 'block', px: 1.25, pt: 0.5, pb: 0.75, color: 'text.secondary' }}>
          {mode === 'share' ? `Quem paga a ${label}?` : `Quem pagou «${label}»?`}
        </Typography>
        {mode === 'amount' && (
          <MenuItem selected={single === ''} onClick={() => chooseSingle('')} sx={{ borderRadius: 1.5 }}>
            <em>Sem pessoa</em>
          </MenuItem>
        )}
        {list.map((p) => (
          <MenuItem key={p.id} selected={mode === 'share' ? paidBy.length === 1 && single === p.id : single === p.id} onClick={() => chooseSingle(p.id)} sx={{ borderRadius: 1.5 }}>
            {p.name}
            {mode === 'share' && paidBy.length === 1 && single === p.id ? ' (paga tudo)' : ''}
          </MenuItem>
        ))}
        {mode === 'share' && <Typography variant="caption" sx={{ display: 'block', px: 1.25, pt: 0.5, pb: 0.75, color: 'text.secondary' }}>Uma pessoa paga tudo; para dividir, escolha várias abaixo.</Typography>}
        <Box sx={{ borderTop: `1px solid ${tokens.border}`, mt: 0.75, pt: 0.75 }}>
          <MenuItem
            selected={isMulti}
            onClick={() => {
              setAnchor(null);
              setEditing(true);
            }}
            sx={{ borderRadius: 1.5 }}
          >
            <GroupsOutlined fontSize="small" sx={{ mr: 1 }} /> {mode === 'share' ? 'Dividir por várias pessoas…' : 'Dividir por várias pessoas…'}
          </MenuItem>
        </Box>
      </Popover>

      {editing && (
        <Dialog open fullWidth maxWidth="xs" fullScreen={fullScreen} onClose={busy ? undefined : () => setEditing(false)} aria-labelledby="paidby-title">
          <DialogTitle id="paidby-title" sx={{ pr: 6 }}>
            {mode === 'share' ? 'Quem paga' : 'Quem pagou'}
            <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 400 }}>
              {mode === 'share' ? `${label} · por partes` : `${label} · ${formatCents(total)}`}
            </Typography>
            <IconButton onClick={() => setEditing(false)} aria-label="Fechar" sx={{ position: 'absolute', right: 12, top: 12 }}>
              <CloseRounded />
            </IconButton>
          </DialogTitle>
          <DialogContent sx={{ pt: '12px !important' }}>
            <PersonSplitField label="Escolha uma ou várias pessoas" mode={mode} totalCents={total > 0 ? total : null} splits={splits} onChange={setSplits} error={error} />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 3, pt: 1 }}>
            <Button variant="outlined" onClick={() => setEditing(false)} disabled={busy}>
              Cancelar
            </Button>
            <Button
              variant="contained"
              disabled={busy}
              onClick={() => {
                if (mode === 'share') return void commit(splits.map((s) => ({ personId: s.personId, amountCents: Math.max(1, s.amountCents) })));
                if (splits.length === 0) return void commit([]);
                if (total > 0 && splits.reduce((s, p) => s + p.amountCents, 0) !== total) {
                  setError(`A soma dos valores tem de ser igual ao total (${formatCents(total)}).`);
                  return;
                }
                void commit(splits);
              }}
            >
              {busy ? 'A guardar…' : 'Guardar'}
            </Button>
          </DialogActions>
        </Dialog>
      )}
    </>
  );
}

/** Para itens cujo total é calculado (bobinas, máquinas): guarda só os splits. */
export type PaidBySaver = (itemId: string, splits: SplitDraft[]) => Promise<unknown>;

export const paidRefsToDrafts = draftFromRefs;
