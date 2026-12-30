import { CalendarCheck, Crown, Drumstick, Dumbbell, Info, Medal, Pause, Play, Scale, Settings as Gear, Target, Trophy, Utensils, Wallet, Weight, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { addDays, fmt, key, weekOf, type Data } from './gym'
import { advance, average, badge, badges, GRACE, levelOf, score, TIERS, weeks, WINDOW, xpFor } from './rank'
import type { Update } from './store'

const ICONS = { Trophy, Medal, Dumbbell, Crown, CalendarCheck, Target, Weight, Drumstick, Utensils, Wallet, Scale }
const day = (k: string) => fmt(k, { day: 'numeric', month: 'short', year: 'numeric' })
const range = (i: number) => (i === TIERS.length - 1 ? `${TIERS[i].min} and up` : i === 0 ? `under ${TIERS[1].min}` : `${TIERS[i].min} to ${TIERS[i + 1].min - 1}`)

/** Rank, level, this week's score, rank changes and badges. Settings open from the top bar. */
export default function Profile({ data, update, onSettings, alert }: { data: Data; update: Update; onSettings: () => void; alert: boolean }) {
  const today = key(new Date()), monday = weekOf(today)[0]
  const [help, setHelp] = useState(false)
  const list = weeks(data, today), rank = advance(data, today)
  const now = list.at(-1)?.monday === monday ? list.at(-1)! : score(data, monday, today)
  const ended = list.findLastIndex((w) => addDays(w.monday, 6) < today)
  const avg = ended >= 0 ? average(list, ended) : 0
  const t = TIERS[rank.tier], up = TIERS[rank.tier + 1], down = TIERS[rank.tier - 1]
  const xp = list.reduce((a, w) => a + w.total, 0), level = levelOf(xp), from = xpFor(level), to = xpFor(level + 1)
  const all = badges(data, today), earned = all.filter((b) => b.date).length
  const pause = () => update((d) => { const p = new Set(d.paused ?? []); if (p.has(monday)) p.delete(monday); else p.add(monday); d.paused = [...p].sort() })

  return (
    <>
      <header className="top top-row">
        <h1>Profile</h1>
        <button className="btn small" onClick={onSettings}><Gear />Settings{alert && <i className="dot" role="img" aria-label="needs attention" />}</button>
      </header>

      <section className="rank-card" aria-label="Your rank">
        <img src={badge(rank.tier)} alt="" width={160} height={160} />
        <div className="rank-text">
          <p className="muted">Your rank</p>
          <h2>{t.name}</h2>
          <p className="muted">{WINDOW}-week average <b className="ink">{avg}</b></p>
          {up ? <>
            <div className="meter" role="img" aria-label={`${avg} of ${up.min} points for ${up.name}`}><i style={{ width: `${Math.max(0, Math.min(100, ((avg - t.min) / (up.min - t.min)) * 100))}%` }} /></div>
            <p className="muted">{avg >= up.min ? `On track for ${up.name}.` : `${up.min - avg} more points on average to reach ${up.name}.`}</p>
          </> : <p className="muted">Top rank. Keep your average at {t.min} or more to stay.</p>}
          {rank.below > 0 && down && <p className="warn">Below {t.name}'s line of {t.min} last week. One more week under it and you drop to {down.name}.</p>}
          {ended < 0 && <p className="muted">Ranks are worked out every Monday from the weeks before. Your first one comes after your first full week.</p>}
        </div>
        <button className="icon info" aria-label="How ranks work" aria-haspopup="dialog" onClick={() => setHelp(true)}><Info /></button>
      </section>

      <section>
        <h2>This week</h2>
        <p className="big"><b>{now.total}</b> <span className="muted">of 100 so far</span></p>
        <ul className="list" aria-label="This week's points">
          {now.parts.map((p) => (
            <li key={p.key}><div><b>{p.label}</b><p className="muted">{p.detail}</p></div><span className="pts"><b>{p.got}</b><span className="muted">/{p.max}</span></span></li>
          ))}
        </ul>
        {now.paused
          ? <div className="row paused"><p>This week is paused, so it won't count toward your rank.</p><button className="btn small" onClick={pause}><Play />Count it</button></div>
          : <><button className="btn small" onClick={pause}><Pause />Pause this week</button><p className="muted">Sick or away? A paused week is left out of your rank, so it can't pull you down.</p></>}
      </section>

      <section>
        <h2>Level {level}</h2>
        <div className="meter" role="img" aria-label={`${xp - from} of ${to - from} XP to level ${level + 1}`}><i style={{ width: `${((xp - from) / (to - from)) * 100}%` }} /></div>
        <p className="muted">{xp.toLocaleString()} XP. {(to - xp).toLocaleString()} more to Level {level + 1}. Every point you score is XP, and your level never goes down.</p>
      </section>

      <section>
        <h2>Rank changes</h2>
        {rank.history.length ? (
          <ul className="list" aria-label="Rank changes">
            {[...rank.history].reverse().map((h) => (
              <li key={h.date}>
                <span className="row"><img src={badge(h.tier)} alt="" width={36} height={36} /><span><b>{h.tier > h.from ? 'Ranked up' : 'Dropped'} to {TIERS[h.tier].name}</b><span className="muted block">from {TIERS[h.from].name}</span></span></span>
                <span className="muted">{day(h.date)}</span>
              </li>
            ))}
          </ul>
        ) : <p className="muted">None yet. Each change is kept here and marked on the calendar.</p>}
      </section>

      <section>
        <h2>Badges</h2>
        <p className="muted">{earned} of {all.length} earned</p>
        <ul className="badges">
          {all.map((b) => {
            const Icon = ICONS[b.icon as keyof typeof ICONS]
            return (
              <li key={b.id} className={b.date ? 'got' : ''} aria-label={`${b.name}: ${b.what}. ${b.date ? `Earned ${day(b.date)}` : `${b.have} of ${b.need}`}`}>
                <i><Icon /></i>
                <b>{b.name}</b>
                <small className="muted">{b.date ? day(b.date) : b.need > 1 ? `${b.have} of ${b.need}` : b.what}</small>
              </li>
            )
          })}
        </ul>
      </section>

      {help && <Help onClose={() => setHelp(false)} />}
    </>
  )
}

/** How ranks, points and levels work, over the page. */
function Help({ onClose }: { onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null
    close.current?.focus()
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    addEventListener('keydown', esc)
    document.body.style.overflow = 'hidden'
    return () => { removeEventListener('keydown', esc); document.body.style.overflow = ''; back?.focus() }
  }, [onClose])
  return (
    <div className="sheet-back" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="help-title" onClick={(e) => e.stopPropagation()}>
        <div className="top-row"><h2 id="help-title">How ranks work</h2><button ref={close} className="icon" aria-label="Close" onClick={onClose}><X /></button></div>
        <p>Each week scores up to 100 points:</p>
        <ul className="list tight">
          <li><span>3 or more workouts</span><b>40</b></li>
          <li><span>Protein goal, per day reached</span><b>20</b></li>
          <li><span>Within 5% of your calories (10% for half)</span><b>20</b></li>
          <li><span>Food logged on 6+ days (4+ for half)</span><b>10</b></li>
          <li><span>2 or more weigh-ins</span><b>5</b></li>
          <li><span>A new personal best</span><b>5</b></li>
        </ul>
        <p>Your rank comes from the average of your last {WINDOW} weeks:</p>
        <ul className="list tight ranks">
          {TIERS.map((t, i) => <li key={t.id}><span className="row"><img src={badge(i)} alt="" width={40} height={40} />{t.name}</span><span className="muted">{range(i)}</span></li>)}
        </ul>
        <h3>Ranking up</h3>
        <p className="muted">Every Monday the week before is added. When your average reaches the next rank's line, you move up one rank.</p>
        <h3>Ranking down</h3>
        <p className="muted">After {GRACE} weeks in a row below your rank's line, you drop one rank. One bad week only gives a warning.</p>
        <h3>Pausing</h3>
        <p className="muted">Pause a week when you're sick or away. It's left out of the average, so it can't pull you down.</p>
        <h3>Level</h3>
        <p className="muted">Every point is also XP. Your level only goes up, so a bad month never takes it away.</p>
        <p className="muted">Rest days never cost points. Eating far under your calories doesn't score either: the budget points are for staying close to your goal.</p>
      </div>
    </div>
  )
}
