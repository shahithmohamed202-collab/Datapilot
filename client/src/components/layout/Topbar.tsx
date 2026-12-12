import { useState } from 'react';
import {
  Bell,
  ChevronRight,
  HelpCircle,
  LogOut,
  Menu,
  Monitor,
  Moon,
  RefreshCw,
  Search,
  Settings,
  Sun,
  User,
} from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { NAVIGATION_ITEMS } from '@/app/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useToast } from '@/design-system/toast';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useTheme } from '@/design-system/theme';
import { useCurrentUser, useLogout } from '@/features/auth/api/useAuth';
import { useHealthCheck } from '@/features/health/api/useHealthCheck';

interface TopbarProps {
  onOpenMobileMenu: () => void;
  onOpenSearch: () => void;
}

export function Topbar({ onOpenMobileMenu, onOpenSearch }: TopbarProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { notify } = useToast();
  const { theme, setTheme } = useTheme();
  const { data: user } = useCurrentUser();
  const logoutMutation = useLogout();
  const { data, isLoading, isError, refetch, isFetching } = useHealthCheck();
  const [helpOpen, setHelpOpen] = useState(false);

  const activeNav = NAVIGATION_ITEMS.find((item) => item.to === location.pathname);
  const currentLabel =
    activeNav?.label ??
    (location.pathname.startsWith('/datasets/') ? 'Dataset Details' : 'Not Found');

  const health = data?.data;
  const dbConnected = health?.database.connected ?? false;
  const ThemeIcon = theme === 'light' ? Sun : theme === 'system' ? Monitor : Moon;

  const handleLogout = async () => {
    await logoutMutation.mutateAsync();
    notify({ title: 'Signed out', variant: 'info' });
    navigate('/login', { replace: true });
  };

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border bg-surface/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-surface/85 lg:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="lg:hidden"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
        >
          <Menu className="h-4 w-4" />
        </Button>

        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-xs">
          <Link
            to="/"
            className="font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            DataPilot
          </Link>
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60" aria-hidden="true" />
          <span className="truncate font-medium text-foreground">{currentLabel}</span>
        </nav>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onOpenSearch}
          className="h-8 gap-2 px-2.5 text-xs text-muted-foreground hover:text-foreground sm:w-52 sm:justify-between"
          aria-label="Open global search"
        >
          <span className="flex items-center gap-2">
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Search workspace...</span>
          </span>
          <kbd className="hidden rounded border border-border bg-surface-elevated px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline">
            Ctrl K
          </kbd>
        </Button>

        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="relative"
                  aria-label="System notifications"
                >
                  <Bell className="h-4 w-4" />
                  <span
                    aria-hidden="true"
                    className={`absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full ${
                      isError ? 'bg-rose-500' : dbConnected ? 'bg-emerald-500' : 'bg-amber-400'
                    }`}
                  />
                </Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent>System notifications</TooltipContent>
          </Tooltip>
          <DropdownMenuContent className="w-72">
            <DropdownMenuLabel className="flex items-center justify-between">
              <span>System Status</span>
              <Badge variant={isError ? 'destructive' : dbConnected ? 'success' : 'warning'}>
                {isLoading ? 'Checking' : isError ? 'Offline' : dbConnected ? 'Healthy' : 'Degraded'}
              </Badge>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <div className="space-y-2 px-2.5 py-2 text-xs">
              <p className="font-medium text-foreground">
                {isError
                  ? 'API server unreachable'
                  : dbConnected
                    ? 'Express API and MongoDB connected'
                    : 'API running; MongoDB disconnected'}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {health
                  ? `Environment: ${health.environment} · Uptime: ${health.uptimeSeconds}s`
                  : 'Start the Express server on port 5000 to stream health updates.'}
              </p>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => void refetch()} disabled={isFetching}>
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
              <span>Refresh health check</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setHelpOpen(true)}
              aria-label="Help and keyboard shortcuts"
            >
              <HelpCircle className="h-4 w-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Help &amp; shortcuts</TooltipContent>
        </Tooltip>

        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Select theme">
                  <ThemeIcon className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent>Theme ({theme})</TooltipContent>
          </Tooltip>
          <DropdownMenuContent>
            <DropdownMenuLabel>Appearance</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => setTheme('dark')}>
              <Moon className="h-3.5 w-3.5" />
              <span>Dark (Default)</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setTheme('light')}>
              <Sun className="h-3.5 w-3.5" />
              <span>Light</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setTheme('system')}>
              <Monitor className="h-3.5 w-3.5" />
              <span>System</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-2 px-2.5 text-xs"
              aria-label="User profile menu"
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/15 text-primary">
                <User className="h-3 w-3" aria-hidden="true" />
              </span>
              <span className="hidden max-w-[120px] truncate md:inline">
                {user?.name ?? 'Account'}
              </span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-60">
            <DropdownMenuLabel>
              <p className="truncate text-xs font-medium text-foreground">
                {user?.name ?? 'Unauthenticated'}
              </p>
              <p className="truncate text-[11px] font-normal text-muted-foreground">
                {user?.email ?? 'Sign in required'}
              </p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => navigate('/settings')}>
              <Settings className="h-3.5 w-3.5" />
              <span>Profile &amp; Settings</span>
            </DropdownMenuItem>
            {user && (
              <DropdownMenuItem onClick={() => void handleLogout()}>
                <LogOut className="h-3.5 w-3.5 text-rose-400" />
                <span>Sign Out</span>
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Dialog open={helpOpen} onOpenChange={setHelpOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>DataPilot Keyboard Shortcuts &amp; Help</DialogTitle>
            <DialogDescription>
              Navigate faster across the DataPilot workspace using keyboard shortcuts.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between rounded-md border border-border bg-surface-subtle px-3 py-2">
              <span className="text-foreground">Open global search</span>
              <kbd className="rounded border border-border bg-background px-2 py-0.5 font-mono text-[11px]">
                Ctrl / Cmd + K
              </kbd>
            </div>
            <div className="flex items-center justify-between rounded-md border border-border bg-surface-subtle px-3 py-2">
              <span className="text-foreground">Toggle desktop sidebar</span>
              <kbd className="rounded border border-border bg-background px-2 py-0.5 font-mono text-[11px]">
                [
              </kbd>
            </div>
            <div className="flex items-center justify-between rounded-md border border-border bg-surface-subtle px-3 py-2">
              <span className="text-foreground">Close modal or drawer</span>
              <kbd className="rounded border border-border bg-background px-2 py-0.5 font-mono text-[11px]">
                Esc
              </kbd>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </header>
  );
}
