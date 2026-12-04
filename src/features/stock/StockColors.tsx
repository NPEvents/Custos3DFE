import { Box, Stack, Tooltip } from '@mui/material';
import type { StockColor } from '../../contract';
import { ColorDot } from '../../components/color';

const label = (c: StockColor) => c.name || 'Sem cor';

/** Cores de um produto em stock (uma por filamento): só as bolinhas; o nome aparece ao passar o rato. */
export function StockColors({ colors, size = 14 }: { colors: StockColor[]; size?: number }) {
  if (colors.length === 0) return null;
  return (
    <Stack direction="row" component="span" role="list" aria-label={`Cores: ${colors.map(label).join(', ')}`} sx={{ display: 'inline-flex', flexWrap: 'wrap', gap: 0.5, alignItems: 'center', verticalAlign: 'middle' }}>
      {colors.map((c, i) => (
        <Tooltip key={i} title={label(c)}>
          <Box component="span" role="listitem" aria-label={label(c)} sx={{ display: 'inline-flex', cursor: 'default' }}>
            <ColorDot hex={c.colorHex} size={size} />
          </Box>
        </Tooltip>
      ))}
    </Stack>
  );
}
