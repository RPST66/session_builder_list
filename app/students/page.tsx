'use client'

import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import NavPills from '../components/NavPills' // ✅ add menu

type GroupType = 'duo' | 'stille' | 'tutor'

type Student = {
  id: string
  name: string
  klas: string | null
  group_type: GroupType | null
  is_active: boolean | null
  is_helper_pool: boolean | null
}

type ImportRow = {
  name: string
  klas: string
  group_type: GroupType
  is_helper_pool: boolean
  is_active: boolean
}

export default function StudentsPage() {
  const [students, setStudents] = useState<Student[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // per-row saving state
  const [saving, setSaving] = useState<Record<string, boolean>>({})
  const [savedAt, setSavedAt] = useState<Record<string, number>>({})
  const [rowError, setRowError] = useState<Record<string, string | null>>({})

  // bulk selection (active list only)
  const [selected, setSelected] = useState<Record<string, boolean>>({})
  const selectedIds = Object.keys(selected).filter((id) => selected[id])

  // Search + class filter
  const [search, setSearch] = useState('')
  const [selectedClass, setSelectedClass] = useState<string>('ALL')

  // Inactive panel
  const [showInactive, setShowInactive] = useState(false)

  // Import UI state
  const [importOpen, setImportOpen] = useState(false)
  const [importClass, setImportClass] = useState('')
  const [importGroupType, setImportGroupType] = useState<GroupType>('duo')
  const [importHelperPool, setImportHelperPool] = useState(false)
  const [importActive, setImportActive] = useState(true)
  const [importText, setImportText] = useState('')
  const [importBusy, setImportBusy] = useState(false)
  const [importMsg, setImportMsg] = useState<string | null>(null)
  const [importErr, setImportErr] = useState<string | null>(null)

  useEffect(() => {
    let alive = true

    ;(async () => {
      setLoading(true)
      setError(null)

      const { data, error } = await supabase
        .from('students')
        .select('id,name,klas,group_type,is_active,is_helper_pool')
        .order('is_active', { ascending: false })
        .order('klas', { ascending: true, nullsFirst: false })
        .order('name', { ascending: true })
        .limit(5000)

      if (!alive) return

      if (error) {
        setError(error.message)
        setStudents([])
      } else {
        setStudents((data ?? []) as Student[])
      }

      setLoading(false)
    })()

    return () => {
      alive = false
    }
  }, [])

  const total = useMemo(() => students.length, [students])

  const classes = useMemo(() => {
    const set = new Set<string>()
    for (const s of students) {
      const k = (s.klas ?? '').trim()
      if (k) set.add(k)
    }
    return Array.from(set).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true })
    )
  }, [students])

  function clearSelection() {
    setSelected({})
  }

  function toggleSelect(id: string, checked: boolean) {
    setSelected((prev) => ({ ...prev, [id]: checked }))
  }

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase()
    return students.filter((s) => {
      const inClass =
        selectedClass === 'ALL'
          ? true
          : (s.klas ?? '').trim() === selectedClass
      const inSearch = !q
        ? true
        : (s.name ?? '').toLowerCase().includes(q) ||
          (s.klas ?? '').toLowerCase().includes(q)
      return inClass && inSearch
    })
  }, [students, search, selectedClass])

  const activeStudents = useMemo(
    () => filteredStudents.filter((s) => s.is_active !== false),
    [filteredStudents]
  )

  const inactiveStudents = useMemo(
    () => filteredStudents.filter((s) => s.is_active === false),
    [filteredStudents]
  )

  async function refreshRow(studentId: string) {
    const { data } = await supabase
      .from('students')
      .select('id,name,klas,group_type,is_active,is_helper_pool')
      .eq('id', studentId)
      .single()

    if (data) {
      setStudents((prev) =>
        prev.map((s) => (s.id === studentId ? (data as Student) : s))
      )
    }
  }

  async function updateRow(studentId: string, patch: Partial<Student>) {
    setStudents((prev) =>
      prev.map((s) => (s.id === studentId ? { ...s, ...patch } : s))
    )

    setSaving((m) => ({ ...m, [studentId]: true }))
    setRowError((m) => ({ ...m, [studentId]: null }))

    const { error } = await supabase
      .from('students')
      .update(patch)
      .eq('id', studentId)

    if (error) {
      setRowError((m) => ({ ...m, [studentId]: error.message }))
      await refreshRow(studentId)
    } else {
      setSavedAt((m) => ({ ...m, [studentId]: Date.now() }))
    }

    setSaving((m) => ({ ...m, [studentId]: false }))
  }

  async function bulkMoveGroup(nextGroup: GroupType) {
    if (selectedIds.length === 0) return

    setStudents((prev) =>
      prev.map((s) =>
        selectedIds.includes(s.id) ? { ...s, group_type: nextGroup } : s
      )
    )

    const { error } = await supabase
      .from('students')
      .update({ group_type: nextGroup })
      .in('id', selectedIds)

    if (error) {
      alert(error.message)
      await Promise.all(selectedIds.map((id) => refreshRow(id)))
      return
    }

    clearSelection()
  }

  async function bulkToggleActive(nextActive: boolean) {
    if (selectedIds.length === 0) return

    setStudents((prev) =>
      prev.map((s) =>
        selectedIds.includes(s.id) ? { ...s, is_active: nextActive } : s
      )
    )

    const { error } = await supabase
      .from('students')
      .update({ is_active: nextActive })
      .in('id', selectedIds)

    if (error) {
      alert(error.message)
      await Promise.all(selectedIds.map((id) => refreshRow(id)))
      return
    }

    clearSelection()
  }

  // ---------- Import helpers ----------
  function normalizeName(s: string) {
    return s.replace(/\s+/g, ' ').trim()
  }

  function parseImportTextToRows(text: string, klas: string): ImportRow[] {
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)

    const rows: ImportRow[] = []

    for (const line of lines) {
      const parts = line.includes(';')
        ? line.split(';').map((p) => p.trim())
        : line.includes(',')
        ? line.split(',').map((p) => p.trim())
        : [line]

      if (parts.length >= 2) {
        const name = normalizeName(parts[0] ?? '')
        const klas2 = normalizeName(parts[1] ?? klas)
        const gt = (parts[2] ?? importGroupType) as GroupType
        const hp = (parts[3] ?? '').toLowerCase()
        const ia = (parts[4] ?? '').toLowerCase()

        if (!name) continue

        rows.push({
          name,
          klas: klas2 || klas,
          group_type:
            gt === 'duo' || gt === 'stille' || gt === 'tutor'
              ? gt
              : importGroupType,
          is_helper_pool:
            hp === 'true' || hp === '1' || hp === 'yes' || hp === 'on'
              ? true
              : importHelperPool,
          is_active:
            ia === 'false' || ia === '0' || ia === 'no' ? false : importActive,
        })
      } else {
        const name = normalizeName(line)
        if (!name) continue
        rows.push({
          name,
          klas,
          group_type: importGroupType,
          is_helper_pool: importHelperPool,
          is_active: importActive,
        })
      }
    }

    const seen = new Set<string>()
    return rows.filter((r) => {
      const key = `${r.klas}__${r.name}`.toLowerCase()
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
  }

  async function importClassNow() {
    const klas = normalizeName(importClass)
    if (!klas) {
      setImportErr('Please fill in the class (e.g. 4a).')
      return
    }

    const rows = parseImportTextToRows(importText, klas)
    if (rows.length === 0) {
      setImportErr('No students found in the import text.')
      return
    }

    setImportBusy(true)
    setImportErr(null)
    setImportMsg(null)

    const payload = rows.map((r) => ({
      name: r.name,
      klas: r.klas,
      group_type: r.group_type,
      is_helper_pool: r.is_helper_pool,
      is_active: r.is_active,
    }))

    const { data, error } = await supabase.from('students').insert(payload).select()

    if (error) {
      setImportErr(error.message)
      setImportBusy(false)
      return
    }

    const inserted = (data ?? []) as Student[]

    setStudents((prev) => {
      const merged = [...inserted, ...prev]
      return merged.sort((a, b) => {
        const aa = a.is_active === false ? 0 : 1
        const bb = b.is_active === false ? 0 : 1
        if (aa !== bb) return bb - aa
        const ak = (a.klas ?? '').localeCompare(b.klas ?? '', undefined, {
          numeric: true,
        })
        if (ak !== 0) return ak
        return (a.name ?? '').localeCompare(b.name ?? '')
      })
    })

    setImportMsg(`Imported ${inserted.length} students into class ${klas}.`)
    setImportBusy(false)
    setImportText('')
  }

  async function handleImportFile(file: File) {
    setImportErr(null)
    setImportMsg(null)

    const text = await file.text()
    let cleaned = text
    const firstLine = text.split(/\r?\n/)[0]?.toLowerCase() ?? ''
    if (
      firstLine.includes('name') &&
      (firstLine.includes('klas') || firstLine.includes('class'))
    ) {
      cleaned = text.split(/\r?\n/).slice(1).join('\n')
    }
    setImportText(cleaned)
    setImportOpen(true)
  }

  return (
    <main className="min-h-screen bg-white p-6">
      {/* ✅ TOP BAR WITH MENU */}
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Students</h1>
        <NavPills />
      </header>

      <div className="mt-2 text-sm text-gray-600">
        {loading ? 'Loading…' : `Loaded ${total} students`}
      </div>

      {error && (
        <div className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* SEARCH + CLASS FILTER + IMPORT */}
      <div className="mt-5 flex flex-col gap-3 rounded-xl border bg-gray-50 p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs text-gray-600">Search</label>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Type a name…"
              className="w-64 rounded-md border px-2 py-1"
            />
          </div>

          <div>
            <label className="block text-xs text-gray-600">Class</label>
            <select
              value={selectedClass}
              onChange={(e) => {
                setSelectedClass(e.target.value)
                clearSelection()
              }}
              className="rounded-md border px-2 py-1"
            >
              <option value="ALL">All classes</option>
              {classes.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setImportOpen((v) => !v)}
              className="rounded-md bg-black px-3 py-1.5 text-sm text-white"
            >
              {importOpen ? 'Close import' : 'Import class'}
            </button>

            <label className="cursor-pointer rounded-md border bg-white px-3 py-1.5 text-sm">
              Import CSV…
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) handleImportFile(f)
                  e.currentTarget.value = ''
                }}
              />
            </label>

            <button
              type="button"
              onClick={() => setShowInactive((v) => !v)}
              className="rounded-md border bg-white px-3 py-1.5 text-sm"
              title="Show/hide deactivated students"
            >
              {showInactive ? 'Hide inactive' : `Inactive (${inactiveStudents.length})`}
            </button>
          </div>
        </div>

        {/* IMPORT PANEL */}
        {importOpen && (
          <div className="rounded-lg border bg-white p-4">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-xs text-gray-600">Class to import</label>
                <input
                  value={importClass}
                  onChange={(e) => setImportClass(e.target.value)}
                  placeholder="e.g. 4a"
                  className="rounded-md border px-2 py-1"
                />
              </div>

              <div>
                <label className="block text-xs text-gray-600">Default group</label>
                <select
                  value={importGroupType}
                  onChange={(e) => setImportGroupType(e.target.value as GroupType)}
                  className="rounded-md border px-2 py-1"
                >
                  <option value="duo">duo</option>
                  <option value="stille">stille</option>
                  <option value="tutor">tutor</option>
                </select>
              </div>

              <label className="flex items-center gap-2 pb-1 text-sm">
                <input
                  type="checkbox"
                  checked={importHelperPool}
                  onChange={(e) => setImportHelperPool(e.target.checked)}
                />
                Helper pool
              </label>

              <label className="flex items-center gap-2 pb-1 text-sm">
                <input
                  type="checkbox"
                  checked={importActive}
                  onChange={(e) => setImportActive(e.target.checked)}
                />
                Active
              </label>

              <button
                type="button"
                disabled={importBusy}
                onClick={importClassNow}
                className="ml-auto rounded-md bg-black px-4 py-1.5 text-sm text-white disabled:opacity-50"
              >
                {importBusy ? 'Importing…' : 'Import students'}
              </button>
            </div>

            <div className="mt-3">
              <label className="block text-xs text-gray-600">
                Paste students (one per line) or CSV rows (name,klas,group_type,is_helper_pool,is_active)
              </label>
              <textarea
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                rows={8}
                className="mt-1 w-full rounded-md border p-2 text-sm"
                placeholder={`Example:\nJan Jansen\nPiet Pieters\n\nOr CSV:\nJan Jansen,4a,duo,false,true`}
              />
              <div className="mt-2 text-xs text-gray-600">
                Preview: {parseImportTextToRows(importText, normalizeName(importClass || 'x')).length} row(s)
              </div>

              {importErr && (
                <div className="mt-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {importErr}
                </div>
              )}
              {importMsg && (
                <div className="mt-3 rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-700">
                  {importMsg}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* SELECTION BAR + BULK MOVE (active only) */}
      {selectedIds.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-md border bg-blue-50 p-3 text-sm">
          <strong>{selectedIds.length}</strong> students selected

          <select
            className="rounded-md border px-2 py-1"
            defaultValue=""
            onChange={(e) => {
              const value = e.target.value as GroupType
              if (value) bulkMoveGroup(value)
            }}
          >
            <option value="">Move to…</option>
            <option value="duo">duo</option>
            <option value="stille">stille</option>
            <option value="tutor">tutor</option>
          </select>

          <button onClick={() => bulkToggleActive(true)} className="rounded-md border px-2 py-1">
            Activate
          </button>

          <button onClick={() => bulkToggleActive(false)} className="rounded-md border px-2 py-1">
            Deactivate
          </button>

          <button onClick={clearSelection} className="underline">
            clear
          </button>
        </div>
      )}

      {/* ACTIVE TABLE */}
      <div className="mt-6 overflow-x-auto rounded-xl border">
        <div className="border-b bg-gray-50 px-4 py-2 text-sm font-medium">
          Active students ({activeStudents.length})
        </div>

        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-left">
            <tr>
              <th className="px-4 py-3">#</th>
              <th className="px-4 py-3">
                <input
                  type="checkbox"
                  onChange={(e) => {
                    const checked = e.target.checked
                    const map: Record<string, boolean> = {}
                    activeStudents.forEach((s) => (map[s.id] = checked))
                    setSelected(map)
                  }}
                />
              </th>
              <th className="px-4 py-3">Active</th>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Class</th>
              <th className="px-4 py-3">Group</th>
              <th className="px-4 py-3">Helper pool</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>

          <tbody>
            {activeStudents.map((s, idx) => {
              const isSaving = !!saving[s.id]
              const wasSaved = savedAt[s.id] && Date.now() - savedAt[s.id] < 2000
              const err = rowError[s.id]
              const active = s.is_active !== false

              return (
                <tr key={s.id} className="border-t">
                  <td className="px-4 py-3 text-gray-500">{idx + 1}</td>

                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={!!selected[s.id]}
                      onChange={(e) => toggleSelect(s.id, e.target.checked)}
                    />
                  </td>

                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={active}
                      disabled={isSaving}
                      onChange={(e) => updateRow(s.id, { is_active: e.target.checked })}
                    />
                  </td>

                  <td className="px-4 py-3">{s.name}</td>
                  <td className="px-4 py-3">{s.klas ?? ''}</td>

                  <td className="px-4 py-3">
                    <select
                      className="rounded-md border px-2 py-1"
                      value={s.group_type ?? ''}
                      disabled={isSaving}
                      onChange={(e) => updateRow(s.id, { group_type: e.target.value as GroupType })}
                    >
                      <option value="" disabled>
                        choose…
                      </option>
                      <option value="duo">duo</option>
                      <option value="stille">stille</option>
                      <option value="tutor">tutor</option>
                    </select>
                  </td>

                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={!!s.is_helper_pool}
                      disabled={isSaving}
                      onChange={(e) => updateRow(s.id, { is_helper_pool: e.target.checked })}
                      title="Helper pool"
                    />
                  </td>

                  <td className="px-4 py-3">
                    {isSaving && 'saving…'}
                    {!isSaving && wasSaved && 'saved'}
                    {!isSaving && err && <div className="text-red-700 text-xs">{err}</div>}
                  </td>
                </tr>
              )
            })}

            {!loading && activeStudents.length === 0 && !error && (
              <tr>
                <td colSpan={8} className="px-4 py-6 text-gray-500">
                  No active students found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* INACTIVE TABLE */}
      {showInactive && (
        <div className="mt-6 overflow-x-auto rounded-xl border">
          <div className="border-b bg-gray-50 px-4 py-2 text-sm font-medium">
            Inactive students ({inactiveStudents.length})
          </div>

          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-left">
              <tr>
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">Active</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Class</th>
                <th className="px-4 py-3">Group</th>
                <th className="px-4 py-3">Helper pool</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>

            <tbody>
              {inactiveStudents.map((s, idx) => {
                const isSaving = !!saving[s.id]
                const wasSaved = savedAt[s.id] && Date.now() - savedAt[s.id] < 2000
                const err = rowError[s.id]

                return (
                  <tr key={s.id} className="border-t bg-gray-50 text-gray-600">
                    <td className="px-4 py-3 text-gray-500">{idx + 1}</td>

                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={false}
                        disabled={isSaving}
                        onChange={(e) => updateRow(s.id, { is_active: e.target.checked })}
                      />
                    </td>

                    <td className="px-4 py-3">{s.name}</td>
                    <td className="px-4 py-3">{s.klas ?? ''}</td>

                    <td className="px-4 py-3">
                      <select
                        className="rounded-md border px-2 py-1"
                        value={s.group_type ?? ''}
                        disabled={isSaving}
                        onChange={(e) => updateRow(s.id, { group_type: e.target.value as GroupType })}
                      >
                        <option value="" disabled>
                          choose…
                        </option>
                        <option value="duo">duo</option>
                        <option value="stille">stille</option>
                        <option value="tutor">tutor</option>
                      </select>
                    </td>

                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={!!s.is_helper_pool}
                        disabled={isSaving}
                        onChange={(e) => updateRow(s.id, { is_helper_pool: e.target.checked })}
                        title="Helper pool"
                      />
                    </td>

                    <td className="px-4 py-3">
                      {isSaving && 'saving…'}
                      {!isSaving && wasSaved && 'saved'}
                      {!isSaving && err && <div className="text-red-700 text-xs">{err}</div>}
                    </td>
                  </tr>
                )
              })}

              {!loading && inactiveStudents.length === 0 && !error && (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-gray-500">
                    No inactive students found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </main>
  )
}
