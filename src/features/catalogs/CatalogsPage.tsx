import AddRounded from '@mui/icons-material/AddRounded';
import CategoryOutlined from '@mui/icons-material/CategoryOutlined';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import { Box, Button, Card, Chip, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useToast } from '../../components/toast';
import { DialogShell } from '../../features/filaments/FilamentDialogs';
import { EmptyState, ErrorState, FormField, LoadingState, PageHeader } from '../../components/ui';
import { catalogInputSchema, type CatalogDto } from '../../contract';
import { keys, useCatalogs } from '../../hooks/queries';
import { apiFieldErrors, validate, type FieldErrors } from '../../lib/forms';
import { api, errorMessage } from '../../services/api';
import { tokens } from '../../theme/theme';
import { loadProductsForExport, exportFileName, productsCsv } from '../products/exportProducts';

function CatalogDialog({ open, catalog, onClose }: { open: boolean; catalog: CatalogDto | null; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [groups, setGroups] = useState<string[]>(['']);
  const [errors, setErrors] = useState<FieldErrors>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setName(catalog?.name ?? '');
    setGroups(catalog ? catalog.groups.map((g) => g.name) : ['']);
  }, [open, catalog]);

  const save = useMutation({
    mutationFn: (body: { name: string; groups: string[] }) => (catalog ? api.catalogs.update(catalog.id, body) : api.catalogs.create(body)),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: keys.catalogs });
      toast.success(catalog ? 'Catálogo atualizado.' : 'Catálogo criado.');
      onClose();
    },
    onError: (e) => {
      setErrors(apiFieldErrors(e));
      toast.error(errorMessage(e));
    },
  });

  const payload = () => ({ name, groups: groups.map((g) => g.trim()).filter(Boolean) });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (save.isPending) return;
    const body = payload();
    const { errors: errs } = validate(catalogInputSchema, body);
    setErrors(errs);
    if (Object.keys(errs).length > 0) {
      toast.error('Corrija os campos assinalados.');
      return;
    }
    save.mutate(body);
  };

  return (
    <DialogShell
      open={open}
      onClose={onClose}
      title={catalog ? `Editar ${catalog.name}` : 'Novo catálogo'}
      subtitle="Grupos que se podem escolher dentro do catálogo (ex.: Decoração, Presentes)."
      busy={save.isPending}
      onSubmit={submit}
      actions={
        <>
          <Button variant="outlined" onClick={onClose} disabled={save.isPending}>
            Cancelar
          </Button>
          <Button type="submit" variant="contained" disabled={save.isPending}>
            {save.isPending ? 'A guardar…' : catalog ? 'Guardar alterações' : 'Criar catálogo'}
          </Button>
        </>
      }
    >
      <Stack spacing={2.5} sx={{ pt: 0.5 }}>
        <FormField label="Nome do catálogo" placeholder="Ex.: Natal 2026" autoFocus value={name} onChange={(e) => setName(e.target.value)} error={!!errors.name} helperText={errors.name} />
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 500, mb: 0.75 }}>
            Grupos
          </Typography>
          <Stack spacing={1.25}>
            {groups.map((g, i) => (
              <Stack key={i} direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
                <Box sx={{ flex: 1 }}>
                  <FormField
                    label={`Grupo ${i + 1}`}
                    placeholder="Ex.: Decoração"
                    value={g}
                    onChange={(e) => setGroups((list) => list.map((x, k) => (k === i ? e.target.value : x)))}
                    error={!!errors.groups || groups.filter((x) => x.trim()).length === 0}
                    helperText={i === groups.length - 1 ? (errors.groups ?? (groups.filter((x) => x.trim()).length === 0 ? 'Adicione pelo menos um grupo.' : undefined)) : undefined}
                  />
                </Box>
                <Tooltip title={groups.length === 1 ? 'O catálogo precisa de pelo menos um grupo' : 'Remover grupo'}>
                  <span style={{ marginTop: 27 }}>
                    <IconButton aria-label={`Remover grupo ${i + 1}`} disabled={groups.length === 1} onClick={() => setGroups((list) => list.filter((_, k) => k !== i))}>
                      <DeleteOutlineRounded fontSize="small" />
                    </IconButton>
                  </span>
                </Tooltip>
              </Stack>
            ))}
          </Stack>
          {errors.groups && groups.filter((x) => x.trim()).length > 0 && (
            <Typography variant="caption" color="error" sx={{ display: 'block', mt: 0.75 }}>
              {errors.groups}
            </Typography>
          )}
          <Button variant="outlined" size="small" startIcon={<AddRounded />} sx={{ mt: 1.5 }} onClick={() => setGroups((list) => [...list, ''])}>
            Adicionar grupo
          </Button>
        </Box>
      </Stack>
    </DialogShell>
  );
}

