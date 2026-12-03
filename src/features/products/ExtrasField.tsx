import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import { Autocomplete, Box, Divider, IconButton, InputAdornment, Stack, TextField, Typography } from '@mui/material';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { extrasCents, type CostDto, type ProductExtra } from '../../contract';
import { useCosts } from '../../hooks/queries';
import { decimalOr, formatCents, formatNumber, formatUnitCost, matchesSearch } from '../../lib/format';
import { tokens } from '../../theme/theme';

/** Extra no formulário: a quantidade é texto (vazio = 1). */
export type ExtraLine = Omit<ProductExtra, 'quantity'> & { quantity: string };

export const extraQty = (e: ExtraLine) => decimalOr(e.quantity, 1);

/** Extras do produto: pesquisa nos Custos e quantidade usada de cada um. */
export function ExtrasField({
  value,
  onChange,
  useCurrentPrices,
  error,
}: {
  value: ExtraLine[];
  onChange: (next: ExtraLine[]) => void;
  /** Recálculo pedido: mostra os preços atuais em vez dos guardados no produto. */
  useCurrentPrices: boolean;
  error?: string;
}) {
  const costs = useCosts();
  const [input, setInput] = useState('');
  // Só custos com unidades (os liquidados ou gastos nas encomendas não aparecem)
  const options = (costs.data ?? []).filter((c) => c.status === 'active' && !value.some((e) => e.costId === c.id));
  const priceOf = (e: ExtraLine) => (useCurrentPrices ? costs.data?.find((c) => c.id === e.costId)?.unitCostCents : undefined) ?? e.unitCostCents;
  const total = extrasCents(value.map((e) => ({ ...e, quantity: extraQty(e), unitCostCents: priceOf(e) })));

  return (
    <Box>
      <Autocomplete<CostDto, false, false, false>
        options={options}
        value={null}
        inputValue={input}
        onInputChange={(_, v, reason) => reason !== 'reset' && setInput(v)}
        onChange={(_, c) => {
          if (!c) return;
          onChange([...value, { costId: c.id, name: c.name, unitCostCents: c.unitCostCents, quantity: '' }]);
          setInput('');
        }}
        filterOptions={(all) => all.filter((c) => matchesSearch(`${c.name} ${c.store ?? ''}`, input))}
        getOptionLabel={(c) => c.name}
        getOptionKey={(c) => c.id}
        isOptionEqualToValue={(a, b) => a.id === b.id}
        disableCloseOnSelect
        clearOnBlur={false}
        loading={costs.isLoading}
        loadingText="A carregar…"
        noOptionsText={
          costs.error
            ? 'Não foi possível carregar os custos.'
            : costs.data?.length === 0
              ? 'Ainda não há custos registados.'
              : options.length === 0
                ? 'Não há mais custos com unidades disponíveis.'
                : `Nenhum custo com «${input}»`
        }
        renderOption={(props, c) => {
          const { key, ...rest } = props as typeof props & { key: string };
          return (
            <Box component="li" key={key} {...rest} sx={{ display: 'flex', gap: 1.5, '&:not(:last-child)': { borderBottom: `1px solid ${tokens.border}` } }}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 500 }} noWrap>
                  {c.name}
                </Typography>
                {c.store && (
                  <Typography variant="caption" component="div" noWrap>
                    {c.store}
                  </Typography>
                )}
              </Box>
              <Box sx={{ flexShrink: 0, textAlign: 'right' }}>
                <Typography variant="body2" className="tabular">
                  {formatUnitCost(c.unitCostCents)}/un.
                </Typography>
                <Typography variant="caption" component="div" className="tabular">
                  restam {formatNumber(c.remainingQuantity)}
                </Typography>
              </Box>
            </Box>
          );
        }}
        renderInput={(params) => (
          <TextField
            {...params}
            size="small"
            placeholder="Pesquisar nos custos: saca, vela, argola…"
            error={!!error}
            helperText={error ?? 'Pode adicionar vários. Contam para o custo total e para o preço sugerido.'}
            onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
            slotProps={{
              htmlInput: { ...params.inputProps, 'aria-label': 'Pesquisar extras' },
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
      {value.length > 0 && (
        <Stack divider={<Divider />} sx={{ mt: 1.5 }}>
          {value.map((e) => {
            const q = extraQty(e);
            const valid = q > 0;
            return (
              <Stack key={e.costId} direction="row" spacing={1.5} sx={{ alignItems: 'center', py: 1 }}>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>
                    {e.name}
                  </Typography>
                  <Typography variant="caption" className="tabular">
                    {formatUnitCost(priceOf(e))}/un.
                  </Typography>
                </Box>
                <TextField
                  size="small"
                  value={e.quantity}
                  placeholder="1"
                  error={!valid}
                  onChange={(ev) => onChange(value.map((x) => (x.costId === e.costId ? { ...x, quantity: ev.target.value } : x)))}
                  slotProps={{ htmlInput: { inputMode: 'decimal', autoComplete: 'off', 'aria-label': `Quantidade de ${e.name}`, style: { textAlign: 'center' } } }}
                  sx={{ width: 80, flexShrink: 0 }}
                />
                <Typography variant="body2" className="tabular" sx={{ width: 76, textAlign: 'right', fontWeight: 600, flexShrink: 0 }}>
                  {valid ? formatUnitCost(q * priceOf(e)) : '—'}
                </Typography>
                <IconButton size="small" aria-label={`Remover ${e.name}`} onClick={() => onChange(value.filter((x) => x.costId !== e.costId))}>
                  <DeleteOutlineRounded fontSize="small" />
                </IconButton>
              </Stack>
            );
          })}
          <Stack direction="row" sx={{ justifyContent: 'space-between', pt: 1.25, gap: 2 }}>
            <Typography variant="caption">A quantidade pode ser uma fração (ex.: 0,05 de um tubo de cola).</Typography>
            <Typography variant="body2" className="tabular" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
              Extras: {Number.isFinite(total) ? formatCents(total) : '—'}
            </Typography>
          </Stack>
        </Stack>
      )}
      {costs.data?.length === 0 && (
        <Typography variant="caption" component="p" sx={{ mt: 1 }}>
          Registe primeiro o material em <Link to="/custos">Custos</Link>.
        </Typography>
      )}
    </Box>
  );
}
