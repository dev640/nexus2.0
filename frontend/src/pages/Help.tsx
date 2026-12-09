import { useState } from 'react'
import { Link } from 'react-router-dom'

interface FaqItem {
  question: string
  answer: string
}

const faqs: FaqItem[] = [
  {
    question: 'How do I create a new task?',
    answer:
      'Open Board or Backlog and click "+ New Task". Set the project, sprint, assignee, priority, and story points, then save.',
  },
  {
    question: 'How do sprints work?',
    answer:
      'Sprints belong to a project and move through Planned, Active, and Completed. Only one sprint per project should be Active at a time.',
  },
  {
    question: 'Can I edit or delete a Wiki page?',
    answer: 'Yes. Select a page from the Wiki sidebar, then use Edit or Delete above the content.',
  },
  {
    question: 'How is team utilization calculated?',
    answer:
      'Utilization is an estimate of how much of a member\'s capacity is committed across active sprint work. It updates as tasks are assigned.',
  },
  {
    question: 'Where do I change my display name or role?',
    answer: 'Go to Settings to update your profile, default assignee, and notification preferences.',
  },
]

const contactChannels = [
  { label: 'Support Email', value: 'support@nexus.dev', href: 'mailto:support@nexus.dev' },
  { label: 'Team Chat', value: 'Open Slack', to: '/slack' },
  { label: 'Docs', value: 'Open workspace Wiki', to: '/wiki' },
]

export function Help() {
  const [openIndex, setOpenIndex] = useState<number | null>(0)

  return (
    <div className="page">
      <div className="eyebrow">Support</div>
      <h1 className="page-title mt-2 text-[2.35rem] sm:text-5xl lg:text-[3.5rem]">Help</h1>

      <div className="mt-8 flex flex-col gap-6 lg:flex-row">
        <div className="min-w-0 flex-1 panel p-6 sm:p-8">
          <h2 className="mb-4 panel-title">
            Frequently Asked Questions
          </h2>
          <div className="flex flex-col divide-y divide-line">
            {faqs.map((faq, i) => {
              const isOpen = openIndex === i
              return (
                <div key={faq.question} className="py-3 first:pt-0 last:pb-0">
                  <button
                    onClick={() => setOpenIndex(isOpen ? null : i)}
                    className="flex w-full items-center justify-between gap-4 text-left"
                  >
                    <span className="text-sm font-medium text-ink">{faq.question}</span>
                    <span className="shrink-0 text-mute">{isOpen ? '−' : '+'}</span>
                  </button>
                  {isOpen && <p className="mt-2 text-sm leading-relaxed text-mute">{faq.answer}</p>}
                </div>
              )
            })}
          </div>
        </div>

        <div className="w-full shrink-0 panel p-6 lg:w-72">
          <h2 className="mb-4 panel-title">
            Contact
          </h2>
          <div className="flex flex-col gap-4">
            {contactChannels.map((c) => (
              <div key={c.label}>
                <div className="text-xs text-mute">{c.label}</div>
                {c.to ? (
                  <Link to={c.to} className="text-sm font-medium text-ink underline-offset-4 hover:underline">
                    {c.value}
                  </Link>
                ) : (
                  <a href={c.href} className="text-sm font-medium text-ink underline-offset-4 hover:underline">
                    {c.value}
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
