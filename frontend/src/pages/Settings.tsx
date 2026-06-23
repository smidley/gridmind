import { useState, useEffect } from 'react'
import {
  ExternalLink,
  Check,
  AlertTriangle,
  Shield,
  Sliders,
  MapPin,
  Key,
  Search,
  Loader2,
  Sun,
  Activity,
  Zap,
  Brain,
  Trash2,
  Bell,
  Send,
  Download,
  HardDrive,
  Calendar,
  Plus,
  Trophy,
} from 'lucide-react'
import { useApi, apiFetch } from '../hooks/useApi'

/** A single solar array entry (issue #54: multiple arrays). */
interface SolarArrayInput {
  name: string
  capacity_kw: number
  tilt: number
  azimuth: number
}

const MAX_SOLAR_ARRAYS = 4

/**
 * Signed azimuth options shared by the single- and multi-array pickers.
 * Convention: South=0, East=-90, West=90, North=180.
 */
const SOLAR_AZIMUTH_OPTIONS: { value: number; label: string }[] = [
  { value: 0, label: 'South (0°) - most common' },
  { value: -45, label: 'South-East (-45°)' },
  { value: 45, label: 'South-West (45°)' },
  { value: -90, label: 'East (-90°)' },
  { value: 90, label: 'West (90°)' },
  { value: -135, label: 'North-East (-135°)' },
  { value: 135, label: 'North-West (135°)' },
  { value: 180, label: 'North (180°)' },
]

/** Inline component for app authentication configuration */
function AuthConfig() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const { data: authStatus, refetch } = useApi<any>('/app-auth/status')

  const saveAuth = async () => {
    setSaving(true); setError(''); setSuccess('')
    try {
      await apiFetch('/app-auth/set-password', { method: 'POST', body: JSON.stringify({ username, password }) })
      setSuccess('Login credentials saved. Authentication is now enabled.')
      setUsername(''); setPassword('')
      refetch()
    } catch (e: any) { setError(e.message) }
    finally { setSaving(false) }
  }

  const disableAuth = async () => {
    setSaving(true); setError(''); setSuccess('')
    try {
      await apiFetch('/app-auth/disable', { method: 'POST' })
      setSuccess('Authentication disabled')
      refetch()
    } catch (e: any) { setError(e.message) }
    finally { setSaving(false) }
  }

  return (
    <div className="space-y-3">
      {authStatus?.auth_enabled ? (
        <div className="flex items-center justify-between p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-400" />
            <span className="text-sm text-emerald-400 font-medium">Authentication enabled</span>
          </div>
          <button onClick={disableAuth} disabled={saving} className="flex items-center gap-1 text-xs text-red-400 hover:text-red-300">
            <Trash2 className="w-3 h-3" /> Disable
          </button>
        </div>
      ) : (
        <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
          <div className="flex items-center gap-2 mb-1">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            <span className="text-sm text-amber-400 font-medium">No authentication</span>
          </div>
          <p className="text-xs text-slate-500">Anyone with access to this URL can view and control your system.</p>
        </div>
      )}

      <p className="text-xs text-slate-500">Set a username and password to require login.</p>
      <div className="flex gap-2">
        <input
          type="text"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="Username"
          autoComplete="off"
          className="flex-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm"
        />
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
          autoComplete="new-password"
          className="flex-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm"
        />
        <button onClick={saveAuth} disabled={saving || !username || !password} className="btn-primary text-sm px-4">
          {saving ? 'Saving...' : authStatus?.auth_enabled ? 'Update' : 'Enable'}
        </button>
      </div>
      {error && <p className="text-xs text-red-400">{error}</p>}
      {success && <p className="text-xs text-emerald-400">{success}</p>}
    </div>
  )
}

/** Inline component for notification configuration */
function NotificationConfig() {
  const { data: config, refetch } = useApi<any>('/settings/notifications')
  const [smtpHost, setSmtpHost] = useState('')
  const [smtpPort, setSmtpPort] = useState('587')
  const [smtpUser, setSmtpUser] = useState('')
  const [smtpPass, setSmtpPass] = useState('')
  const [smtpFrom, setSmtpFrom] = useState('')
  const [email, setEmail] = useState('')
  const [webhookUrl, setWebhookUrl] = useState('')
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    if (config && !loaded) {
      setSmtpHost(config.smtp_host || '')
      setSmtpPort(String(config.smtp_port || 587))
      setSmtpUser(config.smtp_username || '')
      setSmtpFrom(config.smtp_from || '')
      setEmail(config.email || '')
      setWebhookUrl(config.webhook_url || '')
      setLoaded(true)
    }
  }, [config, loaded])

  const save = async () => {
    setSaving(true); setError(''); setSuccess('')
    try {
      await apiFetch('/settings/notifications', {
        method: 'POST',
        body: JSON.stringify({
          smtp_host: smtpHost, smtp_port: parseInt(smtpPort) || 587,
          smtp_username: smtpUser, smtp_password: smtpPass,
          smtp_from: smtpFrom, email, webhook_url: webhookUrl,
        }),
      })
      setSuccess('Notification settings saved')
      setSmtpPass('')
      refetch()
    } catch (e: any) { setError(e.message) }
    finally { setSaving(false) }
  }

  const test = async () => {
    setTesting(true); setError(''); setSuccess('')
    try {
      const result = await apiFetch('/settings/notifications/test', { method: 'POST' })
      const results = result.results || []
      const summary = results.map((r: any) => `${r.channel}: ${r.success ? 'OK' : 'Failed'}`).join(', ')
      setSuccess(`Test sent! ${summary}`)
    } catch (e: any) { setError(e.message) }
    finally { setTesting(false) }
  }

  return (
    <div className="space-y-4">
      {config?.configured && (
        <div className="flex items-center gap-2 p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
          <Check className="w-4 h-4 text-emerald-400" />
          <span className="text-sm text-emerald-400 font-medium">Notifications configured</span>
        </div>
      )}

      <div>
        <label className="text-xs text-slate-500 block mb-1">Webhook URL (Slack, Discord, or generic)</label>
        <input value={webhookUrl} onChange={(e) => setWebhookUrl(e.target.value)} placeholder="https://hooks.slack.com/..." className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm" />
      </div>

      <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
        <p className="text-xs text-slate-500 mb-3 font-medium">Email (SMTP)</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="text-[10px] text-slate-500">SMTP Host</label>
            <input value={smtpHost} onChange={(e) => setSmtpHost(e.target.value)} placeholder="smtp.gmail.com" className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="text-[10px] text-slate-500">SMTP Port</label>
            <input value={smtpPort} onChange={(e) => setSmtpPort(e.target.value)} placeholder="587" className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="text-[10px] text-slate-500">Username</label>
            <input value={smtpUser} onChange={(e) => setSmtpUser(e.target.value)} placeholder="user@gmail.com" className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="text-[10px] text-slate-500">Password {config?.smtp_password_set && <span className="text-emerald-400">(set)</span>}</label>
            <input type="password" value={smtpPass} onChange={(e) => setSmtpPass(e.target.value)} placeholder={config?.smtp_password_set ? '••••••••' : 'App password'} className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="text-[10px] text-slate-500">From Email</label>
            <input value={smtpFrom} onChange={(e) => setSmtpFrom(e.target.value)} placeholder="gridmind@yourdomain.com" className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="text-[10px] text-slate-500">Send To</label>
            <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@email.com" className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm" />
          </div>
        </div>
      </div>

      <div className="flex gap-3">
        <button onClick={save} disabled={saving} className="btn-primary text-sm">{saving ? 'Saving...' : 'Save'}</button>
        {config?.configured && (
          <button onClick={test} disabled={testing} className="flex items-center gap-1.5 px-4 py-2 text-sm text-slate-500 hover:text-slate-300 border border-slate-300 dark:border-slate-700 rounded-lg transition-colors">
            <Send className="w-3.5 h-3.5" />
            {testing ? 'Sending...' : 'Send Test'}
          </button>
        )}
      </div>
      {error && <p className="text-xs text-red-400">{error}</p>}
      {success && <p className="text-xs text-emerald-400">{success}</p>}
    </div>
  )
}

/** Inline component for system cost / break-even tracking */
function SystemCostConfig() {
  const [cost, setCost] = useState('')
  const [saving, setSaving] = useState(false)
  const [success, setSuccess] = useState('')
  const { data: config, refetch } = useApi<any>('/settings/setup')

  const currentCost = config?.system_cost || 0

  const saveCost = async () => {
    setSaving(true); setSuccess('')
    try {
      await apiFetch('/settings/system-cost', {
        method: 'POST',
        body: JSON.stringify({ system_cost: parseFloat(cost) || 0 }),
      })
      setSuccess('Saved')
      setCost('')
      refetch()
    } catch (e: any) { console.error(e) }
    finally { setSaving(false) }
  }

  return (
    <div className="space-y-3">
      {currentCost > 0 ? (
        <div className="flex items-center justify-between p-3 rounded-lg bg-blue-500/10 border border-blue-500/20">
          <span className="text-sm text-blue-400 font-medium">
            System cost: ${currentCost.toLocaleString()}
          </span>
          <button
            onClick={() => { setCost(String(currentCost)) }}
            className="text-xs text-slate-400 hover:text-slate-300"
          >
            Edit
          </button>
        </div>
      ) : null}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-sm">$</span>
          <input
            type="number"
            value={cost}
            onChange={(e) => setCost(e.target.value)}
            placeholder={currentCost > 0 ? String(currentCost) : 'Total system cost'}
            className="w-full pl-7 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm"
          />
        </div>
        <button onClick={saveCost} disabled={saving || !cost} className="btn-primary text-sm px-4">
          {saving ? 'Saving...' : 'Save'}
        </button>
      </div>
      {success && <p className="text-xs text-emerald-400">{success}</p>}
    </div>
  )
}


