import { Alert, Snackbar } from '@mui/material';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

type Severity = 'success' | 'error' | 'info';
interface ToastApi {
  success: (msg: string) => void;
  error: (msg: string) => void;
  info: (msg: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ msg: string; severity: Severity; key: number } | null>(null);
  const show = useCallback((msg: string, severity: Severity) => setState({ msg, severity, key: Date.now() }), []);
  const api = useMemo<ToastApi>(
    () => ({ success: (m) => show(m, 'success'), error: (m) => show(m, 'error'), info: (m) => show(m, 'info') }),
    [show],
  );
  return (
    <ToastContext.Provider value={api}>
      {children}
      <Snackbar
        key={state?.key}
        open={!!state}
        autoHideDuration={state?.severity === 'success' ? 3500 : 7000}
        onClose={(_, reason) => reason !== 'clickaway' && setState(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        sx={{ bottom: { xs: 96, sm: 96 } }} // acima da barra de ações em massa
      >
        <Alert
          severity={state?.severity ?? 'info'}
          variant="filled"
          onClose={() => setState(null)}
          sx={{ borderRadius: 2, alignItems: 'center', ...(state?.severity === 'success' && { bgcolor: 'primary.main' }) }}
        >
          {state?.msg}
        </Alert>
      </Snackbar>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast fora de ToastProvider');
  return ctx;
}
