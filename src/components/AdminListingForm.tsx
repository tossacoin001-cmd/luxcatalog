'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { SPEC_TEMPLATES } from '@/lib/taxonomy'
import { useRouter } from 'next/navigation'
import { X, Loader2, Plus } from 'lucide-react'
import HighlightsEditor from '@/components/HighlightsEditor'
import CategoryPicker from '@/components/CategoryPicker'
import type { Mode } from '@/lib/taxonomy'

const inputStyle = {
  background: '#fbf9f4',
  border: '1px solid #d6cfbf',
  color: '#14130f',
  fontFamily: 'var(--font-inter)',
}

export interface AdminListingFormValues {
  id?: string
  title: string
  category: string
  subcategory?: string | null
  mode?: string
  description: string
  priceDisplay: string
  price: string
  location: string
  country: string
  images: string[]
  features: string[]
  status: string
  featured: boolean
  hireAvailable: boolean
  hireRateDisplay: string
  specs?: Record<string, string>
}

const TEMPLATE_LABELS = new Set(Object.values(SPEC_TEMPLATES).flat())

interface SpecRow {
  key: string
  value: string
}

const emptyForm: AdminListingFormValues = {
  title: '',
  category: 'real_estate',
  subcategory: 'for_sale',
  mode: 'sale',
  description: '',
  priceDisplay: '',
  price: '',
  location: '',
  country: '',
  images: [],
  features: [],
  status: 'available',
  featured: false,
  hireAvailable: false,
  hireRateDisplay: '',
}

