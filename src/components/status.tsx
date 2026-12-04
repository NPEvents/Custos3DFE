import CheckCircleOutlineRounded from '@mui/icons-material/CheckCircleOutlineRounded';
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded';
import HighlightOffRounded from '@mui/icons-material/HighlightOffRounded';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import { Box, ButtonBase, CircularProgress, Divider, LinearProgress, ListSubheader, Menu, MenuItem, Stack, Typography } from '@mui/material';
import { PRINT_STATUS_LABELS, PRINT_STATUSES, type PrintStatus, type StockStatus } from '../contract';
import { useState, type ReactElement, type ReactNode } from 'react';
import { useSetPrintStatus } from '../hooks/queries';
import { errorMessage } from '../services/api';
import { tokens } from '../theme/theme';
import { useToast } from './toast';

export const statusIcon: Record<PrintStatus, ReactElement> = {
  pending: <ScheduleRounded sx={{ fontSize: 16 }} />,
  successful: <CheckCircleOutlineRounded sx={{ fontSize: 16 }} />,
  failed: <HighlightOffRounded sx={{ fontSize: 16 }} />,
};

/** Cores fixas dos estados da impressão (independentes da cor principal do tema). */
export const statusColors: Record<PrintStatus, { bg: string; fg: string; border: string }> = {
  pending: { bg: tokens.warningSoft, fg: tokens.warning, border: tokens.warningBorder },
  successful: { bg: tokens.successSoft, fg: tokens.success, border: '#b7e4cf' },
  failed: { bg: tokens.errorSoft, fg: tokens.error, border: '#f5c2c2' },
};

export function Pill({ bg, fg, border, icon, children }: { bg: string; fg: string; border: string; icon?: ReactElement; children: string }) {
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.6,
        px: 1.25,
        py: 0.35,
        borderRadius: 999,
        border: `1px solid ${border}`,
        bgcolor: bg,
        color: fg,
        fontSize: '0.8125rem',
        fontWeight: 500,
        lineHeight: 1.5,
        whiteSpace: 'nowrap',
      }}
    >
      {icon}
      {children}
    </Box>
  );
}

export function PrintStatusChip({ status }: { status: PrintStatus }) {
  const c = statusColors[status];
  return (
    <Pill {...c} icon={statusIcon[status]}>
      {PRINT_STATUS_LABELS[status]}
    </Pill>
  );
}

/** Chip de estado com menu rápido. Usa exclusivamente PATCH /api/products/:id/print-status. */
export function PrintStatusMenu({ productId, status }: { productId: string; status: PrintStatus }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const mutation = useSetPrintStatus();
  const toast = useToast();

  const choose = (s: PrintStatus) => {
    setAnchor(null);
    if (s === status) return;
    mutation.mutate(
      { id: productId, status: s },
      {
        onSuccess: () => toast.success(`Estado alterado para «${PRINT_STATUS_LABELS[s]}».`),
        onError: (e) => toast.error(errorMessage(e)),
      },
    );
  };

  return (
    <>
      <ButtonBase
        onClick={(e) => {
          e.stopPropagation();
          setAnchor(e.currentTarget);
        }}
        disabled={mutation.isPending}
        aria-haspopup="menu"
        aria-label={`Estado da impressão: ${PRINT_STATUS_LABELS[status]}. Alterar estado`}
        sx={{ borderRadius: 999, gap: 0.5, pr: 0.5 }}
      >
        <PrintStatusChip status={status} />
        {mutation.isPending ? <CircularProgress size={14} /> : <ExpandMoreRounded sx={{ fontSize: 18, color: 'text.secondary' }} />}
      </ButtonBase>
      <Menu
        anchorEl={anchor}
        open={!!anchor}
        onClose={() => setAnchor(null)}
        onClick={(e) => e.stopPropagation()}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ list: { dense: false, sx: { minWidth: 210 } } }}
      >
        <ListSubheader sx={{ lineHeight: '36px', fontSize: '0.7rem', fontWeight: 600, letterSpacing: '0.08em', color: 'text.secondary' }}>
          ESTADO DA IMPRESSÃO
        </ListSubheader>
        {PRINT_STATUSES.map((s) => (
          <MenuItem
            key={s}
            selected={s === status}
            disabled={s === status}
            onClick={() => choose(s)}
            sx={{
              '& svg': { color: statusColors[s].fg },
              '&.Mui-selected, &.Mui-selected.Mui-disabled': { bgcolor: statusColors[s].bg, color: statusColors[s].fg, opacity: 1 },
            }}
          >
            {statusIcon[s]}
            {PRINT_STATUS_LABELS[s]}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}

const stockLabels: Record<StockStatus, string> = { available: 'Disponível', low: 'Stock baixo', empty: 'Esgotado' };
const stockColors: Record<StockStatus, { bg: string; fg: string; border: string }> = {
  available: { bg: tokens.successSoft, fg: tokens.success, border: '#b7e4cf' },
  low: { bg: tokens.warningSoft, fg: tokens.warning, border: tokens.warningBorder },
  empty: { bg: tokens.errorSoft, fg: tokens.error, border: '#f5c2c2' },
};

export function StockStatusChip({ status }: { status: StockStatus }) {
  return <Pill {...stockColors[status]}>{stockLabels[status]}</Pill>;
}

export function StockBar({ current, initial, status }: { current: number; initial: number; status: StockStatus }) {
  const pct = initial > 0 ? Math.max(0, Math.min(100, (current / initial) * 100)) : 0;
  const color = status === 'available' ? tokens.successBar : status === 'low' ? '#e3a008' : tokens.error;
  return (
    <LinearProgress
      variant="determinate"
      value={pct}
      aria-label={`Stock restante ${Math.round(pct)}%`}
      sx={{ '& .MuiLinearProgress-bar': { backgroundColor: color } }}
    />
  );
}

export function StatTile({ label, value, hint, icon, color, footer }: { label: string; value: string; hint: string; icon: ReactElement; color?: string; footer?: ReactNode }) {
  return (
    <Stack sx={{ height: '100%' }}>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 1 }}>
        <Typography variant="body2" sx={{ color: 'text.secondary', fontWeight: 500, fontSize: '0.9rem' }}>
          {label}
        </Typography>
        <Box sx={{ width: 32, height: 32, borderRadius: 2, bgcolor: tokens.surfaceMuted, display: 'grid', placeItems: 'center', color: 'text.secondary', flexShrink: 0 }}>
          {icon}
        </Box>
      </Stack>
      <Typography className="tabular" sx={{ fontSize: '1.75rem', fontWeight: 600, letterSpacing: '-0.02em', mt: 1.5, color: color ?? 'text.primary' }}>
        {value}
      </Typography>
      <Typography variant="caption" sx={{ mt: 0.5, fontSize: '0.8125rem' }}>
        {hint}
      </Typography>
      {footer && (
        <>
          <Divider sx={{ mt: 'auto', pt: 1.5 }} />
          <Box sx={{ pt: 1.25 }}>{footer}</Box>
        </>
      )}
    </Stack>
  );
}
