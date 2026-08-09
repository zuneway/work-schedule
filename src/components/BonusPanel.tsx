import { useEffect, useMemo, useState } from 'react'
import { Plus, Trash2, Wallet } from 'lucide-react'
import {
  SCORE_MAX,
  calcBonusPayouts,
  clampScore,
  createShare,
  formatMoney,
  loadBonusConfig,
  pruneScores,
  saveBonusConfig,
  shareScore,
  staffScoreTotal,
  sumByStaff,
  sumPercents,
  type BonusConfig,
  type BonusShare,
} from '../lib/bonus'
import { resolveRowStyles } from '../lib/staffGroups'
import type { ScheduleMonth } from '../lib/types'

interface Props {
  schedule: ScheduleMonth
}

export function BonusPanel({ schedule }: Props) {
  const [config, setConfig] = useState<BonusConfig>(() => loadBonusConfig())

  useEffect(() => {
    saveBonusConfig(config)
  }, [config])

  const rowStyles = useMemo(
    () => resolveRowStyles(schedule),
    [schedule.rowStyles, schedule.colors],
  )
  const groupLabel = useMemo(
    () => Object.fromEntries(rowStyles.map((r) => [r.id, r.label])),
    [rowStyles],
  )

  const staffNameById = useMemo(
    () => new Map(schedule.staff.map((s) => [s.id, s.name])),
    [schedule.staff],
  )

  /** 清除已不存在的人員 */
  const shares = useMemo(
    () =>
      config.shares.map((s) => ({
        ...s,
        staffIds: s.staffIds.filter((id) => staffNameById.has(id)),
      })),
    [config.shares, staffNameById],
  )

  const percentTotal = sumPercents(shares)
  const payouts = useMemo(
    () => calcBonusPayouts(config.total, shares, staffNameById, config.scores),
    [config.total, shares, staffNameById, config.scores],
  )
  const byStaff = useMemo(
    () => sumByStaff(payouts, config.scores, shares),
    [payouts, config.scores, shares],
  )
  const assignedAmount = byStaff.reduce((n, r) => n + r.amount, 0)

  function patch(next: BonusConfig) {
    setConfig(next)
  }

  function updateShare(id: string, patchShare: Partial<BonusShare>) {
    patch({
      ...config,
      shares: config.shares.map((s) => (s.id === id ? { ...s, ...patchShare } : s)),
    })
  }

  function toggleStaff(shareId: string, staffId: string) {
    const share = config.shares.find((s) => s.id === shareId)
    if (!share) return
    const has = share.staffIds.includes(staffId)
    const staffIds = has
      ? share.staffIds.filter((id) => id !== staffId)
      : [...share.staffIds, staffId]
    updateShare(shareId, { staffIds })
  }

  function staffIdsByTitle(titleId: string): string[] {
    return schedule.staff.filter((s) => s.group === titleId).map((s) => s.id)
  }

  function isTitleSelected(share: BonusShare, titleId: string): boolean {
    const ids = staffIdsByTitle(titleId)
    return ids.length > 0 && ids.every((id) => share.staffIds.includes(id))
  }

  function toggleTitle(shareId: string, titleId: string) {
    const share = config.shares.find((s) => s.id === shareId)
    if (!share) return
    const titleStaff = staffIdsByTitle(titleId)
    if (!titleStaff.length) return
    const on = titleStaff.every((id) => share.staffIds.includes(id))
    const staffIds = on
      ? share.staffIds.filter((id) => !titleStaff.includes(id))
      : [...new Set([...share.staffIds, ...titleStaff])]
    updateShare(shareId, { staffIds })
  }

  function addShare() {
    patch({
      ...config,
      shares: [...config.shares, createShare({ name: '新占比', percent: 0 })],
    })
  }

  function removeShare(id: string) {
    if (config.shares.length <= 1) return
    const nextShares = config.shares.filter((s) => s.id !== id)
    patch({
      ...config,
      shares: nextShares,
      scores: pruneScores(
        config.scores,
        nextShares.map((s) => s.id),
      ),
    })
  }

  function setScore(staffId: string, shareId: string, value: number) {
    const prev = config.scores[staffId] ?? {}
    patch({
      ...config,
      scores: {
        ...config.scores,
        [staffId]: {
          ...prev,
          [shareId]: clampScore(value),
        },
      },
    })
  }

  return (
    <div className="anim-pop space-y-5 max-w-5xl">
      <section className="rounded-3xl border border-line bg-cloud/85 p-5">
        <h2 className="font-display text-2xl md:text-3xl text-mint-deep flex items-center gap-2">
          <Wallet size={26} />
          獎金分配
        </h2>
        <p className="text-sm text-ink/60 mt-1">
          評分項目與占比連動：新增／改名／刪除占比時，評分欄會一起更新；各占比池依該項評分加權，否則均分。
        </p>
      </section>

      <section className="rounded-3xl border border-line bg-cloud/85 p-5">
        <label className="block">
          <span className="text-sm font-medium text-ink/70">總獎金（元）</span>
          <input
            type="number"
            min={0}
            step={100}
            value={config.total}
            onChange={(e) =>
              patch({ ...config, total: Math.max(0, Number(e.target.value) || 0) })
            }
            className="mt-1.5 w-full max-w-xs rounded-2xl border border-line bg-mist px-4 py-3 font-display text-xl text-mint-deep"
          />
        </label>
        <p className="text-sm text-ink/50 mt-2">
          已分配 {formatMoney(assignedAmount)}
          {Math.abs(percentTotal - 100) > 0.01 && (
            <span className="text-peach ml-2">占比合計 {percentTotal}%（建議 100%）</span>
          )}
          {Math.abs(percentTotal - 100) <= 0.01 && (
            <span className="text-mint-deep ml-2">占比合計 100%</span>
          )}
        </p>
      </section>

      <section className="rounded-3xl border border-line bg-cloud/85 p-5 space-y-4">
        <div>
          <h3 className="font-display text-xl text-mint-deep">員工評分</h3>
          <p className="text-sm text-ink/55 mt-0.5">
            欄位＝占比名稱（各項滿分 {SCORE_MAX}）。改名請在下方占比設定調整，此處會同步。
          </p>
        </div>

        {schedule.staff.length === 0 ? (
          <p className="text-sm text-ink/50">請先在班表新增人員。</p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-line">
            <table className="w-full text-sm min-w-[480px]">
              <thead>
                <tr className="bg-mist/80 text-left text-ink/50">
                  <th className="sticky left-0 z-10 bg-mist/95 px-3 py-2.5 font-medium">員工</th>
                  {shares.map((share) => (
                    <th
                      key={share.id}
                      className="px-2 py-2.5 font-medium text-center whitespace-nowrap"
                    >
                      <div>{share.name || '占比'}</div>
                      <div className="text-[11px] font-normal text-ink/40">{share.percent}%</div>
                    </th>
                  ))}
                  <th className="px-3 py-2.5 font-medium text-right whitespace-nowrap">合計</th>
                </tr>
              </thead>
              <tbody>
                {schedule.staff.map((s) => {
                  const totalScore = staffScoreTotal(config.scores, s.id, shares)
                  return (
                    <tr key={s.id} className="border-t border-line/70">
                      <td className="sticky left-0 z-10 bg-cloud px-3 py-2 font-medium whitespace-nowrap">
                        {s.name}
                        {groupLabel[s.group] ? (
                          <span className="text-ink/45 text-xs ml-1">·{groupLabel[s.group]}</span>
                        ) : null}
                      </td>
                      {shares.map((share) => {
                        const v = config.scores[s.id]?.[share.id]
                        return (
                          <td key={share.id} className="px-2 py-1.5">
                            <input
                              type="number"
                              min={0}
                              max={SCORE_MAX}
                              step={1}
                              value={v ?? ''}
                              placeholder="0"
                              onChange={(e) => {
                                const raw = e.target.value
                                setScore(
                                  s.id,
                                  share.id,
                                  raw === '' ? 0 : Number(raw) || 0,
                                )
                              }}
                              className="w-16 mx-auto block rounded-lg border border-line bg-mist px-2 py-1.5 text-center"
                              aria-label={`${s.name} ${share.name} 評分（滿分 ${SCORE_MAX}）`}
                            />
                          </td>
                        )
                      })}
                      <td className="px-3 py-2 text-right font-display text-mint-deep whitespace-nowrap">
                        {totalScore}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-xl text-mint-deep">占比設定</h3>
            <p className="text-sm text-ink/55 mt-0.5">名稱與評分欄連動，增刪占比會同步評分項目。</p>
          </div>
          <button
            type="button"
            onClick={addShare}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-mint px-4 py-2.5 text-sm text-white font-medium hover:brightness-105"
          >
            <Plus size={16} />
            新增占比
          </button>
        </div>

        {shares.map((share, index) => {
          const pool = (config.total * share.percent) / 100
          const scorePool = share.staffIds.reduce(
            (n, id) => n + shareScore(config.scores, id, share.id),
            0,
          )
          const weighted = scorePool > 0 && share.staffIds.length > 0
          const perPerson = share.staffIds.length ? pool / share.staffIds.length : 0
          return (
            <div
              key={share.id}
              className="rounded-3xl border border-line bg-cloud/85 p-5 space-y-4"
            >
              <div className="flex flex-wrap items-end gap-3 justify-between">
                <div className="flex flex-wrap gap-3 flex-1 min-w-0">
                  <label className="min-w-[8rem] flex-1">
                    <span className="text-xs text-ink/50">占比／評分名稱</span>
                    <input
                      type="text"
                      value={config.shares[index]?.name ?? share.name}
                      onChange={(e) => updateShare(share.id, { name: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-line bg-mist px-3 py-2"
                    />
                  </label>
                  <label className="w-28">
                    <span className="text-xs text-ink/50">占比（%）</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={1}
                      value={config.shares[index]?.percent ?? share.percent}
                      onChange={(e) =>
                        updateShare(share.id, {
                          percent: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="mt-1 w-full rounded-xl border border-line bg-mist px-3 py-2"
                    />
                  </label>
                </div>
                <button
                  type="button"
                  disabled={config.shares.length <= 1}
                  onClick={() => removeShare(share.id)}
                  className="inline-flex items-center gap-1 rounded-xl border border-line bg-mist px-3 py-2 text-sm text-ink/60 hover:bg-peach-soft disabled:opacity-40"
                >
                  <Trash2 size={14} />
                  刪除
                </button>
              </div>

              <p className="text-sm text-ink/60">
                此池 {formatMoney(pool)}
                {share.staffIds.length === 0
                  ? ' · 尚未選擇人員'
                  : weighted
                    ? ` · ${share.staffIds.length} 人依「${share.name}」評分加權（合計 ${scorePool}）`
                    : ` · ${share.staffIds.length} 人均分 · 每人 ${formatMoney(perPerson)}`}
              </p>

              <div className="space-y-3">
                <div>
                  <p className="text-xs font-medium text-ink/70 mb-1.5">依職稱</p>
                  <div className="flex flex-wrap gap-2 mb-2">
                    <button
                      type="button"
                      onClick={() => {
                        const ids = rowStyles.flatMap((r) => staffIdsByTitle(r.id))
                        updateShare(share.id, {
                          staffIds: [...new Set([...share.staffIds, ...ids])],
                        })
                      }}
                      className="text-xs rounded-full bg-mist px-3 py-1 hover:bg-line"
                    >
                      全選職稱
                    </button>
                    <button
                      type="button"
                      onClick={() => updateShare(share.id, { staffIds: [] })}
                      className="text-xs rounded-full bg-mist px-3 py-1 hover:bg-line"
                    >
                      清空
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {rowStyles.map((r) => {
                      const count = schedule.staff.filter((s) => s.group === r.id).length
                      const on = isTitleSelected(share, r.id)
                      return (
                        <button
                          key={r.id}
                          type="button"
                          disabled={count === 0}
                          onClick={() => toggleTitle(share.id, r.id)}
                          className={`rounded-full px-3 py-1.5 text-sm border transition disabled:opacity-40 ${
                            on
                              ? 'bg-mint text-white border-mint'
                              : 'bg-cloud border-line text-ink/70'
                          }`}
                          style={on || count === 0 ? undefined : { backgroundColor: `${r.color}aa` }}
                        >
                          {r.label}
                          <span className="opacity-70 text-xs ml-1">×{count}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-medium text-ink/70 mb-1.5">依人員</p>
                  <div className="flex flex-wrap gap-2 mb-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateShare(share.id, {
                          staffIds: schedule.staff.map((s) => s.id),
                        })
                      }
                      className="text-xs rounded-full bg-mist px-3 py-1 hover:bg-line"
                    >
                      全選人員
                    </button>
                    <button
                      type="button"
                      onClick={() => updateShare(share.id, { staffIds: [] })}
                      className="text-xs rounded-full bg-mist px-3 py-1 hover:bg-line"
                    >
                      清空人員
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {schedule.staff.map((s) => {
                      const on = share.staffIds.includes(s.id)
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => toggleStaff(share.id, s.id)}
                          className={`rounded-full px-3 py-1.5 text-sm border transition ${
                            on
                              ? 'bg-mint text-white border-mint'
                              : 'bg-cloud border-line text-ink/70'
                          }`}
                        >
                          {s.name}
                          {groupLabel[s.group] ? (
                            <span className="opacity-70 text-xs ml-1">·{groupLabel[s.group]}</span>
                          ) : null}
                        </button>
                      )
                    })}
                    {schedule.staff.length === 0 && (
                      <p className="text-sm text-ink/50">請先在班表新增人員。</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )
        })}
      </section>

      <section className="rounded-3xl border border-line bg-cloud/85 p-5">
        <h3 className="font-display text-xl text-mint-deep mb-1">個人獎金</h3>
        <p className="text-sm text-ink/55 mb-4">
          各占比池依該占比評分加權；該池評分皆為 0 則均分。
        </p>

        {byStaff.length === 0 ? (
          <p className="text-sm text-ink/50">請在上方占比中選擇員工。</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-ink/50 border-b border-line">
                  <th className="py-2 pr-3 font-medium">員工</th>
                  <th className="py-2 pr-3 font-medium text-right">評分合計</th>
                  <th className="py-2 pr-3 font-medium">明細</th>
                  <th className="py-2 text-right font-medium">獎金</th>
                </tr>
              </thead>
              <tbody>
                {byStaff.map((row) => {
                  const detail = payouts
                    .filter((p) => p.staffId === row.staffId)
                    .map((p) =>
                      p.weighted
                        ? `${p.shareName} ${p.percent}%（評分 ${p.score}/${p.scorePool}）→ ${formatMoney(p.amount)}`
                        : `${p.shareName} ${p.percent}%（${p.peers} 人均分）→ ${formatMoney(p.amount)}`,
                    )
                    .join('；')
                  return (
                    <tr key={row.staffId} className="border-b border-line/70">
                      <td className="py-3 pr-3 font-medium whitespace-nowrap">{row.staffName}</td>
                      <td className="py-3 pr-3 text-right whitespace-nowrap">{row.score}</td>
                      <td className="py-3 pr-3 text-ink/60 text-xs">{detail}</td>
                      <td className="py-3 text-right font-display text-mint-deep whitespace-nowrap">
                        {formatMoney(row.amount)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td className="pt-3 font-medium" colSpan={3}>
                    合計
                  </td>
                  <td className="pt-3 text-right font-display text-lg text-mint-deep">
                    {formatMoney(assignedAmount)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