/** Inline component for backup/restore */
function BackupConfig() {
  const { data: backupInfo } = useApi<any>('/backup/info')
  const [downloading, setDownloading] = useState(false)

  const downloadBackup = async () => {
    setDownloading(true)
    try {
      const response = await fetch('/api/backup/export', { credentials: 'include' })
      if (!response.ok) throw new Error('Backup failed')
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = response.headers.get('Content-Disposition')?.split('filename=')[1] || 'gridmind_backup.zip'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch (e: any) {
      console.error('Backup download failed:', e)
    } finally {
      setDownloading(false)
    }
  }

  return (
    <div className="card">
      <div className="flex items-center gap-2 mb-1">
        <HardDrive className="w-4 h-4 text-blue-400" />
        <span className="card-header mb-0">Backup & Restore</span>
      </div>
      <p className="text-xs text-slate-500 mb-4">
        Download a backup of your database, configuration, and Tesla tokens. Use this to migrate or restore your GridMind instance.
      </p>

      {backupInfo && (
        <div className="space-y-2 mb-4">
          {backupInfo.files?.map((f: any) => (
            <div key={f.name} className="flex items-center justify-between text-xs p-2 rounded-lg bg-slate-100 dark:bg-slate-800/60">
              <div>
                <span className="text-slate-700 dark:text-slate-300 font-medium">{f.name}</span>
                <p className="text-slate-500 text-[10px]">{f.description}</p>
              </div>
              <span className="text-slate-500 shrink-0 ml-2">
                {f.size_mb ? `${f.size_mb} MB` : f.size_kb ? `${f.size_kb} KB` : `${f.size_bytes} B`}
              </span>
            </div>
          ))}
          {backupInfo.total_size_mb != null && (
            <div className="text-[10px] text-slate-500 text-right">
              Total: {backupInfo.total_size_mb} MB
            </div>
          )}
        </div>
      )}

      <button
        onClick={downloadBackup}
        disabled={downloading}
        className="btn-primary text-sm px-4 py-2 flex items-center gap-2"
      >
        <Download className="w-4 h-4" />
        {downloading ? 'Preparing backup...' : 'Download Backup'}
      </button>
    </div>
  )
}


/** Inline component for EIA Grid Mix API configuration */
function EIAConfig() {
  const [key, setKey] = useState('')
  const [ba, setBa] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const { data: config, refetch } = useApi<any>('/settings/grid-mix/config')

  const saveConfig = async () => {
    setSaving(true); setError(''); setSuccess('')
    try {
      const body: any = {}
      if (key) body.eia_api_key = key
      if (ba !== undefined) body.balancing_authority = ba
      await apiFetch('/settings/grid-mix/config', { method: 'POST', body: JSON.stringify(body) })
      setSuccess('Saved')
      setKey('')
      refetch()
    } catch (e: any) { setError(e.message) }
    finally { setSaving(false) }
  }

  const removeKey = async () => {
    setSaving(true); setError(''); setSuccess('')
    try {
      await apiFetch('/settings/grid-mix/config', { method: 'POST', body: JSON.stringify({ eia_api_key: '' }) })
      setSuccess('API key removed')
      refetch()
    } catch (e: any) { setError(e.message) }
    finally { setSaving(false) }
  }

  return (
    <div className="space-y-3">
      {config?.eia_api_key_configured ? (
        <div className="flex items-center justify-between p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-400" />
            <span className="text-sm text-emerald-400 font-medium">EIA API key configured</span>
            <span className="text-xs text-slate-500">
              · Region: {config.balancing_authority || config.detected_balancing_authority || 'not detected'}
            </span>
          </div>
          <button onClick={removeKey} disabled={saving} className="flex items-center gap-1 text-xs text-red-400 hover:text-red-300">
            <Trash2 className="w-3 h-3" /> Remove
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex gap-2">
            <input
              type="password"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="EIA API key"
              className="flex-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm"
            />
            <button onClick={saveConfig} disabled={saving || !key} className="btn-primary text-sm px-4">
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
          <p className="text-[10px] text-slate-500">
            Get a free key at{' '}
            <a href="https://www.eia.gov/opendata/register.php" target="_blank" rel="noreferrer" className="underline hover:text-slate-400">
              eia.gov/opendata
            </a>
          </p>
        </div>
      )}
      <div className="flex gap-2 items-center">
        <input
          type="text"
          value={ba || config?.balancing_authority || ''}
          onChange={(e) => setBa(e.target.value.toUpperCase())}
          placeholder="Auto-detect from location"
          className="flex-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm"
        />
        <span className="text-[10px] text-slate-500 shrink-0">Region override (e.g. BPA, CISO, ERCO)</span>
      </div>
      {ba && ba !== (config?.balancing_authority || '') && (
        <button onClick={saveConfig} disabled={saving} className="btn-secondary text-sm px-4">
          {saving ? 'Saving...' : 'Save Region'}
        </button>
      )}
      {error && <p className="text-xs text-red-400">{error}</p>}
      {success && <p className="text-xs text-emerald-400">{success}</p>}
    </div>
  )
}


/** Inline component for AI provider configuration */
function AIProviderConfig() {
  const [provider, setProvider] = useState('')
  const [key, setKey] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const { data: aiStatus, refetch: refetchStatus } = useApi<any>('/ai/status')
  const { data: providersData } = useApi<any>('/ai/providers')
  const providers = providersData?.providers || []

  const selectedConfig = providers.find((p: any) => p.id === provider)

  const saveConfig = async () => {
    setSaving(true); setError(''); setSuccess('')
    try {
      await apiFetch('/ai/configure', {
        method: 'POST',
        body: JSON.stringify({ provider, api_key: key }),
      })
      setSuccess(`${selectedConfig?.name || provider} configured`)
      setKey('')
      refetchStatus()
    } catch (e: any) { setError(e.message) }
    finally { setSaving(false) }
  }

  const removeConfig = async () => {
    setSaving(true); setError(''); setSuccess('')
    try {
      await apiFetch('/ai/configure', { method: 'DELETE' })
      setSuccess('AI provider removed')
      setProvider('')
      refetchStatus()
    } catch (e: any) { setError(e.message) }
    finally { setSaving(false) }
  }

  return (
    <div className="space-y-3">
      {aiStatus?.configured ? (
        <div className="flex items-center justify-between p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-400" />
            <span className="text-sm text-emerald-400 font-medium">{aiStatus.provider_name} configured</span>
            <span className="text-[10px] text-slate-500">({aiStatus.model})</span>
          </div>
          <button onClick={removeConfig} disabled={saving} className="flex items-center gap-1 text-xs text-red-400 hover:text-red-300">
            <Trash2 className="w-3 h-3" /> Remove
          </button>
        </div>
      ) : (
        <>
          {/* Provider selection */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {providers.map((p: any) => (
              <button
                key={p.id}
                onClick={() => setProvider(p.id)}
                className={`text-left p-3 rounded-lg border transition-all text-sm ${
                  provider === p.id
                    ? 'border-blue-500/50 bg-blue-500/10 ring-1 ring-blue-500/30'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium text-slate-700 dark:text-slate-200">{p.name}</span>
                  {p.free_tier && (
                    <span className="text-[9px] bg-emerald-500/15 text-emerald-500 px-1.5 py-0.5 rounded font-medium">Free</span>
                  )}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">{p.model}</div>
                {p.free_tier && (
                  <a
                    href={p.key_url}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="text-[10px] text-blue-400 hover:text-blue-300 underline mt-1 inline-block"
                  >
                    Get free API key &rarr;
                  </a>
                )}
                {!p.free_tier && (
                  <a
                    href={p.key_url}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="text-[10px] text-slate-500 hover:text-slate-400 underline mt-1 inline-block"
                  >
                    Get API key &rarr;
                  </a>
                )}
              </button>
            ))}
          </div>

          {/* API key input */}
          {provider && (
            <div className="flex gap-2">
              <input
                type="password"
                value={key}
                onChange={(e) => setKey(e.target.value)}
                placeholder={`${selectedConfig?.key_prefix || ''}...`}
                className="flex-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm"
              />
              <button onClick={saveConfig} disabled={saving || !key} className="btn-primary text-sm px-4">
                {saving ? 'Saving...' : 'Save'}
              </button>
            </div>
          )}
        </>
      )}
      {error && <p className="text-xs text-red-400">{error}</p>}
      {success && <p className="text-xs text-emerald-400">{success}</p>}
    </div>
  )
}

/** Inline component for utility TOU / flat rate configuration */
interface TariffPeriod {
  name: string
  rate: number
  export_rate: number
  start_hour: number
  end_hour: number
  days: number[]
}

const TARIFF_ALL_DAYS = [0, 1, 2, 3, 4, 5, 6]
const TARIFF_WEEKDAYS = [0, 1, 2, 3, 4]
const TARIFF_WEEKENDS = [5, 6]
const TARIFF_DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const TARIFF_DEFAULT_PERIODS: TariffPeriod[] = [
  { name: 'off_peak', rate: 0.12, export_rate: 0.05, start_hour: 21, end_hour: 7, days: TARIFF_ALL_DAYS },
  { name: 'on_peak', rate: 0.40, export_rate: 0.10, start_hour: 16, end_hour: 21, days: TARIFF_WEEKDAYS },
  { name: 'partial_peak', rate: 0.20, export_rate: 0.08, start_hour: 7, end_hour: 16, days: TARIFF_WEEKDAYS },
]

const TARIFF_PERIOD_COLORS: Record<string, string> = {
  off_peak: 'bg-emerald-500/15 border-emerald-500/30',
  partial_peak: 'bg-amber-500/15 border-amber-500/30',
  on_peak: 'bg-red-500/15 border-red-500/30',
}

function hour12To24(h12: number, ampm: string): number {
  if (ampm === 'AM') return h12 === 12 ? 0 : h12
  return h12 === 12 ? 12 : h12 + 12
}

/**
 * Normalize a period END hour: 12:00 AM (0) as an END time means "ends at
 * midnight" and must be stored as 24 so overnight-wrap matching works on the
 * backend. Only apply to end_hour, never start_hour.
 */
function endHour12To24(h12: number, ampm: string): number {
  const h24 = hour12To24(h12, ampm)
  return h24 === 0 ? 24 : h24
}

function TariffConfig() {
  const { data: tariff, refetch } = useApi<any>('/settings/tariff')
  const [editing, setEditing] = useState(false)
  const [rateType, setRateType] = useState<'flat' | 'tou'>('tou')
  const [flatRate, setFlatRate] = useState(0.15)
  const [flatExport, setFlatExport] = useState(0.05)
  const [utility, setUtility] = useState('')
  const [planName, setPlanName] = useState('')
  const [periods, setPeriods] = useState<TariffPeriod[]>(TARIFF_DEFAULT_PERIODS)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    if (tariff?.configured) {
      setUtility(tariff.utility_name || tariff.utility || '')
      setPlanName(tariff.plan_name || '')
      if (tariff.rate_type === 'flat' || tariff.plan_name === 'Flat Rate') {
        setRateType('flat')
        const p = tariff.periods?.[0]
        if (p) {
          setFlatRate(p.rate || 0.15)
          setFlatExport(p.export_rate || p.sell_rate || 0.05)
        }
      } else if (tariff.periods?.length) {
        setRateType('tou')
        setPeriods(tariff.periods.map((p: any) => ({
          name: p.name || 'off_peak',
          rate: p.rate || 0,
          export_rate: p.export_rate || p.sell_rate || 0,
          start_hour: p.start_hour || 0,
          end_hour: p.end_hour || 0,
          days: p.days || TARIFF_ALL_DAYS,
        })))
      }
    }
  }, [tariff])

  const updatePeriod = (idx: number, updates: Partial<TariffPeriod>) => {
    setPeriods(prev => prev.map((p, i) => i === idx ? { ...p, ...updates } : p))
  }

  const toggleDay = (idx: number, day: number) => {
    setPeriods(prev => prev.map((p, i) => {
      if (i !== idx) return p
      const days = p.days.includes(day) ? p.days.filter(d => d !== day) : [...p.days, day].sort()
      return { ...p, days }
    }))
  }

  const setDayPreset = (idx: number, preset: 'all' | 'weekdays' | 'weekends') => {
    const days = preset === 'all' ? TARIFF_ALL_DAYS : preset === 'weekdays' ? TARIFF_WEEKDAYS : TARIFF_WEEKENDS
    updatePeriod(idx, { days: [...days] })
  }

  const addPeriod = () => {
    setPeriods(prev => [...prev, { name: 'off_peak', rate: 0.10, export_rate: 0.05, start_hour: 0, end_hour: 6, days: [...TARIFF_ALL_DAYS] }])
  }

  const removePeriod = (idx: number) => {
    if (periods.length <= 1) return
    setPeriods(prev => prev.filter((_, i) => i !== idx))
  }

  const save = async () => {
    setSaving(true); setError(''); setSuccess('')
    try {
      const payload: any = {
        utility_name: utility,
        plan_name: rateType === 'flat' ? (planName || 'Flat Rate') : planName,
        rate_type: rateType,
      }
      if (rateType === 'flat') {
        payload.periods = [{
          name: 'flat', rate: Number(flatRate), export_rate: Number(flatExport),
          sell_rate: Number(flatExport), start_hour: 0, end_hour: 24, days: TARIFF_ALL_DAYS,
        }]
      } else {
        payload.periods = periods.map(p => ({
          name: p.name, rate: Number(p.rate), export_rate: Number(p.export_rate),
          sell_rate: Number(p.export_rate), start_hour: Number(p.start_hour),
          end_hour: Number(p.end_hour), days: p.days,
        }))
      }
      await apiFetch('/settings/tariff', { method: 'POST', body: JSON.stringify(payload) })
      setSuccess('Rates saved')
      setEditing(false)
      refetch()
    } catch (e: any) { setError(e.message) }
    finally { setSaving(false) }
  }

  // Configured summary view (collapsed)
  if (tariff?.configured && !editing) {
    const isFlat = tariff.rate_type === 'flat' || tariff.plan_name === 'Flat Rate'
    const flatP = isFlat && tariff.periods?.[0]
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <div className="flex-1">
            <p className="text-sm font-medium text-emerald-400">
              Rates configured{tariff.utility_name ? ` · ${tariff.utility_name}` : ''}{tariff.plan_name ? ` — ${tariff.plan_name}` : ''}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              {isFlat && flatP
                ? `Flat rate: $${Number(flatP.rate).toFixed(4)}/kWh buy · $${Number(flatP.export_rate || flatP.sell_rate || 0).toFixed(4)}/kWh sell`
                : `${(tariff.periods || []).length} TOU period${(tariff.periods || []).length === 1 ? '' : 's'} configured`}
            </p>
          </div>
        </div>
        <button onClick={() => setEditing(true)} className="text-sm text-blue-500 hover:underline">Edit rates</button>
        {success && <p className="text-xs text-emerald-400">{success}</p>}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {!tariff?.configured && (
        <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20 text-sm text-amber-600 dark:text-amber-400">
          No rate schedule configured. Enter your utility rates so GridMind Optimize can target your real peak hours.
        </div>
      )}

      {/* Rate type toggle */}
      <div>
        <label className="text-xs text-slate-500 mb-2 block">Rate Structure</label>
        <div className="flex gap-2">
          <button onClick={() => setRateType('flat')}
            className={`flex-1 py-2.5 rounded-lg text-sm font-medium transition-colors ${
              rateType === 'flat' ? 'bg-blue-600 text-white' : 'bg-slate-200/80 text-slate-500 hover:bg-slate-300/80 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700'
            }`}>Flat Rate</button>
          <button onClick={() => setRateType('tou')}
            className={`flex-1 py-2.5 rounded-lg text-sm font-medium transition-colors ${
              rateType === 'tou' ? 'bg-blue-600 text-white' : 'bg-slate-200/80 text-slate-500 hover:bg-slate-300/80 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700'
            }`}>Time-of-Use (TOU)</button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-xs text-slate-500 mb-1 block">Utility Company</label>
          <input value={utility} onChange={e => setUtility(e.target.value)} placeholder="e.g. Pacific Gas & Electric" className="input w-full text-sm" />
        </div>
        <div>
          <label className="text-xs text-slate-500 mb-1 block">Plan Name</label>
          <input value={planName} onChange={e => setPlanName(e.target.value)} placeholder={rateType === 'flat' ? 'e.g. Standard Residential' : 'e.g. EV2-A'} className="input w-full text-sm" />
        </div>
      </div>

      {/* Flat Rate */}
      {rateType === 'flat' && (
        <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-4">
          <p className="text-xs text-slate-500 mb-3">Single rate for all hours, all days.</p>
          <div className="grid grid-cols-2 gap-4">
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-slate-500">Buy $</span>
              <input type="number" step={0.001} min={0} value={flatRate}
                onChange={e => setFlatRate(parseFloat(e.target.value) || 0)} className="input text-sm w-24" />
              <span className="text-[10px] text-slate-400">/kWh</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-slate-500">Sell $</span>
              <input type="number" step={0.001} min={0} value={flatExport}
                onChange={e => setFlatExport(parseFloat(e.target.value) || 0)} className="input text-sm w-24" />
              <span className="text-[10px] text-slate-400">/kWh</span>
            </div>
          </div>
        </div>
      )}

      {/* TOU periods */}
      {rateType === 'tou' && (
        <div>
          <label className="text-xs text-slate-500 mb-2 block">Rate Periods</label>
          <div className="space-y-3">
            {periods.map((p, i) => (
              <div key={i} className={`rounded-xl border p-4 ${TARIFF_PERIOD_COLORS[p.name] || 'bg-slate-100 dark:bg-slate-800/50 border-slate-300 dark:border-slate-700'}`}>
                <div className="flex items-center justify-between mb-3">
                  <select value={p.name} onChange={e => updatePeriod(i, { name: e.target.value })}
                    className="bg-transparent border-0 font-semibold text-sm focus:outline-none cursor-pointer">
                    <option value="off_peak">Off-Peak</option>
                    <option value="partial_peak">Mid-Peak</option>
                    <option value="on_peak">Peak</option>
                  </select>
                  {periods.length > 1 && (
                    <button onClick={() => removePeriod(i)} className="text-red-400 hover:text-red-500 p-1" title="Remove period"><Trash2 className="w-3.5 h-3.5" /></button>
                  )}
                </div>

                {/* Time range */}
                <div className="flex items-center gap-2 mb-3 flex-wrap">
                  <span className="text-xs text-slate-500 w-12">Hours</span>
                  <select value={p.start_hour % 12 || 12} onChange={e => {
                    const h12 = parseInt(e.target.value)
                    updatePeriod(i, { start_hour: hour12To24(h12, p.start_hour < 12 ? 'AM' : 'PM') })
                  }} className="select text-sm w-16">
                    {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(h => <option key={h} value={h}>{h}</option>)}
                  </select>
                  <select value={p.start_hour < 12 ? 'AM' : 'PM'} onChange={e => {
                    const h12 = p.start_hour % 12 || 12
                    updatePeriod(i, { start_hour: hour12To24(h12, e.target.value) })
                  }} className="select text-xs w-16">
                    <option value="AM">AM</option><option value="PM">PM</option>
                  </select>
                  <span className="text-xs text-slate-400">to</span>
                  <select value={p.end_hour % 12 || 12} onChange={e => {
                    const h12 = parseInt(e.target.value)
                    updatePeriod(i, { end_hour: endHour12To24(h12, p.end_hour < 12 || p.end_hour === 24 ? 'AM' : 'PM') })
                  }} className="select text-sm w-16">
                    {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(h => <option key={h} value={h}>{h}</option>)}
                  </select>
                  <select value={(p.end_hour < 12 || p.end_hour === 24) ? 'AM' : 'PM'} onChange={e => {
                    const h12 = p.end_hour % 12 || 12
                    updatePeriod(i, { end_hour: endHour12To24(h12, e.target.value) })
                  }} className="select text-xs w-16">
                    <option value="AM">AM</option><option value="PM">PM</option>
                  </select>
                </div>

                {/* Days */}
                <div className="flex items-center gap-2 mb-3 flex-wrap">
                  <span className="text-xs text-slate-500 w-12">Days</span>
                  <div className="flex gap-1">
                    {TARIFF_DAY_LABELS.map((label, d) => (
                      <button key={d} onClick={() => toggleDay(i, d)}
                        className={`w-8 h-7 rounded text-[10px] font-semibold transition-colors ${
                          p.days.includes(d) ? 'bg-blue-500 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-500'
                        }`}>{label.charAt(0)}</button>
                    ))}
                  </div>
                  <div className="flex gap-1 ml-1">
                    <button onClick={() => setDayPreset(i, 'all')} className="text-[10px] text-blue-500 hover:underline">All</button>
                    <button onClick={() => setDayPreset(i, 'weekdays')} className="text-[10px] text-blue-500 hover:underline">Wkd</button>
                    <button onClick={() => setDayPreset(i, 'weekends')} className="text-[10px] text-blue-500 hover:underline">Wke</button>
                  </div>
                </div>

                {/* Rates */}
                <div className="flex items-center gap-4 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-slate-500">Buy $</span>
                    <input type="number" step={0.001} min={0} value={p.rate}
                      onChange={e => updatePeriod(i, { rate: parseFloat(e.target.value) || 0 })} className="input text-sm w-24" />
                    <span className="text-[10px] text-slate-400">/kWh</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-slate-500">Sell $</span>
                    <input type="number" step={0.001} min={0} value={p.export_rate}
                      onChange={e => updatePeriod(i, { export_rate: parseFloat(e.target.value) || 0 })} className="input text-sm w-24" />
                    <span className="text-[10px] text-slate-400">/kWh</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <button onClick={addPeriod} className="mt-2 flex items-center gap-1 text-xs text-blue-500 hover:underline"><Plus className="w-3 h-3" /> Add another period</button>
        </div>
      )}

      <div className="flex items-center gap-2 pt-2">
        <button onClick={save} disabled={saving} className="btn-primary text-sm px-5">
          {saving ? 'Saving...' : 'Save Rates'}
        </button>
        {editing && (
          <button onClick={() => setEditing(false)} className="text-sm text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">Cancel</button>
        )}
        {error && <span className="text-xs text-red-400">{error}</span>}
        {success && <span className="text-xs text-emerald-400">{success}</span>}
      </div>
    </div>
  )
}

export default function SettingsPage() {
  const { data: modeStatus } = useApi<any>('/mode-status')
  const { data: setupStatus, refetch: refetchSetup } = useApi<any>('/settings/setup/status')
  const { data: setupData, refetch: refetchSetupData } = useApi<any>('/settings/setup')
  const { data: authStatus, refetch: refetchAuth } = useApi<any>('/auth/status')
  const { data: siteConfig, refetch: refetchConfig } = useApi<any>('/site/config')

  // Credential form
  const [clientId, setClientId] = useState('')
  const [clientSecret, setClientSecret] = useState('')
  const [redirectUri, setRedirectUri] = useState('http://localhost:8080/auth/callback')
  const [credsSaving, setCredsSaving] = useState(false)
  const [credsError, setCredsError] = useState('')
  const [credsSuccess, setCredsSuccess] = useState('')

  // Location form
  const [address, setAddress] = useState('')
  const [geocodeResult, setGeocodeResult] = useState<any>(null)
  const [geocoding, setGeocoding] = useState(false)
  const [locationSaving, setLocationSaving] = useState(false)
  const [locationError, setLocationError] = useState('')
  const [locationSuccess, setLocationSuccess] = useState('')

  // Solar configuration
  const { data: solarConfig, refetch: refetchSolar } = useApi<any>('/settings/setup/solar')
  const [solarCapacity, setSolarCapacity] = useState(0)
  const [solarTilt, setSolarTilt] = useState(30)
  const [solarAzimuth, setSolarAzimuth] = useState(0)
  const [solarDcAc, setSolarDcAc] = useState(1.2)
  const [solarInverterEff, setSolarInverterEff] = useState(0.96)
  const [solarLosses, setSolarLosses] = useState(14)
  // Additional solar arrays beyond the primary one above (issue #54).
  // The primary array is driven by the single-field state (capacity/tilt/azimuth).
  const [solarArrays, setSolarArrays] = useState<SolarArrayInput[]>([])
  const [solarSaving, setSolarSaving] = useState(false)
  const [solarSuccess, setSolarSuccess] = useState('')
  const [solarError, setSolarError] = useState('')

  // Tesla registration + site discovery
  const [connectLoading, setConnectLoading] = useState('')
  const [connectError, setConnectError] = useState('')
  const [connectSuccess, setConnectSuccess] = useState('')
  const [regDomain, setRegDomain] = useState(setupData?.fleet_api_domain || '')
  const [publicKey, setPublicKey] = useState('')

  // GridMind Optimize
  const { data: optimizeStatus, refetch: refetchOptimize } = useApi<any>('/settings/optimize/status')
  const [optimizeEnabled, setOptimizeEnabled] = useState(false)
  const [optimizePeakStart, setOptimizePeakStart] = useState(17)
  const [optimizePeakEnd, setOptimizePeakEnd] = useState(21)
  const [optimizeBuffer, setOptimizeBuffer] = useState(15)
  const [optimizeMinReserve, setOptimizeMinReserve] = useState(5)

  // Off-grid mode
  const { data: offgridStatus } = useApi<any>('/settings/offgrid/status')
  const [offgridActive, setOffgridActive] = useState(false)

  // Manual controls
  const [reserve, setReserve] = useState(20)
  const [mode, setMode] = useState('self_consumption')
  const [saving, setSaving] = useState('')

  // Load existing setup data into forms
  useEffect(() => {
    if (setupData) {
      if (setupData.tesla_client_id) setClientId(setupData.tesla_client_id)
      if (setupData.tesla_redirect_uri) setRedirectUri(setupData.tesla_redirect_uri)
      if (setupData.address) setAddress(setupData.address)
      if (setupData.fleet_api_domain) setRegDomain(setupData.fleet_api_domain)
    }
  }, [setupData])

  // Try to load existing public key on mount
  useEffect(() => {
    apiFetch('/settings/setup/public-key').then(data => {
      if (data?.public_key) setPublicKey(data.public_key)
    }).catch(() => {})
  }, [])

  useEffect(() => {
    if (optimizeStatus) {
      setOptimizeEnabled(optimizeStatus.enabled)
      if (optimizeStatus.peak_start_hour) setOptimizePeakStart(optimizeStatus.peak_start_hour)
      if (optimizeStatus.peak_end_hour) setOptimizePeakEnd(optimizeStatus.peak_end_hour)
      if (optimizeStatus.buffer_minutes) setOptimizeBuffer(optimizeStatus.buffer_minutes)
      if (optimizeStatus.min_reserve_pct) setOptimizeMinReserve(optimizeStatus.min_reserve_pct)
    }
  }, [optimizeStatus])

  useEffect(() => {
    if (offgridStatus) setOffgridActive(offgridStatus.active)
  }, [offgridStatus])

  useEffect(() => {
    if (solarConfig?.configured) {
      setSolarDcAc(solarConfig.dc_ac_ratio)
      setSolarInverterEff(solarConfig.inverter_efficiency)
      setSolarLosses(solarConfig.system_losses)
      const arrays = Array.isArray(solarConfig.arrays) ? solarConfig.arrays : []
      if (arrays.length > 1) {
        // Multi-array config: primary fields mirror array[0], the rest are additional.
        const first = arrays[0]
        setSolarCapacity(first.capacity_kw ?? solarConfig.capacity_kw)
        setSolarTilt(first.tilt ?? solarConfig.tilt)
        setSolarAzimuth(first.azimuth ?? solarConfig.azimuth)
        setSolarArrays(arrays.slice(1).map((a: any) => ({
          name: a.name || 'Array',
          capacity_kw: Number(a.capacity_kw) || 0,
          tilt: Number(a.tilt) || 0,
          azimuth: Number(a.azimuth) || 0,
        })))
      } else {
        // Legacy / single-array config: drive primary fields from flat values.
        const first = arrays[0]
        setSolarCapacity(first?.capacity_kw ?? solarConfig.capacity_kw)
        setSolarTilt(first?.tilt ?? solarConfig.tilt)
        setSolarAzimuth(first?.azimuth ?? solarConfig.azimuth)
        setSolarArrays([])
      }
    }
  }, [solarConfig])

  useEffect(() => {
    if (siteConfig) {
      setReserve(siteConfig.backup_reserve_percent || 20)
      setMode(siteConfig.operation_mode || 'self_consumption')
    }
  }, [siteConfig])

  // --- Handlers ---

  const handleSaveCredentials = async () => {
    setCredsSaving(true)
    setCredsError('')
    setCredsSuccess('')
    try {
      const result = await apiFetch('/settings/setup/credentials', {
        method: 'POST',
        body: JSON.stringify({
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
        }),
      })
      setCredsSuccess('Credentials saved successfully!')
      setClientSecret('') // Clear secret from form
      refetchSetup()
      refetchAuth()
    } catch (e: any) {
      setCredsError(e.message)
    }
    setCredsSaving(false)
  }

  const handleGeocode = async () => {
    setGeocoding(true)
    setLocationError('')
    setGeocodeResult(null)
    try {
      const result = await apiFetch('/settings/setup/location/geocode', {
        method: 'POST',
        body: JSON.stringify({ address }),
      })
      setGeocodeResult(result)
    } catch (e: any) {
      setLocationError(e.message)
    }
    setGeocoding(false)
  }

  const handleSaveLocation = async () => {
    if (!geocodeResult) return
    setLocationSaving(true)
    setLocationError('')
    setLocationSuccess('')
    try {
      await apiFetch('/settings/setup/location', {
        method: 'POST',
        body: JSON.stringify({
          latitude: geocodeResult.latitude,
          longitude: geocodeResult.longitude,
          timezone: geocodeResult.timezone,
          address: address,
        }),
      })
      setLocationSuccess('Location saved!')
      refetchSetup()
    } catch (e: any) {
      setLocationError(e.message)
    }
    setLocationSaving(false)
  }

  const handleGenerateKeys = async () => {
    setConnectLoading('keygen')
    setConnectError('')
    setConnectSuccess('')
    try {
      const result = await apiFetch('/settings/setup/generate-keys', { method: 'POST' })
      setPublicKey(result.public_key)
      setConnectSuccess(result.message)
    } catch (e: any) {
      setConnectError(e.message)
    }
    setConnectLoading('')
  }

  const handleRegister = async () => {
    if (!regDomain.trim()) {
      setConnectError('Enter the domain where your public key is hosted.')
      return
    }
    setConnectLoading('register')
    setConnectError('')
    setConnectSuccess('')
    try {
      const result = await apiFetch('/settings/setup/register', {
        method: 'POST',
        body: JSON.stringify({ domain: regDomain.trim() }),
      })
      setConnectSuccess(result.message || 'App registered! Now click "Discover Site".')
    } catch (e: any) {
      setConnectError(e.message)
    }
    setConnectLoading('')
  }

  const handleDiscoverSite = async () => {
    setConnectLoading('discover')
    setConnectError('')
    setConnectSuccess('')
    try {
      const result = await apiFetch('/settings/setup/discover-site', { method: 'POST' })
      setConnectSuccess(`Site discovered! ID: ${result.energy_site_id}`)
      refetchAuth()
      refetchConfig()
    } catch (e: any) {
      setConnectError(e.message)
    }
    setConnectLoading('')
  }

  const handleToggleOptimize = async () => {
    setSaving('optimize')
    try {
      const result = await apiFetch('/settings/optimize', {
        method: 'POST',
        body: JSON.stringify({
          enabled: !optimizeEnabled,
          peak_start: optimizePeakStart,
          peak_end: optimizePeakEnd,
          buffer_minutes: optimizeBuffer,
          min_reserve: optimizeMinReserve,
        }),
      })
      setOptimizeEnabled(result.enabled)
      refetchOptimize()
    } catch (e: any) {
      alert(`Failed: ${e.message}`)
    }
    setSaving('')
  }

  const handleToggleOffgrid = async () => {
    setSaving('offgrid')
    try {
      const result = await apiFetch('/settings/offgrid', {
        method: 'POST',
        body: JSON.stringify({ enabled: !offgridActive }),
      })
      setOffgridActive(result.offgrid)
    } catch (e: any) {
      alert(`Failed: ${e.message}`)
    }
    setSaving('')
  }

  // --- Multi-array solar helpers (issue #54) ---
  // Total array count = primary (single-field state) + additional arrays.
  const solarArrayCount = 1 + solarArrays.length
  const solarTotalCapacity = (Number(solarCapacity) || 0) +
    solarArrays.reduce((sum, a) => sum + (Number(a.capacity_kw) || 0), 0)

  const addSolarArray = () => {
    if (solarArrayCount >= MAX_SOLAR_ARRAYS) return
    setSolarArrays(prev => [...prev, { name: `Array ${prev.length + 2}`, capacity_kw: 0, tilt: 30, azimuth: 0 }])
  }

  const removeSolarArray = (idx: number) => {
    setSolarArrays(prev => prev.filter((_, i) => i !== idx))
  }

  const updateSolarArray = (idx: number, updates: Partial<SolarArrayInput>) => {
    setSolarArrays(prev => prev.map((a, i) => i === idx ? { ...a, ...updates } : a))
  }

  const handleSaveSolar = async () => {
    setSolarSaving(true)
    setSolarError('')
    setSolarSuccess('')
    try {
      // The primary array (from the single-field state) is always array[0];
      // any additional arrays follow. Flat fields are kept for back-compat.
      const arrays: SolarArrayInput[] = [
        { name: 'Main Array', capacity_kw: solarCapacity, tilt: solarTilt, azimuth: solarAzimuth },
        ...solarArrays.map(a => ({
          name: a.name || 'Array',
          capacity_kw: Number(a.capacity_kw) || 0,
          tilt: Number(a.tilt) || 0,
          azimuth: Number(a.azimuth) || 0,
        })),
      ]
      await apiFetch('/settings/setup/solar', {
        method: 'POST',
        body: JSON.stringify({
          capacity_kw: solarCapacity,
          tilt: solarTilt,
          azimuth: solarAzimuth,
          dc_ac_ratio: solarDcAc,
          inverter_efficiency: solarInverterEff,
          system_losses: solarLosses,
          arrays,
        }),
      })
      // Refresh forecast with new config
      await apiFetch('/history/forecast/refresh', { method: 'POST' })
      setSolarSuccess('Solar configuration saved! Forecast updated.')
      refetchSolar()
    } catch (e: any) {
      setSolarError(e.message)
    }
    setSolarSaving(false)
  }

  const handleSetMode = async (newMode: string) => {
    setSaving('mode')
    try {
      await apiFetch('/settings/powerwall/mode', {
        method: 'POST',
        body: JSON.stringify({ mode: newMode }),
      })
      setMode(newMode)
      refetchConfig()
    } catch (e) {
      alert(`Failed: ${e}`)
    }
    setSaving('')
  }

  const handleSetReserve = async () => {
    setSaving('reserve')
    try {
      await apiFetch('/settings/powerwall/reserve', {
        method: 'POST',
        body: JSON.stringify({ reserve_percent: reserve }),
      })
      refetchConfig()
    } catch (e) {
      alert(`Failed: ${e}`)
    }
    setSaving('')
  }

  // Determine if we need to show the setup wizard
  const needsSetup = setupStatus && !setupStatus.setup_complete

  return (
    <div className="p-6 space-y-6">
      <div>
        <h2 className="text-2xl font-bold">Settings</h2>
        <p className="text-sm text-slate-500">
          {needsSetup ? 'Complete the setup to get started' : 'Tesla connection and Powerwall configuration'}
        </p>
      </div>

      {/* App Authentication */}
      <div className="card">
        <div className="flex items-center gap-2 mb-1">
          <Shield className="w-4 h-4 text-blue-400" />
          <span className="card-header mb-0">App Authentication</span>
        </div>
        <p className="text-xs text-slate-500 mb-4">
          Require login to access GridMind. Recommended when exposing to the network.
        </p>
        <AuthConfig />
      </div>

      {/* Step 1: Tesla API Credentials */}
      <div className="card">
        <div className="flex items-center gap-2 mb-4">
          <Key className="w-4.5 h-4.5 text-blue-400" />
          <h3 className="font-semibold">Tesla Fleet API Credentials</h3>
          {setupStatus?.has_credentials && (
            <span className="ml-auto text-xs bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full flex items-center gap-1">
              <Check className="w-3 h-3" /> Configured
            </span>
          )}
        </div>

        <p className="text-sm text-slate-400 mb-4">
          Enter your Client ID and Secret from{' '}
          <a href="https://developer.tesla.com" target="_blank" rel="noreferrer" className="text-blue-400 hover:underline">
            developer.tesla.com
          </a>
        </p>

        {credsError && (
          <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 mb-3 text-sm text-red-400">
            {credsError}
          </div>
        )}
        {credsSuccess && (
          <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-3 mb-3 text-sm text-emerald-400">
            {credsSuccess}
          </div>
        )}

        <div className="space-y-3">
          <div>
            <label className="block text-sm text-slate-400 mb-1">Client ID</label>
            <input
              type="text"
              className="input w-full"
              placeholder="Enter your Tesla Fleet API Client ID"
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-sm text-slate-400 mb-1">Client Secret</label>
            <input
              type="password"
              className="input w-full"
              placeholder={setupStatus?.has_credentials ? '(unchanged - enter new value to update)' : 'Enter your Tesla Fleet API Client Secret'}
              value={clientSecret}
              onChange={(e) => setClientSecret(e.target.value)}
            />
            {setupData?.tesla_client_secret_masked && !clientSecret && (
              <p className="text-xs text-slate-600 mt-1">Current: {setupData.tesla_client_secret_masked}</p>
            )}
          </div>
          <div>
            <label className="block text-sm text-slate-400 mb-1">Redirect URI</label>
            <input
              type="text"
              className="input w-full"
              value={redirectUri}
              onChange={(e) => setRedirectUri(e.target.value)}
            />
          </div>
          <button
            onClick={handleSaveCredentials}
            disabled={credsSaving || !clientId.trim() || (!clientSecret.trim() && !setupStatus?.has_credentials)}
            className="btn-primary"
          >
            {credsSaving ? 'Saving...' : 'Save Credentials'}
          </button>
        </div>
      </div>

      {/* Step 2: Connect Tesla Account */}
      <div className="card">
        <div className="flex items-center gap-2 mb-4">
          <Shield className="w-4.5 h-4.5 text-blue-400" />
          <h3 className="font-semibold">Tesla Connection</h3>
          {authStatus?.authenticated && authStatus?.energy_site_id && (
            <span className="ml-auto text-xs bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full flex items-center gap-1">
              <Check className="w-3 h-3" /> Connected
            </span>
          )}
        </div>

        {connectError && (
          <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 mb-3 text-sm text-red-400">
            {connectError}
          </div>
        )}
        {connectSuccess && (
          <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-3 mb-3 text-sm text-emerald-400">
            {connectSuccess}
          </div>
        )}

        {/* Fully connected */}
        {authStatus?.authenticated && authStatus?.energy_site_id ? (
          <div>
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-emerald-500/20 flex items-center justify-center">
                <Check className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="flex-1">
                <p className="font-medium text-emerald-400">Connected to Tesla</p>
                <p className="text-sm text-slate-500">Site ID: {authStatus.energy_site_id}</p>
              </div>
              {authStatus.auth_url && (
                <a
                  href={authStatus.auth_url}
                  className="text-xs text-slate-500 hover:text-blue-400 transition-colors underline underline-offset-2"
                >
                  Re-authenticate
                </a>
              )}
            </div>
          </div>
        ) : !setupStatus?.has_credentials ? (
          /* No credentials yet */
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-slate-300 dark:bg-slate-800 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4 text-slate-500" />
            </div>
            <p className="text-sm text-slate-500">Enter your Tesla API credentials above first.</p>
          </div>
        ) : (
          /* Step-by-step setup */
          <div className="space-y-4">

            {/* Step A: Generate Keys */}
            <div className={`rounded-lg border p-4 ${publicKey ? 'border-emerald-600/30 bg-emerald-500/5' : 'border-slate-300/60 bg-slate-200/30 dark:border-slate-700 dark:bg-slate-800/50'}`}>
              <div className="flex items-center gap-2 mb-2">
                <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${publicKey ? 'bg-emerald-500/20 text-emerald-400' : 'bg-blue-500/20 text-blue-400'}`}>
                  {publicKey ? <Check className="w-3.5 h-3.5" /> : '1'}
                </div>
                <h4 className="text-sm font-semibold">Generate Key Pair</h4>
              </div>
              {!publicKey ? (
                <div>
                  <p className="text-xs text-slate-400 mb-2">Tesla requires an EC key pair. GridMind will generate one for you.</p>
                  <button onClick={handleGenerateKeys} disabled={!!connectLoading} className="btn-primary text-sm">
                    {connectLoading === 'keygen' ? 'Generating...' : 'Generate Keys'}
                  </button>
                </div>
              ) : (
                <p className="text-xs text-emerald-400">Key pair ready.</p>
              )}
            </div>

            {/* Step B: Host Public Key */}
            {publicKey && (
              <div className={`rounded-lg border p-4 ${authStatus?.authenticated ? 'border-emerald-600/30 bg-emerald-500/5' : 'border-slate-300/60 bg-slate-200/30 dark:border-slate-700 dark:bg-slate-800/50'}`}>
                <div className="flex items-center gap-2 mb-2">
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${authStatus?.authenticated ? 'bg-emerald-500/20 text-emerald-400' : 'bg-blue-500/20 text-blue-400'}`}>
                    {authStatus?.authenticated ? <Check className="w-3.5 h-3.5" /> : '2'}
                  </div>
                  <h4 className="text-sm font-semibold">Host Public Key</h4>
                </div>
                {!authStatus?.authenticated ? (
                  <div>
                    <p className="text-xs text-slate-400 mb-2">
                      Copy the public key below and host it on a GitHub Pages site (or any HTTPS domain) at:
                    </p>
                    <code className="block bg-slate-900 p-2 rounded text-xs text-blue-400 mb-2 break-all">
                      https://YOUR-DOMAIN/.well-known/appspecific/com.tesla.3p.public-key.pem
                    </code>
                    <details className="mb-3">
                      <summary className="text-xs text-blue-400 cursor-pointer hover:underline">Quick guide: GitHub Pages (free, 2 minutes)</summary>
                      <ol className="text-xs text-slate-400 mt-2 ml-4 space-y-1 list-decimal">
                        <li>Go to your GitHub Pages repo (e.g., <code className="text-slate-600 dark:text-slate-300">username.github.io</code>)</li>
                        <li>Create a file at <code className="text-slate-600 dark:text-slate-300">.well-known/appspecific/com.tesla.3p.public-key.pem</code></li>
                        <li>Paste the public key content below into that file</li>
                        <li>Add an empty <code className="text-slate-600 dark:text-slate-300">.nojekyll</code> file in the repo root (so GitHub serves dotfiles)</li>
                        <li>Verify it's live at <code className="text-slate-600 dark:text-slate-300">https://username.github.io/.well-known/appspecific/com.tesla.3p.public-key.pem</code></li>
                      </ol>
                    </details>
                    <div className="relative">
                      <pre className="bg-slate-100 dark:bg-slate-900 p-3 rounded text-xs text-slate-700 dark:text-slate-300 font-mono overflow-x-auto">{publicKey}</pre>
                      <button
                        onClick={() => { navigator.clipboard.writeText(publicKey); setConnectSuccess('Public key copied to clipboard!'); setTimeout(() => setConnectSuccess(''), 2000) }}
                        className="absolute top-2 right-2 text-xs bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 px-2 py-1 rounded text-slate-600 dark:text-slate-300"
                      >
                        Copy
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-emerald-400">Public key hosted.</p>
                )}
              </div>
            )}

            {/* Step C: Register with Fleet API */}
            {publicKey && (
              <div className={`rounded-lg border p-4 ${connectSuccess.includes('registered') || connectSuccess.includes('Registered') ? 'border-emerald-600/30 bg-emerald-500/5' : 'border-slate-300/60 bg-slate-200/30 dark:border-slate-700 dark:bg-slate-800/50'}`}>
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold bg-blue-500/20 text-blue-400">3</div>
                  <h4 className="text-sm font-semibold">Register with Tesla Fleet API</h4>
                </div>
                <div className="space-y-3">
                  <p className="text-xs text-slate-400">Enter the domain hosting your public key and register. You can re-register at any time.</p>
                  <div className="flex gap-2 items-center">
                    <input
                      type="text"
                      className="input flex-1 text-sm"
                      placeholder="e.g., username.github.io"
                      value={regDomain}
                      onChange={(e) => setRegDomain(e.target.value)}
                    />
                    <button onClick={handleRegister} disabled={!!connectLoading || !regDomain.trim()} className="btn-primary text-sm">
                      {connectLoading === 'register' ? 'Registering...' : 'Register'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Step D: Authenticate */}
            {publicKey && (
              <div className={`rounded-lg border p-4 ${authStatus?.authenticated ? 'border-emerald-600/30 bg-emerald-500/5' : 'border-slate-300/60 bg-slate-200/30 dark:border-slate-700 dark:bg-slate-800/50'}`}>
                <div className="flex items-center gap-2 mb-2">
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${authStatus?.authenticated ? 'bg-emerald-500/20 text-emerald-400' : 'bg-blue-500/20 text-blue-400'}`}>
                    {authStatus?.authenticated ? <Check className="w-3.5 h-3.5" /> : '4'}
                  </div>
                  <h4 className="text-sm font-semibold">Authenticate with Tesla</h4>
                </div>
                {!authStatus?.authenticated ? (
                  <div>
                    <p className="text-xs text-slate-400 mb-2">Complete registration above first, then authenticate.</p>
                    {authStatus?.auth_url && (
                      <a href={authStatus.auth_url} className="btn-success text-sm inline-flex items-center gap-2">
                        <ExternalLink className="w-4 h-4" /> Authenticate with Tesla
                      </a>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-emerald-400">Authenticated with Tesla.</p>
                )}
              </div>
            )}

            {/* Step E: Discover Site */}
            {authStatus?.authenticated && !authStatus?.energy_site_id && (
              <div className="rounded-lg border border-slate-300/60 bg-slate-200/30 dark:border-slate-700 dark:bg-slate-800/50 p-4">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold bg-blue-500/20 text-blue-400">5</div>
                  <h4 className="text-sm font-semibold">Discover Powerwall</h4>
                </div>
                <p className="text-xs text-slate-400 mb-2">Find your Powerwall energy site on your Tesla account.</p>
                <button onClick={handleDiscoverSite} disabled={!!connectLoading} className="btn-primary text-sm">
                  {connectLoading === 'discover' ? 'Discovering...' : 'Discover Site'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Step 3: Location */}
      <div className="card">
        <div className="flex items-center gap-2 mb-4">
          <MapPin className="w-4.5 h-4.5 text-blue-400" />
          <h3 className="font-semibold">Location</h3>
          {setupStatus?.has_location && (
            <span className="ml-auto text-xs bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full flex items-center gap-1">
              <Check className="w-3 h-3" /> Set
            </span>
          )}
        </div>

        <p className="text-sm text-slate-400 mb-4">
          Your location is used for solar generation forecasts and sunrise/sunset timing.
        </p>

        {locationError && (
          <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 mb-3 text-sm text-red-400">
            {locationError}
          </div>
        )}
        {locationSuccess && (
          <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-3 mb-3 text-sm text-emerald-400">
            {locationSuccess}
          </div>
        )}

        <div className="flex gap-2 mb-3">
          <input
            type="text"
            className="input flex-1"
            placeholder="Enter your address (e.g., 123 Main St, Austin, TX)"
            value={address}
            onChange={(e) => { setAddress(e.target.value); setGeocodeResult(null); setLocationSuccess('') }}
            onKeyDown={(e) => { if (e.key === 'Enter') handleGeocode() }}
          />
          <button
            onClick={handleGeocode}
            disabled={geocoding || !address.trim()}
            className="btn-primary flex items-center gap-2"
          >
            {geocoding ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Search className="w-4 h-4" />
            )}
            Look Up
          </button>
        </div>

        {geocodeResult && (
          <div className="bg-slate-200/50 dark:bg-slate-800 rounded-lg p-4 mb-3">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200 mb-2">{geocodeResult.display_name}</p>
            <div className="flex gap-6 text-sm text-slate-400 mb-3">
              <span>Lat: {geocodeResult.latitude.toFixed(4)}</span>
              <span>Lon: {geocodeResult.longitude.toFixed(4)}</span>
              <span>Timezone: {geocodeResult.timezone}</span>
            </div>
            <button
              onClick={handleSaveLocation}
              disabled={locationSaving}
              className="btn-success text-sm"
            >
              {locationSaving ? 'Saving...' : 'Use This Location'}
            </button>
          </div>
        )}

        {/* Show current location if set */}
        {setupData?.latitude && setupData.latitude !== 0 && !geocodeResult && (
          <div className="bg-slate-200/50 dark:bg-slate-800/50 rounded-lg p-3 text-sm text-slate-500 dark:text-slate-400">
            <p>Current: {setupData.address || `${setupData.latitude.toFixed(4)}, ${setupData.longitude.toFixed(4)}`}</p>
            <p className="text-xs text-slate-600 mt-1">Timezone: {setupData.timezone || 'Auto-detected'}</p>
          </div>
        )}
      </div>

      {/* Solar Configuration */}
      <div className="card">
        <div className="flex items-center gap-2 mb-4">
          <Sun className="w-4.5 h-4.5 text-amber-400" />
          <h3 className="font-semibold">Solar Panel Configuration</h3>
          {solarConfig?.configured && (
            <span className="ml-auto text-xs bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full flex items-center gap-1">
              <Check className="w-3 h-3" /> Configured
            </span>
          )}
        </div>

        <p className="text-sm text-slate-400 mb-4">
          Configure your solar array for accurate generation forecasts. Check your installation documents or Tesla app for these values.
        </p>

        {solarError && (
          <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 mb-3 text-sm text-red-400">{solarError}</div>
        )}
        {solarSuccess && (
          <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-3 mb-3 text-sm text-emerald-400">{solarSuccess}</div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm text-slate-400 mb-1">
              Array Size (kW DC)
              <span className="text-slate-600 ml-1">- total panel capacity</span>
            </label>
            <input
              type="number"
              step="0.1"
              min="0"
              className="input w-full"
              placeholder="e.g., 11.5"
              value={solarCapacity || ''}
              onChange={(e) => setSolarCapacity(Number(e.target.value))}
            />
          </div>

          <div>
            <label className="block text-sm text-slate-400 mb-1">
              Panel Tilt (degrees)
              <span className="text-slate-600 ml-1">- 0=flat, 90=vertical</span>
            </label>
            <input
              type="number"
              step="1"
              min="0"
              max="90"
              className="input w-full"
              value={solarTilt}
              onChange={(e) => setSolarTilt(Number(e.target.value))}
            />
          </div>

          <div>
            <label className="block text-sm text-slate-400 mb-1">
              Panel Azimuth (degrees)
            </label>
            <select
              className="select w-full"
              value={solarAzimuth}
              onChange={(e) => setSolarAzimuth(Number(e.target.value))}
            >
              {SOLAR_AZIMUTH_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm text-slate-400 mb-1">
              DC/AC Ratio
              <span className="text-slate-600 ml-1">- panels to inverter ratio</span>
            </label>
            <input
              type="number"
              step="0.05"
              min="0.5"
              max="2.0"
              className="input w-full"
              value={solarDcAc}
              onChange={(e) => setSolarDcAc(Number(e.target.value))}
            />
          </div>

          <div>
            <label className="block text-sm text-slate-400 mb-1">
              Inverter Efficiency
              <span className="text-slate-600 ml-1">- typically 0.95-0.98</span>
            </label>
            <input
              type="number"
              step="0.01"
              min="0.8"
              max="1.0"
              className="input w-full"
              value={solarInverterEff}
              onChange={(e) => setSolarInverterEff(Number(e.target.value))}
            />
          </div>

          <div>
            <label className="block text-sm text-slate-400 mb-1">
              System Losses (%)
              <span className="text-slate-600 ml-1">- wiring, soiling, shading</span>
            </label>
            <input
              type="number"
              step="1"
              min="0"
              max="50"
              className="input w-full"
              value={solarLosses}
              onChange={(e) => setSolarLosses(Number(e.target.value))}
            />
          </div>
        </div>

        {/* Additional solar arrays (issue #54). The fields above are the Main Array. */}
        <div className="mt-6">
          <div className="flex items-center justify-between mb-2">
            <label className="block text-sm text-slate-400">
              Additional Arrays
              <span className="text-slate-600 ml-1">- different roof faces / tilts (optional)</span>
            </label>
            <span className="text-xs text-slate-500">
              {solarArrayCount} array{solarArrayCount === 1 ? '' : 's'} · {solarTotalCapacity.toFixed(1)} kW total
            </span>
          </div>

          {solarArrays.length > 0 && (
            <div className="space-y-3 mb-3">
              {solarArrays.map((arr, i) => (
                <div key={i} className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/50 p-4">
                  <div className="flex items-center justify-between mb-3">
                    <input
                      type="text"
                      className="input text-sm flex-1 mr-2"
                      placeholder={`Array ${i + 2}`}
                      value={arr.name}
                      onChange={(e) => updateSolarArray(i, { name: e.target.value })}
                    />
                    <button
                      onClick={() => removeSolarArray(i)}
                      className="text-red-400 hover:text-red-500 p-1"
                      title="Remove array"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs text-slate-500 mb-1">Size (kW DC)</label>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        className="input w-full text-sm"
                        placeholder="e.g., 4.0"
                        value={arr.capacity_kw || ''}
                        onChange={(e) => updateSolarArray(i, { capacity_kw: Number(e.target.value) })}
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 mb-1">Tilt (°)</label>
                      <input
                        type="number"
                        step="1"
                        min="0"
                        max="90"
                        className="input w-full text-sm"
                        value={arr.tilt}
                        onChange={(e) => updateSolarArray(i, { tilt: Number(e.target.value) })}
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 mb-1">Azimuth</label>
                      <select
                        className="select w-full text-sm"
                        value={arr.azimuth}
                        onChange={(e) => updateSolarArray(i, { azimuth: Number(e.target.value) })}
                      >
                        {SOLAR_AZIMUTH_OPTIONS.map(opt => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {solarArrayCount < MAX_SOLAR_ARRAYS ? (
            <button
              onClick={addSolarArray}
              className="flex items-center gap-1 text-xs text-blue-500 hover:underline"
            >
              <Plus className="w-3 h-3" /> Add Array
            </button>
          ) : (
            <p className="text-xs text-slate-500">Maximum of {MAX_SOLAR_ARRAYS} arrays.</p>
          )}
        </div>

        <button
          onClick={handleSaveSolar}
          disabled={solarSaving || !solarCapacity}
          className="btn-primary mt-4"
        >
          {solarSaving ? 'Saving & Refreshing Forecast...' : 'Save Solar Configuration'}
        </button>
      </div>

      {/* GridMind Optimize */}
      {authStatus?.authenticated && (
        <div className={`card transition-all ${
          optimizeEnabled
            ? 'border-emerald-500/50 bg-emerald-50/40 dark:bg-emerald-950/20 dark:border-emerald-500/40 ring-1 ring-emerald-500/20'
            : ''
        }`}>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Activity className={`w-4.5 h-4.5 ${optimizeEnabled ? 'text-emerald-500' : 'text-slate-400 dark:text-slate-500'}`} />
              <h3 className="font-semibold">GridMind Optimize</h3>
              {!optimizeEnabled && (
                <span className="text-[10px] bg-slate-200/60 text-slate-500 dark:bg-slate-800 dark:text-slate-500 px-1.5 py-0.5 rounded font-medium">OFF</span>
              )}
            </div>
            {optimizeEnabled && (
              <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                optimizeStatus?.phase === 'dumping'
                  ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400 animate-pulse'
                  : optimizeStatus?.phase === 'peak_hold'
                  ? 'bg-blue-500/20 text-blue-600 dark:text-blue-400'
                  : optimizeStatus?.phase === 'complete'
                  ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                  : 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
              }`}>
                {optimizeStatus?.phase === 'dumping' ? 'Dumping to Grid' :
                 optimizeStatus?.phase === 'peak_hold' ? 'Holding Battery' :
                 optimizeStatus?.phase === 'complete' ? 'Peak Complete' : 'Enabled — Waiting for Peak'}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mb-3">
            Smart peak export strategy. Holds battery during peak hours, then intelligently dumps to grid
            for maximum export credits before peak ends. Timing adapts daily based on battery level, home
            load, and time remaining.
          </p>

          {optimizeEnabled && optimizeStatus?.last_calculation && (
            <div className="bg-emerald-50/50 dark:bg-slate-800/50 border border-emerald-200/30 dark:border-slate-700/50 rounded-lg p-3 mb-3 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">Phase</span>
                <span className="font-medium text-slate-700 dark:text-slate-300 capitalize">{optimizeStatus.phase}</span>
              </div>
              {optimizeStatus.last_calculation.available_kwh !== undefined && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Available to dump</span>
                  <span className="font-medium text-slate-700 dark:text-slate-300">{optimizeStatus.last_calculation.available_kwh} kWh</span>
                </div>
              )}
              {optimizeStatus.last_calculation.minutes_needed !== undefined && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Time needed</span>
                  <span className="font-medium text-slate-700 dark:text-slate-300">{optimizeStatus.last_calculation.minutes_needed} min</span>
                </div>
              )}
              {optimizeStatus.last_calculation.minutes_remaining !== undefined && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Peak time remaining</span>
                  <span className="font-medium text-slate-700 dark:text-slate-300">{optimizeStatus.last_calculation.minutes_remaining} min</span>
                </div>
              )}
              {optimizeStatus.estimated_finish && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Estimated dump finish</span>
                  <span className="font-medium text-emerald-600 dark:text-emerald-400">{optimizeStatus.estimated_finish}</span>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 mb-3">
            <div>
              <label className="text-[10px] text-slate-400 block mb-0.5">Peak Start</label>
              <select className="select w-full text-sm" value={optimizePeakStart}
                onChange={(e) => setOptimizePeakStart(Number(e.target.value))} disabled={optimizeEnabled}>
                {Array.from({length: 24}, (_, i) => (
                  <option key={i} value={i}>{i === 0 ? '12:00 AM' : i < 12 ? `${i}:00 AM` : i === 12 ? '12:00 PM' : `${i-12}:00 PM`}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] text-slate-400 block mb-0.5">Peak End</label>
              <select className="select w-full text-sm" value={optimizePeakEnd}
                onChange={(e) => setOptimizePeakEnd(Number(e.target.value))} disabled={optimizeEnabled}>
                {Array.from({length: 24}, (_, i) => (
                  <option key={i} value={i}>{i === 0 ? '12:00 AM' : i < 12 ? `${i}:00 AM` : i === 12 ? '12:00 PM' : `${i-12}:00 PM`}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] text-slate-400 block mb-0.5">Buffer (min)</label>
              <input type="number" className="input w-full text-sm" value={optimizeBuffer} min={5} max={60}
                onChange={(e) => setOptimizeBuffer(Number(e.target.value))} disabled={optimizeEnabled} />
            </div>
            <div>
              <label className="text-[10px] text-slate-400 block mb-0.5">Min Reserve %</label>
              <input type="number" className="input w-full text-sm" value={optimizeMinReserve} min={0} max={50}
                onChange={(e) => setOptimizeMinReserve(Number(e.target.value))} disabled={optimizeEnabled} />
            </div>
          </div>

          <button
            onClick={handleToggleOptimize}
            disabled={saving === 'optimize'}
            className={`w-full ${optimizeEnabled
              ? 'btn bg-slate-200/80 hover:bg-slate-300/80 text-slate-600 border border-slate-300/40 dark:bg-slate-700 dark:hover:bg-slate-600 dark:text-slate-300 dark:border-transparent'
              : 'btn bg-emerald-600 hover:bg-emerald-700 text-white dark:bg-emerald-600 dark:hover:bg-emerald-500'
            }`}
          >
            {saving === 'optimize' ? 'Switching...' :
              optimizeEnabled ? 'Disable GridMind Optimize' :
              <span className="flex items-center justify-center gap-2"><Zap className="w-4 h-4" /> Enable GridMind Optimize</span>}
          </button>
        </div>
      )}

      {/* Utility Rates (TOU) */}
      {authStatus?.authenticated && (
        <div className="card">
          <div className="flex items-center gap-2 mb-2">
            <Zap className="w-4.5 h-4.5 text-amber-400" />
            <h3 className="font-semibold">Utility Rates (TOU)</h3>
          </div>
          <p className="text-xs text-slate-500 mb-4">
            Configure your utility's flat or time-of-use rate plan. GridMind Optimize uses these periods to
            target your real peak window; without a plan it falls back to the manual Peak Start/End hours above.
          </p>
          <TariffConfig />
        </div>
      )}

      {/* Off-Grid Mode */}
      {authStatus?.authenticated && (
        <div className={`card ${
          offgridActive
            ? 'border-red-500/50 bg-red-50/50 dark:bg-red-950/30 dark:border-red-500/40'
            : 'border-red-300/30 dark:border-red-900/30'
        }`}>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4.5 h-4.5 text-red-500" />
              <h3 className="font-semibold text-red-700 dark:text-red-400">Off-Grid Mode</h3>
            </div>
            {offgridActive && (
              <span className="text-xs bg-red-500/20 text-red-600 dark:text-red-400 px-2 py-0.5 rounded-full font-medium animate-pulse">Active</span>
            )}
          </div>
          <p className="text-xs text-red-600/70 dark:text-red-400/60 mb-3">
            Disconnects from the grid. Solar and battery power your home exclusively. Use with caution.
          </p>
          <button
            onClick={handleToggleOffgrid}
            disabled={saving === 'offgrid'}
            className={`w-full ${offgridActive
              ? 'btn bg-red-600 hover:bg-red-700 text-white'
              : 'btn bg-red-100 hover:bg-red-200 text-red-700 border border-red-300/50 dark:bg-red-600/20 dark:hover:bg-red-600/30 dark:text-red-400 dark:border-red-600/30'
            }`}
          >
            {saving === 'offgrid' ? 'Switching...' : offgridActive ? 'Disable Off-Grid Mode' : 'Enable Off-Grid Mode'}
          </button>
        </div>
      )}

      {/* Manual Controls */}
      {authStatus?.authenticated && (
        <div className={`card ${modeStatus && !modeStatus.manual_allowed ? 'opacity-60' : ''}`}>
          <div className="flex items-center gap-2 mb-4">
            <Sliders className="w-4.5 h-4.5 text-blue-400" />
            <h3 className="font-semibold">Manual Control</h3>
          </div>

          {modeStatus && !modeStatus.manual_allowed && (
            <div className="bg-amber-100/80 dark:bg-amber-500/10 border border-amber-300/50 dark:border-amber-500/30 rounded-lg p-3 mb-4 text-xs text-amber-700 dark:text-amber-400 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Manual controls locked: {modeStatus.block_reason}. Disable the active mode to make changes.</span>
            </div>
          )}

          <div className="space-y-4">
            {/* Operation Mode */}
            <div>
              <label className="block text-sm text-slate-400 mb-2">Operation Mode</label>
              <div className="flex gap-2">
                <button
                  onClick={() => handleSetMode('self_consumption')}
                  disabled={saving === 'mode'}
                  className={`flex-1 py-3 rounded-lg font-medium text-sm transition-colors ${
                    mode === 'self_consumption'
                      ? 'bg-slate-700 text-white dark:bg-blue-600'
                      : 'bg-slate-200/80 text-slate-500 hover:bg-slate-300/80 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700'
                  }`}
                >
                  Self-Powered
                </button>
                <button
                  onClick={() => handleSetMode('autonomous')}
                  disabled={saving === 'mode'}
                  className={`flex-1 py-3 rounded-lg font-medium text-sm transition-colors ${
                    mode === 'autonomous'
                      ? 'bg-slate-700 text-white dark:bg-blue-600'
                      : 'bg-slate-200/80 text-slate-500 hover:bg-slate-300/80 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700'
                  }`}
                >
                  Time-Based Control
                </button>
              </div>
            </div>

            {/* Backup Reserve */}
            <div>
              <label className="block text-sm text-slate-400 mb-2">
                Backup Reserve: <span className="font-bold text-white">{reserve}%</span>
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={reserve}
                  onChange={(e) => setReserve(Number(e.target.value))}
                  className="flex-1 accent-blue-500"
                />
                <button
                  onClick={handleSetReserve}
                  disabled={saving === 'reserve'}
                  className="btn-primary text-sm"
                >
                  {saving === 'reserve' ? 'Saving...' : 'Apply'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Notifications */}
      <div className="card">
        <div className="flex items-center gap-2 mb-1">
          <Bell className="w-4 h-4 text-blue-400" />
          <span className="card-header mb-0">Notifications</span>
        </div>
        <p className="text-xs text-slate-500 mb-4">
          Get notified about grid outages, optimizer activity, and automation events via email or webhooks (Slack/Discord).
        </p>
        <NotificationConfig />
      </div>

      {/* System Investment */}
      <div className="card">
        <div className="card-header">System Investment</div>
        <p className="text-xs text-slate-500 mb-4">
          Enter the total cost of your solar + battery system to track break-even progress on the Value page.
        </p>
        <SystemCostConfig />
      </div>

      {/* Backup & Restore */}
      <BackupConfig />

      {/* AI Provider Configuration */}
      <div className="card">
        <div className="card-header">AI Insights</div>
        <p className="text-xs text-slate-500 mb-4">
          Enable AI-powered energy insights, anomaly detection, and monthly bill estimates. Choose a provider and add an API key. Gemini and Groq offer free tiers.
        </p>
        <AIProviderConfig />
      </div>

      {/* EIA Grid Mix Configuration */}
      <div className="card">
        <div className="card-header">Grid Energy Sources (EIA)</div>
        <p className="text-xs text-slate-500 mb-4">
          Add a free EIA API key to see real-time grid fuel mix (hydro, wind, solar, gas, etc.) on the Dashboard and Grid page.
          Your balancing authority region is auto-detected from your location, or you can override it manually.
        </p>
        <EIAConfig />
      </div>

      {/* Site Info */}
      {siteConfig && (
        <div className="card">
          <div className="card-header">Site Information</div>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <span className="text-slate-500">Site Name</span>
              <p className="font-medium">{siteConfig.site_name || 'N/A'}</p>
            </div>
            <div>
              <span className="text-slate-500">Battery</span>
              <p className="font-medium">{siteConfig.battery_description || `${siteConfig.battery_count} units`}</p>
            </div>
            <div>
              <span className="text-slate-500">Storage Capacity</span>
              <p className="font-medium">{siteConfig.total_capacity_kwh ? `${siteConfig.total_capacity_kwh} kWh` : 'N/A'}</p>
            </div>
            <div>
              <span className="text-slate-500">Max Power Output</span>
              <p className="font-medium">{siteConfig.nameplate_power_kw ? `${siteConfig.nameplate_power_kw} kW` : 'N/A'}</p>
            </div>
            <div>
              <span className="text-slate-500">Storm Watch Mode</span>
              <p className="font-medium">{siteConfig.storm_mode_enabled ? 'Enabled' : 'Disabled'}</p>
            </div>
            {siteConfig.firmware_version && (
              <div>
                <span className="text-slate-500">Powerwall Firmware</span>
                <p className="font-medium font-mono text-xs mt-0.5">{siteConfig.firmware_version}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Support */}
      <div className="card text-center py-6">
        <p className="text-sm text-slate-500 mb-3">Enjoying GridMind? Consider supporting the project.</p>
        <a
          href="https://buymeacoffee.com/smidley"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-amber-400 hover:bg-amber-500 text-slate-900 font-medium text-sm rounded-lg transition-colors"
        >
          <span>☕</span>
          Buy Me a Coffee
        </a>
      </div>
    </div>
  )
}
