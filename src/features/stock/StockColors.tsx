import { Stack, Typography } from '@mui/material';
import type { StockColor } from '../../contract';
import { ColorDot } from '../../components/color';

/** Cores de um produto em stock (uma por filamento): bolinha + nome da bobina. */
export function StockColors({ colors, variant = 'caption' }: { colors: StockColor[]; variant?: 'caption' | 'body2' }) {
  if (colors.length === 0) return null;
  return (
    <Stack direction="row" component="span" sx={{ flexWrap: 'wrap', columnGap: 1, rowGap: 0.25, alignItems: 'center', display: 'inline-flex' }} aria-label="Cores">
      {colors.map((c, i) => (
        <Stack key={i} direction="row" spacing={0.5} component="span" sx={{ alignItems: 'center', minWidth: 0, display: 'inline-flex' }}>
          <ColorDot hex={c.colorHex} size={10} />
          <Typography variant={variant} component="span" noWrap color="text.secondary">
            {c.name || 'Sem cor'}
          </Typography>
        </Stack>
      ))}
    </Stack>
  );
}
