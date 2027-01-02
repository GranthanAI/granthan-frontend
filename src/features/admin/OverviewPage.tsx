import { useState } from 'react'
import { useIsFetching, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react'
import { Alert, Button, Skeleton } from '@/components/ui/primitives'
import { errorMessage } from '@/lib/errors'
import { formatIstDate, formatIstTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import {
  analyticsApi, codeText, compare, count, countryName, estimateNextMonth, fineRupees, growth, latest, leftOver, MIN_MONTHS, net, nextMonth, paiseOfMicro, percent, rupees, shortCount,
  shortDay, shortMonth, shortRupees, statusText, type AnswerFailures, type Change, type FileFailures, type MoneyAnalytics, type MoneyRow, type RequestErrors,
  type UserAnalytics,
} from './analytics'
import { BarList, Card, TimeChart } from './charts'

const PERIODS = [7, 30, 90] as const
const PURPOSES: Record<string, string> = { subscription: 'Subscriptions', upgrade: 'Upgrades', topup: 'Credit top-ups', org_invoice: 'Organisations' }
const AREAS: Record<string, string> = { answer: 'Answers', animation: 'Animations', export: 'Exports' }

function useAnalytics<T>(name: string, days: number, fn: (days: number, signal?: AbortSignal) => Promise<T>) {
  return useQuery({ queryKey: ['admin', 'analytics', name, days], queryFn: ({ signal }) => fn(days, signal), retry: false, staleTime: 60_000 })
}

/** Up or down with an arrow, a sign and a colour; `goodUp` says which way is good news (undefined: neither). */
export function Trend({ change, goodUp }: { change: Change; goodUp?: boolean }) {
  const g = growth(change)
  if (g === null) return <span className="text-ink-3">{change.current > 0 ? 'New' : 'No change'}</span>
  const Icon = g > 0 ? ArrowUpRight : g < 0 ? ArrowDownRight : ArrowRight
  const tone = g === 0 || goodUp === undefined ? 'text-ink-2' : g > 0 === goodUp ? 'text-ok' : 'text-danger'
  return <span className={cn('inline-flex items-center gap-0.5 font-medium whitespace-nowrap', tone)}><Icon aria-hidden className="size-3.5" />{g > 0 ? '+' : ''}{percent(g)}</span>
}

function Tile({ label, value, children, loading }: { label: string; value?: React.ReactNode; children?: React.ReactNode; loading?: boolean }) {
  return (
    <div role="group" aria-label={label} className="rounded-card border border-line bg-raised p-4">
      <p className="text-xs text-ink-2">{label}</p>
      {loading ? <Skeleton className="mt-2 h-8 w-20" /> : <p className="mt-1 text-2xl font-semibold">{value ?? '—'}</p>}
      <p className="mt-1 min-h-4 text-xs text-ink-3">{loading ? null : children}</p>
    </div>
  )
}

const Th = ({ children }: { children?: React.ReactNode }) => <th scope="col" className="py-2 pr-4 font-medium">{children}</th>

interface Metric { name: string; daily: Change; monthly: number[]; format: (n: number) => string; goodUp?: boolean }

function metrics(u?: UserAnalytics, m?: MoneyAnalytics): Metric[] {
  const out: Metric[] = []
  if (u) {
    out.push(
      { name: 'Sign-ups', daily: compare(u.daily, (d) => d.sign_ups), monthly: u.monthly.map((x) => x.sign_ups), format: count, goodUp: true },
      { name: 'Sign-ins', daily: compare(u.daily, (d) => d.sign_ins), monthly: u.monthly.map((x) => x.sign_ins), format: count, goodUp: true },
      { name: 'Active users', daily: u.active, monthly: u.monthly.map((x) => x.active_users), format: count, goodUp: true },
    )
  }
  if (m) {
    out.push(
      { name: 'Earnings after refunds', daily: compare(m.daily, net), monthly: m.monthly.map(net), format: rupees, goodUp: true },
      { name: 'Payments', daily: compare(m.daily, (d) => d.payments), monthly: m.monthly.map((x) => x.payments), format: count, goodUp: true },
      { name: 'Answers given', daily: compare(m.daily, (d) => d.answers), monthly: m.monthly.map((x) => x.answers), format: count, goodUp: true },
      { name: 'AI spend', daily: compare(m.daily, (d) => paiseOfMicro(d.cost_micro_inr)), monthly: m.monthly.map((x) => paiseOfMicro(x.cost_micro_inr)), format: fineRupees },
      { name: 'Left over', daily: compare(m.daily, leftOver), monthly: m.monthly.map(leftOver), format: fineRupees, goodUp: true },
    )
  }
  return out
}

type Step = 'day' | 'week' | 'month'
const STEPS: Array<{ v: Step; label: string }> = [{ v: 'day', label: 'Daily' }, { v: 'week', label: 'Weekly' }, { v: 'month', label: 'Monthly' }]

/** Earnings against AI spend by day, week or month, and the same figures for the current and last one of each. */
function MoneyOverTime({ m }: { m: MoneyAnalytics }) {
  const [step, setStep] = useState<Step>('day')
  const rows: Array<MoneyRow & { label: string }> = step === 'day' ? latest(m.daily).map((d) => ({ ...d, label: shortDay(d.day) }))
    : step === 'week' ? m.weekly.map((w) => ({ ...w, label: shortDay(w.week) })) : m.monthly.map((x) => ({ ...x, label: shortMonth(x.month) }))
  const back = <T,>(list: T[], n: number) => list[list.length - 1 - n]
  const summary: Array<[string, MoneyRow | undefined]> = [
    ['Today', back(m.daily, 0)], ['Yesterday', back(m.daily, 1)], ['This week', back(m.weekly, 0)], ['Last week', back(m.weekly, 1)],
    ['This month', back(m.monthly, 0)], ['Last month', back(m.monthly, 1)],
  ]
  return (
    <>
      <TimeChart title="Earnings and AI spend" note={`Earnings are what customers paid, less refunds.${step === 'week' ? ' Weeks start on Monday.' : ''} AI spend is worked out from tokens used and the price list, so the provider's bill can differ a little.`}
        labels={rows.map((r) => r.label)} format={fineRupees} axisFormat={shortRupees}
        series={[{ name: 'Earnings', values: rows.map(net) }, { name: 'AI spend', values: rows.map((r) => paiseOfMicro(r.cost_micro_inr)) }]}
        action={<div role="radiogroup" aria-label="Show money" className="flex gap-1">
          {STEPS.map((s) => <button key={s.v} type="button" role="radio" aria-checked={step === s.v} onClick={() => setStep(s.v)} className={cn('rounded-md border px-2.5 py-1 text-xs', step === s.v ? 'border-accent bg-accent-soft' : 'border-line hover:bg-surface-2')}>{s.label}</button>)}
        </div>} />
      <Card title="Money in and out" note="Left over is earnings less AI spend and payment gateway fees. Servers, salaries and taxes are not in it.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[44rem] text-left text-sm" aria-label="Money in and out">
            <thead><tr className="border-b border-line text-xs text-ink-3"><Th /><Th>Earnings</Th><Th>AI spend</Th><Th>Gateway fees</Th><Th>Left over</Th><Th>Paying accounts</Th><Th>Answers</Th><Th>AI spend per answer</Th></tr></thead>
            <tbody className="tabular-nums">
              {summary.map(([name, r]) => r && (
                <tr key={name} className="border-b border-line/60 last:border-0">
                  <th scope="row" className="py-2 pr-4 font-medium">{name}</th><td>{rupees(net(r))}</td><td>{fineRupees(paiseOfMicro(r.cost_micro_inr))}</td><td>{fineRupees(r.fees_paise)}</td>
                  <td className={cn('font-medium', leftOver(r) < 0 && 'text-danger')}>{fineRupees(leftOver(r))}</td><td>{count(r.payers)}</td><td>{count(r.answers)}</td>
                  <td>{r.answers ? fineRupees(paiseOfMicro(r.cost_micro_inr) / r.answers) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  )
}

/** Where the AI money goes. The long tail is one bar. */
function AiSpend({ title, rows: all, days }: { title: string; rows: Array<{ key: string; cost_micro_inr: number; events: number; tokens?: number }>; days: number }) {
  const rows = all.filter((r) => r.cost_micro_inr > 0)
  const total = rows.reduce((s, r) => s + r.cost_micro_inr, 0)
  const rest = rows.slice(8)
  const bar = (label: string, micro: number, events: number, tokens?: number) => ({
    label, value: micro, display: fineRupees(paiseOfMicro(micro)), detail: `${percent(micro / total)} of AI spend, ${count(events)} calls${tokens ? `, ${shortCount(tokens)} tokens` : ''}`,
  })
  return (
    <Card title={title} note={`Last ${days} days.`}>
      {total === 0 ? <p className="text-sm text-ink-3">No AI spend in this period.</p> : (
        <BarList label={title} bars={[...rows.slice(0, 8).map((r) => bar(r.key, r.cost_micro_inr, r.events, r.tokens)),
          ...(rest.length ? [{ ...bar('Others', rest.reduce((s, r) => s + r.cost_micro_inr, 0), rest.reduce((s, r) => s + r.events, 0)), muted: true }] : [])]} />
      )}
    </Card>
  )
}

function GrowthTable({ rows, days }: { rows: Metric[]; days: number }) {
  return (
    <Card title="Growth and next month" note={`Next month is an estimate: a straight line through the last full months (at least ${MIN_MONTHS} are needed). The month in progress is not used, because it is not complete.`}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[44rem] text-left text-sm" aria-label="Growth and next month">
          <thead>
            <tr className="border-b border-line text-xs text-ink-3">
              <Th /><Th>Last {days} days</Th><Th>{days} days before</Th><Th>Growth</Th><Th>Last month</Th><Th>Growth on the month before</Th><Th>This month so far</Th><Th>Next month</Th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {rows.map((r) => {
              const at = (back: number) => r.monthly[r.monthly.length - 1 - back] ?? 0
              const next = estimateNextMonth(r.monthly)
              return (
                <tr key={r.name} className="border-b border-line/60 last:border-0">
                  <th scope="row" className="py-2 pr-4 font-medium">{r.name}</th>
                  <td>{r.format(r.daily.current)}</td><td className="text-ink-2">{r.format(r.daily.previous)}</td><td><Trend change={r.daily} goodUp={r.goodUp} /></td>
                  <td>{r.format(at(1))}</td><td><Trend change={{ current: at(1), previous: at(2) }} goodUp={r.goodUp} /></td>
                  <td>{r.format(at(0))}</td><td>{next ? `about ${r.format(next.value)}` : <span className="text-ink-3">Not enough months yet</span>}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

const inDays = (n: number) => (n < 1 ? 'less than a day' : `${count(Math.round(n))} ${Math.round(n) === 1 ? 'day' : 'days'}`)

function Retention({ r }: { r: UserAnalytics['retention'] }) {
  const width = Math.max(1, ...r.cohorts.map((c) => c.active.length))
  return (
    <>
      <Card title="Do people come back?" note="Of the users who first came at least that many days ago, the share seen again that many days later or after.">
        <BarList label="Users who came back" max={1} bars={r.returned.map((x) => ({
          label: x.day === 1 ? '1 day later' : `${x.day} days later`, value: x.users ? x.returned / x.users : 0,
          display: x.users ? percent(x.returned / x.users) : 'Too early', detail: `${count(x.returned)} of ${count(x.users)} users`,
        }))} />
        <p className="mt-4 text-sm text-ink-2">
          {r.stay.average_days === null ? 'How long people stay shows once users have been here for 30 days.'
            : <>People keep coming back for <strong className="text-ink">{inDays(r.stay.average_days)}</strong> on average; {(r.stay.median_days ?? 0) < 1 ? 'at least half came on one day only' : `half of them for ${inDays(r.stay.median_days ?? 0)} or less`}. ({count(r.stay.users)} users who joined at least 30 days ago.)</>}
        </p>
      </Card>
      <Card className="lg:col-span-2" title="Retention by month joined" note="Each row is the users who first came in that month, and the share of them active in each month after.">
        {r.cohorts.length === 0 ? <p className="text-sm text-ink-3">No users yet.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full border-separate border-spacing-0.5 text-center text-xs tabular-nums" aria-label="Retention by month joined">
              <thead><tr className="text-ink-3"><th scope="col" className="text-left font-medium">Joined</th><th scope="col" className="font-medium">Users</th>{Array.from({ length: width - 1 }, (_, i) => <th key={i} scope="col" className="font-medium">+{i + 1} mo</th>)}</tr></thead>
              <tbody>
                {r.cohorts.map((c) => (
                  <tr key={c.month}>
                    <th scope="row" className="py-1.5 pr-2 text-left font-normal whitespace-nowrap">{shortMonth(c.month)}</th><td>{count(c.size)}</td>
                    {Array.from({ length: width - 1 }, (_, i) => {
                      const n = c.active[i + 1]
                      if (n === undefined) return <td key={i} />
                      const share = c.size ? n / c.size : 0
                      return <td key={i} title={`${count(n)} of ${count(c.size)} users`} className="rounded" style={{ background: `color-mix(in srgb, var(--chart-1) ${Math.round(share * 45)}%, var(--surface))` }}>{percent(share)}</td>
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  )
}

interface ErrorRow { key: string; where: string; what: string; count: number; last: string; server: boolean }

/** Everything that went wrong, the serious ones first: requests (gateway), answers, animations, exports and uploads. */
export function errorRows(requests?: RequestErrors, answers?: AnswerFailures, files?: FileFailures): ErrorRow[] {
  const when = (iso: string | null) => (iso ? `${formatIstDate(iso)}, ${formatIstTime(iso)}` : '')
  return [
    ...(answers?.reasons ?? []).map((r) => ({ key: `a|${r.area}|${r.code}`, where: AREAS[r.area] ?? codeText(r.area), what: codeText(r.code), count: r.count, last: shortDay(r.last_day), server: true })),
    ...(files?.reasons ?? []).map((r) => ({ key: `f|${r.code}`, where: 'Uploaded files', what: codeText(r.code), count: r.count, last: when(r.last_seen), server: true })),
    ...(requests?.errors ?? []).map((e) => ({ key: `r|${e.status}|${e.method}|${e.area}`, where: codeText(e.area), what: `${statusText(e.status)} (${e.status}, ${e.method})`, count: e.count, last: when(e.last_seen), server: e.status >= 500 })),
  ].sort((a, b) => Number(b.server) - Number(a.server) || b.count - a.count)
}

const SHOWN = 12

function ErrorTable({ rows }: { rows: ErrorRow[] }) {
  const [all, setAll] = useState(false)
  if (rows.length === 0) return <p className="text-sm text-ink-3">No errors in this period.</p>
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[34rem] text-left text-sm" aria-label="Errors">
          <thead><tr className="border-b border-line text-xs text-ink-3"><Th>Kind</Th><Th>Where</Th><Th>What happened</Th><Th>Times</Th><Th>Last</Th></tr></thead>
          <tbody>
            {(all ? rows : rows.slice(0, SHOWN)).map((r) => (
              <tr key={r.key} className="border-b border-line/60 last:border-0">
                <td className="py-2 pr-4"><span className={cn('rounded px-1.5 py-0.5 text-xs', r.server ? 'bg-danger-soft text-danger' : 'bg-surface-2 text-ink-2')}>{r.server ? 'Failed' : 'Refused'}</span></td>
                <td className="pr-4">{r.where}</td><td className="pr-4">{r.what}</td><td className="pr-4 tabular-nums">{count(r.count)}</td><td className="whitespace-nowrap text-ink-2">{r.last}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > SHOWN && <Button variant="ghost" size="sm" className="mt-2" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${rows.length}`}</Button>}
    </>
  )
}

export function OverviewPage() {
  const [days, setDays] = useState<number>(30)
  const client = useQueryClient()
  const fetching = useIsFetching({ queryKey: ['admin', 'analytics'] }) > 0
  const users = useAnalytics('users', days, analyticsApi.users)
  const money = useAnalytics('money', days, analyticsApi.money)
  const requests = useAnalytics('requests', days, analyticsApi.requests)
  const files = useAnalytics('files', days, analyticsApi.files)
  const answers = useAnalytics('answers', days, analyticsApi.answers)
  const u = users.data
  const m = money.data
  const sources = [
    { name: 'User numbers', q: users }, { name: 'Earnings', q: money }, { name: 'Request errors', q: requests }, { name: 'File failures', q: files }, { name: 'Answer failures', q: answers },
  ]

  const onboarded = u?.monthly.map((x) => x.onboarded) ?? []
  const nextOnboarded = estimateNextMonth(onboarded)
  const thirty = u?.retention.returned.find((x) => x.day === 30)
  const earnings = m && compare(m.daily, net)
  const spend = m && compare(m.daily, (d) => paiseOfMicro(d.cost_micro_inr))
  const left = m && compare(m.daily, leftOver)
  // A failed turn or upload does not show as a failed request, so the three are added up.
  const failedByDay = (requests.data ?? files.data ?? answers.data)?.daily.map((d, i) => ({
    day: d.day,
    n: (requests.data?.daily[i]?.server_errors ?? 0) + (files.data?.daily[i]?.failed ?? 0)
      + (answers.data ? (answers.data.daily[i]?.answer ?? 0) + (answers.data.daily[i]?.animation ?? 0) + (answers.data.daily[i]?.export ?? 0) : 0),
  }))
  const failures = failedByDay && compare(failedByDay, (d) => d.n)
  const since = requests.data?.counted_since
  const windowStart = requests.data && latest(requests.data.daily)[0]?.day
  const signIns = u?.countries.reduce((s, c) => s + c.sign_ins, 0) ?? 0
  const known = u?.countries.filter((c) => c.country) ?? []
  const unknown = u?.countries.find((c) => !c.country)
  const top = known.slice(0, 8)
  const rest = known.slice(8).reduce((s, c) => ({ sign_ins: s.sign_ins + c.sign_ins, users: s.users + c.users }), { sign_ins: 0, users: 0 })
  const mrr = m?.subscriptions.reduce((s, x) => s + x.monthly_paise, 0) ?? 0
  const before = `vs the ${days} days before`

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Overview</h1>
          <p className="text-sm text-ink-3">Days and months are India time.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="radiogroup" aria-label="Period" className="flex gap-1">
            {PERIODS.map((p) => <button key={p} type="button" role="radio" aria-checked={days === p} onClick={() => setDays(p)} className={cn('rounded-lg border px-3 py-2 text-sm', days === p ? 'border-accent bg-accent-soft' : 'border-line hover:bg-surface-2')}>{p} days</button>)}
          </div>
          <Button variant="ghost" loading={fetching} onClick={() => void client.invalidateQueries({ queryKey: ['admin', 'analytics'] })}>Refresh</Button>
        </div>
      </div>

      {sources.filter((s) => s.q.isError).map((s) => <Alert key={s.name} tone="error">{s.name} could not be loaded: {errorMessage(s.q.error)}</Alert>)}
      {m && m.totals.simulated_paise > 0 && <Alert tone="warn">{rupees(m.totals.simulated_paise)} of the earnings came from the payment simulator. It is not real money.</Alert>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Tile label="Total earnings, all time" loading={money.isPending} value={m && rupees(net(m.totals))}>{m && <>{rupees(m.totals.gross_paise)} paid, {rupees(m.totals.refunds_paise)} refunded</>}</Tile>
        <Tile label={`Earnings, last ${days} days`} loading={money.isPending} value={earnings && rupees(earnings.current)}>{earnings && <><Trend change={earnings} goodUp /> {before}</>}</Tile>
        <Tile label={`AI spend, last ${days} days`} loading={money.isPending} value={spend && fineRupees(spend.current)}>{spend && <><Trend change={spend} /> {before}</>}</Tile>
        <Tile label={`Left over, last ${days} days`} loading={money.isPending} value={left && fineRupees(left.current)}>Earnings less AI spend and gateway fees</Tile>
        <Tile label="Users" loading={users.isPending} value={u && count(u.totals.users)}>{u && <>{count(u.totals.verified)} with a confirmed email</>}</Tile>
        <Tile label={`Active users, last ${days} days`} loading={users.isPending} value={u && count(u.active.current)}>{u && <><Trend change={u.active} goodUp /> {before}</>}</Tile>
        <Tile label="Onboarded this month" loading={users.isPending} value={u && count(onboarded[onboarded.length - 1] ?? 0)}>{u && <>{count(onboarded[onboarded.length - 2] ?? 0)} in all of last month</>}</Tile>
        <Tile label="Onboarded next month (estimate)" loading={users.isPending} value={nextOnboarded ? `~${count(nextOnboarded.value)}` : undefined}>{u && (nextOnboarded ? <>From the last {nextOnboarded.months} full months</> : <>Needs {MIN_MONTHS} full months of data</>)}</Tile>
        <Tile label="Still here after 30 days" loading={users.isPending} value={thirty?.users ? percent(thirty.returned / thirty.users) : undefined}>{u && (thirty?.users ? <>{count(thirty.returned)} of {count(thirty.users)} users</> : <>No user is 30 days old yet</>)}</Tile>
        <Tile label={`Failures, last ${days} days`} loading={requests.isPending && files.isPending && answers.isPending} value={failures && count(failures.current)}>{failures && <><Trend change={failures} goodUp={false} /> {before}</>}</Tile>
      </div>

      {m && <MoneyOverTime m={m} />}
      <div className="grid gap-4 lg:grid-cols-2">
        {m && <AiSpend title="AI spend by provider" rows={m.ai_by_provider} days={days} />}
        {m && <AiSpend title="AI spend by model" rows={m.ai_by_model} days={days} />}
        {u && <TimeChart title="Sign-ins and active users per day" note="Active: signed in, or came back while still signed in." labels={latest(u.daily).map((d) => shortDay(d.day))} format={count} axisFormat={shortCount}
          series={[{ name: 'Sign-ins', values: latest(u.daily).map((d) => d.sign_ins) }, { name: 'Active users', values: latest(u.daily).map((d) => d.active_users) }]} />}
        {u && <TimeChart title="Sign-ups per day" kind="column" labels={latest(u.daily).map((d) => shortDay(d.day))} format={count} axisFormat={shortCount} series={[{ name: 'Sign-ups', values: latest(u.daily).map((d) => d.sign_ups) }]} />}
        {u && <TimeChart title="Users onboarded per month" note={`Counted in the month a user first signed in.${nextOnboarded ? ' The outlined column is the estimate for next month.' : ''}`} kind="column" estimate={!!nextOnboarded}
          labels={[...u.monthly.map((x) => shortMonth(x.month)), ...(nextOnboarded ? [shortMonth(nextMonth(u.monthly[u.monthly.length - 1]!.month))] : [])]} format={count} axisFormat={shortCount}
          series={[{ name: 'Onboarded', values: [...onboarded, ...(nextOnboarded ? [nextOnboarded.value] : [])] }]} />}
        {u && (
          <Card title="Sign-ins by country" note={`Last ${days} days.`}>
            {known.length === 0 ? <p className="text-sm text-ink-3">{signIns === 0 ? 'No sign-ins in this period.' : `No country is recorded for these ${count(signIns)} sign-ins.`}</p> : (
              <BarList label="Sign-ins by country" bars={[
                ...top.map((c) => ({ label: countryName(c.country), value: c.sign_ins, display: count(c.sign_ins), detail: `${percent(c.sign_ins / signIns)} of sign-ins, ${count(c.users)} users` })),
                ...(rest.sign_ins ? [{ label: 'Other countries', value: rest.sign_ins, display: count(rest.sign_ins), detail: `${percent(rest.sign_ins / signIns)} of sign-ins`, muted: true }] : []),
                ...(unknown ? [{ label: 'Not recorded', value: unknown.sign_ins, display: count(unknown.sign_ins), detail: `${percent(unknown.sign_ins / signIns)} of sign-ins`, muted: true }] : []),
              ]} />
            )}
            {unknown && <p className="mt-3 text-xs text-ink-3">The country comes from Cloudflare when the site is online behind it. Local sign-ins, and those from before this was added, have none.</p>}
          </Card>
        )}
        {m && (
          <Card title="Where the money comes from" note={`Payments in the last ${days} days, and subscriptions running now.`}>
            {m.by_purpose.length === 0 ? <p className="text-sm text-ink-3">No payments in this period.</p>
              : <BarList label="Earnings by kind" bars={m.by_purpose.map((p) => ({ label: PURPOSES[p.key] ?? codeText(p.key), value: p.gross_paise, display: rupees(p.gross_paise), detail: `${count(p.payments)} payments` }))} />}
            <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3 text-sm">
              <div><dt className="text-xs text-ink-3">Subscriptions bring in each month</dt><dd className="font-semibold">{rupees(mrr)}</dd></div>
              <div><dt className="text-xs text-ink-3">Accounts that ever paid</dt><dd className="font-semibold">{count(m.totals.paying_accounts)}</dd></div>
              <div><dt className="text-xs text-ink-3">Earned per paying account</dt><dd className="font-semibold">{m.totals.paying_accounts ? rupees(net(m.totals) / m.totals.paying_accounts) : '—'}</dd></div>
              {m.subscriptions.map((s) => <div key={s.plan}><dt className="text-xs text-ink-3">{codeText(s.plan)} plan</dt><dd>{count(s.subscriptions)} running, {rupees(s.monthly_paise)} a month</dd></div>)}
            </dl>
          </Card>
        )}
        {u && <Retention r={u.retention} />}
      </div>

      {(u || m) && <GrowthTable rows={metrics(u, m)} days={days} />}

      {failedByDay && (
        <>
          <TimeChart title="Failures per day" kind="column" labels={latest(failedByDay).map((d) => shortDay(d.day))} format={count} axisFormat={shortCount} series={[{ name: 'Failures', values: latest(failedByDay).map((d) => d.n), color: 'var(--danger)' }]}
            note={`Crashed or unreachable services, failed answers and failed files.${since && windowStart && since > windowStart ? ` Requests are counted since ${shortDay(since)}.` : ''}`} />
          <Card title="Errors people are getting" note={`Last ${days} days. "Failed" needs a look; "Refused" is mostly normal, such as an expired sign-in or a page that is not there.`}>
            {answers.data && !answers.data.answers_known && <p className="mb-2 text-sm text-warn">Failed answers could not be read just now.</p>}
            <ErrorTable rows={errorRows(requests.data, answers.data, files.data)} />
          </Card>
        </>
      )}
      {users.isPending && money.isPending && <Skeleton className="h-64 w-full" />}
    </>
  )
}
