import { useEffect, useMemo, useState } from 'react';
import { NavLink, Route, Routes, useLocation, useSearchParams } from 'react-router-dom';
import {
  AppBar,
  Badge,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Container,
  CssBaseline,
  Grid,
  IconButton,
  InputAdornment,
  MenuItem,
  Pagination,
  Paper,
  Skeleton,
  Stack,
  TextField,
  Toolbar,
  Typography,
  createTheme,
  ThemeProvider,
  alpha,
} from '@mui/material';
import NotificationsOutlinedIcon from '@mui/icons-material/NotificationsOutlined';
// theme toggle icons removed
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import RefreshOutlinedIcon from '@mui/icons-material/RefreshOutlined';
import './App.css';

const DEFAULT_API_URL = 'http://20.207.122.201/evaluation-service/notifications';
const DEFAULT_TOKEN = '';
const TYPE_OPTIONS = ['All', 'placement', 'result', 'event'];
const TYPE_LABELS = {
  placement: 'Placement',
  result: 'Result',
  event: 'Event',
};
const TYPE_WEIGHT = { placement: 3, result: 2, event: 1 };

function parseDate(value) {
  if (!value) return new Date(0);
  const normalized = String(value).replace(' ', 'T');
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? new Date(0) : parsed;
}

function formatTimestamp(value) {
  const parsed = parseDate(value);
  if (parsed.getTime() === 0) return 'No timestamp';
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(parsed);
}

function normalizeNotification(item) {
  return {
    id: item.id ?? item.ID ?? item.notificationId ?? crypto.randomUUID(),
    title: item.title ?? item.Title ?? item.message ?? 'Notification',
    message: item.message ?? item.Message ?? item.description ?? '',
    type: String(item.type ?? item.Type ?? 'event').toLowerCase(),
    priority: String(item.priority ?? item.Priority ?? 'medium').toLowerCase(),
    isRead: Boolean(item.is_read ?? item.read ?? false),
    createdAt: item.created_at ?? item.createdAt ?? item.Timestamp ?? '',
  };
}

function scoreNotification(notification) {
  const typeScore = TYPE_WEIGHT[notification.type] || 0;
  const ageHours = (Date.now() - parseDate(notification.createdAt).getTime()) / 3_600_000;
  const recencyScore = Math.max(0, 168 - Math.min(168, ageHours));
  const unreadBonus = notification.isRead ? 0 : 250;
  return typeScore * 1000 + recencyScore + unreadBonus;
}

// Static dark theme (theme toggle removed per user request)
const STATIC_THEME = createTheme({
  palette: {
    mode: 'dark',
    primary: { main: '#7c5cff' },
    secondary: { main: '#4bd4ff' },
    background: { default: '#07111f', paper: '#0d1629' },
  },
  shape: { borderRadius: 18 },
  typography: {
    fontFamily: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif',
    h1: { fontWeight: 800 },
    h2: { fontWeight: 700 },
    h5: { fontWeight: 700 },
  },
});

