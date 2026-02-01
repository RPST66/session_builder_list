'use client'

import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabaseClient'
import NavPills from '../components/NavPills'

type Session = {
  id: string
  label: string
  created_at: string
}

type RawRow = {
  idx: number
  session_name: string
  k1: string | null
  k2: string | null
  k3: string | null
  k4: string | null
  k5: string | null
  k6: string | null
  k7: string | null
  k8: string | null
  k9: string | null
}

type DisplayRow = {
  idx: number
  session_name: string
  k1: string
  k2: string
  k3: string
  k4: string
  k5: string
  k6: string
  k7: string
  k8: string
  k9: string
}

function clean(v: string | null | undefined) {
  return (v ?? '').trim()
}

function isSilent(txt: string) {
  return txt.includes('(Stil)')
}

function isTutorLike(txt: string) {
  return txt.includes('(Tutor)') || txt.includes('(Tutée)') || txt.includes('(Helper)')
}

/**
 * Re-pack into strict groups:
 * - Klas 1 (k1): DUO/ALLEEN only
 * - Klas 2-4 (k2-k4): Tutor/Tutée/Helper only
 * - Klas 5-9 (k5-k9): Stil only
 */
function repackToGroupedClasses(rawRows: RawRow[], sessionLabel: string): DisplayRow[] {
  const activeCells: string[] = []
  for (const r of rawRows) {
    for (const k of ['k1', 'k2', 'k3', 'k4'] as const) {
      const v = clean(r[k])
      if (v) activeCells.push(v)
    }
  }

  const duoCells: string[] = []
  const tutorCells: string[] = []
  for (const t of activeCells) {
    if (isTutorLike(t)) tutorCells.push(t)
    else duoCells.push(t)
  }

  const silentCells: string[] = []
  for (const r of rawRows) {
    for (const k of ['k5', 'k6', 'k7', 'k8', 'k9'] as const) {
      const v = clean(r[k])
      if (v && isSilent(v)) silentCells.push(v)
    }
  }

  const rowsForDuo = duoCells.length
  const rowsForTutor = Math.ceil(tutorCells.length / 3)
  const rowsForSilent = Math.ceil(silentCells.length / 5)
  const n = Math.max(rawRows.length || 0, rowsForDuo, rowsForTutor, rowsForSilent)

  const out: DisplayRow[] = []
  for (let i = 0; i < n; i++) {
    out.push({
      idx: i + 1,
      session_name: sessionLabel,
      k1: duoCells[i] ?? '',
      k2: tutorCells[i * 3] ?? '',
      k3: tutorCells[i * 3 + 1] ?? '',
      k4: tutorCells[i * 3 + 2] ?? '',
      k5: silentCells[i * 5] ?? '',
      k6: silentCells[i * 5 + 1] ?? '',
      k7: silentCells[i * 5 + 2] ?? '',
      k8: silentCells[i * 5 + 3] ?? '',
      k9: silentCells[i * 5 + 4] ?? '',
    })
  }

  return out
}

function rowsToTsv(rows: DisplayRow[]) {
  const header = [
    'idx',
    'session_name',
    'Klas 1',
    'Klas 2',
    'Klas 3',
    'Klas 4',
    'Klas 5',
    'Klas 6',
    'Klas 7',
    'Klas 8',
    'Klas 9',
  ]
  const lines = [header.join('\t')]

  for (const r of rows) {
    lines.push(
      [
        r.idx,
        r.session_name,
        r.k1,
        r.k2,
        r.k3,
        r.k4,
        r.k5,
        r.k6,
        r.k7,
        r.k8,
        r.k9,
      ]
        .map((v) => String(v ?? '').replace(/\r?\n/g, ' '))
        .join('\t')
    )
  }

  return lines.join('\n')
}

