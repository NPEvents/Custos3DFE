import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import { Autocomplete, Box, Divider, IconButton, InputAdornment, Stack, TextField, Typography } from '@mui/material';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { orderCostsCents, type CostDto, type OrderCost } from '../../contract';
import { useCosts } from '../../hooks/queries';
import { centsToInputText, decimalOr, eurosTextToCents, formatCents, formatNumber, formatUnitCost, matchesSearch } from '../../lib/format';
import { tokens } from '../../theme/theme';

/**
 * Custo adicional no formulário: a quantidade e o preço unitário (€) são texto; vazios significam
 * 1 unidade e o preço do custo em Custos.
 */
export type OrderCostLine = Omit<OrderCost, 'quantity'> & { quantity: string; unitPrice?: string };

export const orderCostQty = (c: OrderCostLine) => decimalOr(c.quantity, 1);

/** Preço unitário da linha em cêntimos (NaN se o texto não for válido). */
export const orderCostUnitCents = (c: OrderCostLine): number => {
  if (c.unitPrice === undefined || c.unitPrice.trim() === '') return c.unitCostCents;
  const v = eurosTextToCents(c.unitPrice);
  return v === null ? Number.NaN : v;
};

/** Quantidade que um valor guardado (número) mostra no campo. */
export const quantityText = (q: number) => (q === 1 ? '' : String(q));

/** Preço unitário guardado (cêntimos) → texto do campo (vazio quando igual ao preço do custo). */
export const priceText = (unitCostCents: number, catalogUnitCostCents: number | undefined) =>
  catalogUnitCostCents !== undefined && Math.abs(catalogUnitCostCents - unitCostCents) < 1e-6 ? '' : centsToInputText(unitCostCents);

/**
 * Custos adicionais de uma encomenda ou venda (não por produto): escolhe-se do mesmo catálogo de
 * Custos usado nos extras dos produtos e indica-se a quantidade usada nesta encomenda e, se for
 * preciso, o preço unitário (que pode ser alterado em relação ao preço de Custos).
 */
export function OrderCostsField({
  value,
  onChange,
  disabled,
  error,
}: {
  value: OrderCostLine[];
  onChange: (next: OrderCostLine[]) => void;
  disabled?: boolean;
  error?: string;
}) {
  const costs = useCosts();
  const [input, setInput] = useState('');
  // Custos com unidades (os liquidados ou gastos não aparecem); os que já estão na encomenda ficam à vista nela
  const options = (costs.data ?? []).filter((c) => c.status === 'active' && !value.some((e) => e.costId === c.id));
  const catalogPriceOf = (costId: string) => costs.data?.find((c) => c.id === costId)?.unitCostCents;
  const total = orderCostsCents(value.map((c) => ({ ...c, quantity: orderCostQty(c), unitCostCents: orderCostUnitCents(c) })));
  const priceInvalid = value.some((c) => !Number.isFinite(orderCostUnitCents(c)));
  return (
    <Box>
      {!disabled && (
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
              placeholder="Pesquisar nos custos: saca, caixa, portes…"
              error={!!error}
              helperText={error ?? 'Opcional. Custos usados só nesta encomenda (ex.: embalagem, portes). Contam para o custo total e o preço unitário pode ser alterado.'}
              onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
              slotProps={{
                htmlInput: { ...params.inputProps, 'aria-label': 'Pesquisar custos adicionais' },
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
      )}
      {value.length > 0 && (
        <Stack divider={<Divider />} sx={{ mt: 1.5 }}>
          {value.map((c) => {
            const q = orderCostQty(c);
            const unit = orderCostUnitCents(c);
            const validQty = q > 0;
            const validUnit = Number.isFinite(unit) && unit >= 0;
            const catalog = catalogPriceOf(c.costId);
            const custom = catalog !== undefined && Number.isFinite(unit) && Math.abs(catalog - unit) > 1e-6;
            return (
              <Stack key={c.costId} direction="row" spacing={1} sx={{ alignItems: 'center', py: 1, flexWrap: { xs: 'wrap', sm: 'nowrap' } }}>
                <Box sx={{ flex: 2, minWidth: 120 }}>
                  <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>
                    {c.name}
                  </Typography>
                  <Typography variant="caption" className="tabular">
                    {catalog === undefined ? 'preço personalizado' : `Custos: ${formatUnitCost(catalog)}/un.`}
                  </Typography>
                </Box>
                <TextField
                  size="small"
                  value={c.quantity}
                  placeholder="1"
                  disabled={disabled}
                  error={!validQty}
                  onChange={(ev) => onChange(value.map((x) => (x.costId === c.costId ? { ...x, quantity: ev.target.value } : x)))}
                  slotProps={{ htmlInput: { inputMode: 'decimal', autoComplete: 'off', 'aria-label': `Quantidade de ${c.name}`, style: { textAlign: 'center' } } }}
                  sx={{ width: 72, flexShrink: 0 }}
                />
                <TextField
                  size="small"
                  value={c.unitPrice ?? ''}
                  placeholder={formatUnitCost(c.unitCostCents).replace(' €', '')}
                  disabled={disabled}
                  error={!validUnit}
                  onChange={(ev) => onChange(value.map((x) => (x.costId === c.costId ? { ...x, unitPrice: ev.target.value } : x)))}
                  slotProps={{
                    htmlInput: { inputMode: 'decimal', autoComplete: 'off', 'aria-label': `Preço unitário de ${c.name} (€)`, style: { textAlign: 'right' } },
                    input: { endAdornment: <InputAdornment position="end">€/un.</InputAdornment> },
                  }}
                  sx={{ width: 112, flexShrink: 0 }}
                />
                <Typography variant="body2" className="tabular" sx={{ width: 80, textAlign: 'right', fontWeight: 600, flexShrink: 0 }}>
                  {validQty && validUnit ? formatUnitCost(q * unit) : '—'}
                </Typography>
                {!disabled && (
                  <IconButton size="small" aria-label={`Remover ${c.name}`} onClick={() => onChange(value.filter((x) => x.costId !== c.costId))}>
                    <DeleteOutlineRounded fontSize="small" />
                  </IconButton>
                )}
                {custom && (
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', width: '100%', fontWeight: 500 }}>
                    Preço alterado nesta encomenda
                  </Typography>
                )}
              </Stack>
            );
          })}
          <Stack direction="row" sx={{ justifyContent: 'space-between', pt: 1.25, gap: 2 }}>
            <Typography variant="caption">A quantidade pode ser uma fração (ex.: 0,5 de um rolo de fita). O preço unitário pode ser alterado só aqui.</Typography>
            <Typography variant="body2" className="tabular" sx={{ fontWeight: 600, whiteSpace: 'nowrap', color: priceInvalid ? 'error.main' : undefined }}>
              Custos adicionais: {Number.isFinite(total) ? formatCents(total) : '—'}
            </Typography>
          </Stack>
        </Stack>
      )}
      {!disabled && costs.data?.length === 0 && (
        <Typography variant="caption" component="p" sx={{ mt: 1 }}>
          Registe primeiro o material em <Link to="/custos">Custos</Link>.
        </Typography>
      )}
    </Box>
  );
}
