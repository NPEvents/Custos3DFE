import { alpha, createTheme } from '@mui/material/styles';
import type {} from '@mui/material/themeCssVarsAugmentation';

/** Tokens centrais de design (não espalhar cores pelos componentes). */
export const tokens = {
  primary: '#90D5FF',
  primaryHover: '#74C8F8',
  primarySoft: '#EAF7FF',
  bg: '#f5f6f8',
  surface: '#ffffff',
  surfaceMuted: '#f4f5f7',
  border: '#e6e8ec',
  text: '#14181f',
  textMuted: '#6b7280',
  success: '#0f8a5f',
  successBar: '#14b17e',
  successSoft: '#e7f7ef',
  warning: '#b45309',
  warningSoft: '#fef7dc',
  warningBorder: '#f3d77a',
  error: '#c62828',
  errorSoft: '#fdecec',
  radius: 12,
  sidebarWidth: 280,
  sidebarCollapsed: 76,
  topbarHeight: 64,
};

export const theme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: tokens.primary, dark: tokens.primaryHover, contrastText: '#fff' },
    success: { main: tokens.success, light: tokens.successSoft },
    warning: { main: tokens.warning, light: tokens.warningSoft },
    error: { main: tokens.error, light: tokens.errorSoft },
    background: { default: tokens.bg, paper: tokens.surface },
    text: { primary: tokens.text, secondary: tokens.textMuted },
    divider: tokens.border,
  },
  // Base 4px: em `sx`, borderRadius: 2 = 8px, 2.5 = 10px, 3 = 12px.
  shape: { borderRadius: 4 },
  typography: {
    fontFamily: '"Inter", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    h1: { fontSize: '2rem', fontWeight: 600, letterSpacing: '-0.02em', lineHeight: 1.2 },
    h2: { fontSize: '1.5rem', fontWeight: 600, letterSpacing: '-0.01em' },
    h3: { fontSize: '1.0625rem', fontWeight: 600 },
    h4: { fontSize: '1.75rem', fontWeight: 600, letterSpacing: '-0.02em' },
    subtitle1: { color: tokens.textMuted, fontSize: '1rem' },
    subtitle2: { color: tokens.textMuted, fontSize: '0.8125rem', fontWeight: 400 },
    body2: { fontSize: '0.875rem' },
    caption: { color: tokens.textMuted, fontSize: '0.75rem' },
    overline: { fontSize: '0.6875rem', fontWeight: 600, letterSpacing: '0.08em', color: tokens.textMuted },
    button: { textTransform: 'none', fontWeight: 600 },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: { backgroundColor: tokens.bg, fontFeatureSettings: '"cv11", "ss01"' },
        '.tabular': { fontVariantNumeric: 'tabular-nums' },
      },
    },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: { root: { backgroundImage: 'none' }, outlined: { borderColor: tokens.border } },
    },
    MuiCard: {
      defaultProps: { variant: 'outlined' },
      styleOverrides: { root: { borderRadius: tokens.radius, borderColor: tokens.border } },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { borderRadius: 8, paddingInline: 16, minHeight: 40 },
        outlined: { borderColor: tokens.border, color: tokens.text, backgroundColor: tokens.surface, '&:hover': { borderColor: '#cfd3da', backgroundColor: '#fafafa' } },
        containedPrimary: { '&:hover': { backgroundColor: tokens.primaryHover } },
      },
    },
    MuiIconButton: { styleOverrides: { root: { borderRadius: 8 } } },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          backgroundColor: tokens.surface,
          '& .MuiOutlinedInput-notchedOutline': { borderColor: tokens.border },
          '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: '#c9ced6' },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: tokens.primary, borderWidth: 1.5 },
        },
        input: { paddingTop: 11, paddingBottom: 11 },
      },
    },
    MuiInputLabel: { styleOverrides: { root: { fontSize: '0.875rem' } } },
    MuiFormHelperText: { styleOverrides: { root: { marginLeft: 0, marginTop: 6 } } },
    MuiTableCell: {
      styleOverrides: {
        root: { borderColor: tokens.border, fontSize: '0.875rem' },
        head: { fontSize: '0.7rem', fontWeight: 600, color: tokens.textMuted, letterSpacing: '0.04em', textTransform: 'uppercase', whiteSpace: 'nowrap' },
      },
    },
    MuiChip: { styleOverrides: { root: { fontWeight: 500, borderRadius: 999 } } },
    MuiDialog: {
      styleOverrides: { paper: { borderRadius: 14, backgroundColor: tokens.bg } },
    },
    MuiDialogTitle: { styleOverrides: { root: { fontSize: '1.25rem', fontWeight: 600, paddingBottom: 4 } } },
    // Lista de sugestões: contorno e sombra para se distinguir do resto do ecrã
    MuiAutocomplete: {
      styleOverrides: { paper: { border: '1px solid #c9ced6', boxShadow: '0 12px 32px rgba(16,24,40,0.18)', borderRadius: 10, marginTop: 6, marginBottom: 6 }, listbox: { padding: 0 } },
    },
    MuiMenu: { styleOverrides: { paper: { border: `1px solid ${tokens.border}`, boxShadow: '0 8px 24px rgba(16,24,40,0.08)', borderRadius: 10 } } },
    MuiMenuItem: {
      styleOverrides: {
        root: { fontSize: '0.9rem', borderRadius: 6, marginInline: 4, gap: 10, '&:hover': { backgroundColor: alpha(tokens.primary, 0.07) } },
      },
    },
    MuiLinearProgress: { styleOverrides: { root: { height: 6, borderRadius: 999, backgroundColor: '#edf0f2' }, bar: { borderRadius: 999 } } },
    MuiTooltip: { defaultProps: { arrow: true } },
    MuiSwitch: {
      styleOverrides: {
        switchBase: { '&.Mui-checked + .MuiSwitch-track': { opacity: 1 } },
      },
    },
  },
});
