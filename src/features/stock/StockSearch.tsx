import Inventory2Outlined from '@mui/icons-material/Inventory2Outlined';
import SearchRounded from '@mui/icons-material/SearchRounded';
import { Alert, Autocomplete, Box, InputAdornment, TextField, Typography } from '@mui/material';
import { useEffect, useState } from 'react';
import type { StockItemDto } from '../../contract';
import { ProductImage } from '../../components/ProductImage';
import { useStockItems } from '../../hooks/queries';
import { formatCents } from '../../lib/format';
import { tokens } from '../../theme/theme';
import { errorMessage } from '../../services/api';
import { StockColors } from './StockColors';

const units = (n: number) => (n === 1 ? '1 disponível' : `${n} disponíveis`);

/**
 * Pesquisa de produtos em stock (já impressos e por usar) para pôr numa encomenda. `reserved`
 * desconta o que esta encomenda já tirou de cada linha (para não oferecer o que já não há).
 */
export function StockSearch({ onSelect, reserved, error }: { onSelect: (s: StockItemDto) => void; reserved: (itemId: string) => number; error?: string }) {
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSearch(input.trim()), 200);
    return () => clearTimeout(t);
  }, [input]);
  const { data, isFetching, error: loadError } = useStockItems({ search: search || undefined, limit: 10 });
  const options = (data ?? []).filter((s) => s.quantity - reserved(s.id) > 0);

  return (
    <Box>
      <Autocomplete<StockItemDto, false, false, false>
        open={open}
        onOpen={() => setOpen(true)}
        onClose={() => setOpen(false)}
        options={options}
        filterOptions={(x) => x}
        value={null}
        inputValue={input}
        onInputChange={(_, v, reason) => reason !== 'reset' && setInput(v)}
        onChange={(_, s) => {
          if (s) {
            onSelect(s);
            setInput('');
          }
        }}
        getOptionLabel={(o) => o.productName}
        isOptionEqualToValue={(a, b) => a.id === b.id}
        loading={isFetching && !data}
        loadingText="A procurar…"
        noOptionsText={search ? `Nenhum produto em stock com «${search}»` : 'Não há produtos em stock.'}
        blurOnSelect={false}
        clearOnBlur={false}
        handleHomeEndKeys
        renderOption={(props, o) => {
          const { key, ...rest } = props as typeof props & { key: string };
          const left = o.quantity - reserved(o.id);
          return (
            <Box component="li" key={key} {...rest} sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <ProductImage url={o.imageUrl} alt={o.productName} size={36} />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 500 }} noWrap>
                  {o.productName}
                </Typography>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
                  <StockColors colors={o.colors} />
                  <Typography variant="caption" noWrap>
                    · custo {formatCents(o.unitCostCents)}/un.
                  </Typography>
                </Box>
              </Box>
              <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
                <Typography variant="body2" className="tabular" sx={{ fontWeight: 600, color: tokens.success }}>
                  {units(left)}
                </Typography>
                {o.priceCents !== null && (
                  <Typography variant="caption" className="tabular" component="div">
                    {formatCents(o.priceCents)}
                  </Typography>
                )}
              </Box>
            </Box>
          );
        }}
        renderInput={(params) => (
          <TextField
            {...params}
            placeholder="Pesquisar produto em stock…"
            error={!!error}
            slotProps={{
              htmlInput: { ...params.inputProps, 'aria-label': 'Pesquisar produto em stock' },
              input: {
                ...params.InputProps,
                startAdornment: (
                  <InputAdornment position="start" sx={{ ml: 0.5 }}>
                    <SearchRounded fontSize="small" />
                  </InputAdornment>
                ),
              },
            }}
          />
        )}
      />
      {loadError && <Alert severity="error" sx={{ mt: 1 }}>{errorMessage(loadError)}</Alert>}
      <Typography variant="caption" component="div" sx={{ mt: 0.75, display: 'flex', alignItems: 'center', gap: 0.5 }}>
        <Inventory2Outlined sx={{ fontSize: 14 }} />
        {error || 'Produtos já impressos: não gastam bobinas e o custo é o do stock.'}
      </Typography>
    </Box>
  );
}
