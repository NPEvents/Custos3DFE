import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded';
import { Box, Button, Card, CircularProgress, Divider, Stack, TextField, Typography, type TextFieldProps } from '@mui/material';
import type { ReactNode } from 'react';
import { tokens } from '../theme/theme';

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <Stack
      direction={{ xs: 'column', sm: 'row' }}
      spacing={2}
      sx={{ justifyContent: 'space-between', alignItems: { xs: 'stretch', sm: 'flex-start' }, mb: { xs: 3, md: 4 } }}
    >
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="h1" component="h1" sx={{ fontSize: { xs: '1.6rem', md: '2rem' }, overflowWrap: 'anywhere' }}>
          {title}
        </Typography>
        {subtitle && (
          <Typography variant="subtitle1" sx={{ mt: 1, maxWidth: 760 }}>
            {subtitle}
          </Typography>
        )}
      </Box>
      {actions && (
        <Stack direction="row" spacing={1.25} sx={{ flexShrink: 0, flexWrap: 'wrap', rowGap: 1 }}>
          {actions}
        </Stack>
      )}
    </Stack>
  );
}

export function SectionCard({
  title,
  subtitle,
  action,
  children,
  dense,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  dense?: boolean;
}) {
  return (
    <Card sx={{ p: dense ? 2 : { xs: 2.5, md: 3 } }}>
      {(title || action) && (
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-start', mb: 2.5, gap: 2 }}>
          <Box>
            {title && (
              <Typography variant="h3" component="h2">
                {title}
              </Typography>
            )}
            {subtitle && (
              <Typography variant="subtitle2" sx={{ mt: 0.5 }}>
                {subtitle}
              </Typography>
            )}
          </Box>
          {action}
        </Stack>
      )}
      {children}
    </Card>
  );
}

export function KeyValueRow({
  label,
  hint,
  value,
  strong,
  last,
  muted,
  textValue,
}: {
  label: ReactNode;
  hint?: ReactNode;
  value: ReactNode;
  strong?: boolean;
  last?: boolean;
  muted?: boolean;
  /** O valor é texto livre (nomes): pode partir em várias linhas e a etiqueta fica inteira. */
  textValue?: boolean;
}) {
  return (
    <>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', py: 1.25, gap: 2 }}>
        <Typography variant="body2" sx={{ color: muted ? 'text.secondary' : 'text.secondary', ...(textValue ? { flexShrink: 0 } : { minWidth: 0, overflowWrap: 'anywhere' }) }}>
          {label}
          {hint && (
            <Typography component="span" variant="caption" sx={{ ml: 1, display: { xs: 'none', sm: 'inline' } }}>
              {hint}
            </Typography>
          )}
        </Typography>
        <Typography
          className="tabular"
          variant="body2"
          sx={{ fontWeight: strong ? 600 : 500, fontSize: strong ? '1.05rem' : undefined, textAlign: 'right', ...(textValue ? { minWidth: 0, overflowWrap: 'anywhere' } : { flexShrink: 0 }) }}
        >
          {value}
        </Typography>
      </Stack>
      {!last && <Divider />}
    </>
  );
}

export function EmptyState({ icon, title, description, action }: { icon: ReactNode; title: string; description?: string; action?: ReactNode }) {
  return (
    <Card sx={{ py: { xs: 5, md: 7 }, px: 3, textAlign: 'center' }}>
      <Box
        sx={{
          width: 52,
          height: 52,
          borderRadius: 3,
          bgcolor: tokens.primarySoft,
          color: 'primary.main',
          display: 'grid',
          placeItems: 'center',
          mx: 'auto',
          mb: 2,
        }}
      >
        {icon}
      </Box>
      <Typography variant="h3">{title}</Typography>
      {description && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1, maxWidth: 440, mx: 'auto' }}>
          {description}
        </Typography>
      )}
      {action && <Box sx={{ mt: 3 }}>{action}</Box>}
    </Card>
  );
}

export function LoadingState({ label = 'A carregar…' }: { label?: string }) {
  return (
    <Stack sx={{ alignItems: 'center', py: 8, gap: 2 }} role="status" aria-live="polite">
      <CircularProgress size={28} />
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
    </Stack>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Card sx={{ p: 4, textAlign: 'center' }} role="alert">
      <ErrorOutlineRounded color="error" sx={{ fontSize: 36 }} />
      <Typography variant="h3" sx={{ mt: 1 }}>
        Não foi possível carregar
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
        {message}
      </Typography>
      {onRetry && (
        <Button variant="outlined" sx={{ mt: 2.5 }} onClick={onRetry}>
          Tentar novamente
        </Button>
      )}
    </Card>
  );
}

/** Campo de formulário com o label por cima (estilo das prints). */
export function FormField({ label, ...props }: TextFieldProps & { label: string }) {
  const id = props.id ?? `f-${String(props.name ?? label).replace(/\W+/g, '-')}`;
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography component="label" htmlFor={id} variant="body2" sx={{ display: 'block', fontWeight: 500, mb: 0.75, color: 'text.primary' }}>
        {label}
      </Typography>
      <TextField id={id} fullWidth size="small" {...props} />
    </Box>
  );
}

/** Campo decimal em PT-PT (aceita vírgula). O valor é mantido como texto. */
export function DecimalField(props: TextFieldProps & { label: string }) {
  return (
    <FormField
      {...props}
      slotProps={{
        ...props.slotProps,
        htmlInput: { inputMode: 'decimal', autoComplete: 'off', ...(props.slotProps?.htmlInput as object) },
      }}
    />
  );
}

export function InfoBox({ children }: { children: ReactNode }) {
  return (
    <Box sx={{ bgcolor: tokens.surfaceMuted, borderRadius: 2, px: 2, py: 1.25, mt: 2 }}>
      <Typography variant="body2" sx={{ fontSize: '0.8125rem', color: 'text.secondary' }}>
        {children}
      </Typography>
    </Box>
  );
}
