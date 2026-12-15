import AddRounded from '@mui/icons-material/AddRounded';
import CategoryOutlined from '@mui/icons-material/CategoryOutlined';
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import EditOutlined from '@mui/icons-material/EditOutlined';
import MoreHorizRounded from '@mui/icons-material/MoreHorizRounded';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import ViewInArOutlined from '@mui/icons-material/ViewInArOutlined';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import {
  Box,
  Button,
  Card,
  Chip,
  Divider,
  FormControlLabel,
  IconButton,
  InputAdornment,
  LinearProgress,
  Menu,
  MenuItem,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TableSortLabel,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { PRINT_STATUS_LABELS, PRINT_STATUSES, type CatalogDto, type ProductDto, type ProductListQuery } from '../../contract';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { SelectAllCheckbox, SelectCheckbox, useSelection } from '../../components/bulk';
import { DateField } from '../../components/DateField';
import { ProductImage } from '../../components/ProductImage';
import { PrintStatusMenu } from '../../components/status';
import { useToast } from '../../components/toast';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../../components/ui';
import { useCatalogs, usePrinters, useProducts } from '../../hooks/queries';
import { formatCents, formatDate, formatDimensions, formatDuration, formatGrams, formatFilamentCount } from '../../lib/format';
import { api, errorMessage } from '../../services/api';
import { exportFileName, loadProductsForExport, productsCsv } from './exportProducts';
import { ProductsBulkBar } from './ProductsBulkBar';
import { useDeleteProduct } from './useDeleteProduct';

type SortKey = NonNullable<ProductListQuery['sortBy']>;

const columns: Array<{ key: string; label: string; sort?: SortKey; align?: 'right' }> = [
  { key: 'name', label: 'Produto', sort: 'name' },
  { key: 'size', label: 'Tamanho (C × L × A)', align: 'right' },
  { key: 'filaments', label: 'Filamentos', align: 'right' },
  { key: 'grams', label: 'Material', sort: 'filamentGrams', align: 'right' },
  { key: 'time', label: 'Tempo', sort: 'duration', align: 'right' },
  { key: 'total', label: 'Custo total', sort: 'totalCost', align: 'right' },
  { key: 'suggested', label: 'Sugestão venda', sort: 'suggestedSale', align: 'right' },
  { key: 'sale', label: 'Venda', sort: 'actualSalePrice', align: 'right' },
  { key: 'profitPerHour', label: 'Lucro/h', sort: 'profitPerPrintHour', align: 'right' },
  { key: 'status', label: 'Estado', sort: 'printStatus' },
  { key: 'date', label: 'Data', sort: 'createdAt', align: 'right' },
];

function RowActions({ p, onDelete }: { p: ProductDto; onDelete: () => void }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const navigate = useNavigate();
  const go = (to: string) => () => {
    setAnchor(null);
    navigate(to);
  };
  return (
    <>
      <IconButton
        size="small"
        aria-label={`Ações para ${p.name}`}
        aria-haspopup="menu"
        onClick={(e) => {
          e.stopPropagation();
          setAnchor(e.currentTarget);
        }}
      >
        <MoreHorizRounded />
      </IconButton>
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)} onClick={(e) => e.stopPropagation()} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <MenuItem onClick={go(`/produtos/${p.id}`)}>
          <VisibilityOutlined fontSize="small" /> Consultar
        </MenuItem>
        <MenuItem onClick={go(`/produtos/${p.id}/editar`)}>
          <EditOutlined fontSize="small" /> Editar
        </MenuItem>
        {p.modelUrl && (
          <MenuItem component="a" href={p.modelUrl} target="_blank" rel="noopener noreferrer" onClick={() => setAnchor(null)}>
            <OpenInNewRounded fontSize="small" /> Ver modelo
          </MenuItem>
        )}
        <Divider />
        <MenuItem
          onClick={() => {
            setAnchor(null);
            onDelete();
          }}
          sx={{ color: 'error.main' }}
        >
          <DeleteOutlineRounded fontSize="small" /> Eliminar
        </MenuItem>
      </Menu>
    </>
  );
}