export function CatalogsPage() {
  const { data, isLoading, error, refetch } = useCatalogs();
  const toast = useToast();
  const qc = useQueryClient();
  const [dialog, setDialog] = useState<{ open: boolean; catalog: CatalogDto | null }>({ open: false, catalog: null });
  const [deleting, setDeleting] = useState<CatalogDto | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);

  const remove = useMutation({
    mutationFn: (id: string) => api.catalogs.remove(id),
    onSuccess: async () => {
      setDeleting(null);
      await qc.invalidateQueries({ queryKey: keys.catalogs });
      toast.success('Catálogo eliminado.');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const exportCatalog = async (catalog: CatalogDto, group?: { id: string; name: string }) => {
    setExporting(group ? `${catalog.id}:${group.id}` : catalog.id);
    try {
      const products = await loadProductsForExport(false, api.products.list, { catalogId: catalog.id, groupId: group?.id });
      // Uma secção `Grupo;;;` por grupo do catálogo (ou só o grupo escolhido)
      const csv = productsCsv(products, (p) =>
        group ? group.name : (catalog.groups.find((g) => g.id === p.catalogs.find((c) => c.catalogId === catalog.id)?.groupId)?.name ?? null),
      );
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = exportFileName();
      link.click();
      URL.revokeObjectURL(url);
      toast.success(products.length === 1 ? '1 produto exportado.' : `${products.length} produtos exportados.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : errorMessage(e));
    } finally {
      setExporting(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Catálogos"
        subtitle="Agrupa produtos por catálogo e grupos. Depois exporta só os produtos de um catálogo (ou de um grupo)."
        actions={
          <Button variant="contained" startIcon={<AddRounded />} onClick={() => setDialog({ open: true, catalog: null })}>
            Novo catálogo
          </Button>
        }
      />
      {isLoading && <LoadingState />}
      {error && <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />}
      {data && data.length === 0 && (
        <EmptyState
          icon={<CategoryOutlined />}
          title="Ainda não há catálogos"
          description="Crie um catálogo com os seus grupos (ex.: «Natal» com «Decoração» e «Presentes») e associe os produtos no formulário do produto."
          action={
            <Button variant="contained" startIcon={<AddRounded />} onClick={() => setDialog({ open: true, catalog: null })}>
              Novo catálogo
            </Button>
          }
        />
      )}
      {data && data.length > 0 && (
        <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' } }}>
          {data.map((c) => (
            <Card key={c.id} sx={{ p: 2.5 }}>
              <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 1 }}>
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 600 }} noWrap>
                    {c.name}
                  </Typography>
                  <Typography variant="caption" sx={{ fontSize: '0.8125rem' }}>
                    {c.productCount === 1 ? '1 produto' : `${c.productCount} produtos`} · {c.groups.length === 1 ? '1 grupo' : `${c.groups.length} grupos`}
                  </Typography>
                </Box>
                <Stack direction="row">
                  <Tooltip title="Editar">
                    <IconButton onClick={() => setDialog({ open: true, catalog: c })} aria-label={`Editar ${c.name}`}>
                      <EditOutlined fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Eliminar">
                    <IconButton onClick={() => setDeleting(c)} aria-label={`Eliminar ${c.name}`} sx={{ color: 'error.main' }}>
                      <DeleteOutlineRounded fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </Stack>
              </Stack>
              <Box sx={{ bgcolor: tokens.surfaceMuted, borderRadius: 2.5, px: 2, py: 1.5, my: 2 }}>
                <Typography variant="overline" component="div">
                  Grupos
                </Typography>
                <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75, mt: 0.25 }}>
                  {c.groups.map((g) => (
                    <Chip
                      key={g.id}
                      size="small"
                      label={g.name}
                      onDelete={exporting ? undefined : () => exportCatalog(c, { id: g.id, name: g.name })}
                      deleteIcon={<FileDownloadOutlined sx={{ fontSize: 16 }} />}
                      disabled={exporting !== null && exporting !== `${c.id}:${g.id}`}
                      sx={{ '& .MuiChip-deleteIcon': { ml: 0.5 } }}
                    />
                  ))}
                </Stack>
              </Box>
              <Button variant="outlined" fullWidth startIcon={<FileDownloadOutlined />} disabled={exporting !== null || c.productCount === 0} onClick={() => exportCatalog(c)}>
                {exporting === c.id ? 'A exportar…' : 'Exportar catálogo (CSV)'}
              </Button>
            </Card>
          ))}
        </Box>
      )}
      <CatalogDialog open={dialog.open} catalog={dialog.catalog} onClose={() => setDialog((d) => ({ ...d, open: false }))} />
      <ConfirmDialog
        open={!!deleting}
        title="Eliminar catálogo?"
        confirmLabel="Eliminar"
        danger
        busy={remove.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
      >
        {deleting && (
          <>
            O catálogo <b>«{deleting.name}»</b> e os seus grupos são eliminados. Os produtos ficam no catálogo de produtos, sem este catálogo associado.
          </>
        )}
      </ConfirmDialog>
    </>
  );
}
