import { CursorField } from '@/components/site/CursorField'
import { useEffect, useState, type ReactNode } from 'react'
import { GitBranch, Shapes, Wand2 } from 'lucide-react'
import { LiveModes } from '@/components/site/LiveModes'
import { LiveThread } from '@/components/site/LiveThread'
import { Link, useLocation } from 'react-router-dom'
import { SiteFooter, SiteHeader, WRAP } from '@/components/site/SiteChrome'
import { StillFan, ThreadFan } from '@/components/site/ThreadFan'
import { buttonClass } from '@/components/ui/primitives'
import { CUSTOM_SAMPLE, DEMO, HERO_LABELS, MEMORY_SAMPLE, MODES, MORE_FEATURES } from '@/content/home'
import { GROUP_DESCRIPTIONS, GROUP_ORDER, groupLabel, planCopy } from '@/content/plans'
import { useModelCatalog, usePlans } from '@/features/billing/hooks'
import { joinNames, planIncludes, subscribablePlans } from '@/features/billing/includedModels'
import { formatLimit } from '@/lib/format'
import { usePageMeta } from '@/lib/page-meta'
import { cn } from '@/lib/utils'

const TITLE = 'GranthanAI: AI chat that branches'
const DESCRIPTION = 'An AI chat that grows like a tree. Follow a side question, compare two ideas, and come back to exactly where you were.'

const h2 = 'text-[clamp(2rem,4.2vw,3.5rem)] font-medium leading-[1.05] tracking-[-0.032em] text-balance'
const lead = 'text-[clamp(1.0625rem,1.5vw,1.3125rem)] leading-normal text-ink-2 text-pretty'
const section = 'py-[clamp(72px,9vw,136px)]'
const split = 'mb-[clamp(32px,4vw,56px)] grid items-end gap-x-[clamp(24px,5vw,80px)] gap-y-6 md:grid-cols-[7fr_5fr]'
const sample = 'mt-3.5 text-[0.8125rem] text-ink-3'

const HERO_POINTS = [
  { icon: GitBranch, text: 'Branch from any answer' },
  { icon: Wand2, text: 'Create your own answering modes' },
  { icon: Shapes, text: 'Diagrams and animations' },
]

/** "/" for signed-out visitors. Loaded on its own; the only API calls are the public plan and model lists. */
export function HomePage() {
  usePageMeta(TITLE, DESCRIPTION)
  const { hash } = useLocation()
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView?.()
  }, [hash])

  return (
    <div className="relative isolate min-h-dvh overflow-x-clip bg-canvas text-[1.0625rem] text-ink">
      <CursorField />
      <SiteHeader />
      <main>
        <section className="relative pt-[clamp(48px,8vw,104px)]">
          <div className={cn(WRAP, 'relative z-10 grid items-center gap-x-[clamp(32px,5vw,80px)] gap-y-14 lg:grid-cols-[11fr_9fr]')}>
            <div className="grid justify-items-center gap-6 text-center lg:justify-items-start lg:text-left">
              <h1 className="max-w-[12ch] text-[clamp(2.75rem,6.6vw,5.5rem)] font-medium leading-none tracking-[-0.04em] text-balance">Every question can branch</h1>
              <p className={cn(lead, 'max-w-[35em]')}>GranthanAI is an AI chat that grows like a tree. Follow a side question, compare two ideas, and come back to exactly where you were.</p>
              <div className="flex flex-wrap justify-center gap-3">
                <Link to="/signup" className={buttonClass('primary', 'lg')}>Start free</Link>
                <a href="#how" className={buttonClass('secondary', 'lg')}>See how it works</a>
              </div>
              <ul className="mt-4 grid w-full gap-3 border-t border-line pt-6 text-left text-[0.9375rem] text-ink-2 sm:grid-cols-3">
                {HERO_POINTS.map(({ icon: Icon, text }) => (
                  <li key={text} className="flex items-start gap-2.5">
                    <Icon className="mt-0.5 size-[18px] shrink-0 text-accent" aria-hidden /> {text}
                  </li>
                ))}
              </ul>
            </div>
            <LiveThread className="mx-auto w-full max-w-[520px]" />
          </div>
          <ThreadFan labels={HERO_LABELS} initial="00" label="A conversation splitting into branches" />
        </section>
        <BranchDemo />
        <SentenceBranch />
        <Modes />
        <Sources />
        <Models />
        <Memory />
        <More />
        <Teams />
        <section className="relative overflow-hidden bg-[#4f46e5] text-white">
          {/* fixed colours: this band is indigo in both themes */}
          <StillFan className="[--thread:rgb(255_255_255/0.22)]" />
          <div className={cn(WRAP, 'relative grid justify-items-start gap-8 py-[clamp(80px,11vw,168px)]')}>
            <h2 className="max-w-[12ch] text-[clamp(2.5rem,6vw,5rem)] font-medium leading-[1.05] tracking-[-0.032em]">Ask your first question</h2>
            <Link to="/signup" className="inline-flex h-12 items-center rounded-full bg-white px-6 font-semibold text-[#15151a]">Start free</Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}

