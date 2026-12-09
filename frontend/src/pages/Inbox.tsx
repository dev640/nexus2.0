import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAppStore, type NotificationCategory } from '../store/useAppStore'
import type { MailMessage } from '../store/useAppStore'
import { ComposeMessageModal } from '../components/mail/ComposeMessageModal'
import { MessageModal } from '../components/mail/MessageModal'

type Category = NotificationCategory
type View = 'NOTIFICATIONS' | 'MAIL'
type Box = 'received' | 'sent'

const tabs: { key: 'ALL' | Category; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'MENTIONS', label: 'Mentions' },
  { key: 'TASKS', label: 'Tasks' },
  { key: 'PROJECTS', label: 'Projects' },
  { key: 'AI', label: 'AI' },
  { key: 'SYSTEM', label: 'System' },
]

const categoryColor: Record<Category, string> = {
  MENTIONS: 'text-info',
  TASKS: 'text-ink',
  PROJECTS: 'text-ink',
  AI: 'text-ink',
  SYSTEM: 'text-mute',
}

const rowButton = 'rounded-md border border-line px-3 py-1.5 font-medium hover:bg-paper'

/**
 * Where a notification's "Open" goes. A notification is derived from an event
 * and carries no id of its own, so the destination is the area that event
 * belongs to — the same page someone would have been on when it happened.
 * The button used to have no handler at all, which read as the Inbox being
 * broken: clicking Open did nothing whatsoever.
 */
const notificationTarget: Record<Category, string> = {
  MENTIONS: '/slack',
  TASKS: '/my-work',
  PROJECTS: '/projects',
  AI: '/ai',
  SYSTEM: '/settings',
}

