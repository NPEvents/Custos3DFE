import AccountBalanceWalletOutlined from '@mui/icons-material/AccountBalanceWalletOutlined';
import AddRounded from '@mui/icons-material/AddRounded';
import CheckCircleOutlineRounded from '@mui/icons-material/CheckCircleOutlineRounded';
import EuroRounded from '@mui/icons-material/EuroRounded';
import HighlightOffRounded from '@mui/icons-material/HighlightOffRounded';
import LayersOutlined from '@mui/icons-material/LayersOutlined';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import ViewInArOutlined from '@mui/icons-material/ViewInArOutlined';
import WarningAmberRounded from '@mui/icons-material/WarningAmberRounded';
import { Alert, Box, Button, ButtonBase, Card, Divider, Stack, Typography } from '@mui/material';
import { Link, useNavigate } from 'react-router-dom';
import { ColorDot } from '../../components/color';
import { ProductImage } from '../../components/ProductImage';
import { PrintStatusChip, StatTile, StockBar } from '../../components/status';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../../components/ui';
import { useDashboard } from '../../hooks/queries';
import { formatCents, formatDate, formatGrams } from '../../lib/format';
import { errorMessage } from '../../services/api';
import { tokens } from '../../theme/theme';

export function DashboardPage() {
  const { data, isLoading, error, refetch } = useDashboard();
  const navigate = useNavigate();

  const actions = (
    <>
      <Button variant="outlined" startIcon={<LayersOutlined />} component={Link} to="/parametros/filamentos">
        Gerir filamentos
      </Button>
      <Button variant="contained" startIcon={<AddRounded />} component={Link} to="/produtos/novo">
        Adicionar produto
      </Button>
    </>
  );

  return (
    <>
      <PageHeader title="Dashboard" subtitle="Visão geral dos trabalhos de impressão, custos e stock de filamento." actions={actions} />
      {isLoading && <LoadingState />}
      {error && <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />}
      {data && (
        <Stack spacing={2.5}>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(12, 1fr)' } }}>
            {[
              { label: 'Produtos registados', value: String(data.productCount), hint: 'Total de impressões registadas', icon: <ViewInArOutlined fontSize="small" /> },
              { label: 'Custo de produção', value: formatCents(data.totalCostCents), hint: 'Soma dos custos de produção', icon: <LayersOutlined fontSize="small" /> },
              {
                label: 'Custo total',
                value: formatCents(data.overallCost.totalCents),
                hint: `Custos ${formatCents(data.overallCost.costsCents)} · Máquinas ${formatCents(data.overallCost.printersCents)} · Filamentos ${formatCents(data.overallCost.filamentsCents)} · Produção ${formatCents(data.overallCost.productionCents)}`,
                icon: <AccountBalanceWalletOutlined fontSize="small" />,
              },
              { label: 'Total de vendas', value: formatCents(data.totalSalesCents), hint: 'Preços de venda praticados', icon: <EuroRounded fontSize="small" /> },
              {
                label: 'Bem-sucedidas',
                value: String(data.statusCounts.successful),
                hint: 'Impressões concluídas',
                icon: <CheckCircleOutlineRounded fontSize="small" />,
                color: tokens.success,
              },
              { label: 'Falhadas', value: String(data.statusCounts.failed), hint: 'Impressões sem sucesso', icon: <HighlightOffRounded fontSize="small" />, color: tokens.error },
              { label: 'Pendentes', value: String(data.statusCounts.pending), hint: 'Ainda por concluir', icon: <ScheduleRounded fontSize="small" />, color: tokens.warning },
            ].map((t, i) => (
              // 1.ª linha: 4 indicadores de produção e valores; 2.ª linha: 3 estados de impressão
              <Card key={t.label} sx={{ p: 2.5, minWidth: 0, gridColumn: { xs: i === 6 ? 'span 2' : 'auto', md: i < 4 ? 'span 3' : 'span 4' } }}>
                <StatTile {...t} />
              </Card>
            ))}
          </Box>

          {data.stockAlerts.length > 0 && (
            <Alert severity="warning" icon={<WarningAmberRounded />} sx={{ borderRadius: 3, border: `1px solid ${tokens.warningBorder}`, bgcolor: tokens.warningSoft }}>
              {data.stockAlerts.length === 1 ? '1 bobina' : `${data.stockAlerts.length} bobinas`} com stock baixo ou esgotado:{' '}
              {data.stockAlerts.map((s) => `${s.name} (${formatGrams(s.currentStockGrams)})`).join(', ')}.{' '}
              <Link to="/parametros/filamentos" style={{ color: 'inherit', fontWeight: 600 }}>
                Gerir stock
              </Link>
            </Alert>
          )}

          <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: '2fr 1fr' }, alignItems: 'start' }}>
            <Card sx={{ p: { xs: 2.5, md: 3 } }}>
              <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
                <Box>
                  <Typography variant="h3" component="h2">
                    Produtos recentes
                  </Typography>
                  <Typography variant="subtitle2" sx={{ mt: 0.5 }}>
                    Últimos trabalhos adicionados
                  </Typography>
                </Box>
                <Button size="small" component={Link} to="/produtos" sx={{ color: 'text.primary' }}>
                  Ver todos
                </Button>
              </Stack>
              {data.recentProducts.length === 0 ? (
                <EmptyState
                  icon={<ViewInArOutlined />}
                  title="Ainda não há produtos"
                  description="Registe a primeira impressão para começar a acompanhar custos e preços."
                  action={
                    <Button variant="contained" startIcon={<AddRounded />} component={Link} to="/produtos/novo">
                      Adicionar produto
                    </Button>
                  }
                />
              ) : (
                <Stack divider={<Divider />}>
                  {data.recentProducts.map((p) => (
                    <ButtonBase
                      key={p.id}
                      onClick={() => navigate(`/produtos/${p.id}`)}
                      sx={{ display: 'flex', justifyContent: 'space-between', textAlign: 'left', py: 1.5, gap: 2, borderRadius: 1, '&:hover': { bgcolor: '#fafbfc' } }}
                    >
                      <Stack direction="row" spacing={1.5} sx={{ minWidth: 0, alignItems: 'center' }}>
                      <ProductImage url={p.imageUrl} alt={p.name} size={40} />
                      <Box sx={{ minWidth: 0 }}>
                        <Typography sx={{ fontWeight: 500 }} noWrap>
                          {p.name}
                        </Typography>
                        <Typography variant="caption" noWrap component="div">
                          {p.spool.name} · {formatGrams(p.filamentGrams)} · {formatDate(p.createdAt)}
                        </Typography>
                      </Box>
                      </Stack>
                      <Stack direction="row" sx={{ alignItems: 'center', gap: 2, flexShrink: 0 }}>
                        <Box sx={{ textAlign: 'right' }}>
                          <Typography className="tabular" sx={{ fontWeight: 500, fontSize: '0.95rem' }}>
                            {formatCents(p.totalCostCents)}
                          </Typography>
                          <Typography className="tabular" variant="caption" component="div">
                            {p.actualSalePriceCents === null ? 'sem venda' : formatCents(p.actualSalePriceCents)}
                          </Typography>
                        </Box>
                        <PrintStatusChip status={p.printStatus} />
                      </Stack>
                    </ButtonBase>
                  ))}
                </Stack>
              )}
            </Card>

            <Card sx={{ p: { xs: 2.5, md: 3 } }}>
              <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
                <Box>
                  <Typography variant="h3" component="h2">
                    Stock de filamentos
                  </Typography>
                  <Typography variant="subtitle2" sx={{ mt: 0.5 }}>
                    Bobinas por concluir
                  </Typography>
                </Box>
                <Button size="small" component={Link} to="/parametros/filamentos" sx={{ color: 'text.primary' }}>
                  Gerir
                </Button>
              </Stack>
              {data.spools.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                  Nenhuma bobina por concluir.{' '}
                  <Link to="/parametros/filamentos" style={{ color: tokens.primary, fontWeight: 600 }}>
                    Criar bobina
                  </Link>
                </Typography>
              ) : (
                <Stack spacing={2}>
                  {data.spools.map((s) => (
                    <Box key={s.id}>
                      <Stack direction="row" sx={{ justifyContent: 'space-between', mb: 0.75, gap: 1 }}>
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
                          <ColorDot hex={s.colorHex} />
                          <Typography variant="body2" sx={{ fontWeight: 500 }} noWrap>
                            {s.name}
                          </Typography>
                        </Stack>
                        <Typography variant="body2" className="tabular" sx={{ color: s.stockStatus === 'available' ? 'text.secondary' : s.stockStatus === 'low' ? 'warning.main' : 'error.main', flexShrink: 0 }}>
                          {formatGrams(s.currentStockGrams)}
                        </Typography>
                      </Stack>
                      <StockBar current={s.currentStockGrams} initial={s.initialWeightGrams} status={s.stockStatus} />
                    </Box>
                  ))}
                </Stack>
              )}
            </Card>
          </Box>
        </Stack>
      )}
    </>
  );
}