/** A sample conversation tree: pick a branch to read it. Local data only. */
function BranchDemo() {
  const [on, setOn] = useState('soil')
  const turn = DEMO[on]!
  const path: string[] = []
  for (let k: string | null = on; k; k = DEMO[k]!.parent) path.push(k)
  const node = (id: string): ReactNode => {
    const kids = Object.keys(DEMO).filter((k) => DEMO[k]!.parent === id)
    return (
      <li key={id}>
        <button
          type="button"
          onClick={() => setOn(id)}
          aria-current={id === on ? 'true' : undefined}
          className={cn(
            'block min-h-11 w-full rounded-xl px-3.5 py-2 text-left text-[0.9375rem] leading-snug',
            id === on ? 'bg-accent font-semibold text-accent-ink' : cn('hover:bg-surface-2', path.includes(id) && 'font-semibold'),
          )}
        >
          {DEMO[id]!.title}
        </button>
        {kids.length > 0 && <ul>{kids.map(node)}</ul>}
      </li>
    )
  }
  return (
    <section id="how" className={cn(section, 'scroll-mt-16')}>
      <div className={WRAP}>
        <div className={split}>
          <h2 className={h2}>Go deeper without losing the thread</h2>
          <p className={lead}>In an ordinary chat, one side question pushes everything else up the page. Here it gets its own branch, linked to where it came from.</p>
        </div>
        <div className="grid overflow-hidden rounded-[28px] bg-surface md:grid-cols-[5fr_7fr]">
          <div className="thread-tree p-5 md:p-7"><ul aria-label="Sample conversation tree">{node('root')}</ul></div>
          <div className="m-2 flex flex-col rounded-[20px] bg-raised p-[clamp(20px,3vw,36px)] md:m-3 md:ml-0 md:min-h-[400px]" aria-live="polite">
            <p className="mb-5 border-b border-line pb-3.5 text-[0.8125rem] text-ink-3">{turn.parent ? `Branched from: ${DEMO[turn.parent]!.title}` : 'Main conversation'}</p>
            <p className="mb-5 max-w-[85%] self-end rounded-[20px] rounded-br-[4px] bg-surface px-4 py-3">{turn.question}</p>
            <div className="max-w-[62ch] space-y-3">{turn.answer.map((p) => <p key={p}>{p}</p>)}</div>
          </div>
        </div>
        <p className={sample}>Sample conversation. Select a branch to open it.</p>
      </div>
    </section>
  )
}

