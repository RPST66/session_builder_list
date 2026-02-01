'use client'

import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import NavPills from '../components/NavPills'

type GroupType = 'duo' | 'stille' | 'tutor'

type Student = {
  id: string
  name: string
  klas: string | null
  group_type: GroupType | null
  is_active: boolean | null
  is_helper_pool: boolean | null
}

export default function StudentsPage() {
  const [students, setStudents] = useState<Student[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // per-row saving state
  const [saving, setSaving] = useState<Record<string, boolean>>({})
  const [savedAt, setSavedAt] = useState<Record<string, number>>({})
  const [rowError, setRowError] = useState<Record<string, string | null>>({})

  // bulk selection
  const [selected, setSelected] = useState<Record<string, boolean>>({})
  const selectedIds = Object.keys(selected).filter((id) => selected[id])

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
        .limit(1000)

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

  function toggleSelect(id: string, checked: boolean) {
    setSelected((prev) => ({ ...prev, [id]: checked }))
  }

  function clearSelection() {
    setSelected({})
  }

  async function refreshRow(studentId: string) {
    const { data } = await supabase
      .from('students')
      .select('id,name,klas,group_type,is_active,is_helper_pool')
      .eq('id', studentId)
      .single()

    if (data) {
      setStudents((prev) => prev.map((s) => (s.id === studentId ? (data as Student) : s)))
    }
  }

  async function updateRow(studentId: string, patch: Partial<Student>) {
    setStudents((prev) => prev.map((s) => (s.id === studentId ? { ...s, ...patch } : s)))

    setSaving((m) => ({ ...m, [studentId]: true }))
    setRowError((m) => ({ ...m, [studentId]: null }))

    const { error } = await supabase.from('students').update(patch).eq('id', studentId)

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
      prev.map((s) => (selectedIds.includes(s.id) ? { ...s, group_type: nextGroup } : s))
    )

    const { error } = await supabase.from('students').update({ group_type: nextGroup }).in('id', selectedIds)

    if (error) {
      alert(error.message)
      return
    }

    clearSelection()
  }

  async function bulkToggleActive(nextActive: boolean) {
    if (selectedIds.length === 0) return

    setStudents((prev) =>
      prev.map((s) => (selectedIds.includes(s.id) ? { ...s, is_active: nextActive } : s))
    )

    const { error } = await supabase.from('students').update({ is_active: nextActive }).in('id', selectedIds)

    if (error) {
      alert(error.message)
      await Promise.all(selectedIds.map((id) => refreshRow(id)))
      return
    }

    clearSelection()
  }

  return (
    <main className="min-h-screen bg-white p-6">
      {/* TOP BAR */}
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">LIST BOARD</h1>
        <NavPills />
      </header>

      <div className="mt-3 text-sm text-gray-600">
        {loading ? 'Loading…' : `Loaded ${total} students`}
      </div>

      {error && (
        <div className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* ADD STUDENT */}
      <form
        className="mt-4 flex flex-wrap items-end gap-3 rounded-lg border bg-gray-50 p-4"
        onSubmit={async (e) => {
          e.preventDefault()
          const form = e.currentTarget as HTMLFormElement
          const formData = new FormData(form)

          const name = formData.get('name') as string
          const klas = formData.get('klas') as string
          const group_type = formData.get('group_type') as GroupType
          const is_helper_pool = formData.get('is_helper_pool') === 'on'

          if (!name || !klas || !group_type) return

          const { data, error } = await supabase
            .from('students')
            .insert({
              name,
              klas,
              group_type,
              is_helper_pool,
              is_active: true,
            })
            .select()
            .single()

          if (error) {
            alert(error.message)
            return
          }

          setStudents((prev) => [data as Student, ...prev])
          form.reset()
        }}
      >
        <div>
          <label className="block text-xs text-gray-600">Name</label>
          <input name="name" required className="rounded-md border px-2 py-1" />
        </div>

        <div>
          <label className="block text-xs text-gray-600">Class</label>
          <input name="klas" required placeholder="4a" className="rounded-md border px-2 py-1" />
        </div>

        <div>
          <label className="block text-xs text-gray-600">Group</label>
          <select name="group_type" required className="rounded-md border px-2 py-1">
            <option value="">choose…</option>
            <option value="duo">duo</option>
            <option value="stille">stille</option>
            <option value="tutor">tutor</option>
          </select>
        </div>

        <label className="flex items-center gap-2 pb-1 text-sm">
          <input type="checkbox" name="is_helper_pool" />
          Helper pool
        </label>

        <button type="submit" className="rounded-md bg-black px-3 py-1.5 text-sm text-white">
          Add student
        </button>
      </form>

      {/* SELECTION BAR + BULK MOVE */}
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

      {/* TABLE */}
      <div className="mt-6 overflow-x-auto rounded-xl border">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-left">
            <tr>
              <th className="px-4 py-3">
                <input
                  type="checkbox"
                  onChange={(e) => {
                    const checked = e.target.checked
                    const map: Record<string, boolean> = {}
                    students.forEach((s) => {
                      if (s.is_active !== false) map[s.id] = checked
                    })
                    setSelected(map)
                  }}
                />
              </th>
              <th className="px-4 py-3">Active</th>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Class</th>
              <th className="px-4 py-3">Group</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>

          <tbody>
            {students.map((s) => {
              const isSaving = !!saving[s.id]
              const wasSaved = savedAt[s.id] && Date.now() - savedAt[s.id] < 2000
              const err = rowError[s.id]
              const active = s.is_active !== false

              return (
                <tr key={s.id} className={`border-t ${active ? '' : 'bg-gray-50 text-gray-500'}`}>
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      disabled={!active}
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
                      disabled={isSaving || !active}
                      onChange={(e) =>
                        updateRow(s.id, {
                          group_type: e.target.value as GroupType,
                        })
                      }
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
                    {isSaving && 'saving…'}
                    {!isSaving && wasSaved && 'saved'}
                    {!isSaving && err && <div className="text-xs text-red-700">{err}</div>}
                  </td>
                </tr>
              )
            })}

            {!loading && students.length === 0 && !error && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-gray-500">
                  No students found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </main>
  )
}