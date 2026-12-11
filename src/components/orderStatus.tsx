import CheckCircleOutlineRounded from '@mui/icons-material/CheckCircleOutlineRounded';
import EuroRounded from '@mui/icons-material/EuroRounded';
import HourglassEmptyRounded from '@mui/icons-material/HourglassEmptyRounded';
import Instagram from '@mui/icons-material/Instagram';
import MoreHorizRounded from '@mui/icons-material/MoreHorizRounded';
import PeopleAltOutlined from '@mui/icons-material/PeopleAltOutlined';
import PrintOutlined from '@mui/icons-material/PrintOutlined';
import StorefrontOutlined from '@mui/icons-material/StorefrontOutlined';
import { Box, LinearProgress, Stack, Typography } from '@mui/material';
import type { ReactElement } from 'react';
import Inventory2Outlined from '@mui/icons-material/Inventory2Outlined';
import { CONTACT_SOURCE_LABELS, statusLabel, type ContactSource, type OrderKind, type OrderStatus } from '../contract';
import { tokens } from '../theme/theme';
import { Pill } from './status';

/** Cores fixas dos estados da encomenda (independentes da cor principal do tema). */
export const orderStatusColors: Record<OrderStatus, { bg: string; fg: string; border: string }> = {
  pending: { bg: '#f3f4f6', fg: '#4b5563', border: '#dcdfe4' },
  printing: { bg: tokens.warningSoft, fg: tokens.warning, border: tokens.warningBorder },
  ready: { bg: tokens.successSoft, fg: tokens.success, border: '#b7e4cf' },
  sold: { bg: '#f1ebfe', fg: '#6b3fd4', border: '#d9c9fb' },
};

export const orderStatusIcon: Record<OrderStatus, ReactElement> = {
  pending: <HourglassEmptyRounded sx={{ fontSize: 16 }} />,
  printing: <PrintOutlined sx={{ fontSize: 16 }} />,
  ready: <CheckCircleOutlineRounded sx={{ fontSize: 16 }} />,
  sold: <EuroRounded sx={{ fontSize: 16 }} />,
};

/** Ícone do estado (num stock, «em stock» tem o ícone de caixa). */
export const statusIcon = (status: OrderStatus, kind: OrderKind = 'order') =>
  kind === 'stock' && status === 'ready' ? <Inventory2Outlined sx={{ fontSize: 16 }} /> : orderStatusIcon[status];

export function OrderStatusChip({ status, kind = 'order', paid = true }: { status: OrderStatus; kind?: OrderKind; paid?: boolean }) {
  if (status === 'sold' && !paid) {
    return <Pill {...orderStatusColors.printing} icon={<EuroRounded sx={{ fontSize: 16 }} />}>Falta pagamento</Pill>;
  }
  return (
    <Pill {...orderStatusColors[status]} icon={statusIcon(status, kind)}>
      {statusLabel(status, kind)}
    </Pill>
  );
}

/** Estado de um produto dentro da encomenda (não o da encomenda): impresso ou por imprimir. */
export function ItemPrintedChip({ printed }: { printed: boolean }) {
  return printed ? (
    <Pill {...orderStatusColors.ready} icon={<CheckCircleOutlineRounded sx={{ fontSize: 16 }} />}>
      Impresso
    </Pill>
  ) : (
    <Pill {...orderStatusColors.pending} icon={<HourglassEmptyRounded sx={{ fontSize: 16 }} />}>
      Por imprimir
    </Pill>
  );
}

export const contactSourceIcon: Record<ContactSource, ReactElement> = {
  instagram: <Instagram sx={{ fontSize: 17 }} />,
  kiosk: <StorefrontOutlined sx={{ fontSize: 17 }} />,
  in_person: <PeopleAltOutlined sx={{ fontSize: 17 }} />,
  other: <MoreHorizRounded sx={{ fontSize: 17 }} />,
};

export function ContactSourceLabel({ source, variant = 'body2' }: { source: ContactSource | null; variant?: 'body2' | 'caption' }) {
  if (!source) return <Typography component="span" variant={variant} color="text.secondary">—</Typography>;
  return (
    <Stack direction="row" spacing={0.75} component="span" sx={{ alignItems: 'center', color: 'text.secondary', display: 'inline-flex' }}>
      {contactSourceIcon[source]}
      <Typography component="span" variant={variant} color="text.secondary">
        {CONTACT_SOURCE_LABELS[source]}
      </Typography>
    </Stack>
  );
}

/** «2/3 impressos» + barra de progresso. */
export function PrintProgress({ printed, total }: { printed: number; total: number }) {
  const pct = total > 0 ? (printed / total) * 100 : 0;
  const done = total > 0 && printed === total;
  return (
    <Box sx={{ minWidth: 110 }}>
      <Typography variant="caption" component="div" className="tabular" sx={{ mb: 0.5, color: done ? 'success.main' : 'text.secondary', fontWeight: done ? 600 : 400 }}>
        {printed}/{total} impressos
      </Typography>
      <LinearProgress
        variant="determinate"
        value={pct}
        aria-label={`${printed} de ${total} produtos impressos`}
        sx={{ height: 5, '& .MuiLinearProgress-bar': { backgroundColor: done ? tokens.successBar : '#e3a008' } }}
      />
    </Box>
  );
}