function SentenceBranch() {
  return (
    // always dark, in both themes
    <section className={cn('dark bg-[#15151a] text-ink', section)}>
      <div className={cn(WRAP, 'grid items-center gap-[clamp(32px,6vw,96px)] md:grid-cols-2')}>
        <div>
          <h2 className={h2}>Start a branch from a single sentence</h2>
          <p className={cn(lead, 'mt-5')}>Select any line in an answer and ask about just that. The branch stays tied to the words it came from, so you can always see why you asked.</p>
        </div>
        <figure className="text-[clamp(1.125rem,1.9vw,1.5rem)] leading-[1.55] tracking-[-0.01em]">
          Check the soil with a finger, and <mark className="box-decoration-clone bg-[#4f46e5] py-0.5 text-white">water only when the top layer is dry.</mark>
          <br />
          <span className="my-3.5 inline-flex rounded-[14px] bg-[#f0f0f4] text-[0.9375rem] font-semibold text-[#15151a]">
            <span className="px-4 py-2.5">Create new branch</span>
            <span className="border-l border-[#d4d4dc] px-4 py-2.5 font-medium">In this branch</span>
          </span>
          <div className="mt-1.5 flex">
            <svg viewBox="0 0 64 76" className="h-[76px] w-16 shrink-0" aria-hidden><path d="M14 0v24c0 24 14 30 46 30" fill="none" stroke="var(--accent)" strokeWidth="2.5" /></svg>
            <p className="self-end rounded-2xl bg-[#26262f] px-4 py-3 text-[1.0625rem]">How dry is dry enough?</p>
          </div>
        </figure>
      </div>
    </section>
  )
}

function Sources() {
  return (
    <section className={section}>
      <div className={cn(WRAP, 'grid items-center gap-[clamp(32px,6vw,96px)] md:grid-cols-[7fr_5fr]')}>
        <div className="relative overflow-hidden rounded-[28px] bg-surface px-[clamp(20px,4vw,48px)] pt-[clamp(20px,4vw,48px)] max-md:order-last" role="group" aria-label="A document with the cited passage highlighted">
          {/* a sheet of paper: white in both themes */}
          <div className="rounded-t-md bg-white p-[clamp(22px,3.6vw,44px)] text-sm leading-[1.7] text-[#2b2b33] shadow-[0_18px_40px_-18px_rgb(20_20_40/0.25)] md:mr-[12%]">
            <p className="mb-2.5 text-lg font-bold text-[#15151a]">Growing basil</p>
            Basil likes warmth and several hours of light. <mark className="bg-[#dcd9fd] text-[#15151a]">Pinch off the flower buds as soon as they appear, so the plant keeps putting its energy into leaves.</mark> Pick from the top, just above a pair of leaves, and it grows back bushier. Water in the morning and let the surface dry between waterings.
            <br /><br />&nbsp;
          </div>
          <div className="relative -mt-16 mb-7 ml-auto w-full max-w-[400px] rounded-[20px] bg-raised px-5 py-5 text-[0.9375rem] shadow-[0_20px_50px_-20px_rgb(20_20_40/0.35),0_0_0_1px_var(--line)]">
            <p>Remove the flower buds early and harvest from the top.</p>
            <p className="mt-3"><span className="inline-flex rounded-lg bg-accent-soft px-2.5 py-0.5 text-[0.8125rem] font-semibold text-accent">garden-notes.pdf, page 4</span></p>
          </div>
        </div>
        <div>
          <h2 className={h2}>Answers that show their source</h2>
          <p className={cn(lead, 'mt-5')}>Add your notes, papers or slides and ask about them. Answers from a document point to the part they used, such as the page.</p>
          <ul className="mt-7 grid gap-3.5 text-[0.9375rem]">
            {['PDF, Word, PowerPoint, Excel, Markdown, CSV and code', 'Documents carry into the branches below them', "Long pasted text becomes a file, so it doesn't crowd the chat"].map((t) => <li key={t} className="border-t border-line pt-3.5">{t}</li>)}
          </ul>
        </div>
      </div>
    </section>
  )
}

