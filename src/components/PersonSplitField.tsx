import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import { Box, Button, Chip, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import { useEffect, useMemo, useState } from 'react';
import type { PersonRef } from '../contract';
import { formatCents, parseDecimal } from '../lib/format';
import { tokens } from '../theme/theme';
import { usePersons } from '../hooks/queries';

/** Campo de euros que deixa escrever livremente e só reformata quando perde o foco. */
function AmountInput({ cents, onCommit, label }: { cents: number; onCommit: (cents: number) => void; label: string }) {
  const text = (c: number) => (c / 100).toFixed(2).replace('.', ',');
  const [value, setValue] = useState(text(cents));
  useEffect(() => setValue(text(cents)), [cents]);
  return (
    <Box
      component="input"
      type="text"
      inputMode="decimal"
      aria-label={label}
      value={value}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => {
        setValue(e.target.value);
        const n = parseDecimal(e.target.value);
        if (n !== null && Number.isFinite(n) && n >= 0) onCommit(Math.round(n * 100));
      }}
      onBlur={() => setValue(text(cents))}
      sx={{
        width: 110,
        textAlign: 'right',
        px: 1,
        py: 0.5,
        borderRadius: 1.5,
        border: `1px solid ${tokens.border}`,
        font: 'inherit',
        color: 'text.primary',
        bgcolor: 'background.paper',
        '&:focus': { outline: 'none', borderColor: tokens.primary },
      }}
    />
  );
}

/** O que se guarda/edita: pessoa + parte paga. */
export interface SplitDraft {
  personId: string;
  amountCents: number;
}

/**
 * Divide um total em partes iguais (em cêntimos): a primeira pessoa recebe o resto do arredondamento,
 * para a soma ser sempre exatamente o total.
 */
export function divideEquallyCents(totalCents: number, personIds: string[]): SplitDraft[] {
  if (personIds.length === 0) return [];
  const base = Math.floor(totalCents / personIds.length);
  const rest = totalCents - base * personIds.length;
  return personIds.map((personId, i) => ({ personId, amountCents: base + (i === 0 ? rest : 0) }));
}

/** Soma de uma lista de splits (para validar antes de gravar). */
export const splitsSum = (splits: SplitDraft[]) => splits.reduce((s, p) => s + p.amountCents, 0);

/**
 * Quem pagou uma compra: escolhe uma ou várias pessoas e divide o total por elas.
 * - Sem pessoas = não atribuído (não entra nos saldos).
 * - Divisão igual preenche os valores automaticamente; também se pode escrever o valor de cada um.
 * O componente é controlado: o pai guarda os splits e o total.
 *
 * `mode="share"` (eletricidade): as pessoas escolhidas dividem o valor em partes iguais (não há total
 * nem valores por pessoa: quem está escolhido entra na divisão).
 */
