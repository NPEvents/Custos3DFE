import { Alert } from '@mui/material';
import type { OrderItemDto } from '../../contract';
import { useFilaments } from '../../hooks/queries';
import { formatGrams } from '../../lib/format';

/**
 * Aviso (não impede) antes de descontar peças das bobinas: as que não chegam ficam a 0 g.
 * `quantity` são as unidades da linha que vão ser impressas agora.
 */
export function SpoolShortageAlert({ lines }: { lines: Array<{ item: OrderItemDto; quantity: number }> }) {
  const { data } = useFilaments();
  if (!data) return null;
  const need = new Map<string, number>();
  for (const { item, quantity } of lines) {
    if (!(quantity > 0)) continue;
    for (const f of item.filaments ?? []) for (const s of f.spools) need.set(s.spoolId, (need.get(s.spoolId) ?? 0) + (s.grams * quantity) / item.quantity);
  }
  const short = [...need].flatMap(([id, grams]) => {
    const spool = data.find((s) => s.id === id);
    const available = spool?.currentStockGrams ?? 0;
    if (!spool) return [];
    // Bobina concluída: não desconta filamento, por isso não há falta a avisar
    if (!spool.isActive) return [{ id, name: spool.name, available, grams, inactive: true }];
    if (grams - available <= 0.001) return [];
    return [{ id, name: spool.name, available, grams, inactive: false }];
  });
  if (short.length === 0) return null;
  const inactive = short.filter((s) => s.inactive);
  const active = short.filter((s) => !s.inactive);
  return (
    <Alert severity="warning" sx={{ mt: 1 }}>
      {inactive.map((s) => (
        <div key={s.id}>A bobina «{s.name}» está concluída: não é descontado filamento.</div>
      ))}
      {active.map((s) => (
        <div key={s.id}>
          A bobina «{s.name}» só tem {formatGrams(s.available)} e são precisas {formatGrams(Math.round(s.grams * 100) / 100)}.
        </div>
      ))}
      Pode continuar{active.length > 0 ? ': é descontado o que houver e a bobina fica a 0 g.' : '.'}
    </Alert>
  );
}
