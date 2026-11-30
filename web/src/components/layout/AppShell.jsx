import React, { useState, createContext, useContext } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bed,
  UsersThree,
  ClockCountdown,
  Broom,
  GlobeHemisphereEast,
  SlidersHorizontal,
  SignOut,
  List,
  X,
  Hospital,
  ArrowsClockwise,
} from '@phosphor-icons/react';
import { useAuth } from '../../context/AuthContext';
import { ROUTE_CONFIG } from '../../lib/routes';

const SyncContext = createContext({
  isStale: false,
  lastUpdated: null,
  onRefresh: null,
  setSyncMeta: () => {},
});

export function useSyncReporter() {
  return useContext(SyncContext);
}

const ROUTE_ICONS = {
  '/beds': Bed,
  '/waitlist': ClockCountdown,
  '/patients': UsersThree,
  '/housekeeping': Broom,
  '/city': GlobeHemisphereEast,
  '/admin': SlidersHorizontal,
};

const NAV_GROUPS = ['Clinical Operations', 'Network & Admin'];

export function AppShell() {
  const { user, roles, hasRole, logout } = useAuth();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [syncMeta, setSyncMeta] = useState({
    isStale: false,
    lastUpdated: null,
    onRefresh: null,
  });
  const location = useLocation();
  const navigate = useNavigate();
  const activeRoute = ROUTE_CONFIG.find((r) => r.path === location.pathname);
  const pageTitle = activeRoute?.title || 'Operations';
  const shortTitle = activeRoute?.navLabel || pageTitle;

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const renderSidebarContent = (showCloseButton = false) => (
    <div className="flex flex-col h-full">
      {/* Brand Header */}
      <div className="px-5 py-4 border-b border-[var(--hairline)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[var(--ink)] flex items-center justify-center shrink-0 relative">
            <Hospital size={18} weight="bold" className="text-[#FFFEFB]" />
            <span
              className="w-2 h-2 rounded-full bg-[var(--accent-orange)] absolute -top-0.5 -right-0.5 ring-2 ring-[var(--bg-canvas-soft)]"
              aria-hidden="true"
            />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[var(--ink)] tracking-tight leading-tight">
              MetroCare
            </div>
            <div className="text-[11px] font-mono-data text-[var(--ink-muted)] truncate">
              {user?.hospitalName || 'Hospital Network'}
            </div>
          </div>
        </div>
        {showCloseButton && (
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink)] bg-transparent border-none cursor-pointer"
          >
            <X size={18} />
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Primary navigation">
        {NAV_GROUPS.map((groupName) => {
          const visibleItems = ROUTE_CONFIG.filter(
            (item) => item.group === groupName && hasRole(...item.roles)
          );
          if (visibleItems.length === 0) return null;
          return (
            <div key={groupName}>
              <div className="px-3 mb-1.5 text-[11px] font-medium text-[var(--ink-muted)] tracking-wide">
                {groupName}
              </div>
              <ul className="list-none m-0 p-0 space-y-1">
                {visibleItems.map((item) => {
                  const Icon = ROUTE_ICONS[item.path] || Bed;
                  return (
                    <li key={item.path}>
                      <NavLink
                        to={item.path}
                        onClick={() => setMobileNavOpen(false)}
                        className={({ isActive }) =>
                          `flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-[13.5px] no-underline ${
                            isActive
                              ? 'bg-[var(--bg-surface)] text-[var(--ink)] font-semibold border border-[var(--hairline)] shadow-[0_1px_2px_rgba(32,21,21,0.04)]'
                              : 'text-[var(--ink-body-warm)] font-medium hover:text-[var(--ink)] hover:bg-[var(--bg-surface-strong)]/70 border border-transparent'
                          }`
                        }
                      >
                        {({ isActive }) => (
                          <>
                            <span className="flex items-center gap-2.5 min-w-0">
                              <Icon
                                size={17}
                                weight={isActive ? 'fill' : 'regular'}
                                className={isActive ? 'text-[var(--accent-orange)]' : 'text-[var(--ink-muted)]'}
                              />
                              <span className="truncate">{item.navLabel}</span>
                            </span>
                            {isActive && (
                              <span
                                className="w-1.5 h-1.5 rounded-full bg-[var(--accent-orange)] shrink-0"
                                aria-hidden="true"
                              />
                            )}
                          </>
                        )}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      {/* Account Footer Card */}
      <div className="p-3 border-t border-[var(--hairline)]">
        <div className="bg-[var(--bg-surface)] border border-[var(--hairline)] rounded-xl p-3 space-y-2.5">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[var(--ink)] truncate">
              {user?.fullName || 'Authenticated Staff'}
            </div>
            <div className="text-[11px] font-mono-data text-[var(--ink-muted)] truncate">
              {user?.email}
            </div>
          </div>

          <div className="flex flex-wrap gap-1">
            {roles.map((r) => (
              <span
                key={r}
                className="font-mono-data text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--bg-canvas-soft)] text-[var(--ink-soft)] border border-[var(--hairline)]"
              >
                {r}
              </span>
            ))}
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="btn-outline-hairline w-full flex items-center justify-center gap-2 px-3 py-1.5 text-xs cursor-pointer"
          >
            <SignOut size={14} />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <SyncContext.Provider value={{ ...syncMeta, setSyncMeta }}>
      <div className="min-h-[100dvh] flex bg-[var(--bg-canvas)] text-[var(--ink)]">
        {/* Desktop Navigation Rail */}
        <aside className="hidden lg:block w-[248px] shrink-0 bg-[var(--bg-canvas-soft)] border-r border-[var(--hairline)] sticky top-0 h-[100dvh]">
          {renderSidebarContent()}
        </aside>

        {/* Mobile Drawer Backdrop */}
        {mobileNavOpen && (
          <div
            className="fixed inset-0 z-40 lg:hidden bg-[#201515]/30 backdrop-blur-[2px] flex"
            onClick={() => setMobileNavOpen(false)}
          >
            <aside
              className="w-[272px] max-w-[85vw] bg-[var(--bg-canvas-soft)] h-full border-r border-[var(--hairline)] overflow-hidden pb-[env(safe-area-inset-bottom)]"
              onClick={(e) => e.stopPropagation()}
            >
              {renderSidebarContent(true)}
            </aside>
          </div>
        )}

        {/* Main Content Workspace */}
        <div className="flex-1 flex flex-col min-w-0">
          <header className="min-h-14 shrink-0 sticky top-0 z-20 bg-[var(--bg-canvas)]/95 backdrop-blur-sm border-b border-[var(--hairline)] px-3 sm:px-6 py-2 flex items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden p-2 -ml-1.5 rounded-lg text-[var(--ink)] hover:bg-[var(--bg-canvas-soft)] bg-transparent border-none cursor-pointer shrink-0"
              >
                <List size={20} />
              </button>
              <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
                <span className="hidden md:inline text-[var(--ink-muted)] truncate max-w-[180px]">
                  {user?.hospitalName || 'Metro Memorial'}
                </span>
                <span className="hidden md:inline text-[var(--border-mute)]">/</span>
                <h1 className="m-0 text-sm font-semibold text-[var(--ink)] tracking-tight truncate">
                  <span className="sm:hidden">{shortTitle}</span>
                  <span className="hidden sm:inline">{pageTitle}</span>
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              <div
                className={`inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-full text-[11px] font-mono-data border ${
                  syncMeta.isStale
                    ? 'bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)] border-[var(--status-warning-border)]'
                    : 'bg-[var(--bg-canvas-soft)] text-[var(--ink-body-warm)] border-[var(--hairline)]'
                }`}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{
                    backgroundColor: syncMeta.isStale
                      ? 'var(--status-warning-fg)'
                      : 'var(--status-available-fg)',
                  }}
                />
                <span className="sm:hidden">
                  {syncMeta.isStale
                    ? 'Stale'
                    : syncMeta.lastUpdated
                    ? syncMeta.lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                    : 'Live'}
                </span>
                <span className="hidden sm:inline">
                  {syncMeta.isStale
                    ? 'Cached (retrying)'
                    : syncMeta.lastUpdated
                    ? `Synced ${syncMeta.lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`
                    : 'Live telemetry'}
                </span>
              </div>

              {syncMeta.onRefresh && (
                <button
                  type="button"
                  onClick={syncMeta.onRefresh}
                  title="Refresh view now"
                  aria-label="Refresh telemetry data"
                  className="btn-outline-hairline min-h-[34px] min-w-[34px] p-1.5 inline-flex items-center justify-center cursor-pointer"
                >
                  <ArrowsClockwise size={15} />
                </button>
              )}
            </div>
          </header>

          <main className="flex-1 px-3 py-4 sm:p-6 max-w-[1440px] w-full mx-auto pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <Outlet />
          </main>
        </div>
      </div>
    </SyncContext.Provider>
  );
}