function csvEscape(value: unknown) {
  const s = value == null ? '' : String(value)
  if (/[,"\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

function rowsToCsv(rows: DisplayRow[]) {
  const header = ['idx', 'session_name', 'k1', 'k2', 'k3', 'k4', 'k5', 'k6', 'k7', 'k8', 'k9']
  const lines = [header.join(',')]
  for (const r of rows) {
    lines.push(
      [
        csvEscape(r.idx),
        csvEscape(r.session_name),
        csvEscape(r.k1),
        csvEscape(r.k2),
        csvEscape(r.k3),
        csvEscape(r.k4),
        csvEscape(r.k5),
        csvEscape(r.k6),
        csvEscape(r.k7),
        csvEscape(r.k8),
        csvEscape(r.k9),
      ].join(',')
    )
  }
  return lines.join('\n')
}

export default function SessionsPage() {
  const [sessions, setSessions] = useState<Session[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [label, setLabel] = useState('')
  const [creating, setCreating] = useState(false)
  const [success, setSuccess] = useState<string | null>(null)

  const [selectedSession, setSelectedSession] = useState<Session | null>(null)
  const [rawRows, setRawRows] = useState<RawRow[]>([])
  const [layoutLoading, setLayoutLoading] = useState(false)
  const [layoutError, setLayoutError] = useState<string | null>(null)

  const [copyMsg, setCopyMsg] = useState<string | null>(null)

  async function loadSessions() {
    setLoading(true)
    setError(null)

    const { data, error } = await supabase
      .from('class_sessions')
      .select('id,label,created_at')
      .order('created_at', { ascending: false })

    if (error) {
      setError(error.message)
      setSessions([])
    } else {
      setSessions((data ?? []) as Session[])
    }

    setLoading(false)
  }

  useEffect(() => {
    loadSessions()
  }, [])

  async function loadLayoutsForSession(session: Session) {
    setSelectedSession(session)
    setLayoutLoading(true)
    setLayoutError(null)
    setRawRows([])
    setCopyMsg(null)

    // Security definer RPC
    const { data, error } = await supabase.rpc('get_layout_rows', {
      p_label: session.label,
    })

    if (error) {
      setLayoutError(error.message)
      setLayoutLoading(false)
      return
    }

    setRawRows((data ?? []) as RawRow[])
    setLayoutLoading(false)
  }

  function handleSelectSession(session: Session) {
    if (selectedSession?.id === session.id) {
      setSelectedSession(null)
      setRawRows([])
      setLayoutError(null)
      setLayoutLoading(false)
      setCopyMsg(null)
      return
    }
    loadLayoutsForSession(session)
  }

  async function createSession(e: FormEvent) {
    e.preventDefault()
    if (!label.trim()) return

    setCreating(true)
    setError(null)
    setSuccess(null)

    const { error } = await supabase.rpc('rebuild_session', {
      p_label: label.trim(),
    })

    if (error) {
      setError(error.message)
      setCreating(false)
      return
    }

    setSuccess(`Session "${label}" created successfully`)
    setLabel('')
    setCreating(false)
    await loadSessions()
  }

  const displayRows = useMemo(() => {
    if (!selectedSession) return []
    return repackToGroupedClasses(rawRows, selectedSession.label)
  }, [rawRows, selectedSession])

  const tsvText = useMemo(() => rowsToTsv(displayRows), [displayRows])
  const csvText = useMemo(() => rowsToCsv(displayRows), [displayRows])

  async function copyToClipboard() {
    if (!selectedSession || displayRows.length === 0) return
    setCopyMsg(null)

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(tsvText)
        setCopyMsg('Copied! Paste into Google Sheets.')
        window.setTimeout(() => setCopyMsg(null), 2500)
        return
      }
      throw new Error('Clipboard API not available')
    } catch {
      try {
        const ta = document.createElement('textarea')
        ta.value = tsvText
        ta.style.position = 'fixed'
        ta.style.left = '-9999px'
        ta.style.top = '0'
        document.body.appendChild(ta)
        ta.focus()
        ta.select()
        const ok = document.execCommand('copy')
        document.body.removeChild(ta)

        if (ok) {
          setCopyMsg('Copied! Paste into Google Sheets.')
          window.setTimeout(() => setCopyMsg(null), 2500)
        } else {
          setCopyMsg('Copy failed in this browser. Use Download CSV.')
          window.setTimeout(() => setCopyMsg(null), 3000)
        }
      } catch {
        setCopyMsg('Copy failed in this browser. Use Download CSV.')
        window.setTimeout(() => setCopyMsg(null), 3000)
      }
    }
  }

  function downloadCsv() {
    if (!selectedSession || displayRows.length === 0) return
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${selectedSession.label}.csv`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }

  return (
    <main className="min-h-screen bg-white p-6">
      {/* TOP BAR */}
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">LIST BOARD</h1>
        <NavPills />
      </header>

      {/* CREATE SESSION */}
      <form
        onSubmit={createSession}
        className="mt-6 flex flex-wrap items-end gap-3 rounded-lg border bg-gray-50 p-4"
      >
        <div>
          <label className="block text-xs text-gray-600">Session label</label>
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="SESSIE 03"
            className="rounded-md border px-2 py-1"
            required
          />
        </div>

        <button
          type="submit"
          disabled={creating}
          className="rounded-md bg-black px-4 py-1.5 text-sm text-white disabled:opacity-50"
        >
          {creating ? 'Creating…' : 'Create session'}
        </button>
      </form>

      {error && (
        <div className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {success && (
        <div className="mt-4 rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-700">
          {success}
        </div>
      )}

      {/* SESSION LIST */}
      <div className="mt-6 overflow-x-auto rounded-xl border">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-left">
            <tr>
              <th className="px-4 py-3">Label</th>
              <th className="px-4 py-3">Created</th>
            </tr>
          </thead>
          <tbody>
            {sessions.map((s) => {
              const isSelected = selectedSession?.id === s.id
              return (
                <tr key={s.id} className="border-t">
                  <td className="px-4 py-3 font-medium">
                    <button
                      type="button"
                      onClick={() => handleSelectSession(s)}
                      className={`text-left underline underline-offset-2 ${
                        isSelected ? 'font-semibold' : ''
                      }`}
                      title="Click to load class layouts"
                    >
                      {s.label}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {new Date(s.created_at).toLocaleString()}
                  </td>
                </tr>
              )
            })}

            {!loading && sessions.length === 0 && (
              <tr>
                <td colSpan={2} className="px-4 py-6 text-gray-500">
                  No sessions found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {loading && <div className="mt-4 text-sm text-gray-600">Loading sessions…</div>}

      {/* LAYOUT TABLE */}
      {selectedSession && (
        <section className="mt-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm font-medium">
              {selectedSession.label}{' '}
              <span className="ml-2 text-xs text-gray-500">
                Created: {new Date(selectedSession.created_at).toLocaleString()}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={copyToClipboard}
                disabled={displayRows.length === 0}
                className="rounded-full border px-4 py-2 text-sm font-medium hover:bg-gray-50 disabled:opacity-50"
              >
                Copy to clipboard
              </button>

              <button
                type="button"
                onClick={downloadCsv}
                disabled={displayRows.length === 0}
                className="rounded-full border px-4 py-2 text-sm font-medium hover:bg-gray-50 disabled:opacity-50"
              >
                Download CSV
              </button>
            </div>
          </div>

          {copyMsg && (
            <div className="mt-3 rounded-md border bg-gray-50 p-2 text-sm text-gray-700">
              {copyMsg}
            </div>
          )}

          {layoutLoading && <div className="mt-3 text-sm text-gray-600">Loading layout…</div>}

          {layoutError && (
            <div className="mt-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {layoutError}
            </div>
          )}

          {!layoutLoading && !layoutError && displayRows.length > 0 && (
            <div className="mt-4 overflow-x-auto rounded-xl border">
              <table className="min-w-full text-xs">
                <thead className="bg-gray-50 text-left">
                  <tr>
                    <th className="px-3 py-2 w-14">idx</th>
                    <th className="px-3 py-2">session</th>
                    <th className="px-3 py-2">Klas 1</th>
                    <th className="px-3 py-2">Klas 2</th>
                    <th className="px-3 py-2">Klas 3</th>
                    <th className="px-3 py-2">Klas 4</th>
                    <th className="px-3 py-2">Klas 5</th>
                    <th className="px-3 py-2">Klas 6</th>
                    <th className="px-3 py-2">Klas 7</th>
                    <th className="px-3 py-2">Klas 8</th>
                    <th className="px-3 py-2">Klas 9</th>
                  </tr>
                </thead>

                <tbody>
                  {displayRows.map((r) => (
                    <tr key={`${r.session_name}-${r.idx}`} className="border-t align-top">
                      <td className="px-3 py-2 text-gray-600">{r.idx}</td>
                      <td className="px-3 py-2 text-gray-600">{r.session_name}</td>
                      <td className="px-3 py-2 whitespace-pre-wrap">{r.k1}</td>
                      <td className="px-3 py-2 whitespace-pre-wrap">{r.k2}</td>
                      <td className="px-3 py-2 whitespace-pre-wrap">{r.k3}</td>
                      <td className="px-3 py-2 whitespace-pre-wrap">{r.k4}</td>
                      <td className="px-3 py-2 whitespace-pre-wrap">{r.k5}</td>
                      <td className="px-3 py-2 whitespace-pre-wrap">{r.k6}</td>
                      <td className="px-3 py-2 whitespace-pre-wrap">{r.k7}</td>
                      <td className="px-3 py-2 whitespace-pre-wrap">{r.k8}</td>
                      <td className="px-3 py-2 whitespace-pre-wrap">{r.k9}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {!layoutLoading && !layoutError && displayRows.length === 0 && (
            <div className="mt-3 text-sm text-gray-600">No rows returned.</div>
          )}
        </section>
      )}
    </main>
  )
}