export function Inbox() {
  const navigate = useNavigate()
  const notifications = useAppStore((s) => s.notifications)
  const markRead = useAppStore((s) => s.markNotificationRead)
  const archive = useAppStore((s) => s.archiveNotification)
  const markAllRead = useAppStore((s) => s.markAllNotificationsRead)
  const mutedCategories = useAppStore((s) => s.settings.mutedCategories)
  const inboxMessages = useAppStore((s) => s.inboxMessages)
  const sentMessages = useAppStore((s) => s.sentMessages)
  const markMessageRead = useAppStore((s) => s.markMessageRead)
  const deleteMessage = useAppStore((s) => s.deleteMessage)
  const loadMessages = useAppStore((s) => s.loadMessages)

  const [view, setView] = useState<View>('NOTIFICATIONS')
  const [tab, setTab] = useState<'ALL' | Category>('ALL')
  const [box, setBox] = useState<Box>('received')
  const [openMessage, setOpenMessage] = useState<MailMessage | null>(null)
  const [compose, setCompose] = useState<{ recipientId: string; subject: string } | null>(null)

  const unmuted = notifications.filter((n) => !mutedCategories.includes(n.category))
  const visible = unmuted.filter(
    (n) => !n.archived && (tab === 'ALL' || n.category === tab),
  )
  const unreadCount = unmuted.filter((n) => !n.read && !n.archived).length

  // Received and Sent are the same rows seen from opposite ends, so the box
  // toggle only picks a list — the badge counts unread *received* mail, since
  // nothing you wrote is something you owe a reply to.
  const mail = box === 'received' ? inboxMessages : sentMessages
  const unreadMail = inboxMessages.filter((m) => !m.read).length

  function openMail(message: MailMessage) {
    setOpenMessage(message)
    if (box === 'received' && !message.read) {
      markMessageRead(message.id)
    }
  }

  return (
    <div className="page inbox-page">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="mb-1 eyebrow">
            Notifications
          </div>
          <h1 className="page-title text-[2.35rem] sm:text-5xl lg:text-[3.5rem]">Inbox</h1>
        </div>
        <button
          onClick={() => setCompose({ recipientId: '', subject: '' })}
          className="shrink-0 btn-ink"
        >
          + New message
        </button>
      </div>

      <div className="tabs mt-6">
        <button
          data-active={view === 'NOTIFICATIONS'}
          onClick={() => setView('NOTIFICATIONS')}
          className="tab"
        >
          Notifications
          {unreadCount > 0 && (
            <span className="rounded-full bg-ink/5 px-1.5 py-0.5 text-[10px] font-semibold leading-none">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>
        <button
          onClick={() => {
            setView('MAIL')
            // Landing on Mail is the moment a stale list matters most, so
            // refresh rather than relying on the load done at sign-in.
            void loadMessages()
          }}
          data-active={view === 'MAIL'}
          className="tab"
        >
          Mail
          {unreadMail > 0 && (
            <span className="rounded-full bg-ink/5 px-1.5 py-0.5 text-[10px] font-semibold leading-none">
              {unreadMail > 99 ? '99+' : unreadMail}
            </span>
          )}
        </button>
      </div>

      {view === 'NOTIFICATIONS' ? (
        <>
          <div className="mt-3 flex items-center gap-4">
            {unreadCount > 0 && <p className="text-sm text-mute">{unreadCount} unread</p>}
            {unreadCount > 0 && (
              <button
                onClick={() => void markAllRead()}
                className="text-xs font-medium text-ink underline-offset-2 hover:underline"
              >
                Mark all read
              </button>
            )}
          </div>

          <div
            className="tabs inbox-category-tabs mt-4"
            role="group"
            aria-label="Filter notifications by category"
          >
            {tabs.map((t) => (
              <button
                key={t.key}
                data-active={tab === t.key}
                aria-pressed={tab === t.key}
                onClick={() => setTab(t.key)}
                className="tab shrink-0"
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="mt-4 panel">
            {visible.length === 0 && (
              <div className="inbox-empty-state p-8 text-sm text-mute">Nothing here.</div>
            )}
            {visible.map((n) => (
              <div
                key={n.id}
                className="flex flex-col gap-3 border-b border-line px-4 py-4 last:border-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5"
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${n.read ? 'bg-transparent' : 'bg-accent'}`}
                  />
                  <div>
                    <span className={`mr-2 text-xs font-semibold uppercase tracking-wide ${categoryColor[n.category]}`}>
                      {n.category}
                    </span>
                    <span className={`text-sm ${n.read ? 'text-ink/70' : 'font-medium text-ink'}`}>
                      {n.text}
                    </span>
                    <div className="mt-0.5 text-xs text-mute">{n.time}</div>
                  </div>
                </div>
                <div className="flex flex-wrap shrink-0 gap-2 text-xs">
                  {!n.read && (
                    <button onClick={() => markRead(n.id)} className={rowButton}>
                      Mark read
                    </button>
                  )}
                  <button onClick={() => archive(n.id)} className={rowButton}>
                    Archive
                  </button>
                  <button
                    onClick={() => {
                      // Reading it is what "open" means for something with no
                      // page of its own, then go where the event happened.
                      markRead(n.id)
                      navigate(notificationTarget[n.category])
                    }}
                    className="rounded-md bg-ink px-3 py-1.5 font-medium text-white hover:bg-black"
                  >
                    Open
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="tabs mt-4">
            {(['received', 'sent'] as Box[]).map((b) => (
              <button
                key={b}
                data-active={box === b}
                onClick={() => setBox(b)}
                className="tab"
              >
                {b === 'received' ? 'Received' : 'Sent'}
                {b === 'received' && unreadMail > 0 && (
                  <span className={box === b ? 'ml-2 text-xs text-white/80' : 'ml-2 text-xs'}>
                    {unreadMail}
                  </span>
                )}
              </button>
            ))}
          </div>

          <div className="mt-4 panel">
            {mail.length === 0 && (
              <div className="p-8 text-sm text-mute">
                {box === 'received'
                  ? 'No messages yet. Write to a teammate with “+ New message”.'
                  : 'Nothing sent yet.'}
              </div>
            )}
            {mail.map((m) => (
              <div
                key={m.id}
                // A row is what a person actually clicks, so the whole row opens
                // the message. It stays a plain div rather than role="button":
                // the Open button below is already in the tab order for keyboard
                // users, and a button inside a button reads badly to a screen
                // reader.
                onClick={() => openMail(m)}
                className="flex cursor-pointer flex-col gap-3 border-b border-line px-4 py-4 last:border-0 hover:bg-paper sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      box === 'received' && !m.read ? 'bg-accent' : 'bg-transparent'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold uppercase tracking-wide text-mute">
                      {box === 'received'
                        ? `From ${m.senderName}`
                        : m.broadcast
                          ? 'To Everyone'
                          : `To ${m.recipientName}`}
                    </div>
                    <div
                      className={`truncate text-sm ${
                        box === 'received' && !m.read ? 'font-semibold text-ink' : 'text-ink/80'
                      }`}
                    >
                      {m.subject}
                    </div>
                    <div className="truncate text-xs text-mute">
                      {m.body.length > 120 ? `${m.body.slice(0, 120)}…` : m.body}
                    </div>
                    <div className="mt-0.5 text-xs text-mute">{m.time}</div>
                  </div>
                </div>
                <div className="flex flex-wrap shrink-0 gap-2 text-xs">
                  {/* Each button stops the click so acting on a row never also
                      opens it — deleting used to leave the message it deleted
                      on screen. */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      openMail(m)
                    }}
                    className="rounded-md bg-ink px-3 py-1.5 font-medium text-white hover:bg-black"
                  >
                    Open
                  </button>
                  {box === 'received' && !m.read && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        markMessageRead(m.id)
                      }}
                      className={rowButton}
                    >
                      Mark read
                    </button>
                  )}
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      if (openMessage?.id === m.id) setOpenMessage(null)
                      void deleteMessage(m.id)
                    }}
                    className={rowButton}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Mounted only while open, so each compose (new mail or a reply) starts
          with its own pre-filled fields instead of the previous draft's. */}
      {compose && (
        <ComposeMessageModal
          open
          initialRecipientId={compose.recipientId}
          initialSubject={compose.subject}
          onClose={() => setCompose(null)}
          onSent={() => {
            setBox('sent')
            void loadMessages()
          }}
        />
      )}

      <MessageModal
        message={openMessage}
        box={box}
        onClose={() => setOpenMessage(null)}
        onReply={(m) => {
          setOpenMessage(null)
          // Replying from Received writes back to the sender; replying from Sent
          // follows up to the person you wrote to. The prefix is only added once,
          // so a back-and-forth does not grow a chain of "Re: Re: Re:".
          setCompose({
            recipientId: box === 'received' ? m.senderId : m.recipientId,
            subject: m.subject.startsWith('Re: ') ? m.subject : `Re: ${m.subject}`,
          })
        }}
      />
    </div>
  )
}