export function PersonSplitField({
  label,
  totalCents,
  splits,
  onChange,
  hint,
  allowEmpty = true,
  error,
  mode = 'amount',
}: {
  label: string;
  /** Total da compra (cêntimos); null se ainda não há total válido (não divide). Ignorado em `mode="share"`. */
  totalCents: number | null;
  splits: SplitDraft[];
  onChange: (next: SplitDraft[]) => void;
  hint?: string;
  /** false = pelo menos uma pessoa é obrigatória. */
  allowEmpty?: boolean;
  error?: string;
  /** amount = cada pessoa tem o seu valor; share = partes iguais (eletricidade). */
  mode?: 'amount' | 'share';
}) {
  const { data: persons, isLoading } = usePersons();
  const list = useMemo(() => persons ?? [], [persons]);
  const nameOf = (id: string) => list.find((p) => p.id === id)?.name ?? 'Pessoa removida';
  const selected = splits.map((s) => s.personId);
  const sum = splitsSum(splits);
  const total = mode === 'share' ? null : totalCents;
  const mismatch = total !== null && splits.length > 0 && sum !== total;
  // Em modo share os valores são o número de partes (estado interno, não o total da eletricidade).

  const toggle = (personId: string) => {
    const nextIds = selected.includes(personId) ? selected.filter((id) => id !== personId) : [...selected, personId];
    if (mode === 'share') {
      // Cada pessoa entra com 1 parte; as partes de quem já estava mantêm-se.
      onChange(nextIds.map((id) => ({ personId: id, amountCents: Math.max(1, splits.find((s) => s.personId === id)?.amountCents ?? 1) })));
      return;
    }
    // Ao juntar/soltar uma pessoa, redistribui em partes iguais (mantém quem já estava e o total)
    onChange(total !== null ? divideEquallyCents(total, nextIds) : nextIds.map((id) => ({ personId: id, amountCents: splits.find((s) => s.personId === id)?.amountCents ?? 0 })));
  };

  const setAmount = (personId: string, cents: number) =>
    onChange(splits.map((s) => (s.personId === personId ? { ...s, amountCents: cents } : s)));

  const distribute = () => {
    if (mode === 'share') {
      // «Dividir por igual»: 1 parte para cada pessoa escolhida.
      onChange(splits.map((s) => ({ ...s, amountCents: 1 })));
      return;
    }
    if (total !== null && splits.length > 0) onChange(divideEquallyCents(total, selected));
  };

  const shareParts = splits.reduce((s, p) => s + Math.max(1, p.amountCents), 0);

  return (
    <Box>
      <Typography variant="body2" sx={{ fontWeight: 500, mb: 0.75 }}>
        {label}
      </Typography>
      <Box
        sx={{
          border: `1px solid ${error || mismatch ? tokens.error : tokens.border}`,
          borderRadius: 2,
          px: 1.75,
          py: 1.5,
          bgcolor: 'background.paper',
        }}
      >
        {isLoading ? (
          <Typography variant="body2" color="text.secondary">
            A carregar pessoas…
          </Typography>
        ) : list.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            Ainda não há pessoas registadas.
          </Typography>
        ) : (
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
            {list.map((p) => {
              const active = selected.includes(p.id);
              return (
                <Chip
                  key={p.id}
                  label={p.name}
                  onClick={() => toggle(p.id)}
                  color={active ? 'primary' : 'default'}
                  variant={active ? 'filled' : 'outlined'}
                  aria-pressed={active}
                  aria-label={`${active ? 'Retirar' : 'Escolher'} ${p.name}`}
                />
              );
            })}
          </Stack>
        )}

        {selected.length > 0 && mode === 'share' && (
          <Stack spacing={1} sx={{ mt: 1.5 }}>
            {splits.map((s) => {
              const parts = Math.max(1, s.amountCents);
              const pct = shareParts > 0 ? Math.round((parts / shareParts) * 100) : 0;
              return (
                <Stack key={s.personId} direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                  <Typography variant="body2" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                    {nameOf(s.personId)}
                  </Typography>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexShrink: 0 }}>
                    <Typography variant="caption" className="tabular" sx={{ color: 'text.secondary', minWidth: 46, textAlign: 'right' }}>
                      {pct} %
                    </Typography>
                    <Box
                      component="input"
                      type="number"
                      min={1}
                      max={1000}
                      step={1}
                      aria-label={`Partes de ${nameOf(s.personId)}`}
                      value={parts}
                      onChange={(e) => {
                        const n = Math.trunc(Number(e.target.value));
                        if (Number.isFinite(n) && n >= 1) setAmount(s.personId, Math.min(1000, n));
                      }}
                      sx={{
                        width: 64,
                        textAlign: 'right',
                        px: 1,
                        py: 0.5,
                        borderRadius: 1.5,
                        border: `1px solid ${tokens.border}`,
                        font: 'inherit',
                        color: 'text.primary',
                        bgcolor: 'background.paper',
                        '&:focus': { outline: 'none', borderColor: tokens.primary },
                      }}
                    />
                    <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                      parte{parts === 1 ? '' : 's'}
                    </Typography>
                    {splits.length > 1 && (
                      <Tooltip title={`Só ${nameOf(s.personId)} paga a eletricidade toda`}>
                        <IconButton size="small" aria-label={`Só ${nameOf(s.personId)} paga`} onClick={() => onChange([{ personId: s.personId, amountCents: 1 }])}>
                          <DeleteOutlineRounded fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    )}
                  </Stack>
                </Stack>
              );
            })}
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
              <Button size="small" variant="text" onClick={distribute} disabled={splits.length === 0}>
                Dividir por igual
              </Button>
              <Typography variant="caption" className="tabular" sx={{ color: 'text.secondary' }}>
                {shareParts} {shareParts === 1 ? 'parte' : 'partes'}
                {selected.length > 1 ? ` — ${selected.map((id) => `${nameOf(id)} ${Math.round((Math.max(1, splits.find((s) => s.personId === id)?.amountCents ?? 1) / shareParts) * 100)}%`).join(', ')}` : ''}
              </Typography>
            </Stack>
          </Stack>
        )}

        {splits.length > 0 && mode === 'amount' && (
          <Stack spacing={1} sx={{ mt: 1.5 }}>
            {splits.map((s) => (
              <Stack key={s.personId} direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                <Typography variant="body2" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                  {nameOf(s.personId)}
                </Typography>
                <AmountInput
                  cents={s.amountCents}
                  onCommit={(c) => setAmount(s.personId, c)}
                  label={`Valor pago por ${nameOf(s.personId)} em euros`}
                />
              </Stack>
            ))}
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
              <Button size="small" variant="text" onClick={distribute} disabled={total === null || splits.length === 0}>
                Dividir por igual
              </Button>
              {total !== null && (
                <Typography variant="caption" className="tabular" sx={{ color: mismatch ? tokens.error : 'text.secondary' }}>
                  Soma {formatCents(sum)} de {formatCents(total)}
                  {mismatch ? ' — tem de bater certo' : ''}
                </Typography>
              )}
            </Stack>
          </Stack>
        )}

        {selected.length === 0 && (
          <Typography variant="caption" component="p" sx={{ mt: 1.25, color: 'text.secondary' }}>
            {mode === 'share'
              ? 'Sem pessoa escolhida, a eletricidade não entra nos saldos.'
              : allowEmpty
                ? 'Sem pessoa escolhida, esta compra não entra nos saldos.'
                : 'Escolha pelo menos uma pessoa.'}
          </Typography>
        )}
      </Box>
      {(error || mismatch) && (
        <Typography variant="caption" color="error" component="p" sx={{ mt: 0.75 }}>
          {error || (total !== null ? `A soma dos valores (${formatCents(sum)}) tem de ser igual ao total (${formatCents(total)}).` : '')}
        </Typography>
      )}
      {hint && !error && !mismatch && (
        <Typography variant="caption" component="p" sx={{ mt: 0.75, color: 'text.secondary' }}>
          {hint}
        </Typography>
      )}
    </Box>
  );
}

/** Converte splits guardados (com nome) em splits editáveis. */
export const draftFromRefs = (refs: PersonRef[] | undefined): SplitDraft[] => (refs ?? []).map((r) => ({ personId: r.personId, amountCents: r.amountCents }));
