import { NavLink, useNavigate } from 'react-router-dom'
import { X, LogOut } from 'lucide-react'
import type { NavItem } from '../../lib/nav'
import { primaryNav, secondaryNav } from '../../lib/nav'
import { adminNavItem, iconByPath } from './navIcons'
import { useAppStore } from '../../store/useAppStore'
import { useUnreadCount } from '../../hooks/useUnreadCount'

/**
 * The nav is grouped by what a person is doing — their own day, delivery,
 * knowledge, then insight — rather than one flat list of fourteen links. The
 * groups are labels over the same routes, so nothing moves or changes meaning.
 */
const groups: { label: string; paths: string[] }[] = [
  { label: 'Today', paths: ['/', '/my-work', '/inbox'] },
  { label: 'Delivery', paths: ['/projects', '/sprints', '/board', '/backlog', '/calendar'] },
  { label: 'Knowledge', paths: ['/wiki', '/whiteboard', '/slack'] },
  { label: 'Insight', paths: ['/analytics', '/copilot', '/ai'] },
]

const allItems: NavItem[] = [...primaryNav, ...secondaryNav]

const itemByPath = new Map(allItems.map((item) => [item.path, item]))

function UnreadBadge({ count }: { count: number }) {
  return (
    <span
      aria-label={`${count} unread messages`}
      className="ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-ink px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white"
    >
      {count > 99 ? '99+' : count}
    </span>
  )
}

function NavRow({
  item,
  onNavigate,
  unread,
}: {
  item: NavItem
  onNavigate?: () => void
  unread?: number
}) {
  const Icon = iconByPath[item.path]
  return (
    <NavLink
      to={item.path}
      end={item.path === '/'}
      onClick={onNavigate}
      className={({ isActive }) =>
        `nav-shell group relative ${
          isActive
            ? 'bg-ink text-white shadow-lift'
            : 'text-ink/65 hover:bg-white hover:text-ink'
        }`
      }
    >
      {({ isActive }) => (
        <>
          {Icon && (
            <Icon
              size={16}
              strokeWidth={1.6}
              className={`shrink-0 ${isActive ? 'text-accent' : 'text-mute group-hover:text-ink'}`}
            />
          )}
          <span className="truncate">{item.label}</span>
          {item.path === '/slack' && unread != null && unread > 0 && (
            <UnreadBadge count={unread} />
          )}
          {isActive && (
            <span
              aria-hidden="true"
              className="absolute -left-3 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-accent"
            />
          )}
        </>
      )}
    </NavLink>
  )
}

export function Sidebar({
  mobileOpen,
  onClose,
}: {
  mobileOpen: boolean
  onClose: () => void
}) {
  const navigate = useNavigate()
  const userRole = useAppStore((s) => s.userRole)
  const currentUser = useAppStore((s) => s.currentUser)
  const logout = useAppStore((s) => s.logout)
  const unreadTotal = useUnreadCount()

  function handleLogout() {
    logout()
    onClose()
    navigate('/login')
  }

  return (
    <>
      {mobileOpen && (
        <div
          onClick={onClose}
          aria-hidden="true"
        className="workspace-overlay fixed inset-0 z-40 bg-black/40 backdrop-blur-sm lg:hidden"
        />
      )}

      <aside
        className={
          `workspace-sidebar fixed inset-y-0 right-0 z-50 flex w-72 shrink-0 flex-col justify-between border-l border-line bg-white/95 backdrop-blur-xl transition-transform duration-200 ease-out lg:static lg:z-auto lg:w-[264px] lg:translate-x-0 lg:border-r lg:border-l-0 ${
            mobileOpen ? 'translate-x-0' : 'translate-x-full'
          }`
        }
      >
        <div className="workspace-sidebar__scroll flex flex-col gap-1 overflow-y-auto overscroll-contain px-4 py-5 touch-pan-y">
          <div className="workspace-sidebar__brand mb-6 flex items-center justify-between px-1.5">
            <NavLink
              to="/"
              end
              onClick={onClose}
              aria-label="Nexus home"
              className="flex items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <img src="/logo-wordmark.png" alt="Nexus" className="h-7 w-auto" />
            </NavLink>
            <button
              onClick={onClose}
              aria-label="Close menu"
              className="rounded-lg border border-line p-1.5 text-mute hover:text-ink lg:hidden"
            >
              <X size={16} strokeWidth={1.5} />
            </button>
          </div>

          {groups.map((group) => (
            <nav key={group.label} className="workspace-nav-group mb-4 flex flex-col gap-0.5" aria-label={group.label}>
              <div className="workspace-nav-group__label mb-1 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-mute/80">
                {group.label}
              </div>
              {group.paths.map((path) => {
                const item = itemByPath.get(path)
                return item ? (
                  <NavRow key={path} item={item} onNavigate={onClose} unread={unreadTotal} />
                ) : null
              })}
            </nav>
          ))}

          <nav className="workspace-nav-group mt-auto flex flex-col gap-0.5 border-t border-line pt-4" aria-label="Workspace">
            <div className="workspace-nav-group__label mb-1 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-mute/80">
              Workspace
            </div>
            {(['/team', '/settings', '/help'] as string[]).map((path) => {
              const item = itemByPath.get(path)
              return item ? <NavRow key={path} item={item} onNavigate={onClose} /> : null
            })}
            {userRole === 'ADMIN' && (
              <NavRow item={adminNavItem} onNavigate={onClose} />
            )}
          </nav>
        </div>

        <div className="workspace-sidebar__profile border-t border-line p-4">
          <div className="flex items-center gap-3 rounded-xl bg-paper px-3 py-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink text-xs font-semibold text-accent">
              {(currentUser?.name ?? 'N')
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((part) => part[0]?.toUpperCase())
                .join('')}
            </span>
            <div className="min-w-0">
              <div className="truncate text-sm font-medium text-ink">
                {currentUser?.name ?? 'Signed in'}
              </div>
              <div className="text-[11px] uppercase tracking-[0.12em] text-mute">
                {userRole ?? 'Member'}
              </div>
            </div>
            <button
              onClick={handleLogout}
              aria-label="Log out"
              title="Log out"
              className="ml-auto rounded-lg p-1.5 text-mute transition-colors hover:bg-white hover:text-danger"
            >
              <LogOut size={16} strokeWidth={1.6} />
            </button>
          </div>
        </div>
      </aside>
    </>
  )
}
