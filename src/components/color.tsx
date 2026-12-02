import CheckRounded from '@mui/icons-material/CheckRounded';
import ColorizeRounded from '@mui/icons-material/ColorizeRounded';
import { Box, ButtonBase, Stack, TextField, Tooltip, Typography } from '@mui/material';
import { useEffect, useState } from 'react';
import { tokens } from '../theme/theme';
import { ColorPanel } from './ColorPanel';

/** Cores habituais de filamento (nome PT-PT → hex). */
export const FILAMENT_COLORS: Array<{ name: string; hex: string }> = [
  { name: 'Preto', hex: '#1A1A1A' },
  { name: 'Branco', hex: '#F7F7F5' },
  { name: 'Cinzento', hex: '#8A8D91' },
  { name: 'Prateado', hex: '#C3C7CC' },
  { name: 'Vermelho', hex: '#D32F2F' },
  { name: 'Laranja', hex: '#F57C00' },
  { name: 'Amarelo', hex: '#FBC02D' },
  { name: 'Verde', hex: '#2E7D32' },
  { name: 'Verde-lima', hex: '#9CCC65' },
  { name: 'Azul', hex: '#1565C0' },
  { name: 'Azul-claro', hex: '#4FC3F7' },
  { name: 'Roxo', hex: '#7B1FA2' },
  { name: 'Rosa', hex: '#EC407A' },
  { name: 'Castanho', hex: '#6D4C41' },
  { name: 'Bege', hex: '#D9C7A7' },
  { name: 'Dourado', hex: '#C9A227' },
  { name: 'Natural', hex: '#EDE6D6' },
];

const HEX = /^#[0-9a-fA-F]{6}$/;

/** Luminância relativa para escolher contraste (borda/ícone). */
function isLight(hex: string): boolean {
  const n = Number.parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.299 * r + 0.587 * g + 0.114 * b > 186;
}

/** Bolinha com a cor da bobina. Sem cor → anel tracejado neutro. */
export function ColorDot({ hex, size = 14, title }: { hex: string | null | undefined; size?: number; title?: string }) {
  return (
    <Box
      component="span"
      role={title ? 'img' : undefined}
      aria-label={title}
      title={title}
      sx={{
        display: 'inline-block',
        flexShrink: 0,
        width: size,
        height: size,
        borderRadius: '50%',
        bgcolor: hex ?? 'transparent',
        border: hex ? `1px solid ${isLight(hex) ? '#cfd3da' : 'rgba(0,0,0,0.15)'}` : `1.5px dashed #c4c8cf`,
        boxShadow: hex ? 'inset 0 0 0 1px rgba(255,255,255,0.25)' : 'none',
        verticalAlign: 'middle',
      }}
    />
  );
}

/**
 * Seletor de cor: paleta de cores comuns de filamento + cor personalizada (ColorPanel) + hex.
 * Ao escolher uma cor da paleta, sugere também o nome da cor (`onPickName`).
 */
export function ColorPicker({
  value,
  onChange,
  onPickName,
  error,
}: {
  value: string | null;
  onChange: (hex: string | null) => void;
  onPickName?: (name: string) => void;
  error?: string;
}) {
  const [hexText, setHexText] = useState(value ?? '');
  const [panelAnchor, setPanelAnchor] = useState<HTMLElement | null>(null);
  useEffect(() => setHexText(value ?? ''), [value]);

  const pick = (hex: string, name?: string) => {
    onChange(hex.toUpperCase());
    if (name) onPickName?.(name);
  };
  const isPreset = !!value && FILAMENT_COLORS.some((c) => c.hex.toUpperCase() === value.toUpperCase());

  return (
    <Box>
      <Typography component="div" variant="body2" sx={{ fontWeight: 500, mb: 0.75 }} id="color-picker-label">
        Cor da bobina
      </Typography>
      <Box
        role="radiogroup"
        aria-labelledby="color-picker-label"
        sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, p: 1.5, borderRadius: 2, border: `1px solid ${error ? tokens.error : tokens.border}`, bgcolor: 'background.paper' }}
      >
        {FILAMENT_COLORS.map((c) => {
          const selected = value?.toUpperCase() === c.hex.toUpperCase();
          return (
            <Tooltip key={c.hex} title={c.name}>
              <ButtonBase
                role="radio"
                aria-checked={selected}
                aria-label={c.name}
                onClick={() => pick(c.hex, c.name)}
                sx={{
                  width: 30,
                  height: 30,
                  borderRadius: '50%',
                  bgcolor: c.hex,
                  border: `1px solid ${isLight(c.hex) ? '#cfd3da' : 'rgba(0,0,0,0.12)'}`,
                  outline: selected ? `2px solid ${tokens.primary}` : 'none',
                  outlineOffset: 2,
                  color: isLight(c.hex) ? '#222' : '#fff',
                  transition: 'transform .1s',
                  '&:hover': { transform: 'scale(1.1)' },
                }}
              >
                {selected && <CheckRounded sx={{ fontSize: 16 }} />}
              </ButtonBase>
            </Tooltip>
          );
        })}

        {/* Cor personalizada: painel próprio (ColorPanel) */}
        <Tooltip title="Cor personalizada">
          <ButtonBase
            onClick={(e) => setPanelAnchor(e.currentTarget)}
            aria-label="Escolher cor personalizada"
            aria-haspopup="dialog"
            sx={{
              width: 30,
              height: 30,
              borderRadius: '50%',
              background: value && !isPreset ? value : 'conic-gradient(red, yellow, lime, cyan, blue, magenta, red)',
              border: '1px solid rgba(0,0,0,0.12)',
              outline: value && !isPreset ? `2px solid ${tokens.primary}` : 'none',
              outlineOffset: 2,
              color: value && !isPreset && isLight(value) ? '#222' : '#fff',
              transition: 'transform .1s',
              '&:hover': { transform: 'scale(1.1)' },
            }}
          >
            {value && !isPreset ? <CheckRounded sx={{ fontSize: 16 }} /> : <ColorizeRounded sx={{ fontSize: 16, filter: 'drop-shadow(0 0 2px rgba(0,0,0,.6))' }} />}
          </ButtonBase>
        </Tooltip>
      </Box>
      <ColorPanel anchorEl={panelAnchor} open={!!panelAnchor} value={value} onChange={onChange} onClose={() => setPanelAnchor(null)} />

      <Stack direction="row" spacing={1} sx={{ mt: 1, alignItems: 'center' }}>
        <ColorDot hex={value && HEX.test(value) ? value : null} size={22} />
        <TextField
          size="small"
          value={hexText}
          placeholder="#RRGGBB"
          onChange={(e) => {
            const v = e.target.value.trim();
            setHexText(v);
            const withHash = v.startsWith('#') ? v : `#${v}`;
            if (HEX.test(withHash)) onChange(withHash.toUpperCase());
            else if (v === '') onChange(null);
          }}
          error={!!error}
          helperText={error}
          slotProps={{ htmlInput: { 'aria-label': 'Código hexadecimal da cor', maxLength: 7, style: { fontFamily: 'ui-monospace, monospace' } } }}
          sx={{ width: 140 }}
        />
        {value && (
          <ButtonBase onClick={() => onChange(null)} sx={{ fontSize: '0.8125rem', color: 'text.secondary', px: 1, py: 0.5, borderRadius: 1 }}>
            Remover cor
          </ButtonBase>
        )}
      </Stack>
    </Box>
  );
}
