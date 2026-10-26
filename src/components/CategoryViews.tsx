'use client'

import Link from 'next/link'
import { useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { SlidersHorizontal } from 'lucide-react'
import BudgetFilter from '@/components/BudgetFilter'
import { budgetFromSearch, budgetToSearch, inBudget, type Budget } from '@/lib/budget'
import AssetCard from '@/components/AssetCard'
import RequestButton from '@/components/concierge/RequestButton'
import { inView, normalizeView, viewsFor } from '@/lib/listing-views'

export type CategoryListing = {
  id: string; title: string; slug: string; category: string; subcategory: string | null; mode: string
  location: string; country: string; priceDisplay: string; price: number | null; images: string[]; status: string; featured: boolean
}

type Props = { category: string; categorySlug: string; categoryLabel: string; listings: CategoryListing[] }

// The category's listings with tabs (For Sale / For Rent / ...) where it has
// them. The page itself stays cached at the edge: the view is read from the
// address in the browser, so a shared ?view=for_rent link opens on rentals.
export function CategoryViews({ category, categorySlug, categoryLabel, listings, view, budget = {}, setBudget }: Props & { view: string | null; budget?: Budget; setBudget?: (b: Budget) => void }) {
  const pathname = usePathname()
  const views = viewsFor(category)
  const inTab = inView(listings, view)
  const budgetOn = budget.min !== undefined || budget.max !== undefined
  const shown = budgetOn ? inTab.filter((l) => inBudget(l.price, budget.min, budget.max)) : inTab
  const hiddenNoPrice = budgetOn ? inTab.filter((l) => l.price === null).length : 0
  const [panelOpen, setPanelOpen] = useState(false)
  // Tabs keep the budget in the address.
  const keep = budgetToSearch(budget)
  const tabHref = (key: string | null) => {
    const p = [key ? `view=${key}` : '', keep].filter(Boolean).join('&')
    return p ? `${pathname}?${p}` : pathname
  }
  const viewLabel = views.find((v) => v.key === view)?.label
  const tab = (active: boolean) => ({
    border: `1px solid ${active ? '#14130f' : '#d6cfbf'}`,
    background: active ? 'rgba(122,92,36,0.07)' : 'transparent',
    color: active ? '#7a5c24' : '#5e584c',
    fontFamily: 'var(--font-inter)',
  })
  const topic = viewLabel ? `${categoryLabel}: ${viewLabel}` : categoryLabel

  return (
    <div className="max-w-7xl mx-auto px-5 md:px-12 py-10">
      {views.length > 0 && (
        <nav data-view-tabs aria-label={`${categoryLabel} views`} className="flex flex-wrap gap-2 mb-8">
          <Link href={tabHref(null)} scroll={false} aria-current={view === null ? 'page' : undefined} className="inline-flex items-center min-h-11 px-4 text-[11px] tracking-[0.16em] uppercase" style={tab(view === null)}>
            All
          </Link>
          {views.map((v) => (
            <Link key={v.key} href={tabHref(v.key)} scroll={false} aria-current={view === v.key ? 'page' : undefined} className="inline-flex items-center min-h-11 px-4 text-[11px] tracking-[0.16em] uppercase" style={tab(view === v.key)}>
              {v.label}
            </Link>
          ))}
        </nav>
      )}
      {setBudget && inTab.length > 0 && (
        <div className="mb-8">
          <button
            type="button"
            data-budget-toggle
            aria-expanded={panelOpen || budgetOn}
            onClick={() => setPanelOpen((o) => !o)}
            className="inline-flex items-center gap-2 min-h-11 px-4 text-xs tracking-[0.14em] uppercase"
            style={{ border: '1px solid #c4bcaa', color: '#14130f', background: budgetOn ? 'rgba(122,92,36,0.07)' : 'transparent', fontFamily: 'var(--font-inter)' }}
          >
            <SlidersHorizontal size={13} /> Budget{budgetOn ? ' (on)' : ''}
          </button>
          {(panelOpen || budgetOn) && (
            <div className="mt-4 max-w-sm p-4" style={{ background: '#fbf9f4', border: '1px solid #d6cfbf' }}>
              <BudgetFilter budget={budget} onChange={setBudget} hiddenNoPrice={hiddenNoPrice} />
            </div>
          )}
        </div>
      )}
      {shown.length === 0 && budgetOn && inTab.length > 0 ? (
        <div className="text-center py-16">
          <p className="text-lg mb-2" style={{ fontFamily: 'var(--font-playfair)', color: '#14130f' }}>
            Nothing fits that budget
          </p>
          <p className="text-sm" style={{ color: '#5e584c', fontFamily: 'var(--font-inter)' }}>
            Try a higher budget, or clear it to see everything here.
          </p>
        </div>
      ) : shown.length === 0 ? (
        <div className="text-center py-20">
          <p className="text-lg mb-2" style={{ fontFamily: 'var(--font-playfair)', color: '#14130f' }}>
            {viewLabel ? `No ${viewLabel.toLowerCase()} listed yet` : `No ${categoryLabel.toLowerCase()} listed yet`}
          </p>
          <p className="text-sm mb-8 max-w-md mx-auto" style={{ color: '#5e584c', fontFamily: 'var(--font-inter)' }}>
            New pieces arrive privately before they are listed. Tell us what you are looking for and a specialist will find it for you.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <RequestButton topic={topic} label={`Find ${topic.toLowerCase()} for me`} className="inline-flex items-center justify-center min-h-12 px-8 text-xs tracking-[0.2em] uppercase" style={{ background: '#14130f', color: '#f4f0e8', fontFamily: 'var(--font-inter)' }}>
              Tell us what you want
            </RequestButton>
            <Link href="/catalog" className="inline-flex items-center justify-center min-h-12 px-8 text-xs tracking-[0.2em] uppercase transition-colors hover:bg-[rgba(122,92,36,0.05)]" style={{ border: '1px solid rgba(20,19,15,0.23)', color: '#7a5c24', fontFamily: 'var(--font-inter)' }}>
              Browse all collections
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {shown.map((asset) => (
            <AssetCard key={asset.id} asset={asset} href={`/catalog/${categorySlug}/${asset.slug}`} />
          ))}
        </div>
      )}
    </div>
  )
}

export default function CategoryViewsFromAddress(props: Props) {
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const view = normalizeView(props.category, params.get('view'))
  const budget = budgetFromSearch(params.toString())
  // Changing the budget keeps the view and any other parameter in the address.
  const setBudget = (b: Budget) => {
    const next = new URLSearchParams(params.toString())
    next.delete('min')
    next.delete('max')
    for (const [k, v] of new URLSearchParams(budgetToSearch(b))) next.set(k, v)
    const qs = next.toString()
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
  }
  return <CategoryViews {...props} view={view} budget={budget} setBudget={setBudget} />
}
