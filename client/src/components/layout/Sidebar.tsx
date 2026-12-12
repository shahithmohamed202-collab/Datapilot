import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { NAV_GROUPS, NAVIGATION_ITEMS } from '@/app/navigation';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

interface SidebarProps {
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onNavigate?: () => void;
  showCollapseToggle?: boolean;
}

export function DataPilotLogo({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-primary/40 bg-primary/15 text-primary"
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M4 7h10M4 12h16M4 17h7" strokeLinecap="round" />
          <circle cx="18" cy="7" r="2.2" className="fill-accent-cyan stroke-accent-cyan" />
          <circle cx="15" cy="17" r="2.2" className="fill-accent-violet stroke-accent-violet" />
        </svg>
      </div>
      {!collapsed && (
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold tracking-tight text-foreground">DataPilot</p>
          <p className="truncate text-[11px] text-muted-foreground">Data Quality Platform</p>
        </div>
      )}
    </div>
  );
}

export function Sidebar({
  collapsed = false,
  onToggleCollapse,
  onNavigate,
  showCollapseToggle = true,
}: SidebarProps) {
  return (
    <div className="flex h-full flex-col bg-surface">
      <div
        className={cn(
          'flex h-14 items-center border-b border-border px-3.5',
          collapsed ? 'justify-center' : 'justify-between',
        )}
      >
        <DataPilotLogo collapsed={collapsed} />
        {showCollapseToggle && onToggleCollapse && !collapsed && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={onToggleCollapse}
                aria-label="Collapse sidebar"
              >
                <PanelLeftClose className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">Collapse sidebar ([)</TooltipContent>
          </Tooltip>
        )}
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-2.5 py-4" aria-label="Primary navigation">
        {NAV_GROUPS.map((group) => {
          const items = NAVIGATION_ITEMS.filter((item) => item.group === group.id);
          return (
            <div key={group.id} className="space-y-1">
              {!collapsed && (
                <p className="px-2.5 pb-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground/80">
                  {group.label}
                </p>
              )}
              {items.map(({ id, to, label, icon: Icon }) => {
                const link = (
                  <NavLink
                    key={id}
                    to={to}
                    end={to === '/'}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      cn(
                        'group relative flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors duration-150',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        collapsed && 'justify-center px-2',
                        isActive
                          ? 'bg-surface-elevated text-foreground shadow-elevation-sm'
                          : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && (
                          <span
                            aria-hidden="true"
                            className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-primary"
                          />
                        )}
                        <Icon
                          className={cn(
                            'h-4 w-4 shrink-0 transition-colors',
                            isActive ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground',
                          )}
                          aria-hidden="true"
                        />
                        {!collapsed && <span className="truncate">{label}</span>}
                      </>
                    )}
                  </NavLink>
                );

                if (collapsed) {
                  return (
                    <Tooltip key={id}>
                      <TooltipTrigger asChild>{link}</TooltipTrigger>
                      <TooltipContent side="right">{label}</TooltipContent>
                    </Tooltip>
                  );
                }

                return link;
              })}
            </div>
          );
        })}
      </nav>

      <div className="border-t border-border p-3">
        {collapsed && showCollapseToggle && onToggleCollapse ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="w-full"
                onClick={onToggleCollapse}
                aria-label="Expand sidebar"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">Expand sidebar ([)</TooltipContent>
          </Tooltip>
        ) : (
          <div className="flex items-center justify-between rounded-md border border-border/70 bg-surface-subtle px-3 py-2">
            <div>
              <p className="text-xs font-medium text-foreground">Platform v0.1.0</p>
              <p className="text-[11px] text-muted-foreground">Foundation active</p>
            </div>
            <span className="h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
          </div>
        )}
      </div>
    </div>
  );
}
