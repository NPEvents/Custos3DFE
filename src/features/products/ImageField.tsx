import LinkRounded from '@mui/icons-material/LinkRounded';
import { Box, InputAdornment, Stack, TextField, Typography } from '@mui/material';
import { useEffect, useMemo, useState } from 'react';
import { ProductImage } from '../../components/ProductImage';

/** ID de um link da Google Drive (mesma regra do backend). */
function driveId(ref: string): string | null {
  if (!/^https?:\/\/(drive|docs)\.google\.com\//i.test(ref)) return null;
  const m = ref.match(/\/file\/d\/([\w-]{10,})/) ?? ref.match(/[?&]id=([\w-]{10,})/);
  return m ? m[1]! : null;
}

/**
 * Imagem do produto: colar o link de partilha da Google Drive (partilhado como
 * «Qualquer pessoa com o link») ou outro URL de imagem.
 */
export function ImageField({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string }) {
  const [debounced, setDebounced] = useState(value.trim());
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value.trim()), 400);
    return () => clearTimeout(t);
  }, [value]);

  const preview = useMemo(() => {
    if (!debounced) return null;
    const id = driveId(debounced);
    if (id) return `/api/images/drive/${id}`; // o backend obtém a imagem e guarda-a em cache
    return /^https?:\/\/\S+$/i.test(debounced) ? debounced : null;
  }, [debounced]);

  const [loadFailed, setLoadFailed] = useState(false);
  useEffect(() => setLoadFailed(false), [preview]);
  const isDrive = !!driveId(debounced);

  const helper =
    error ??
    (loadFailed
      ? isDrive
        ? 'Não foi possível obter a imagem. Na Google Drive, partilhe a foto como «Qualquer pessoa com o link».'
        : 'Não foi possível carregar a imagem deste link.'
      : 'Na Google Drive: botão direito na foto → Partilhar → «Qualquer pessoa com o link» → Copiar link, e cole aqui.');

  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'flex-start' } }}>
      <ProductImage url={preview} alt="Pré-visualização da imagem do produto" size={96} radius={3} onStatus={(ok) => setLoadFailed(!ok)} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography component="label" htmlFor="product-image" variant="body2" sx={{ display: 'block', fontWeight: 500, mb: 0.75 }}>
          Imagem (opcional)
        </Typography>
        <TextField
          id="product-image"
          fullWidth
          size="small"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="https://drive.google.com/file/d/…/view?usp=sharing"
          error={!!error || loadFailed}
          helperText={helper}
          slotProps={{
            htmlInput: { inputMode: 'url', autoComplete: 'off' },
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <LinkRounded fontSize="small" />
                </InputAdornment>
              ),
            },
          }}
        />
      </Box>
    </Stack>
  );
}
