import CheckRounded from '@mui/icons-material/CheckRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import { Box, ButtonBase, InputAdornment, MenuItem, Stack, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material';
import { useState } from 'react';
import { BRAND_TYPES, CATALOG_COLORS, FILAMENT_BRANDS, findCatalogColor, type CatalogColor, type FilamentBrand, type FilamentType } from '../contract';
import { tokens } from '../theme/theme';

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

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/**
 * Seletor das cores do catálogo: primeiro a marca, depois o tipo (PLA Matte / PLA Basic) e a cor.
 * Cada cor mostra o nome e o código num tooltip; a pesquisa aceita nome ou código.
 */
export function FilamentColorPicker({
  value,
  onChange,
  error,
  initialType = null,
  current,
}: {
  /** Código (SKU) selecionado. */
  value: string | null;
  onChange: (color: CatalogColor) => void;
  error?: string;
  initialType?: FilamentType | null;
  /** Cor atual de uma bobina anterior ao catálogo (mostrada enquanto não se escolhe outra). */
  current?: { hex: string | null; label: string };
}) {
  const selected = findCatalogColor(value);
  // Para já há só uma marca: fica escolhida à partida
  const [brand, setBrand] = useState<FilamentBrand | ''>(FILAMENT_BRANDS.length === 1 ? FILAMENT_BRANDS[0] : '');
  const [chosenType, setChosenType] = useState<FilamentType | null>(initialType);
  const [search, setSearch] = useState('');
  const types = brand ? BRAND_TYPES[brand] : [];
  const type = brand ? (chosenType ?? selected?.type ?? null) : null;
  const words = fold(search).split(/\s+/).filter(Boolean);
  const colors = CATALOG_COLORS.filter((x) => x.type === type && words.every((w) => fold(`${x.name} ${x.code}`).includes(w)));

  return (
    <Box>
      <Typography component="label" htmlFor="filament-brand" variant="body2" sx={{ display: 'block', fontWeight: 500, mb: 0.75 }}>
        Marca
      </Typography>
      <TextField
        select
        fullWidth
        size="small"
        id="filament-brand"
        value={brand}
        onChange={(e) => {
          setBrand(e.target.value as FilamentBrand);
          setChosenType(null);
          setSearch('');
        }}
        slotProps={{ select: { displayEmpty: true }, htmlInput: { 'aria-label': 'Marca' } }}
        sx={{ mb: 2 }}
      >
        <MenuItem value="" disabled>
          Selecione a marca
        </MenuItem>
        {FILAMENT_BRANDS.map((b) => (
          <MenuItem key={b} value={b}>
            {b}
          </MenuItem>
        ))}
      </TextField>
      {brand && (
      <>
      <Typography component="div" variant="body2" sx={{ fontWeight: 500, mb: 0.75 }}>
        Tipo de filamento
      </Typography>
      <ToggleButtonGroup
        exclusive
        fullWidth
        size="small"
        value={type}
        aria-label="Tipo de filamento"
        onChange={(_, t: FilamentType | null) => {
          if (!t) return;
          setChosenType(t);
          setSearch('');
        }}
      >
        {types.map((t) => (
          <ToggleButton key={t} value={t} sx={{ textTransform: 'none', fontWeight: 600, color: 'text.secondary', '&.Mui-selected': { color: 'text.primary' } }}>
            {t}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>

      {type && (
        <Box sx={{ mt: 1.5, p: 1.5, borderRadius: 2, border: `1px solid ${error ? tokens.error : tokens.border}`, bgcolor: 'background.paper' }}>
          <TextField
            size="small"
            fullWidth
            placeholder="Pesquisar por nome ou código…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              // Enter escolhe a cor quando só resta uma, em vez de submeter o formulário.
              if (e.key !== 'Enter') return;
              e.preventDefault();
              if (colors.length === 1) onChange(colors[0]!);
            }}
            slotProps={{
              htmlInput: { 'aria-label': 'Pesquisar cor por nome ou código', autoComplete: 'off' },
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchRounded fontSize="small" />
                  </InputAdornment>
                ),
              },
            }}
          />
          <Box
            role="radiogroup"
            aria-label={`Cores ${type}`}
            sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.25, mt: 1.5, p: 0.5, mx: -0.5 }}
          >
            {colors.map((x) => {
              const isSelected = x.code === value;
              return (
                <Tooltip key={x.code} title={`${x.name} · ${x.code}`}>
                  <ButtonBase
                    role="radio"
                    aria-checked={isSelected}
                    aria-label={`${x.name} ${x.code}`}
                    onClick={() => onChange(x)}
                    sx={{
                      width: 32,
                      height: 32,
                      borderRadius: '50%',
                      bgcolor: x.hex,
                      border: `1px solid ${isLight(x.hex) ? '#cfd3da' : 'rgba(0,0,0,0.12)'}`,
                      outline: isSelected ? `2px solid ${tokens.primary}` : 'none',
                      outlineOffset: 2,
                      color: isLight(x.hex) ? '#222' : '#fff',
                      transition: 'transform .1s',
                      '&:hover, &.Mui-focusVisible': { transform: 'scale(1.12)' },
                    }}
                  >
                    {isSelected && <CheckRounded sx={{ fontSize: 17 }} />}
                  </ButtonBase>
                </Tooltip>
              );
            })}
            {colors.length === 0 && (
              <Typography variant="body2" color="text.secondary">
                Nenhuma cor {type} com esse nome ou código.
              </Typography>
            )}
          </Box>
        </Box>
      )}
      </>
      )}

      <Stack direction="row" spacing={1} sx={{ mt: 1, alignItems: 'center', minHeight: 24 }}>
        {selected ? (
          <>
            <ColorDot hex={selected.hex} size={18} />
            <Typography variant="body2">
              <b>{selected.name}</b> · {selected.type} · {selected.code}
            </Typography>
          </>
        ) : (
          <>
            {current && <ColorDot hex={current.hex} size={18} />}
            <Typography variant="body2" color={error ? 'error' : 'text.secondary'}>
              {error ?? (current ? `Cor atual: ${current.label}` : !brand ? 'Escolha primeiro a marca.' : type ? 'Escolha a cor.' : 'Escolha primeiro o tipo para ver as cores.')}
            </Typography>
          </>
        )}
      </Stack>
    </Box>
  );
}
