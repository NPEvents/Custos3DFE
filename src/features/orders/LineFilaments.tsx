import AddRounded from '@mui/icons-material/AddRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import { Alert, Autocomplete, Box, Button, IconButton, InputAdornment, Stack, TextField, Tooltip, Typography } from '@mui/material';
import type { FilamentDto, OrderItemSpoolUse } from '../../contract';
import { ColorDot } from '../../components/color';
import { formatGrams, matchesSearch } from '../../lib/format';

/** Máximo de bobinas mostradas na lista; as restantes encontram-se a escrever. */
const MAX_SPOOL_OPTIONS = 10;
const spoolText = (s: FilamentDto) => [s.name, s.color, s.materialType].filter(Boolean).join(' ');

/** Um filamento da linha: gramas por unidade e as bobinas escolhidas ('' = ainda por escolher). */
export interface Slot {
  grams: number;
  spoolIds: string[];
  /** Bobinas que a linha já tinha (edição): mantêm o preço da altura. */
  prev: OrderItemSpoolUse[];
}

/** Resultado da distribuição das gramas de um filamento pelas bobinas. */
export interface SlotAlloc {
  /** Gramas necessárias (por unidade × quantidade). */
  need: number;
  /** Gramas tiradas de cada bobina escolhida. */
  byId: Map<string, number>;
  /** Gramas que faltam (a última bobina não chega). */
  missing: number;
  /** Há bobinas por escolher. */
  incomplete: boolean;
  /** O que a última bobina ainda tinha (para o aviso). */
  lastAvailable: number;
}

export const hasSpoolProblems = (allocs: SlotAlloc[], allowShort = false) =>
  allocs.some((a) => a.incomplete || (!allowShort && a.missing > 0));

