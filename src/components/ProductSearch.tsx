import SearchRounded from '@mui/icons-material/SearchRounded';
import { Autocomplete, Box, InputAdornment, Stack, TextField, Typography } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { CatalogProductDto } from '../contract';
import { formatCents } from '../lib/format';
import { api } from '../services/api';
import { tokens } from '../theme/theme';
import { ColorDot } from './color';
import { ProductImage } from './ProductImage';

/**
 * Pesquisa de produtos com sugestões enquanto se escreve (typeahead).
 * Devolve no máximo `limit` resultados; ao escolher, limpa o campo para adicionar outro.
 */
export function ProductSearch({
  onSelect,
  limit = 8,
  placeholder = 'Pesquisar produto pelo nome…',
  autoFocus,
  error,
}: {
  onSelect: (product: CatalogProductDto) => void;
  limit?: number;
  placeholder?: string;
  autoFocus?: boolean;
  error?: string;
}) {
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setSearch(input.trim()), 300);
    return () => clearTimeout(t);
  }, [input]);

  const { data, isFetching } = useQuery({
    queryKey: ['catalog', search, limit],
    queryFn: ({ signal }) => api.catalog(search, limit, signal),
    enabled: open,
    staleTime: 5 * 60_000,
  });
  const options = data ?? [];

  return (
    <Autocomplete<CatalogProductDto, false, false, false>
      open={open}
      onOpen={() => setOpen(true)}
      onClose={() => setOpen(false)}
      options={options}
      filterOptions={(x) => x}
      value={null}
      inputValue={input}
      onInputChange={(_, v, reason) => reason !== 'reset' && setInput(v)}
      onChange={(_, p) => {
        if (p) {
          onSelect(p);
          setInput('');
        }
      }}
      getOptionLabel={(o) => o.name}
      isOptionEqualToValue={(a, b) => a.id === b.id}
      loading={isFetching}
      loadingText="A procurar…"
      noOptionsText={search ? `Nenhum produto com «${search}»` : 'Ainda não há produtos registados'}
      blurOnSelect={false}
      clearOnBlur={false}
      handleHomeEndKeys
      renderOption={(props, o) => {
        const { key, ...rest } = props as typeof props & { key: string };
        return (
          <Box component="li" key={key} {...rest} sx={{ display: 'flex', gap: 1.5, alignItems: 'center', py: '8px !important', '&:not(:last-child)': { borderBottom: `1px solid ${tokens.border}` } }}>
            <ProductImage url={o.imageUrl} alt={o.name} size={40} />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2" sx={{ fontWeight: 500 }} noWrap>
                {o.name}
              </Typography>
              <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                <ColorDot hex={o.spoolColorHex} size={10} />
                <Typography variant="caption" noWrap>
                  {o.spoolName}
                </Typography>
              </Stack>
            </Box>
            <Typography variant="body2" className="tabular" sx={{ fontWeight: 600, flexShrink: 0 }}>
              {formatCents(o.priceCents)}
            </Typography>
          </Box>
        );
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          size="small"
          placeholder={placeholder}
          autoFocus={autoFocus}
          error={!!error}
          helperText={error ?? `Escreva para pesquisar (mostra até ${limit} resultados).`}
          slotProps={{
            htmlInput: { ...params.inputProps, 'aria-label': 'Pesquisar produto' },
            input: {
              ...params.InputProps,
              startAdornment: (
                <InputAdornment position="start">
                  <SearchRounded fontSize="small" />
                </InputAdornment>
              ),
            },
          }}
        />
      )}
    />
  );
}