/** Built-in modes and custom modes. The limits are billing's (public); without them the words carry no numbers. */
function Modes() {
  const [on, setOn] = useState('custom')
  const raw = usePlans().data?.plans
  const plans = Array.isArray(raw) ? subscribablePlans(raw) : []
  const mode = MODES.find((m) => m.id === on)
  const item = (id: string, name: string) => (
    <li key={id}>
      <button
        type="button"
        aria-pressed={on === id}
        onClick={() => setOn(id)}
        className={cn('flex min-h-11 w-full items-center rounded-xl px-3.5 text-left text-[0.9375rem]', on === id ? 'bg-ink font-semibold text-canvas' : 'hover:bg-surface-2')}
      >
        {name}
      </button>
    </li>
  )
  return (
    <section id="modes" className={cn(section, 'scroll-mt-16')}>
      <div className={WRAP}>
        <div className="mb-[clamp(40px,5vw,64px)] grid items-center gap-x-[clamp(24px,5vw,80px)] gap-y-12 lg:grid-cols-2">
          <div className="grid gap-6">
            <h2 className={h2}>Your own mode. Answers the way you like.</h2>
            <p className={lead}>Write once how you want to be answered: the tone, the depth, the format. Save it as a custom mode and use it in any chat, or make it your default. Built-in modes are there too.</p>
          </div>
          <LiveModes className="mx-auto w-full max-w-[520px]" />
        </div>
        <div className="grid overflow-hidden rounded-[28px] bg-surface md:grid-cols-[4fr_8fr]">
          <ul className="space-y-1 p-4 md:p-6" aria-label="Sample mode menu">
            {item('custom', CUSTOM_SAMPLE.name)}
            {MODES.map((m) => item(m.id, m.name))}
          </ul>
          <div className="m-2 rounded-[20px] bg-raised p-[clamp(20px,3vw,36px)] md:m-3 md:ml-0" aria-live="polite">
            {mode ? (
              <>
                <h3 className="text-2xl font-medium tracking-tight">{mode.name}</h3>
                <p className="mt-2 text-ink-2">{mode.description}</p>
                <p className="mt-6 text-[0.9375rem] text-ink-3">The mode stays with the chat until you change it.</p>
              </>
            ) : (
              <>
                <h3 className="text-2xl font-medium tracking-tight">{CUSTOM_SAMPLE.name}</h3>
                <p className="mt-1 text-[0.8125rem] text-ink-3">A custom mode you might write</p>
                <dl className="mt-5 space-y-4 text-[0.9375rem]">
                  <div><dt className="font-semibold">Instructions</dt><dd className="mt-1 rounded-xl border border-line px-3.5 py-3 text-ink-2">{CUSTOM_SAMPLE.instructions}</dd></div>
                  <div><dt className="font-semibold">How it runs</dt><dd className="mt-1 text-ink-2">{CUSTOM_SAMPLE.style}, or Smart to reason in several passes.</dd></div>
                </dl>
                <p className="mt-5 text-[0.9375rem] text-ink-3">A custom mode changes style, focus and format. It cannot change safety rules or turn tools on. You can make it your default.</p>
              </>
            )}
          </div>
        </div>
        <p className={sample}>Sample menu.</p>
        {plans.length > 0 && (
          <ul className="mt-6 grid gap-x-8 sm:grid-cols-3" aria-label="Custom modes on each plan">
            {plans.map((p) => (
              <li key={p.code} className="border-t border-line py-4 text-[0.9375rem]">
                <span className="font-semibold">{planCopy(p.code).name}</span>
                <span className="mt-1 block text-ink-2">Custom modes: {formatLimit(p.limits.custom_modes)}. Characters of instructions in each: {formatLimit(p.limits.mode_instruction_chars)}.</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

/** Model names and which plan has them, from billing's public lists. Left out when they cannot be read. */
function Models() {
  const rawPlans = usePlans().data?.plans
  const catalog = useModelCatalog().data?.models
  if (!Array.isArray(rawPlans) || !Array.isArray(catalog)) return null
  const plans = subscribablePlans(rawPlans)
  const rows = GROUP_ORDER.flatMap((group) => {
    const models = catalog.filter((m) => m.group === group)
    if (!models.length) return []
    const full = plans.filter((p) => models.every((m) => planIncludes(p, m)))
    const some = plans.filter((p) => !full.includes(p) && models.some((m) => planIncludes(p, m)))
    let where = full.length === plans.length ? 'Every plan' : joinNames(full.map((p) => planCopy(p.code).name))
    if (some.length) where += `${where ? ', some on ' : 'Some on '}${joinNames(some.map((p) => planCopy(p.code).name))}`
    // Ultra is paid with credits: named only when Pay as you Go is listed
    if (group === 'ultra') {
      if (!rawPlans.some((p) => p.code === 'payg')) return []
      where = 'With credits'
    }
    return [{ group, models, where }]
  })
  if (!rows.length) return null
  return (
    <section className={cn(section, 'bg-surface')}>
      <div className={WRAP}>
        <div className={split}>
          <h2 className={h2}>The right model for each question</h2>
          <p className={lead}>Leading models in one place, on one plan. Pick one yourself, or stay on Auto.</p>
        </div>
        <dl>
          {rows.map((r) => (
            <div key={r.group} className="grid items-baseline gap-x-8 gap-y-2 border-t border-line py-7 md:grid-cols-[3fr_6fr_3fr]">
              <dt className="text-[clamp(1.5rem,2.6vw,2.125rem)] font-medium tracking-[-0.025em]">{groupLabel(r.group)}</dt>
              <dd>{r.models.map((m) => m.label).join(', ')}<p className="mt-1 text-[0.9375rem] text-ink-2">{GROUP_DESCRIPTIONS[r.group]}</p></dd>
              <dd className="text-[0.9375rem] text-ink-2">{r.where}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}

function Memory() {
  const [gone, setGone] = useState<string[]>([])
  return (
    <section className={section}>
      <div className={cn(WRAP, 'grid items-start gap-[clamp(32px,6vw,96px)] md:grid-cols-[5fr_7fr]')}>
        <div>
          <h2 className={h2}>Memory you can read and erase</h2>
          <p className={cn(lead, 'mt-5')}>GranthanAI can remember what helps it help you. See every fact it has saved, remove any of them, or switch memory off. Temporary chats are never remembered.</p>
        </div>
        <div>
          <ul>
            {MEMORY_SAMPLE.map((f) => {
              const removed = gone.includes(f)
              return (
                <li key={f} className="flex items-center gap-4 border-b border-line py-4 text-[clamp(1.0625rem,1.6vw,1.3125rem)] tracking-[-0.01em] first:border-t">
                  <span className={cn('flex-1', removed && 'text-ink-3 line-through')}>{f}</span>
                  <button type="button" onClick={() => setGone((g) => (removed ? g.filter((x) => x !== f) : [...g, f]))} aria-label={`${removed ? 'Undo' : 'Remove'}: ${f}`} className="min-h-11 rounded-lg px-1.5 text-[0.9375rem] text-ink-3 hover:text-danger">
                    {removed ? 'Undo' : 'Remove'}
                  </button>
                </li>
              )
            })}
          </ul>
          <p className={sample}>Sample memory.</p>
        </div>
      </div>
    </section>
  )
}

function More() {
  return (
    <section className={cn(section, 'pt-0')}>
      <div className={WRAP}>
        <h2 className={cn(h2, 'mb-[clamp(28px,4vw,48px)]')}>Around the chat</h2>
        <ul className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
          {MORE_FEATURES.map((f) => (
            <li key={f.title} className="border-t border-line py-6">
              <h3 className="text-[1.1875rem] font-semibold tracking-[-0.01em]">{f.title}</h3>
              <p className="mt-1.5 text-[0.9375rem] text-ink-2">{f.text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function Teams() {
  const points = [
    ['Invite people your way', 'Send a link, upload a CSV or add people by email.'],
    ['Set the rules', 'Decide what members can use, from one admin page.'],
    ['Keep chats private', "Admins never see members' conversations."],
  ]
  return (
    <section id="teams" className="scroll-mt-16 pb-[clamp(72px,9vw,136px)]">
      <div className={WRAP}>
        <div className="grid items-end gap-x-[clamp(24px,5vw,80px)] gap-y-8 border-t border-ink pt-[clamp(32px,4vw,56px)] md:grid-cols-[7fr_5fr]">
          <h2 className={h2}>For colleges and companies</h2>
          <p className={lead}>Give a class or a team its own seats, billed yearly.</p>
          <ul className="mt-4 grid gap-5 md:col-span-2 md:grid-cols-3 md:gap-8">
            {points.map(([title, text]) => (
              <li key={title}><h3 className="text-[1.1875rem] font-semibold">{title}</h3><p className="mt-1.5 text-[0.9375rem] text-ink-2">{text}</p></li>
            ))}
          </ul>
          <Link to="/contact" className={buttonClass('secondary', 'lg', 'justify-self-start')}>Contact us</Link>
        </div>
      </div>
    </section>
  )
}