interface Props {
  name: string;
  quantity: number;
  slots: Slot[];
  allocs: SlotAlloc[];
  /** Bobinas que se podem escolher, com o stock disponível para esta encomenda (as concluídas incluídas: usam-se sem desconto). */
  options: FilamentDto[];
  /** Opções só para um filamento (ex.: bobinas de uma cor); por omissão `options`. */
  slotOptions?: (slot: number) => FilamentDto[];
  spoolsById: Map<string, FilamentDto>;
  availableOf: (spoolId: string) => number;
  disabled?: boolean;
  showErrors?: boolean;
  /** Pode gravar mesmo que as bobinas não cheguem (a bobina fica a 0 g); o aviso fica, mas não impede. */
  allowShort?: boolean;
  deferred?: boolean;
  includeEmptySpools?: boolean;
  onChange: (slots: Slot[]) => void;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const colorName = (s: FilamentDto | undefined) => s?.color || s?.name || '';

/**
 * Bobinas para escolher, pela ordem: primeiro as ativas com filamento (muito em primeiro, as vazias no
 * fim), depois as concluídas (usam-se na mesma, mas não descontam filamento).
 */
export function orderSpoolOptions(options: FilamentDto[], availableOf: (id: string) => number): FilamentDto[] {
  const rank = (s: FilamentDto) => (s.isActive ? (availableOf(s.id) > 0 ? 0 : 1) : 2);
  return options
    .map((s, i) => ({ s, i, r: rank(s), grams: availableOf(s.id) }))
    .sort((a, b) => a.r - b.r || b.grams - a.grams || a.i - b.i)
    .map((x) => x.s);
}

export function availableSpoolOptions(options: FilamentDto[], selectedId: string, taken: Set<string>, availableOf: (id: string) => number, includeEmptySpools = false) {
  // As concluídas ficam na lista: usam-se na mesma, mas não descontam filamento.
  const list = options.filter((s) => !taken.has(s.id) && (s.id === selectedId || !s.isActive || availableOf(s.id) > 0 || includeEmptySpools));
  return orderSpoolOptions(list, availableOf);
}

/**
 * Bobinas de cada filamento de uma linha. As gramas distribuem-se sozinhas: cada bobina dá o que tem
 * e a última dá o resto. Se não chegar, aparece o aviso para juntar outra bobina da mesma cor.
 */
export function LineFilaments({ name, quantity, slots, allocs, options, slotOptions, spoolsById, availableOf, disabled, showErrors, allowShort, deferred, includeEmptySpools, onChange }: Props) {
  const setSlot = (i: number, spoolIds: string[]) => onChange(slots.map((s, k) => (k === i ? { ...s, spoolIds } : s)));

  return (
    <Box role="group" aria-label={`Bobinas de ${name}`} sx={{ display: 'grid', gap: 1.25 }}>
      <Typography variant="caption" sx={{ fontWeight: 600 }}>
        Filamentos — escolha a bobina de cada um
      </Typography>
      {slots.map((slot, i) => {
        const a = allocs[i];
        const lastId = [...slot.spoolIds].reverse().find(Boolean);
        const last = lastId ? spoolsById.get(lastId) : undefined;
        const short = !!a && a.missing > 0 && !!last;
        /** Já há uma linha vazia à espera da bobina que cobre a falta. */
        const pending = slot.spoolIds.some((x) => !x);
        return (
          <Box key={i} sx={{ display: 'grid', gap: 0.75, gridTemplateColumns: { xs: '1fr', '@600': '150px minmax(0, 1fr)' }, alignItems: 'start' }}>
            <Box sx={{ pt: { '@600': 0.9 } }}>
              <Typography variant="body2" sx={{ fontWeight: 500, fontSize: '0.8125rem' }}>
                Filamento {i + 1} · {formatGrams(a?.need ?? slot.grams)}
              </Typography>
              {quantity > 1 && (
                <Typography variant="caption" component="div">
                  {formatGrams(slot.grams)} × {quantity}
                </Typography>
              )}
            </Box>
            <Stack spacing={0.75} sx={{ minWidth: 0 }}>
              {slot.spoolIds.map((id, k) => {
                // A última bobina fica com o resto; se não chega, só dá o que tem (a falta aparece no aviso)
                const assigned = a?.byId.get(id);
                const used = assigned !== undefined && id === lastId && a!.missing > 0 ? Math.max(0, Math.round((assigned - a!.missing) * 100) / 100) : assigned;
                const taken = new Set(slot.spoolIds.filter((x, j) => x && j !== k));
                const list = availableSpoolOptions(slotOptions ? slotOptions(i) : options, id, taken, availableOf, includeEmptySpools);
                // A bobina escolhida pode já não estar nas opções (ex.: concluída entretanto)
                const current = id && !list.some((s) => s.id === id) ? spoolsById.get(id) : undefined;
                return (
                  <Stack key={k} direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
                    <Autocomplete<FilamentDto, false, false, false>
                      size="small"
                      value={id ? (spoolsById.get(id) ?? null) : null}
                      options={[...(current ? [current] : []), ...list]}
                      disabled={disabled}
                      onChange={(_, v) => setSlot(i, slot.spoolIds.map((x, j) => (j === k ? (v?.id ?? '') : x)))}
                      filterOptions={(opts, { inputValue }) => opts.filter((o) => matchesSearch(spoolText(o), inputValue)).slice(0, MAX_SPOOL_OPTIONS)}
                      getOptionLabel={(o) => o.name}
                      isOptionEqualToValue={(a, b) => a.id === b.id}
                      noOptionsText="Nenhuma bobina encontrada"
                      openText="Abrir"
                      closeText="Fechar"
                      clearText="Limpar"
                      handleHomeEndKeys
                      sx={{ flex: 1, minWidth: 0 }}
                      renderOption={(props, s) => {
                        const { key, ...rest } = props as typeof props & { key: string };
                        return (
                          <Box component="li" key={key} {...rest} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <ColorDot hex={s.colorHex} size={12} />
                            <Box component="span" sx={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {s.name}
                            </Box>
                            <Box component="span" className="tabular" sx={{ pl: 1, color: s.isActive ? 'text.secondary' : 'warning.main', fontSize: '0.8125rem', whiteSpace: 'nowrap' }}>
                              {s.isActive ? formatGrams(availableOf(s.id)) : 'concluída · sem desconto'}
                            </Box>
                          </Box>
                        );
                      }}
                      renderInput={(params) => {
                        const chosen = id ? spoolsById.get(id) : undefined;
                        return (
                          <TextField
                            {...params}
                            placeholder="Pesquisar bobina…"
                            error={!!showErrors && !id}
                            slotProps={{
                              htmlInput: { ...params.inputProps, 'aria-label': `Bobina ${k + 1} do filamento ${i + 1} de ${name}` },
                              input: {
                                ...params.InputProps,
                                startAdornment: chosen ? (
                                  <InputAdornment position="start" sx={{ ml: 0.5, mr: 0 }}>
                                    <ColorDot hex={chosen.colorHex} size={12} />
                                  </InputAdornment>
                                ) : undefined,
                              },
                            }}
                          />
                        );
                      }}
                    />
                    {id && used !== undefined && (
                      <Typography variant="caption" className="tabular" sx={{ whiteSpace: 'nowrap', minWidth: 72, textAlign: 'right' }}>
                        usa {formatGrams(used)}
                      </Typography>
                    )}
                    {!id && short && (
                      <Typography variant="caption" className="tabular" sx={{ whiteSpace: 'nowrap', minWidth: 72, textAlign: 'right', color: 'warning.dark', fontWeight: 600 }}>
                        faltam {formatGrams(a!.missing)}
                      </Typography>
                    )}
                    {k > 0 && !disabled && (
                      <Tooltip title="Retirar esta bobina">
                        <IconButton size="small" aria-label={`Retirar a bobina ${k + 1} do filamento ${i + 1}`} onClick={() => setSlot(i, slot.spoolIds.filter((_, j) => j !== k))}>
                          <CloseRounded fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    )}
                  </Stack>
                );
              })}
              {short && (
                <Alert severity="warning" sx={{ py: 0.25, '& .MuiAlert-message': { fontSize: '0.8125rem' } }}>
                  {slot.spoolIds.filter(Boolean).length > 1
                    ? `As bobinas escolhidas só cobrem ${formatGrams(round2(a!.need - a!.missing))} dos ${formatGrams(a!.need)} deste filamento.`
                    : last?.isActive
                      ? `A bobina «${last.name}» só tem ${formatGrams(a!.lastAvailable)} e este filamento precisa de ${formatGrams(a!.need)}.`
                      : `A bobina «${last!.name}» está concluída: não desconta filamento.`}{' '}
                  Adicione outra bobina
                  {colorName(last) ? ` com a cor ${colorName(last)}` : ''} para cobrir os <b>{formatGrams(a!.missing)}</b> em falta
                  {allowShort ? (deferred ? ', ou guarde a encomenda na mesma: ao imprimir é descontado o que houver.' : ', ou guarde na mesma: só é descontado o filamento disponível (a bobina fica a 0 g).') : '.'}
                </Alert>
              )}
              {short && !pending && !disabled && (
                <Button
                  size="small"
                  variant="outlined"
                  color="warning"
                  startIcon={<AddRounded />}
                  onClick={() => setSlot(i, [...slot.spoolIds, ''])}
                  sx={{ alignSelf: 'flex-start' }}
                >
                  Adicionar bobina ({formatGrams(a!.missing)} em falta)
                </Button>
              )}
            </Stack>
          </Box>
        );
      })}
    </Box>
  );
}
