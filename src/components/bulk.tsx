import CloseRounded from '@mui/icons-material/CloseRounded';
import { Box, Button, Checkbox, IconButton, Paper, Slide, Stack, Tooltip, Typography, type ButtonProps } from '@mui/material';
import { useMutation } from '@tanstack/react-query';
import { useMemo, useState, type ReactNode } from 'react';
import type { BulkResultDto } from '../contract';
import { errorMessage } from '../services/api';
import { tokens } from '../theme/theme';
import { useToast } from './toast';

export interface Selection {
  ids: string[];
  has: (id: string) => boolean;
  toggle: (id: string) => void;
  /** Seleciona/limpa tudo o que está visível. */
  toggleAll: () => void;
  all: boolean;
  some: boolean;
  clear: () => void;
}

/** Seleção múltipla. Só conta o que está visível: mudar de filtro ou página nunca altera registos escondidos. */
export function useSelection(visibleIds: string[]): Selection {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const key = visibleIds.join();
  return useMemo(() => {
    const ids = visibleIds.filter((id) => picked.has(id));
    const all = visibleIds.length > 0 && ids.length === visibleIds.length;
    return {
      ids,
      has: (id) => picked.has(id),
      toggle: (id) =>
        setPicked((prev) => {
          const next = new Set(prev);
          if (!next.delete(id)) next.add(id);
          return next;
        }),
      toggleAll: () => setPicked(all ? new Set() : new Set(visibleIds)),
      all,
      some: ids.length > 0 && !all,
      clear: () => setPicked(new Set()),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, picked]);
}

export function SelectAllCheckbox({ selection, label }: { selection: Selection; label: string }) {
  return (
    <Checkbox size="small" checked={selection.all} indeterminate={selection.some} onChange={selection.toggleAll} slotProps={{ input: { 'aria-label': label } }} />
  );
}

export function SelectCheckbox({ selection, id, label }: { selection: Selection; id: string; label: string }) {
  return (
    <Checkbox
      size="small"
      checked={selection.has(id)}
      onClick={(e) => e.stopPropagation()}
      onChange={() => selection.toggle(id)}
      slotProps={{ input: { 'aria-label': `Selecionar ${label}` } }}
    />
  );
}

/** Barra fixa com as ações em massa; só aparece com registos selecionados. */
export function BulkBar({ selection, noun, children }: { selection: Selection; noun: [string, string]; children: ReactNode }) {
  const n = selection.ids.length;
  return (
    <>
      {n > 0 && <Box sx={{ height: { xs: 190, md: 88 } }} />}
      <Slide direction="up" in={n > 0} mountOnEnter unmountOnExit>
        <Paper
          role="toolbar"
          aria-label="Ações para os registos selecionados"
          sx={{
            position: 'fixed',
            bottom: 20,
            left: 0,
            right: 0,
            mx: 'auto',
            width: 'fit-content',
            maxWidth: 'calc(100vw - 24px)',
            zIndex: 20,
            px: 1.5,
            py: 1,
            borderRadius: 3,
            border: `1px solid ${tokens.border}`,
            boxShadow: '0 12px 32px rgba(16,24,40,0.18)',
          }}
        >
          <Stack direction="row" sx={{ alignItems: 'center', gap: 1, flexWrap: 'wrap', justifyContent: 'center' }}>
            <Tooltip title="Limpar seleção">
              <IconButton size="small" onClick={selection.clear} aria-label="Limpar seleção">
                <CloseRounded fontSize="small" />
              </IconButton>
            </Tooltip>
            <Typography variant="body2" sx={{ fontWeight: 600, mr: 1, whiteSpace: 'nowrap' }} aria-live="polite">
              {n} {n === 1 ? noun[0] : noun[1]}
            </Typography>
            {children}
          </Stack>
        </Paper>
      </Slide>
    </>
  );
}

export const BulkButton = (props: ButtonProps) => <Button size="small" variant="outlined" {...props} sx={{ whiteSpace: 'nowrap', minHeight: 36, ...props.sx }} />;

/**
 * Executa uma operação em massa e resume o resultado, incluindo os registos ignorados e o
 * motivo. Limpa a seleção e atualiza os dados uma única vez no fim.
 */
export function useBulk(selection: Selection, refresh: () => unknown, onDone?: () => void) {
  const toast = useToast();
  return useMutation({
    mutationFn: ({ run }: { run: (ids: string[]) => Promise<BulkResultDto>; done: (n: number) => string }) => run(selection.ids),
    onSuccess: async (r, { done }) => {
      const skipped = r.skipped.length;
      if (skipped > 0) {
        const reasons = r.skipped.slice(0, 3).map((s) => `${s.label}: ${s.reason}`);
        toast.info(`${r.updated > 0 ? `${done(r.updated)} ` : ''}${skipped === 1 ? 'Ignorado 1' : `Ignorados ${skipped}`} — ${reasons.join(' ')}${skipped > 3 ? ' …' : ''}`);
      } else {
        toast.success(done(r.updated));
      }
      selection.clear();
      onDone?.();
      await refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
}