function useNotificationFeed() {
  const [searchParams, setSearchParams] = useSearchParams();
  const apiUrl = searchParams.get('apiUrl') || DEFAULT_API_URL;
  const token = searchParams.get('token') || DEFAULT_TOKEN;
  const page = Number(searchParams.get('page') || 1);
  const limit = Number(searchParams.get('limit') || 10);
  const notificationType = searchParams.get('notification_type') || 'All';
  const query = searchParams.get('q') || '';

  const [notifications, setNotifications] = useState([]);
  const [pagination, setPagination] = useState({ currentPage: 1, totalPages: 1, totalNotifications: 0, limit });
  const [stats, setStats] = useState({ total: 0, unread: 0, placement: 0, result: 0, event: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let ignore = false;

    async function load() {
      setLoading(true);
      setError('');

      try {
        const params = new URLSearchParams();
        params.set('limit', String(limit));
        params.set('page', String(page));
        if (notificationType !== 'All') params.set('notification_type', notificationType);
        if (query.trim()) params.set('q', query.trim());

        const headers = { 'Content-Type': 'application/json' };
        if (token) headers.Authorization = `Bearer ${token}`;

        const [notificationsResponse, statsResponse] = await Promise.all([
          fetch(`${apiUrl}?${params.toString()}`, { headers }),
          fetch('/api/notifications/stats', { headers }),
        ]);

        if (!notificationsResponse.ok) {
          throw new Error(`Notifications request failed: ${notificationsResponse.status}`);
        }
        if (!statsResponse.ok) {
          throw new Error(`Stats request failed: ${statsResponse.status}`);
        }

        const notificationsPayload = await notificationsResponse.json();
        const statsPayload = await statsResponse.json();

        if (!ignore) {
          const items = notificationsPayload.data?.notifications || [];
          const normalized = items.map(normalizeNotification);
          setNotifications(normalized);
          setPagination({
            currentPage: notificationsPayload.data?.pagination?.currentPage || page,
            totalPages: notificationsPayload.data?.pagination?.totalPages || 1,
            totalNotifications: notificationsPayload.data?.pagination?.totalNotifications || normalized.length,
            limit: notificationsPayload.data?.pagination?.limit || limit,
          });
          setStats(statsPayload.data || { total: 0, unread: 0, placement: 0, result: 0, event: 0 });
        }
      } catch (loadError) {
        if (!ignore) {
          setError(loadError.message || 'Failed to load notifications');
          setNotifications([]);
        }
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    load();

    return () => {
      ignore = true;
    };
  }, [apiUrl, limit, notificationType, page, query, token]);

  const sorted = useMemo(() => [...notifications].sort((a, b) => scoreNotification(b) - scoreNotification(a)), [notifications]);
  const preview = sorted.slice(0, 3);

  const updateParams = (nextValues) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(nextValues).forEach(([key, value]) => {
      if (value === '' || value == null) {
        next.delete(key);
      } else {
        next.set(key, String(value));
      }
    });
    setSearchParams(next, { replace: true });
  };

  const submitFilters = (filters) => {
    if (filters.token !== undefined) {
      localStorage.setItem('notification-token', filters.token);
    }
    updateParams({
      apiUrl: filters.apiUrl,
      token: filters.token,
      limit: filters.limit,
      page: 1,
      notification_type: filters.notificationType,
      q: filters.query,
    });
  };

  return {
    apiUrl,
    token,
    page,
    limit,
    notificationType,
    query,
    notifications,
    pagination,
    stats,
    loading,
    error,
    preview,
    sorted,
    submitFilters,
    updateParams,
  };
}

function NotificationCard({ notification, highlight = false }) {
  const label = TYPE_LABELS[notification.type] || notification.type;
  return (
    <Card
      variant="outlined"
      sx={{
        borderColor: highlight ? 'primary.main' : 'divider',
        bgcolor: 'background.paper',
        background: highlight
          ? (theme) => `linear-gradient(135deg, ${alpha(theme.palette.primary.main, 0.12)}, ${alpha(theme.palette.secondary.main, 0.12)})`
          : 'background.paper',
      }}
    >
      <CardContent>
        <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={2}>
          <Stack spacing={1} sx={{ minWidth: 0 }}>
            <Stack direction="row" spacing={1} flexWrap="wrap">
              <Chip label={label} size="small" color={notification.type === 'placement' ? 'primary' : notification.type === 'result' ? 'secondary' : 'warning'} />
              <Chip label={notification.isRead ? 'Read' : 'Unread'} size="small" variant={notification.isRead ? 'outlined' : 'filled'} color={notification.isRead ? 'default' : 'success'} />
            </Stack>
            <Typography variant="h6" sx={{ wordBreak: 'break-word' }}>
              {notification.title}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {notification.message}
            </Typography>
          </Stack>
          <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
            {formatTimestamp(notification.createdAt)}
          </Typography>
        </Stack>
      </CardContent>
    </Card>
  );
}

function LoadingList() {
  return (
    <Stack spacing={2}>
      {Array.from({ length: 3 }).map((_, index) => (
        <Skeleton key={index} variant="rounded" height={132} />
      ))}
    </Stack>
  );
}

function ControlBar({ feed }) {
  const [draft, setDraft] = useState({
    apiUrl: feed.apiUrl,
    token: feed.token,
    limit: feed.limit,
    notificationType: feed.notificationType,
    query: feed.query,
  });

  useEffect(() => {
    setDraft({
      apiUrl: feed.apiUrl,
      token: feed.token,
      limit: feed.limit,
      notificationType: feed.notificationType,
      query: feed.query,
    });
  }, [feed.apiUrl, feed.limit, feed.notificationType, feed.query, feed.token]);

  return (
    <Paper className="control-paper" elevation={0} sx={{ mb: 3, p: 2, bgcolor: 'background.paper' }}>
      <Grid container spacing={2}>
        <Grid item xs={12} md={3}>
          <TextField fullWidth label="API URL" size="small" value={draft.apiUrl} onChange={(e) => setDraft((current) => ({ ...current, apiUrl: e.target.value }))} />
        </Grid>
        <Grid item xs={12} md={3}>
          <TextField fullWidth label="Bearer Token" size="small" value={draft.token} onChange={(e) => setDraft((current) => ({ ...current, token: e.target.value }))} />
        </Grid>
        <Grid item xs={12} sm={6} md={1}>
          <TextField fullWidth label="Limit" type="number" size="small" inputProps={{ min: 1, max: 50 }} value={draft.limit} onChange={(e) => setDraft((current) => ({ ...current, limit: e.target.value }))} />
        </Grid>
        <Grid item xs={12} sm={6} md={1}>
          <TextField fullWidth label="Page" type="number" size="small" value={feed.page} disabled />
        </Grid>
        <Grid item xs={12} sm={6} md={1.5}>
          <TextField fullWidth select label="Type" size="small" value={draft.notificationType} onChange={(e) => setDraft((current) => ({ ...current, notificationType: e.target.value }))}>
            {TYPE_OPTIONS.map((option) => (
              <MenuItem key={option} value={option}>
                {option}
              </MenuItem>
            ))}
          </TextField>
        </Grid>
        <Grid item xs={12} md={2.5}>
          <TextField fullWidth label="Search" size="small" value={draft.query} onChange={(e) => setDraft((current) => ({ ...current, query: e.target.value }))} InputProps={{ startAdornment: <InputAdornment position="start"><SearchOutlinedIcon sx={{ color: 'text.secondary', fontSize: '1.2rem' }} /></InputAdornment> }} />
        </Grid>
        <Grid item xs={12} md={2}>
          <Button variant="contained" fullWidth onClick={() => feed.submitFilters(draft)} startIcon={<NotificationsOutlinedIcon />} sx={{ height: '100%' }}>
            Load
          </Button>
        </Grid>
      </Grid>
    </Paper>
  );
}

function SummaryGrid({ feed }) {
  // Removed - stats now displayed in DashboardPage API Status section
  return null;
}

function DashboardPage({ feed }) {
  return (
    <Stack spacing={3}>
      {/* Stats Overview */}
      <Grid container spacing={2}>
        <Grid item xs={12} sm={6} md={3}>
          <Paper className="stat-card" elevation={0} sx={{ bgcolor: 'background.paper' }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center">
              <Stack>
                <Typography variant="body2" color="text.secondary" sx={{ textTransform: 'uppercase', letterSpacing: 0.5, fontSize: '0.75rem', fontWeight: 600 }}>
                  Total
                </Typography>
                <Typography variant="h4" fontWeight={700} sx={{ mt: 0.5 }}>
                  {feed.stats.total ?? 0}
                </Typography>
              </Stack>
              <NotificationsOutlinedIcon sx={{ fontSize: 32, opacity: 0.3 }} />
            </Stack>
          </Paper>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Paper className="stat-card" elevation={0} sx={{ bgcolor: 'background.paper' }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center">
              <Stack>
                <Typography variant="body2" color="text.secondary" sx={{ textTransform: 'uppercase', letterSpacing: 0.5, fontSize: '0.75rem', fontWeight: 600 }}>
                  Unread
                </Typography>
                <Typography variant="h4" fontWeight={700} sx={{ mt: 0.5, color: '#4bd4ff' }}>
                  {feed.stats.unread ?? 0}
                </Typography>
              </Stack>
              <Badge badgeContent={feed.stats.unread ?? 0} color="secondary" sx={{ '& .MuiBadge-badge': { right: -3, top: 10 } }}>
                <NotificationsOutlinedIcon sx={{ fontSize: 32, opacity: 0.3 }} />
              </Badge>
            </Stack>
          </Paper>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Paper className="stat-card" elevation={0} sx={{ bgcolor: 'background.paper' }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center">
              <Stack>
                <Typography variant="body2" color="text.secondary" sx={{ textTransform: 'uppercase', letterSpacing: 0.5, fontSize: '0.75rem', fontWeight: 600 }}>
                  Placement
                </Typography>
                <Typography variant="h4" fontWeight={700} sx={{ mt: 0.5, color: '#7c5cff' }}>
                  {feed.stats.placement ?? 0}
                </Typography>
              </Stack>
            </Stack>
          </Paper>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Paper className="stat-card" elevation={0} sx={{ bgcolor: 'background.paper' }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center">
              <Stack>
                <Typography variant="body2" color="text.secondary" sx={{ textTransform: 'uppercase', letterSpacing: 0.5, fontSize: '0.75rem', fontWeight: 600 }}>
                  Events
                </Typography>
                <Typography variant="h4" fontWeight={700} sx={{ mt: 0.5 }}>
                  {(feed.stats.result ?? 0) + (feed.stats.event ?? 0)}
                </Typography>
              </Stack>
            </Stack>
          </Paper>
        </Grid>
      </Grid>

      {/* Main Content */}
      <Grid container spacing={3}>
        <Grid item xs={12} md={8}>
          <Paper className="section-paper" elevation={0} sx={{ bgcolor: 'background.paper' }}>
            <Stack spacing={2}>
              <Typography variant="h5" fontWeight={700}>
                Priority Preview
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Top 3 notifications based on priority scoring algorithm
              </Typography>
              {feed.loading && <LoadingList />}
              {!feed.loading && feed.error && <Typography color="error">{feed.error}</Typography>}
              {!feed.loading && !feed.error && feed.preview.length === 0 && (
                <Typography color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>
                  No notifications to display
                </Typography>
              )}
              {!feed.loading && !feed.error && feed.preview.length > 0 && (
                <Stack spacing={2}>
                  {feed.preview.map((item) => (
                    <NotificationCard key={item.id} notification={item} highlight />
                  ))}
                </Stack>
              )}
            </Stack>
          </Paper>
        </Grid>

        <Grid item xs={12} md={4}>
          <Paper className="section-paper" elevation={0} sx={{ bgcolor: 'background.paper' }}>
            <Stack spacing={2}>
              <Typography variant="h5" fontWeight={700}>
                Notification Breakdown
              </Typography>
              <Stack spacing={1.5}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', p: 1.5, borderRadius: 1, bgcolor: (theme) => alpha(theme.palette.primary.main, 0.08) }}>
                  <Typography variant="body2">Placement</Typography>
                  <Chip label={feed.stats.placement ?? 0} color="primary" variant="outlined" size="small" />
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', p: 1.5, borderRadius: 1, bgcolor: (theme) => alpha(theme.palette.secondary.main, 0.08) }}>
                  <Typography variant="body2">Result</Typography>
                  <Chip label={feed.stats.result ?? 0} color="secondary" variant="outlined" size="small" />
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', p: 1.5, borderRadius: 1, bgcolor: (theme) => alpha(theme.palette.warning.main, 0.08) }}>
                  <Typography variant="body2">Events</Typography>
                  <Chip label={feed.stats.event ?? 0} color="warning" variant="outlined" size="small" />
                </Box>
              </Stack>
            </Stack>
          </Paper>
        </Grid>
      </Grid>
    </Stack>
  );
}

function ListPage({ feed, title }) {
  return (
    <Paper className="section-paper" elevation={0} sx={{ bgcolor: 'background.paper' }}>
      <Stack spacing={3}>
        {/* Header */}
        <Box sx={{ pb: 2, borderBottom: '1px solid', borderBottomColor: 'divider' }}>
          <Typography variant="h5" fontWeight={700} gutterBottom>
            {title}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {feed.notificationType !== 'All' && `Showing ${feed.notificationType} notifications • `}
            {feed.query && `Search: "${feed.query}" • `}
            Page {feed.pagination.currentPage} of {feed.pagination.totalPages}
          </Typography>
        </Box>

        {/* Content */}
        {feed.loading && <LoadingList />}
        {!feed.loading && feed.error && <Typography color="error">{feed.error}</Typography>}
        {!feed.loading && !feed.error && feed.sorted.length === 0 && (
          <Typography color="text.secondary" sx={{ textAlign: 'center', py: 6 }}>
            No notifications found
          </Typography>
        )}
        {!feed.loading && !feed.error && feed.sorted.length > 0 && (
          <Stack spacing={2}>
            {feed.sorted.map((item) => (
              <NotificationCard key={item.id} notification={item} />
            ))}
          </Stack>
        )}

        {/* Pagination */}
        {!feed.loading && !feed.error && feed.sorted.length > 0 && (
          <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'stretch', sm: 'center' }} gap={2} sx={{ pt: 2, borderTop: '1px solid', borderTopColor: 'divider' }}>
            <Typography variant="body2" color="text.secondary">
              {feed.pagination.totalNotifications} total • Page {feed.pagination.currentPage} of {feed.pagination.totalPages}
            </Typography>
            <Pagination
              count={feed.pagination.totalPages}
              page={feed.pagination.currentPage}
              color="primary"
              onChange={(_, value) => feed.updateParams({ page: value })}
              size="small"
            />
          </Stack>
        )}
      </Stack>
    </Paper>
  );
}

function NavBar({ location, currentSearch, unreadCount, onRefresh }) {
  const isActive = (path) => location.pathname === path;

  return (
    <AppBar position="sticky" elevation={0} color="transparent" sx={{ backdropFilter: 'blur(12px)', borderBottom: '1px solid', borderBottomColor: 'divider' }}>
      <Toolbar sx={{ minHeight: 64, gap: 3, justifyContent: 'space-between' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexShrink: 0 }}>
          <Badge badgeContent={unreadCount} color="secondary" overlap="circular">
            <NotificationsOutlinedIcon sx={{ fontSize: 28 }} />
          </Badge>
          <Typography variant="h6" fontWeight={700} sx={{ lineHeight: 1 }}>
            Notifications
          </Typography>
        </Box>

        <Box sx={{ display: 'flex', gap: 1, flex: 1, justifyContent: 'center' }}>
          <Button component={NavLink} to={`/${currentSearch}`} variant={isActive('/') ? 'contained' : 'text'} size="small" sx={{ textTransform: 'none', fontWeight: 600, px: 2.5, fontSize: '0.9rem', borderRadius: 2 }}>
            Dashboard
          </Button>
          <Button component={NavLink} to={`/all${currentSearch}`} variant={isActive('/all') ? 'contained' : 'text'} size="small" sx={{ textTransform: 'none', fontWeight: 600, px: 2.5, fontSize: '0.9rem', borderRadius: 2 }}>
            All
          </Button>
          <Button component={NavLink} to={`/priority${currentSearch}`} variant={isActive('/priority') ? 'contained' : 'text'} size="small" sx={{ textTransform: 'none', fontWeight: 600, px: 2.5, fontSize: '0.9rem', borderRadius: 2 }}>
            Priority
          </Button>
        </Box>

        <Box sx={{ display: 'flex', gap: 0.5, flexShrink: 0 }}>
          <IconButton onClick={onRefresh} size="small" title="Refresh" sx={{ color: 'text.secondary', '&:hover': { backgroundColor: 'action.hover' } }}>
            <RefreshOutlinedIcon fontSize="small" />
          </IconButton>
        </Box>
      </Toolbar>
    </AppBar>
  );
}

function Shell() {
  const theme = STATIC_THEME;
  const feed = useNotificationFeed();
  const unreadCount = feed.stats.unread ?? 0;
  const location = useLocation();
  const currentSearch = location.search || '';

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Box className="app-shell">
        <NavBar location={location} currentSearch={currentSearch} unreadCount={unreadCount} onRefresh={() => feed.updateParams({ page: 1 })} />

        <Container maxWidth="xl" sx={{ py: 3 }}>
          {/* Configuration Section */}
          <ControlBar feed={feed} />

          {/* Routes */}
          <Routes>
            <Route path="/" element={<DashboardPage feed={feed} />} />
            <Route path="/all" element={<ListPage feed={feed} title="All Notifications" />} />
            <Route path="/priority" element={<ListPage feed={feed} title="Priority Inbox" />} />
          </Routes>
        </Container>
      </Box>
    </ThemeProvider>
  );
}

export default function App() {
  return <Shell />;
}