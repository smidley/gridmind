import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { apiFetch } from '../hooks/useApi'

const TRIGGER_TYPES = [
  { value: 'time', label: 'Time of Day' },
  { value: 'soc', label: 'Battery SOC (%)' },
  { value: 'load', label: 'Home Load (W)' },
  { value: 'solar', label: 'Solar Power (W)' },
  { value: 'grid_power', label: 'Grid Power (W)' },
  { value: 'grid_status', label: 'Grid Status' },
  { value: 'grid_clean_pct', label: 'Grid Clean Energy (%)' },
  { value: 'grid_fossil_pct', label: 'Grid Fossil Energy (%)' },
]

const ACTION_TYPES = [
  { value: 'set_mode', label: 'Set Operation Mode' },
  { value: 'set_reserve', label: 'Set Backup Reserve' },
  { value: 'set_storm_mode', label: 'Set Storm Mode' },
  { value: 'set_grid_charging', label: 'Set Grid Charging' },
  { value: 'set_export_rule', label: 'Set Export Rule' },
  { value: 'ev_charge_start', label: 'Start EV Charging' },
  { value: 'ev_charge_stop', label: 'Stop EV Charging' },
  { value: 'ev_set_amps', label: 'Set EV Charge Amps' },
  { value: 'notify', label: 'Send Notification' },
]

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']

// Default config for a freshly-selected trigger type.
function defaultConfigFor(type: string): any {
  switch (type) {
    case 'time':
      return { time: '08:00', days: [...DAYS] }
    case 'soc':
      return { operator: '<=', value: 20 }
    case 'load':
      return { operator: '>=', value: 5000 }
    case 'solar':
      return { operator: '>=', value: 1000 }
    case 'grid_power':
      return { operator: '>=', value: 3000 }
    case 'grid_status':
      return { status: 'islanded' }
    case 'grid_clean_pct':
      return { operator: '>=', value: 50 }
    case 'grid_fossil_pct':
      return { operator: '>=', value: 50 }
    default:
      return {}
  }
}

// Stable per-trigger id generator. Used only as a React key and stripped from
// the submit payload — never persisted to the backend.
let _tid = 0
const nextTriggerId = () => `t${++_tid}`

interface TriggerItem {
  id: string
  type: string
  config: any
}

interface ExistingRule {
  id: number
  name: string
  description?: string | null
  trigger_type: string
  trigger_config: any
  triggers?: { type: string; config: any }[] | null
  trigger_logic?: string | null
  actions: any[]
  enabled?: boolean
  priority?: number
}

interface Props {
  onCreated: () => void
  onCancel: () => void
  existingRule?: ExistingRule
}

// Editor for a single trigger's config — shared by every trigger row so the
// AND/OR list and a single trigger render identically.
function TriggerConfigEditor({
  type,
  config,
  onChange,
}: {
  type: string
  config: any
  onChange: (next: any) => void
}) {
  if (type === 'time') {
    return (
      <div className="flex gap-3 items-center">
        <input
          type="time"
          className="input"
          value={config.time || '08:00'}
          onChange={(e) => onChange({ ...config, time: e.target.value })}
        />
        <div className="flex gap-1">
          {DAYS.map((day) => (
            <button
              key={day}
              className={`w-8 h-8 rounded text-xs font-medium ${
                config.days?.includes(day)
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-800 text-slate-500'
              }`}
              onClick={() => {
                const days = config.days || []
                onChange({
                  ...config,
                  days: days.includes(day)
                    ? days.filter((d: string) => d !== day)
                    : [...days, day],
                })
              }}
            >
              {day.charAt(0).toUpperCase()}
            </button>
          ))}
        </div>
      </div>
    )
  }

  if (['soc', 'load', 'solar', 'grid_power', 'grid_clean_pct', 'grid_fossil_pct'].includes(type)) {
    const unit = type === 'soc' || type === 'grid_clean_pct' || type === 'grid_fossil_pct' ? '%' : 'W'
    return (
      <div className="flex gap-2 items-center">
        <select
          className="select w-24"
          value={config.operator || '>='}
          onChange={(e) => onChange({ ...config, operator: e.target.value })}
        >
          <option value=">=">{'>='}</option>
          <option value="<=">{'<='}</option>
          <option value=">">{'>'}</option>
          <option value="<">{'<'}</option>
          <option value="==">{'='}</option>
        </select>
        <input
          type="number"
          className="input w-32"
          value={config.value || 0}
          onChange={(e) => onChange({ ...config, value: Number(e.target.value) })}
        />
        <span className="text-sm text-slate-500">{unit}</span>
      </div>
    )
  }

  if (type === 'grid_status') {
    return (
      <select
        className="select w-full"
        value={config.status || 'islanded'}
        onChange={(e) => onChange({ status: e.target.value })}
      >
        <option value="islanded">Grid Down (Islanded)</option>
        <option value="connected">Grid Connected</option>
      </select>
    )
  }

  return null
}