export function ProductsPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [exporting, setExporting] = useState(false);
  const [exportMenu, setExportMenu] = useState<HTMLElement | null>(null);
  const isMobile = useMediaQuery(useTheme().breakpoints.down('md'));
  const printers = usePrinters();
  const catalogs = useCatalogs();

  const query: ProductListQuery = useMemo(
    () => ({
      search: params.get('q') || undefined,
      includeB2B: params.get('b2b') === 'true',
      status: (params.get('estado') as ProductListQuery['status']) || undefined,
      printerId: params.get('impressora') || undefined,
      catalogId: params.get('catalogo') || undefined,
      from: params.get('de') || undefined,
      to: params.get('ate') || undefined,
      sortBy: (params.get('ordem') as SortKey) || 'createdAt',
      sortDir: (params.get('dir') as 'asc' | 'desc') || 'desc',
      page: Number(params.get('pagina') || 1),
      pageSize: Number(params.get('n') || 25),
    }),
    [params],
  );

  const [searchText, setSearchText] = useState(query.search ?? '');
  const setParam = (updates: Record<string, string | undefined>, resetPage = true) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(updates)) (v ? next.set(k, v) : next.delete(k));
    if (resetPage) next.delete('pagina');
    setParams(next, { replace: true });
  };

  // Pesquisa com debounce
  useEffect(() => {
    const t = setTimeout(() => {
      if ((query.search ?? '') !== searchText.trim()) setParam({ q: searchText.trim() || undefined });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchText]);

  const { data, isLoading, isFetching, error, refetch } = useProducts(query);
  const { confirmDelete, dialog } = useDeleteProduct();
  const selection = useSelection((data?.items ?? []).map((p) => p.id));
  const hasFilters = !!(query.search || query.status || query.printerId || query.catalogId || query.from || query.to || query.includeB2B);

  const sortBy = (key: SortKey) => {
    const dir = query.sortBy === key && query.sortDir === 'asc' ? 'desc' : 'asc';
    setParam({ ordem: key, dir }, false);
  };

  const askDelete = (p: ProductDto) => confirmDelete({ id: p.id, name: p.name });

  const exportCsv = async (scope: { catalog?: CatalogDto; group?: { id: string; name: string } } = {}) => {
    setExportMenu(null);
    setExporting(true);
    try {
      const products = await loadProductsForExport(query.includeB2B === true, api.products.list, { catalogId: scope.catalog?.id, groupId: scope.group?.id });
      // Cada grupo (Arvores, Presépios…) abre uma linha de título `Grupo;;;` no CSV
      const all = catalogs.data ?? [];
      const csv = productsCsv(products, (p) => {
        if (scope.group) return scope.group.name;
        if (scope.catalog) return scope.catalog.groups.find((g) => g.id === p.catalogs.find((c) => c.catalogId === scope.catalog!.id)?.groupId)?.name ?? null;
        // Todos os produtos: o grupo do primeiro catálogo do produto (pelo nome); sem catálogo, o nome do produto
        const ref = [...(p.catalogs ?? [])].sort((a, b) => (all.find((c) => c.id === a.catalogId)?.name ?? '').localeCompare(all.find((c) => c.id === b.catalogId)?.name ?? '', 'pt'))[0];
        const catalog = ref ? all.find((c) => c.id === ref.catalogId) : undefined;
        return catalog?.groups.find((g) => g.id === ref?.groupId)?.name ?? null;
      });
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = exportFileName();
      link.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : errorMessage(e));
    } finally {
      setExporting(false);
    }
  };

  const filterLabel = (label: string) => (
    <Typography component="span" variant="caption" sx={{ display: 'block', mb: 0.75, fontWeight: 500, color: 'text.secondary' }}>
      {label}
    </Typography>
  );

  return (
    <>
      <PageHeader
        title="Produtos"
        subtitle="Regista impressões e acompanha os respetivos custos."
        actions={
          <>
            <Button variant="outlined" startIcon={<FileDownloadOutlined />} endIcon={<ExpandMoreRounded />} onClick={(e) => setExportMenu(e.currentTarget)} disabled={exporting} aria-haspopup="menu">
              {exporting ? 'A exportar…' : 'Exportar CSV'}
            </Button>
            <Menu anchorEl={exportMenu} open={!!exportMenu} onClose={() => setExportMenu(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
              <MenuItem onClick={() => exportCsv()}>
                <FileDownloadOutlined fontSize="small" sx={{ mr: 1 }} /> Todos os produtos
              </MenuItem>
              {(catalogs.data ?? []).length > 0 && <Divider />}
              {(catalogs.data ?? []).map((c) => [
                <MenuItem key={c.id} onClick={() => exportCsv({ catalog: c })} disabled={c.productCount === 0}>
                  <CategoryOutlined fontSize="small" sx={{ mr: 1 }} /> Catálogo: {c.name} ({c.productCount})
                </MenuItem>,
                ...c.groups.map((g) => (
                  <MenuItem key={`${c.id}:${g.id}`} sx={{ pl: 5.5 }} onClick={() => exportCsv({ catalog: c, group: { id: g.id, name: g.name } })}>
                    {c.name} → {g.name}
                  </MenuItem>
                )),
              ])}
            </Menu>
            <Button variant="contained" startIcon={<AddRounded />} component={Link} to="/produtos/novo">
              Adicionar produto
            </Button>
          </>
        }
      />

      <Card sx={{ p: 2, mb: 2 }}>
        <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: '1.4fr 1fr 1fr 1fr 1.3fr' }, alignItems: 'end' }}>
          <Box>
            {filterLabel('Pesquisa')}
            <TextField
              size="small"
              fullWidth
              placeholder="Nome do produto…"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              slotProps={{
                htmlInput: { 'aria-label': 'Pesquisar por nome' },
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchRounded fontSize="small" />
                    </InputAdornment>
                  ),
                },
              }}
            />
          </Box>
          <Box>
            {filterLabel('Estado')}
            <TextField select size="small" fullWidth value={query.status ?? ''} onChange={(e) => setParam({ estado: e.target.value || undefined })} slotProps={{ select: { displayEmpty: true }, htmlInput: { 'aria-label': 'Filtrar por estado' } }}>
              <MenuItem value="">Todos</MenuItem>
              {PRINT_STATUSES.map((s) => (
                <MenuItem key={s} value={s}>
                  {PRINT_STATUS_LABELS[s]}
                </MenuItem>
              ))}
            </TextField>
          </Box>
          <Box>
            {filterLabel('Impressora')}
            <TextField select size="small" fullWidth value={query.printerId ?? ''} onChange={(e) => setParam({ impressora: e.target.value || undefined })} slotProps={{ select: { displayEmpty: true }, htmlInput: { 'aria-label': 'Filtrar por impressora' } }}>
              <MenuItem value="">Todas</MenuItem>
              {(printers.data ?? []).map((p) => (
                <MenuItem key={p.id} value={p.id}>
                  {p.name}
                </MenuItem>
              ))}
            </TextField>
          </Box>
          <Box>
            {filterLabel('Catálogo')}
            <TextField select size="small" fullWidth value={query.catalogId ?? ''} onChange={(e) => setParam({ catalogo: e.target.value || undefined })} slotProps={{ select: { displayEmpty: true }, htmlInput: { 'aria-label': 'Filtrar por catálogo' } }}>
              <MenuItem value="">Todos</MenuItem>
              {(catalogs.data ?? []).map((c) => (
                <MenuItem key={c.id} value={c.id}>
                  {c.name}
                </MenuItem>
              ))}
            </TextField>
          </Box>
          <Box>
            {filterLabel('Período')}
            <Stack direction="row" spacing={1}>
              <DateField aria-label="Desde" placeholder="Desde" value={query.from ?? ''} max={query.to} onChange={(v) => setParam({ de: v || undefined })} />
              <DateField aria-label="Até" placeholder="Até" value={query.to ?? ''} min={query.from} onChange={(v) => setParam({ ate: v || undefined })} />
            </Stack>
          </Box>
          <FormControlLabel
            control={<Switch checked={query.includeB2B === true} disabled={exporting} onChange={(e) => setParam({ b2b: e.target.checked ? 'true' : undefined })} />}
            label="Incluir B2B"
          />
        </Box>
      </Card>

      {isLoading && <LoadingState />}
      {error && <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />}

      {data && data.total === 0 && !hasFilters && (
        <EmptyState
          icon={<ViewInArOutlined />}
          title="Não há produtos visíveis"
          description="Ative «Incluir B2B» para ver produtos B2B ou registe uma impressão."
          action={
            <Button variant="contained" startIcon={<AddRounded />} component={Link} to="/produtos/novo">
              Adicionar produto
            </Button>
          }
        />
      )}

      {data && (data.total > 0 || hasFilters) && (
        <>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1.5, px: 0.5 }}>
            <Typography variant="body2" color="text.secondary">
              {data.total === 1 ? '1 produto' : `${data.total} produtos`}
            </Typography>
            {hasFilters && (
              <Button
                size="small"
                disabled={exporting}
                onClick={() => {
                  setSearchText('');
                  setParams(new URLSearchParams(), { replace: true });
                }}
              >
                Limpar filtros
              </Button>
            )}
          </Stack>
          <Card sx={{ position: 'relative' }}>
            {isFetching && <LinearProgress sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, borderRadius: 0 }} />}
            {data.items.length === 0 ? (
              <Typography color="text.secondary" sx={{ py: 6, textAlign: 'center' }}>
                Nenhum produto corresponde aos filtros.
              </Typography>
            ) : isMobile ? (
              <Stack divider={<Divider />}>
                {data.items.map((p) => (
                  <Box key={p.id} sx={{ p: 2, cursor: 'pointer' }} onClick={() => navigate(`/produtos/${p.id}`)}>
                    <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1.5 }}>
                      <SelectCheckbox selection={selection} id={p.id} label={p.name} />
                      <ProductImage url={p.imageUrl} alt={p.name} size={44} />
                      <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Typography sx={{ fontWeight: 600 }} noWrap>
                          {p.name}
                        </Typography>
                        {p.isB2B && <Chip label="B2B" size="small" />}
                        <Typography variant="caption" component="div" noWrap>
                          {formatFilamentCount(p.filaments.length)} · {formatGrams(p.filamentGrams)} · {formatDuration(p.printHours * 60 + p.printMinutes)}
                        </Typography>
                        {p.dimensions && (
                          <Typography variant="caption" component="div" noWrap>
                            {formatDimensions(p.dimensions)}
                          </Typography>
                        )}
                      </Box>
                      <RowActions p={p} onDelete={() => askDelete(p)} />
                    </Stack>
                    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1, mt: 1.5 }}>
                      {[
                        ['Custo', formatCents(p.totalCostCents)],
                        ['Sugestão', formatCents(p.suggestedSaleWithVatCents)],
                        ['Venda', formatCents(p.actualSalePriceCents)],
                      ].map(([l, v]) => (
                        <Box key={l}>
                          <Typography variant="caption">{l}</Typography>
                          <Typography variant="body2" className="tabular" sx={{ fontWeight: 500 }}>
                            {v}
                          </Typography>
                        </Box>
                      ))}
                    </Box>
                    <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mt: 1.5 }} onClick={(e) => e.stopPropagation()}>
                      <PrintStatusMenu productId={p.id} status={p.printStatus} />
                      <Typography variant="caption">{formatDate(p.createdAt)}</Typography>
                    </Stack>
                  </Box>
                ))}
              </Stack>
            ) : (
              <TableContainer>
                <Table
                  aria-label="Lista de produtos"
                  sx={{ minWidth: 1060, '& th': { whiteSpace: 'normal', lineHeight: 1.3 }, '& th, & td': { px: 0.6 }, '& th:first-of-type, & td:first-of-type': { pl: 1 }, // As ações ficam sempre visíveis, mesmo quando a tabela precisa de scroll
                    '& th:last-of-type, & td:last-of-type': { position: 'sticky', right: 0, zIndex: 1, bgcolor: 'background.paper', pr: 1 } }}
                >
                  <TableHead>
                    <TableRow>
                      <TableCell padding="checkbox">
                        <SelectAllCheckbox selection={selection} label="Selecionar todos os produtos da página" />
                      </TableCell>
                      {columns.map((c) => (
                        <TableCell key={c.key} align={c.align} sortDirection={query.sortBy === c.sort ? query.sortDir : false}>
                          {c.sort ? (
                            <TableSortLabel active={query.sortBy === c.sort} direction={query.sortBy === c.sort ? query.sortDir : 'asc'} onClick={() => sortBy(c.sort!)}>
                              {c.label}
                            </TableSortLabel>
                          ) : (
                            c.label
                          )}
                        </TableCell>
                      ))}
                      <TableCell align="right">
                        <span className="sr-only" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>
                          Ações
                        </span>
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {data.items.map((p) => (
                      <TableRow key={p.id} hover selected={selection.has(p.id)} sx={{ cursor: 'pointer', '&:last-child td': { border: 0 } }} onClick={() => navigate(`/produtos/${p.id}`)}>
                        <TableCell padding="checkbox" onClick={(e) => e.stopPropagation()}>
                          <SelectCheckbox selection={selection} id={p.id} label={p.name} />
                        </TableCell>
                        <TableCell sx={{ fontWeight: 600, minWidth: { xs: 150, xl: 170 }, maxWidth: 280 }}>
                          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                            <ProductImage url={p.imageUrl} alt={p.name} size={36} />
                            <Box>
                              <Link to={`/produtos/${p.id}`} onClick={(e) => e.stopPropagation()} style={{ color: 'inherit', textDecoration: 'none' }}>
                                {p.name}
                              </Link>
                              {p.isB2B && <Chip label="B2B" size="small" sx={{ ml: 1 }} />}
                            </Box>
                          </Stack>
                        </TableCell>
                        <TableCell align="right" className="tabular" sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>
                          {p.dimensions ? formatDimensions(p.dimensions) : '—'}
                        </TableCell>
                        <TableCell align="right" className="tabular" sx={{ whiteSpace: 'nowrap' }}>
                          {p.filaments.length}
                        </TableCell>
                        <TableCell align="right" className="tabular" sx={{ whiteSpace: 'nowrap' }}>
                          {formatGrams(p.filamentGrams)}
                        </TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                          {formatDuration(p.printHours * 60 + p.printMinutes)}
                        </TableCell>
                        <TableCell align="right" className="tabular" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                          {formatCents(p.totalCostCents)}
                        </TableCell>
                        <TableCell align="right" className="tabular" sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>
                          {formatCents(p.suggestedSaleWithVatCents)}
                        </TableCell>
                        <TableCell align="right" className="tabular" sx={{ fontWeight: 500, whiteSpace: 'nowrap' }}>
                          {formatCents(p.actualSalePriceCents)}
                        </TableCell>
                        <TableCell align="right" className="tabular" sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>
                          {formatCents(p.profitPerPrintHourCents)}
                        </TableCell>
                        <TableCell onClick={(e) => e.stopPropagation()}>
                          <PrintStatusMenu productId={p.id} status={p.printStatus} />
                        </TableCell>
                        <TableCell align="right" sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>
                          {formatDate(p.createdAt)}
                        </TableCell>
                        <TableCell align="right" onClick={(e) => e.stopPropagation()}>
                          <RowActions p={p} onDelete={() => askDelete(p)} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
            <TablePagination
              component="div"
              count={data.total}
              page={Math.max(0, Number(query.page ?? 1) - 1)}
              rowsPerPage={Number(query.pageSize ?? 25)}
              rowsPerPageOptions={[10, 25, 50, 100]}
              onPageChange={(_, page) => setParam({ pagina: String(page + 1) }, false)}
              onRowsPerPageChange={(e) => setParam({ n: e.target.value })}
              labelRowsPerPage="Por página:"
              labelDisplayedRows={({ from, to, count }) => `${from}–${to} de ${count}`}
              getItemAriaLabel={(type) => ({ first: 'Primeira página', last: 'Última página', next: 'Página seguinte', previous: 'Página anterior' })[type]}
              sx={{ borderTop: (t) => `1px solid ${t.palette.divider}` }}
            />
          </Card>
        </>
      )}
      <ProductsBulkBar products={data?.items ?? []} selection={selection} />
      {dialog}
    </>
  );
}