export default function AdminListingForm({ listing, restricted }: { listing?: AdminListingFormValues; restricted?: boolean }) {
  const router = useRouter()
  const isEdit = !!listing?.id
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [form, setForm] = useState<AdminListingFormValues>(listing ?? emptyForm)
  const [specRows, setSpecRows] = useState<SpecRow[]>(() => {
    const entries = Object.entries(listing?.specs ?? {})
    return entries.length > 0 ? entries.map(([key, value]) => ({ key, value })) : [{ key: '', value: '' }]
  })

  const set = <K extends keyof AdminListingFormValues>(key: K, val: AdminListingFormValues[K]) =>
    setForm((f) => ({ ...f, [key]: val }))

  const setSpecRow = (i: number, field: keyof SpecRow, val: string) =>
    setSpecRows((rows) => rows.map((r, idx) => (idx === i ? { ...r, [field]: val } : r)))

  // Adds the sub-collection's ready-made spec labels as empty rows (keeps
  // anything already filled in).
  const addTemplateRows = (labels: string[]) =>
    setSpecRows((rows) => {
      // Unfilled rows from a previously chosen collection are dropped.
      const filled = rows.filter((r) => r.value.trim() || (r.key.trim() && !TEMPLATE_LABELS.has(r.key.trim())))
      const have = new Set(filled.map((r) => r.key.trim().toLowerCase()))
      const extra = labels.filter((l) => !have.has(l.toLowerCase())).map((key) => ({ key, value: '' }))
      const next = [...filled, ...extra]
      return next.length ? next : [{ key: '', value: '' }]
    })

  const addSpecRow = () => setSpecRows((rows) => [...rows, { key: '', value: '' }])
  const removeSpecRow = (i: number) => setSpecRows((rows) => rows.filter((_, idx) => idx !== i))

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setUploading(true)
    try {
      const uploaded: string[] = []
      for (const file of Array.from(files)) {
        const body = new FormData()
        body.append('file', file)
        const res = await fetch('/api/admin/upload', { method: 'POST', body })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.error || 'One or more photos failed to upload. Please try again.')
        uploaded.push(data.url)
      }
      set('images', [...form.images, ...uploaded])
      toast.success(`${uploaded.length} photo${uploaded.length > 1 ? 's' : ''} uploaded.`)
    } catch (err) {
      toast.error((err as Error).message || 'One or more photos failed to upload. Please try again.')
    } finally {
      setUploading(false)
    }
  }

  const removeImage = (url: string) => set('images', form.images.filter((i) => i !== url))

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      const specs = Object.fromEntries(
        specRows.filter((r) => r.key.trim() && r.value.trim()).map((r) => [r.key.trim(), r.value.trim()])
      )
      const payload = {
        ...form,
        features: form.features.map((f) => f.trim()).filter(Boolean),
        specs,
      }
      const res = await fetch(
        isEdit ? `/api/admin/listings/${listing!.id}` : '/api/admin/listings',
        {
          method: isEdit ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || (isEdit ? 'Failed to update listing.' : 'Failed to create listing. Please try again.'))
      toast.success(isEdit ? 'Listing updated.' : 'Listing created successfully.')
      router.push('/admin/listings')
      router.refresh()
    } catch (err) {
      toast.error((err as Error).message || (isEdit ? 'Failed to update listing.' : 'Failed to create listing. Please try again.'))
    } finally {
      setLoading(false)
    }
  }

  const fieldClass = 'w-full h-11 px-4 text-sm focus:outline-none transition-colors'
  const labelClass = 'block text-[11px] tracking-[0.15em] uppercase mb-2'
  const focusHandlers = {
    onFocus: (e: React.FocusEvent<HTMLElement>) => (e.currentTarget.style.borderColor = 'rgba(20,19,15,0.20)'),
    onBlur: (e: React.FocusEvent<HTMLElement>) => (e.currentTarget.style.borderColor = '#d6cfbf'),
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      {restricted && isEdit && (
        <div
          className="p-4 text-xs leading-relaxed"
          style={{ background: 'rgba(122,92,36,0.04)', border: '1px solid rgba(20,19,15,0.14)', color: '#5e584c', fontFamily: 'var(--font-inter)' }}
        >
          Saving changes sends this listing back for review before it&rsquo;s live again.
        </div>
      )}
      <div className="p-8" style={{ background: '#fbf9f4', border: '1px solid #d6cfbf' }}>
        <p className="text-[11px] tracking-[0.2em] uppercase mb-6" style={{ color: '#7a5c24', fontFamily: 'var(--font-inter)' }}>
          Basic Information
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="md:col-span-2">
            <label className={labelClass} style={{ color: '#5e584c', fontFamily: 'var(--font-inter)' }}>
              Title <span style={{ color: '#7a5c24' }}>*</span>
            </label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => set('title', e.target.value)}
              placeholder="e.g. Aqua: Lekki Sailing Apartment"
              required
              className={fieldClass}
              style={inputStyle}
              {...focusHandlers}
            />
          </div>

          <CategoryPicker
            allowModeOverride={!restricted}
            value={{ category: form.category, subcategory: form.subcategory ?? null, mode: (form.mode ?? 'sale') as Mode }}
            onChange={(v) => setForm((f) => ({ ...f, category: v.category, subcategory: v.subcategory, mode: v.mode }))}
            onTemplate={addTemplateRows}
          />

          <div>
            <label className={labelClass} style={{ color: '#5e584c', fontFamily: 'var(--font-inter)' }}>
              Status
            </label>
            <select
              value={form.status}
              onChange={(e) => set('status', e.target.value)}
              className={fieldClass}
              style={{ ...inputStyle, appearance: 'none' as const }}
            >
              <option value="available">Available</option>
              <option value="under_offer">Under Offer</option>
              <option value="sold">Sold</option>
            </select>
          </div>

          <div>
            <label className={labelClass} style={{ color: '#5e584c', fontFamily: 'var(--font-inter)' }}>
              Price (NGN)
            </label>
            <input
              type="number"
              value={form.price}
              onChange={(e) => set('price', e.target.value)}
              placeholder="e.g. 450000000"
              className={fieldClass}
              style={inputStyle}
              {...focusHandlers}
            />
            <p className="mt-1.5 text-[11px]" style={{ color: '#5e584c', fontFamily: 'var(--font-inter)' }}>
              Leave blank for &ldquo;Price On Application&rdquo; listings. Powers the NGN/USD toggle and sorting.
            </p>
          </div>

          <div>
            <label className={labelClass} style={{ color: '#5e584c', fontFamily: 'var(--font-inter)' }}>
              Price Display <span style={{ color: '#7a5c24' }}>*</span>
            </label>
            <input
              type="text"
              value={form.priceDisplay}
              onChange={(e) => set('priceDisplay', e.target.value)}
              placeholder="e.g. Price On Application (shown when Price NGN is blank)"
              required
              className={fieldClass}
              style={inputStyle}
              {...focusHandlers}
            />
          </div>

          <div>
            <label className={labelClass} style={{ color: '#5e584c', fontFamily: 'var(--font-inter)' }}>
              Location <span style={{ color: '#7a5c24' }}>*</span>
            </label>
            <input
              type="text"
              value={form.location}
              onChange={(e) => set('location', e.target.value)}
              placeholder="e.g. Banana Island, Ikoyi"
              required
              className={fieldClass}
              style={inputStyle}
              {...focusHandlers}
            />
          </div>

          <div>
            <label className={labelClass} style={{ color: '#5e584c', fontFamily: 'var(--font-inter)' }}>
              Country <span style={{ color: '#7a5c24' }}>*</span>
            </label>
            <input
              type="text"
              value={form.country}
              onChange={(e) => set('country', e.target.value)}
              placeholder="e.g. Nigeria"
              required
              className={fieldClass}
              style={inputStyle}
              {...focusHandlers}
            />
          </div>

          <div className="md:col-span-2">
            <label className={labelClass} style={{ color: '#5e584c', fontFamily: 'var(--font-inter)' }}>
              Description <span style={{ color: '#7a5c24' }}>*</span>
            </label>
            <textarea
              value={form.description}
              onChange={(e) => set('description', e.target.value)}
              placeholder="Compelling editorial description of the asset…"
              rows={5}
              required
              className="w-full px-4 py-3 text-sm focus:outline-none transition-colors resize-none"
              style={inputStyle}
              {...focusHandlers}
            />
          </div>

          <div className="md:col-span-2">
            <label className={labelClass} style={{ color: '#5e584c', fontFamily: 'var(--font-inter)' }}>
              Photos
            </label>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              multiple
              disabled={uploading}
              onChange={(e) => handleFiles(e.target.files)}
              className="w-full text-sm file:mr-4 file:py-2 file:px-4 file:border-0 file:text-xs file:tracking-wider file:uppercase disabled:opacity-60"
              style={{ color: '#5e584c', fontFamily: 'var(--font-inter)' }}
            />
            {uploading && (
              <p className="flex items-center gap-2 mt-2 text-xs" style={{ color: '#5e584c' }}>
                <Loader2 size={12} className="animate-spin" /> Uploading…
              </p>
            )}
            {form.images.length > 0 && (
              <div className="mt-4 grid grid-cols-3 md:grid-cols-4 gap-3">
                {form.images.map((url) => (
                  <div key={url} className="relative aspect-square group">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt="" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => removeImage(url)}
                      className="absolute top-1 right-1 p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                      style={{ background: 'rgba(244,240,232,0.94)', color: '#14130f' }}
                      aria-label="Remove photo"
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="md:col-span-2">
            <label className={labelClass} style={{ color: '#5e584c', fontFamily: 'var(--font-inter)' }}>
              Highlights (what the client gets)
            </label>
            <HighlightsEditor value={form.features} onChange={(v) => set('features', v)} />
          </div>

          <div className="md:col-span-2">
            <label className={labelClass} style={{ color: '#5e584c', fontFamily: 'var(--font-inter)' }}>
              Additional Details
            </label>
            <div className="space-y-2">
              {specRows.map((row, i) => (
                <div key={i} className="flex gap-2">
                  <input
                    type="text"
                    value={row.key}
                    onChange={(e) => setSpecRow(i, 'key', e.target.value)}
                    placeholder="e.g. Material, Bedrooms, Service Type"
                    className={fieldClass}
                    style={inputStyle}
                  />
                  <input
                    type="text"
                    value={row.value}
                    onChange={(e) => setSpecRow(i, 'value', e.target.value)}
                    placeholder="e.g. Solid Oak, 4, Armed Escort"
                    className={fieldClass}
                    style={inputStyle}
                  />
                  <button
                    type="button"
                    onClick={() => removeSpecRow(i)}
                    className="px-3 flex-shrink-0"
                    style={{ color: '#5e584c' }}
                    aria-label="Remove detail"
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={addSpecRow}
              className="mt-2 flex items-center gap-1.5 text-xs tracking-wider"
              style={{ color: '#7a5c24', fontFamily: 'var(--font-inter)' }}
            >
              <Plus size={12} /> Add Detail
            </button>
          </div>

          {!restricted && (
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                id="featured"
                checked={form.featured}
                onChange={(e) => set('featured', e.target.checked)}
                className="w-4 h-4 cursor-pointer"
                style={{ accentColor: '#7a5c24' }}
              />
              <label htmlFor="featured" className="text-sm cursor-pointer" style={{ color: '#5e584c', fontFamily: 'var(--font-inter)' }}>
                Feature this listing on the homepage
              </label>
            </div>
          )}
        </div>
      </div>

      {!restricted && form.category === 'supercar' && (
        <div className="p-8" style={{ background: '#fbf9f4', border: '1px solid #d6cfbf' }}>
          <p className="text-[11px] tracking-[0.2em] uppercase mb-6" style={{ color: '#7a5c24', fontFamily: 'var(--font-inter)' }}>
            Chauffeur Hire (ALLIO Drive)
          </p>
          <div className="flex items-center gap-3 mb-5">
            <input
              type="checkbox"
              id="hireAvailable"
              checked={form.hireAvailable}
              onChange={(e) => set('hireAvailable', e.target.checked)}
              className="w-4 h-4 cursor-pointer"
              style={{ accentColor: '#7a5c24' }}
            />
            <label htmlFor="hireAvailable" className="text-sm cursor-pointer" style={{ color: '#5e584c', fontFamily: 'var(--font-inter)' }}>
              Also available for chauffeur-driven hire, independent of sale status
            </label>
          </div>
          {form.hireAvailable && (
            <div>
              <label className={labelClass} style={{ color: '#5e584c', fontFamily: 'var(--font-inter)' }}>
                Hire Rate Display
              </label>
              <input
                type="text"
                value={form.hireRateDisplay}
                onChange={(e) => set('hireRateDisplay', e.target.value)}
                placeholder="e.g. From ₦350,000 / day"
                className={fieldClass}
                style={inputStyle}
                {...focusHandlers}
              />
            </div>
          )}
        </div>
      )}

      <div className="flex gap-4">
        <button
          type="submit"
          disabled={loading || uploading}
          className="px-10 py-4 text-xs tracking-[0.2em] uppercase transition-all disabled:opacity-60"
          style={{ background: '#14130f', color: '#f4f0e8', fontFamily: 'var(--font-inter)' }}
        >
          {loading ? (isEdit ? 'Saving…' : 'Creating…') : (isEdit ? 'Save Changes' : 'Create Listing')}
        </button>
        <button
          type="button"
          onClick={() => router.back()}
          className="px-8 py-4 text-xs tracking-[0.2em] uppercase transition-all"
          style={{ border: '1px solid #d6cfbf', color: '#5e584c', fontFamily: 'var(--font-inter)' }}
        >
          Cancel
        </button>
      </div>
    </form>
  )
}
