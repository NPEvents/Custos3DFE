import CalendarTodayOutlined from '@mui/icons-material/CalendarTodayOutlined';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import { Box, Button, ButtonBase, IconButton, Popover, Stack, Typography } from '@mui/material';
import { useEffect, useMemo, useRef, useState } from 'react';
import { tokens } from '../theme/theme';

/** Datas no formato ISO local `AAAA-MM-DD` (sem horas, sem fuso). */
type Ymd = string;

const WEEKDAYS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D']; // segunda a domingo (convenção PT)
const WEEKDAYS_LONG = ['segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado', 'domingo'];
const monthFmt = new Intl.DateTimeFormat('pt-PT', { month: 'long', year: 'numeric' });
const longFmt = new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'long', year: 'numeric' });

const pad = (n: number) => String(n).padStart(2, '0');
const toYmd = (d: Date): Ymd => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromYmd = (s: Ymd): Date | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const addMonths = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth() + n, 1);
const formatShort = (s: Ymd) => {
  const d = fromYmd(s);
  return d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}` : '';
};

/** 42 dias (6 semanas) a começar na segunda-feira da semana do dia 1. */
function monthGrid(month: Date): Date[] {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7; // 0 = segunda
  const start = addDays(first, -offset);
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

export interface DateFieldProps {
  value: Ymd | '';
  onChange: (value: Ymd | '') => void;
  placeholder?: string;
  /** Datas permitidas (inclusivo). */
  min?: Ymd;
  max?: Ymd;
  'aria-label'?: string;
  fullWidth?: boolean;
}

/** Campo de data com calendário próprio (PT-PT), no estilo da aplicação. */
export function DateField({ value, onChange, placeholder = 'dd/mm/aaaa', min, max, fullWidth = true, ...rest }: DateFieldProps) {
  const anchorRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const selected = value ? fromYmd(value) : null;
  const today = useMemo(() => new Date(new Date().setHours(0, 0, 0, 0)), [open]);
  const [view, setView] = useState<Date>(() => addMonths(selected ?? today, 0));
  const [focus, setFocus] = useState<Date>(selected ?? today);
  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      const base = selected ?? today;
      setView(new Date(base.getFullYear(), base.getMonth(), 1));
      setFocus(base);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Mantém o foco do teclado no dia ativo
  useEffect(() => {
    if (!open) return;
    const el = gridRef.current?.querySelector<HTMLButtonElement>(`[data-day="${toYmd(focus)}"]`);
    el?.focus({ preventScroll: true });
  }, [focus, view, open]);

  const minD = min ? fromYmd(min) : null;
  const maxD = max ? fromYmd(max) : null;
  const disabled = (d: Date) => (minD !== null && d < minD) || (maxD !== null && d > maxD);

  const choose = (d: Date) => {
    if (disabled(d)) return;
    onChange(toYmd(d));
    setOpen(false);
  };

  const moveFocus = (d: Date) => {
    setFocus(d);
    if (d.getMonth() !== view.getMonth() || d.getFullYear() !== view.getFullYear()) setView(new Date(d.getFullYear(), d.getMonth(), 1));
  };

  const onGridKey = (e: React.KeyboardEvent) => {
    const map: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (e.key in map) {
      e.preventDefault();
      moveFocus(addDays(focus, map[e.key]!));
    } else if (e.key === 'PageUp' || e.key === 'PageDown') {
      e.preventDefault();
      const n = e.key === 'PageUp' ? -1 : 1;
      moveFocus(new Date(focus.getFullYear(), focus.getMonth() + n, Math.min(focus.getDate(), 28)));
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      const dow = (focus.getDay() + 6) % 7;
      moveFocus(addDays(focus, e.key === 'Home' ? -dow : 6 - dow));
    }
  };

  const days = monthGrid(view);
  const sameDay = (a: Date | null, b: Date) => !!a && a.getTime() === b.getTime();

  return (
    <>
      <Box
        ref={anchorRef}
        sx={{
          display: 'flex',
          alignItems: 'center',
          width: fullWidth ? '100%' : 'auto',
          height: 45, // mesma altura dos TextField/Select «small» do tema
          borderRadius: 2,
          border: `1px solid ${open ? tokens.primary : tokens.border}`,
          boxShadow: open ? `0 0 0 0.5px ${tokens.primary}` : 'none',
          bgcolor: 'background.paper',
          transition: 'border-color .15s',
          '&:hover': { borderColor: open ? tokens.primary : '#c9ced6' },
        }}
      >
        <ButtonBase
          onClick={() => setOpen(true)}
          aria-label={`${rest['aria-label'] ?? 'Data'}${value ? `: ${longFmt.format(selected!)}` : ''}. Abrir calendário`}
          aria-haspopup="dialog"
          aria-expanded={open}
          sx={{ flex: 1, minWidth: 0, height: '100%', justifyContent: 'flex-start', gap: 1, pl: 1.5, pr: value ? 0.5 : 1.5, borderRadius: 2 }}
        >
          <CalendarTodayOutlined sx={{ fontSize: 17, color: value ? 'text.primary' : 'text.secondary' }} />
          <Typography noWrap className="tabular" sx={{ fontSize: '0.95rem', color: value ? 'text.primary' : 'text.secondary' }}>
            {value ? formatShort(value) : placeholder}
          </Typography>
        </ButtonBase>
        {value && (
          <IconButton size="small" onClick={() => onChange('')} aria-label="Limpar data" sx={{ mr: 0.5, color: 'text.secondary' }}>
            <CloseRounded sx={{ fontSize: 16 }} />
          </IconButton>
        )}
      </Box>

      <Popover
        open={open}
        anchorEl={anchorRef.current}
        onClose={() => setOpen(false)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        slotProps={{
          paper: {
            role: 'dialog',
            'aria-label': 'Escolher data',
            sx: { mt: 0.75, p: 2, width: 300, borderRadius: 3, border: `1px solid ${tokens.border}`, boxShadow: '0 12px 32px rgba(16,24,40,0.12)' },
          },
        }}
      >
        {/* Cabeçalho: mês e navegação */}
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
          <IconButton size="small" onClick={() => setView((v) => addMonths(v, -1))} aria-label="Mês anterior">
            <ChevronLeftRounded />
          </IconButton>
          <Typography sx={{ fontWeight: 600, fontSize: '0.95rem', textTransform: 'capitalize' }} aria-live="polite">
            {monthFmt.format(view).replace(' de ', ' ')}
          </Typography>
          <IconButton size="small" onClick={() => setView((v) => addMonths(v, 1))} aria-label="Mês seguinte">
            <ChevronRightRounded />
          </IconButton>
        </Stack>

        {/* Dias da semana */}
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', mb: 0.5 }}>
          {WEEKDAYS.map((w, i) => (
            <Typography key={i} title={WEEKDAYS_LONG[i]} sx={{ textAlign: 'center', fontSize: '0.72rem', fontWeight: 600, color: i >= 5 ? '#a1a7b0' : 'text.secondary', py: 0.5 }}>
              {w}
            </Typography>
          ))}
        </Box>

        {/* Grelha */}
        <Box ref={gridRef} role="grid" onKeyDown={onGridKey} sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', rowGap: 0.25 }}>
          {days.map((d) => {
            const inMonth = d.getMonth() === view.getMonth();
            const isSel = sameDay(selected, d);
            const isToday = sameDay(today, d);
            const isFocus = sameDay(focus, d);
            const off = disabled(d);
            return (
              <ButtonBase
                key={d.getTime()}
                data-day={toYmd(d)}
                role="gridcell"
                aria-selected={isSel}
                aria-label={`${longFmt.format(d)}${isToday ? ', hoje' : ''}`}
                tabIndex={isFocus ? 0 : -1}
                disabled={off}
                onClick={() => choose(d)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    choose(d);
                  }
                }}
                sx={{
                  height: 36,
                  mx: 'auto',
                  width: 36,
                  borderRadius: 2,
                  fontSize: '0.875rem',
                  fontVariantNumeric: 'tabular-nums',
                  fontWeight: isSel || isToday ? 600 : 400,
                  color: isSel ? 'primary.contrastText' : off ? '#c9ced6' : inMonth ? 'text.primary' : '#b3b8c0',
                  bgcolor: isSel ? 'primary.main' : 'transparent',
                  boxShadow: isToday && !isSel ? `inset 0 0 0 1.5px ${tokens.primary}` : 'none',
                  transition: 'background-color .12s',
                  '&:hover': { bgcolor: isSel ? tokens.primaryHover : tokens.primarySoft },
                  '&.Mui-focusVisible': { outline: `2px solid ${tokens.primary}`, outlineOffset: 1 },
                }}
              >
                {d.getDate()}
              </ButtonBase>
            );
          })}
        </Box>

        {/* Rodapé */}
        <Stack direction="row" sx={{ justifyContent: 'space-between', mt: 1.5, pt: 1.5, borderTop: `1px solid ${tokens.border}` }}>
          <Button
            size="small"
            sx={{ color: 'text.secondary', minHeight: 32 }}
            onClick={() => {
              onChange('');
              setOpen(false);
            }}
          >
            Limpar
          </Button>
          <Button size="small" variant="outlined" sx={{ minHeight: 32 }} disabled={disabled(today)} onClick={() => choose(today)}>
            Hoje
          </Button>
        </Stack>
      </Popover>
    </>
  );
}
