import ViewInArOutlined from '@mui/icons-material/ViewInArOutlined';
import { Box } from '@mui/material';
import { useEffect, useState } from 'react';
import { apiUrl } from '../services/api';
import { tokens } from '../theme/theme';

/** Fotografia do produto (miniatura). Mostra um ícone se não houver imagem ou se falhar. */
export function ProductImage({
  url,
  alt,
  size = 40,
  radius = 2,
  onClick,
  onStatus,
}: {
  url: string | null | undefined;
  alt: string;
  size?: number | string;
  radius?: number;
  onClick?: () => void;
  /** Chamado com true/false quando a imagem carrega ou falha. */
  onStatus?: (ok: boolean) => void;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [url]);
  const src = apiUrl(url ?? null);
  const showImage = !!src && !failed;
  return (
    <Box
      onClick={onClick}
      sx={{
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: radius,
        overflow: 'hidden',
        bgcolor: tokens.surfaceMuted,
        border: `1px solid ${tokens.border}`,
        display: 'grid',
        placeItems: 'center',
        color: '#b3b8c0',
        cursor: onClick && showImage ? 'zoom-in' : undefined,
      }}
    >
      {showImage ? (
        <Box component="img" src={src} alt={alt} loading="lazy" onError={() => {
            setFailed(true);
            onStatus?.(false);
          }}
          onLoad={() => onStatus?.(true)} sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
      ) : (
        <ViewInArOutlined sx={{ fontSize: typeof size === 'number' ? Math.max(16, size * 0.45) : 40 }} aria-hidden />
      )}
    </Box>
  );
}
