import ColorizeOutlined from '@mui/icons-material/ColorizeOutlined';
import { Box, Button, IconButton, InputAdornment, Popover, Stack, TextField, Tooltip, Typography } from '@mui/material';
import { useEffect, useRef, useState } from 'react';
import { tokens } from '../theme/theme';

// ---------------------------------------------------------------------------
// Conversões de cor
// ---------------------------------------------------------------------------

export interface Hsv {
  h: number; // 0–360
  s: number; // 0–1
  v: number; // 0–1
}

const HEX = /^#[0-9a-fA-F]{6}$/;

export function hexToHsv(hex: string): Hsv {
  const n = Number.parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max === 0 ? 0 : d / max, v: max };
}

export function hsvToHex({ h, s, v }: Hsv): string {
  const f = (k: number) => {
    const x = (k + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(x, 4 - x, 1));
  };
  const to = (x: number) =>
    Math.round(x * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${to(f(5))}${to(f(3))}${to(f(1))}`.toUpperCase();
}

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/** Arrastar com o rato/dedo dentro de um elemento: devolve a posição relativa (0–1). */
function useDrag(onMove: (x: number, y: number) => void) {
  const ref = useRef<HTMLDivElement>(null);
  const handlers = {
    onPointerDown: (e: React.PointerEvent) => {
      const el = ref.current;
      if (!el) return;
      el.setPointerCapture(e.pointerId);
      const update = (ev: { clientX: number; clientY: number }) => {
        const r = el.getBoundingClientRect();
        onMove(clamp((ev.clientX - r.left) / r.width), clamp((ev.clientY - r.top) / r.height));
      };
      update(e);
      const move = (ev: PointerEvent) => update(ev);
      const up = () => {
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerup', up);
      };
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
    },
  };
  return { ref, handlers };
}

const thumb = {
  position: 'absolute' as const,
  width: 18,
  height: 18,
  borderRadius: '50%',
  border: '3px solid #fff',
  boxShadow: '0 0 0 1px rgba(0,0,0,0.25), 0 2px 6px rgba(0,0,0,0.25)',
  transform: 'translate(-50%, -50%)',
  pointerEvents: 'none' as const,
};

// ---------------------------------------------------------------------------
// Painel
// ---------------------------------------------------------------------------

/**
 * Painel de cor personalizada (substitui o seletor nativo do browser):
 * área de saturação/brilho, barra de tonalidade, código hex e conta-gotas.
 * A cor é aplicada em tempo real; «Cancelar» repõe a anterior.
 */
export function ColorPanel({
  anchorEl,
  open,
  value,
  onChange,
  onClose,
}: {
  anchorEl: HTMLElement | null;
  open: boolean;
  value: string | null;
  onChange: (hex: string | null) => void;
  onClose: () => void;
}) {
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(value && HEX.test(value) ? value : '#4FA3E0'));
  const [hexText, setHexText] = useState('');
  const initial = useRef<string | null>(null);

  useEffect(() => {
    if (open) {
      initial.current = value;
      const start = value && HEX.test(value) ? value : '#4FA3E0';
      setHsv(hexToHsv(start));
      setHexText(start);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const apply = (next: Hsv) => {
    setHsv(next);
    const hex = hsvToHex(next);
    setHexText(hex);
    onChange(hex);
  };

  const sv = useDrag((x, y) => apply({ ...hsv, s: x, v: 1 - y }));
  const hue = useDrag((x) => apply({ ...hsv, h: x * 360 }));
  const current = hsvToHex(hsv);
  const pureHue = hsvToHex({ h: hsv.h, s: 1, v: 1 });

  const svKeys = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 0.1 : 0.01;
    const delta: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    const d = delta[e.key];
    if (!d) return;
    e.preventDefault();
    apply({ ...hsv, s: clamp(hsv.s + d[0]), v: clamp(hsv.v + d[1]) });
  };
  const hueKeys = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 1;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') apply({ ...hsv, h: (hsv.h - step + 360) % 360 });
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') apply({ ...hsv, h: (hsv.h + step) % 360 });
    else return;
    e.preventDefault();
  };

  const eyeDropperSupported = typeof window !== 'undefined' && 'EyeDropper' in window;
  const pickFromScreen = async () => {
    try {
      const Ctor = (window as unknown as { EyeDropper: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper;
      const { sRGBHex } = await new Ctor().open();
      if (HEX.test(sRGBHex)) apply(hexToHsv(sRGBHex));
    } catch {
      /* cancelado */
    }
  };

  return (
    <Popover
      open={open}
      anchorEl={anchorEl}
      onClose={onClose}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      transformOrigin={{ vertical: 'top', horizontal: 'left' }}
      slotProps={{
        paper: {
          role: 'dialog',
          'aria-label': 'Cor personalizada',
          sx: { mt: 1, p: 2, width: 288, borderRadius: 3, border: `1px solid ${tokens.border}`, boxShadow: '0 12px 32px rgba(16,24,40,0.12)' },
        },
      }}
    >
      <Typography sx={{ fontWeight: 600, fontSize: '0.95rem', mb: 1.5 }}>Cor personalizada</Typography>

      {/* Saturação (x) / brilho (y) */}
      <Box
        ref={sv.ref}
        {...sv.handlers}
        role="slider"
        tabIndex={0}
        aria-label="Saturação e brilho"
        aria-valuetext={`saturação ${Math.round(hsv.s * 100)}%, brilho ${Math.round(hsv.v * 100)}%`}
        onKeyDown={svKeys}
        sx={{
          position: 'relative',
          height: 160,
          borderRadius: 2,
          cursor: 'crosshair',
          touchAction: 'none',
          backgroundColor: pureHue,
          backgroundImage: 'linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)',
          '&:focus-visible': { outline: `2px solid ${tokens.primary}`, outlineOffset: 2 },
        }}
      >
        <Box sx={{ ...thumb, left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, bgcolor: current }} />
      </Box>

      {/* Tonalidade */}
      <Box
        ref={hue.ref}
        {...hue.handlers}
        role="slider"
        tabIndex={0}
        aria-label="Tonalidade"
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(hsv.h)}
        onKeyDown={hueKeys}
        sx={{
          position: 'relative',
          height: 12,
          mt: 2,
          mx: 0.75,
          borderRadius: 999,
          cursor: 'pointer',
          touchAction: 'none',
          background: 'linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)',
          '&:focus-visible': { outline: `2px solid ${tokens.primary}`, outlineOffset: 3 },
        }}
      >
        <Box sx={{ ...thumb, left: `${(hsv.h / 360) * 100}%`, top: '50%', bgcolor: pureHue }} />
      </Box>

      {/* Pré-visualização + hex + conta-gotas */}
      <Stack direction="row" spacing={1} sx={{ mt: 2.25, alignItems: 'center' }}>
        <Tooltip title={initial.current ? `Antes: ${initial.current}` : 'Nova cor'}>
          <Box sx={{ display: 'flex', borderRadius: 2, overflow: 'hidden', border: `1px solid ${tokens.border}`, flexShrink: 0 }}>
            <Box sx={{ width: 18, height: 36, bgcolor: initial.current ?? 'transparent', backgroundImage: initial.current ? 'none' : 'repeating-conic-gradient(#e6e8ec 0 25%, #fff 0 50%)', backgroundSize: '8px 8px' }} />
            <Box sx={{ width: 26, height: 36, bgcolor: current }} />
          </Box>
        </Tooltip>
        <TextField
          size="small"
          value={hexText}
          onChange={(e) => {
            const raw = e.target.value.trim();
            const v = raw.startsWith('#') ? raw : `#${raw}`;
            setHexText(raw);
            if (HEX.test(v)) {
              setHsv(hexToHsv(v));
              onChange(v.toUpperCase());
            }
          }}
          error={!!hexText && !HEX.test(hexText.startsWith('#') ? hexText : `#${hexText}`)}
          slotProps={{
            htmlInput: { 'aria-label': 'Código hexadecimal', maxLength: 7, spellCheck: false, style: { fontFamily: 'ui-monospace, Consolas, monospace', textTransform: 'uppercase' } },
            input: { startAdornment: <InputAdornment position="start">HEX</InputAdornment> },
          }}
          sx={{ flex: 1, '& .MuiInputAdornment-root p': { fontSize: '0.72rem', fontWeight: 600, color: 'text.secondary' } }}
        />
        {eyeDropperSupported && (
          <Tooltip title="Conta-gotas: escolher uma cor do ecrã">
            <IconButton onClick={pickFromScreen} aria-label="Conta-gotas" sx={{ border: `1px solid ${tokens.border}`, width: 40, height: 40 }}>
              <ColorizeOutlined fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
      </Stack>

      <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end', mt: 2, pt: 1.5, borderTop: `1px solid ${tokens.border}` }}>
        <Button
          size="small"
          sx={{ color: 'text.secondary', minHeight: 32 }}
          onClick={() => {
            onChange(initial.current);
            onClose();
          }}
        >
          Cancelar
        </Button>
        <Button size="small" variant="contained" sx={{ minHeight: 32 }} onClick={onClose}>
          Concluído
        </Button>
      </Stack>
    </Popover>
  );
}