export default function RuleBuilder({ onCreated, onCancel, existingRule }: Props) {
  const isEdit = !!existingRule
  const [name, setName] = useState(existingRule?.name ?? '')

  // Triggers: prefer the compound list; fall back to the legacy single
  // trigger so editing an old rule shows exactly one trigger.
  const [triggers, setTriggers] = useState<TriggerItem[]>(() => {
    if (existingRule?.triggers && existingRule.triggers.length > 0) {
      return existingRule.triggers.map((t) => ({ id: nextTriggerId(), type: t.type, config: t.config ?? {} }))
    }
    if (existingRule?.trigger_type) {
      return [{ id: nextTriggerId(), type: existingRule.trigger_type, config: existingRule.trigger_config ?? {} }]
    }
    return [{ id: nextTriggerId(), type: 'time', config: defaultConfigFor('time') }]
  })
  const [triggerLogic, setTriggerLogic] = useState<'AND' | 'OR'>(
    (existingRule?.trigger_logic as 'AND' | 'OR') ?? 'AND'
  )

  const [actions, setActions] = useState<any[]>(
    existingRule?.actions ?? [{ type: 'set_mode', value: 'self_consumption' }]
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const addTrigger = () => {
    setTriggers((prev) => [...prev, { id: nextTriggerId(), type: 'soc', config: defaultConfigFor('soc') }])
  }

  const removeTrigger = (index: number) => {
    setTriggers((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== index)))
  }

  const changeTriggerType = (index: number, type: string) => {
    setTriggers((prev) =>
      prev.map((t, i) => (i === index ? { ...t, type, config: defaultConfigFor(type) } : t))
    )
  }

  const changeTriggerConfig = (index: number, config: any) => {
    setTriggers((prev) => prev.map((t, i) => (i === index ? { ...t, config } : t)))
  }

  const addAction = () => {
    setActions([...actions, { type: 'notify', message: 'Alert from GridMind' }])
  }

  const removeAction = (index: number) => {
    setActions(actions.filter((_, i) => i !== index))
  }

  const updateAction = (index: number, field: string, value: any) => {
    const updated = [...actions]
    updated[index] = { ...updated[index], [field]: value }
    setActions(updated)
  }

  const handleSave = async () => {
    if (!name.trim()) {
      setError('Rule name is required')
      return
    }
    setSaving(true)
    setError('')

    // Submit compound triggers[] + trigger_logic. The local-only `id` is
    // stripped — the API expects each trigger as {type, config}. The first
    // trigger is also sent as the legacy single-trigger pair for back-compat.
    const triggerPayload = triggers.map((t) => ({ type: t.type, config: t.config }))
    const first = triggerPayload[0]
    const payload: any = {
      name,
      trigger_type: first.type,
      trigger_config: first.config,
      triggers: triggerPayload,
      trigger_logic: triggers.length > 1 ? triggerLogic : 'AND',
      actions,
    }

    try {
      if (isEdit && existingRule) {
        await apiFetch(`/rules/${existingRule.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        })
      } else {
        await apiFetch('/rules', {
          method: 'POST',
          body: JSON.stringify({ ...payload, enabled: true }),
        })
      }
      onCreated()
    } catch (e: any) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="card">
      <h3 className="text-lg font-semibold mb-4">{isEdit ? 'Edit Automation Rule' : 'New Automation Rule'}</h3>

      {error && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 mb-4 text-sm text-red-400">
          {error}
        </div>
      )}

      {/* Rule Name */}
      <div className="mb-4">
        <label className="block text-sm text-slate-400 mb-1">Rule Name</label>
        <input
          type="text"
          className="input w-full"
          placeholder="e.g., Peak Hours - Self Powered"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>

      {/* Triggers */}
      <div className="mb-4">
        <label className="block text-sm text-slate-400 mb-1">When (Triggers)</label>

        {/* AND/OR selector — only meaningful with 2+ triggers */}
        {triggers.length > 1 && (
          <div className="flex gap-1 mb-3">
            {(['AND', 'OR'] as const).map((mode) => (
              <button
                key={mode}
                onClick={() => setTriggerLogic(mode)}
                className={`px-3 py-1 rounded text-xs font-medium ${
                  triggerLogic === mode
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {mode === 'AND' ? 'Match ALL (AND)' : 'Match ANY (OR)'}
              </button>
            ))}
          </div>
        )}

        {triggers.map((trigger, i) => (
          <div key={trigger.id} className="mb-3 rounded-lg border border-slate-800 p-3">
            <div className="flex gap-2 items-center mb-2">
              {triggers.length > 1 && (
                <span className="text-xs font-medium text-slate-500 w-10">
                  {i === 0 ? 'IF' : triggerLogic}
                </span>
              )}
              <select
                className="select flex-1"
                value={trigger.type}
                onChange={(e) => changeTriggerType(i, e.target.value)}
              >
                {TRIGGER_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
              {triggers.length > 1 && (
                <button
                  onClick={() => removeTrigger(i)}
                  className="p-1.5 text-slate-500 hover:text-red-400"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
            <TriggerConfigEditor
              type={trigger.type}
              config={trigger.config}
              onChange={(next) => changeTriggerConfig(i, next)}
            />
          </div>
        ))}

        <button onClick={addTrigger} className="btn-secondary text-sm flex items-center gap-1 mt-1">
          <Plus className="w-3.5 h-3.5" /> Add Trigger
        </button>
      </div>

      {/* Actions */}
      <div className="mb-4">
        <label className="block text-sm text-slate-400 mb-1">Then (Actions)</label>
        {actions.map((action, i) => (
          <div key={i} className="flex gap-2 items-center mb-2">
            <select
              className="select flex-1"
              value={action.type}
              onChange={(e) => updateAction(i, 'type', e.target.value)}
            >
              {ACTION_TYPES.map((a) => (
                <option key={a.value} value={a.value}>{a.label}</option>
              ))}
            </select>

            {action.type === 'set_mode' && (
              <select
                className="select w-44"
                value={action.value || 'self_consumption'}
                onChange={(e) => updateAction(i, 'value', e.target.value)}
              >
                <option value="self_consumption">Self-Powered</option>
                <option value="autonomous">Time-Based Control</option>
              </select>
            )}

            {action.type === 'set_reserve' && (
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  className="input w-20"
                  min={0}
                  max={100}
                  value={action.value || 20}
                  onChange={(e) => updateAction(i, 'value', Number(e.target.value))}
                />
                <span className="text-sm text-slate-500">%</span>
              </div>
            )}

            {action.type === 'notify' && (
              <input
                type="text"
                className="input flex-1"
                placeholder="Notification message"
                value={action.message || ''}
                onChange={(e) => updateAction(i, 'message', e.target.value)}
              />
            )}

            {action.type === 'set_storm_mode' && (
              <select
                className="select w-28"
                value={action.value ? 'true' : 'false'}
                onChange={(e) => updateAction(i, 'value', e.target.value === 'true')}
              >
                <option value="true">Enable</option>
                <option value="false">Disable</option>
              </select>
            )}

            {action.type === 'set_grid_charging' && (
              <select
                className="select w-28"
                value={action.value ? 'true' : 'false'}
                onChange={(e) => updateAction(i, 'value', e.target.value === 'true')}
              >
                <option value="true">Enable</option>
                <option value="false">Disable</option>
              </select>
            )}

            {action.type === 'set_export_rule' && (
              <select
                className="select w-36"
                value={action.value || 'pv_only'}
                onChange={(e) => updateAction(i, 'value', e.target.value)}
              >
                <option value="pv_only">Solar Only</option>
                <option value="battery_ok">Everything</option>
                <option value="never">No Export</option>
              </select>
            )}

            <button onClick={() => removeAction(i)} className="p-1.5 text-slate-500 hover:text-red-400">
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}

        <button onClick={addAction} className="btn-secondary text-sm flex items-center gap-1 mt-1">
          <Plus className="w-3.5 h-3.5" /> Add Action
        </button>
      </div>

      {/* Buttons */}
      <div className="flex gap-2 justify-end">
        <button onClick={onCancel} className="btn-secondary">Cancel</button>
        <button onClick={handleSave} disabled={saving} className="btn-primary">
          {saving ? 'Saving...' : isEdit ? 'Save Rule' : 'Create Rule'}
        </button>
      </div>
    </div>
  )
}
