'use client'

import { useState, useMemo, useCallback, useSyncExternalStore } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import AssetCard from '@/components/AssetCard'
import { EASE_OUT_EXPO } from '@/components/motion/Reveal'
import { categoryHrefs, categoryLabels } from '@/lib/utils'
import BudgetFilter from '@/components/BudgetFilter'
import { budgetFromSearch, budgetToSearch, inBudget, formatNaira, type Budget } from '@/lib/budget'

interface Listing {
  id: string
  title: string
  slug: string
  category: string
  location: string
  country: string
  priceDisplay: string
  price: number | null
  images: string[]
  status: string
  featured: boolean
  subcategory?: string | null
  mode?: string
}

const categories = [
  { key: 'all', label: 'All Categories' },
  ...Object.entries(categoryLabels).map(([key, label]) => ({ key, label })),
]

const statusFilters = [
  { key: 'all', label: 'Any Status' },
  { key: 'available', label: 'Available' },
  { key: 'under_offer', label: 'Under Offer' },
  { key: 'sold', label: 'Sold' },
]

// The address is only read, never watched: the page itself changes it (replaceState).
const noSubscribe = () => () => {}

const sortOptions = [
  { key: 'featured', label: 'Featured First' },
  { key: 'price_asc', label: 'Price: Low to High' },
  { key: 'price_desc', label: 'Price: High to Low' },
  { key: 'newest', label: 'Newest' },
]

export default function CatalogClient({ listings: allListings }: { listings: Listing[] }) {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [status, setStatus] = useState('all')
  const [sort, setSort] = useState('featured')
  const [showFilters, setShowFilters] = useState(false)
  // A budget in the address (a shared link, a reload) applies once the page is
  // up: the server renders with none, the browser reads it from the address.
  const urlSearch = useSyncExternalStore(noSubscribe, () => window.location.search, () => '')
  const [chosen, setChosen] = useState<Budget | null>(null)
  const budget = useMemo(() => chosen ?? budgetFromSearch(urlSearch), [chosen, urlSearch])
  const budgetOn = budget.min !== undefined || budget.max !== undefined

  // Changing the budget updates the address too, without adding history entries.
  const setBudget = useCallback((b: Budget) => {
    setChosen(b)
    const url = new URL(window.location.href)
    url.searchParams.delete('min')
    url.searchParams.delete('max')
    for (const [k, v] of new URLSearchParams(budgetToSearch(b))) url.searchParams.set(k, v)
    window.history.replaceState(null, '', url.pathname + url.search + url.hash)
  }, [])

  const filtered = useMemo(() => {
    let list = [...allListings]

    if (search.trim()) {
      const q = search.toLowerCase()
      list = list.filter(
        (l) =>
          l.title.toLowerCase().includes(q) ||
          l.location.toLowerCase().includes(q) ||
          l.country.toLowerCase().includes(q) ||
          categoryLabels[l.category]?.toLowerCase().includes(q)
      )
    }

    if (category !== 'all') list = list.filter((l) => l.category === category)
    if (status !== 'all') list = list.filter((l) => l.status === status)
    if (budgetOn) list = list.filter((l) => inBudget(l.price, budget.min, budget.max))

    if (sort === 'featured') list = [...list].sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0))
    if (sort === 'price_asc') list = [...list].sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity))
    if (sort === 'price_desc') list = [...list].sort((a, b) => (b.price ?? 0) - (a.price ?? 0))

    return list
  }, [search, category, status, sort, allListings, budgetOn, budget.min, budget.max])

  // Listings with no figure cannot be compared with a budget; say how many are hidden.
  const hiddenNoPrice = useMemo(() => {
    if (!budgetOn) return 0
    let list = allListings.filter((l) => l.price === null)
    if (search.trim()) {
      const q = search.toLowerCase()
      list = list.filter((l) => l.title.toLowerCase().includes(q) || l.location.toLowerCase().includes(q) || l.country.toLowerCase().includes(q) || categoryLabels[l.category]?.toLowerCase().includes(q))
    }
    if (category !== 'all') list = list.filter((l) => l.category === category)
    if (status !== 'all') list = list.filter((l) => l.status === status)
    return list.length
  }, [allListings, budgetOn, search, category, status])


  return (
    <div className="max-w-7xl mx-auto px-5 md:px-12 py-10">
      {/* Search + filter bar */}
      <div className="flex flex-col md:flex-row gap-4 mb-8">
        {/* Search */}
        <div className="relative flex-1">
          <Search size={14} className="absolute left-4 top-1/2 -translate-y-1/2" style={{ color: '#5e584c' }} />
          <input
            type="text"
            placeholder="Search by name, city or country…"
            aria-label="Search the catalog"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full h-12 pl-10 pr-11 text-base md:text-sm focus:outline-none transition-colors"
            style={{
              background: '#fbf9f4',
              border: '1px solid #d6cfbf',
              color: '#14130f',
              fontFamily: 'var(--font-inter)',
            }}
            onFocus={(e) => (e.currentTarget.style.borderColor = 'rgba(20,19,15,0.20)')}
            onBlur={(e) => (e.currentTarget.style.borderColor = '#d6cfbf')}
          />
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-0 top-1/2 -translate-y-1/2 flex items-center justify-center w-11 h-11" aria-label="Clear search">
              <X size={14} style={{ color: '#5e584c' }} />
            </button>
          )}
        </div>

        <div className="flex gap-3">
          {/* Sort */}
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            aria-label="Sort listings"
            className="flex-1 md:flex-none md:min-w-[180px] h-12 px-4 pr-8 text-xs tracking-wider focus:outline-none appearance-none cursor-pointer"
            style={{
              background: '#fbf9f4',
              border: '1px solid #d6cfbf',
              color: '#5e584c',
              fontFamily: 'var(--font-inter)',
            }}
          >
            {sortOptions.map((o) => (
              <option key={o.key} value={o.key}>{o.label}</option>
            ))}
          </select>

          {/* Filter toggle (mobile) */}
          <button
            onClick={() => setShowFilters(!showFilters)}
            className="md:hidden flex items-center justify-center gap-2 h-12 px-4 text-xs tracking-wider transition-colors"
            aria-expanded={showFilters}
            style={{
              background: showFilters ? '#14130f' : '#fbf9f4',
              border: '1px solid #d6cfbf',
              color: showFilters ? '#f4f0e8' : '#5e584c',
              fontFamily: 'var(--font-inter)',
            }}
          >
            <SlidersHorizontal size={13} />
            {(status !== 'all' ? 1 : 0) + (budgetOn ? 1 : 0) > 0 ? `Filters (${(status !== 'all' ? 1 : 0) + (budgetOn ? 1 : 0)})` : 'Filters'}
          </button>
        </div>
      </div>

      {/* Mobile: categories as a swipeable chip rail, always visible. */}
      <div className="md:hidden -mx-5 px-5 mb-6 flex gap-2 overflow-x-auto no-scrollbar snap-x" role="group" aria-label="Category">
        {categories.map((c) => (
          <button
            key={c.key}
            onClick={() => setCategory(c.key)}
            aria-pressed={category === c.key}
            className="snap-start shrink-0 min-h-11 px-4 text-xs tracking-[0.12em] uppercase transition-colors duration-300"
            style={{
              fontFamily: 'var(--font-inter)',
              background: category === c.key ? '#14130f' : 'transparent',
              border: `1px solid ${category === c.key ? '#14130f' : '#d6cfbf'}`,
              color: category === c.key ? '#f4f0e8' : '#5e584c',
            }}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className="flex gap-8">
        {/* Sidebar filters: desktop always visible, mobile toggled */}
        <aside
          className={`${showFilters ? 'block' : 'hidden'} md:block w-full md:w-52 flex-shrink-0`}
        >
          {/* Category filter (desktop; mobile uses the chip rail) */}
          <div className="mb-8 hidden md:block">
            <p
              className="text-[11px] tracking-[0.2em] uppercase mb-4"
              style={{ color: '#7a5c24', fontFamily: 'var(--font-inter)' }}
            >
              Category
            </p>
            <div className="flex flex-col gap-2">
              {categories.map((c) => (
                <button
                  key={c.key}
                  onClick={() => setCategory(c.key)}
                  className="text-left text-xs min-h-10 px-3 transition-all"
                  style={{
                    fontFamily: 'var(--font-inter)',
                    background: category === c.key ? 'rgba(122,92,36,0.05)' : 'transparent',
                    border: category === c.key ? '1px solid rgba(20,19,15,0.15)' : '1px solid transparent',
                    color: category === c.key ? '#7a5c24' : '#5e584c',
                  }}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <BudgetFilter budget={budget} onChange={setBudget} hiddenNoPrice={hiddenNoPrice} />

          {/* Status filter */}
          <div className="mb-8">
            <p
              className="text-[11px] tracking-[0.2em] uppercase mb-4"
              style={{ color: '#7a5c24', fontFamily: 'var(--font-inter)' }}
            >
              Status
            </p>
            <div className="flex flex-col gap-2">
              {statusFilters.map((s) => (
                <button
                  key={s.key}
                  onClick={() => setStatus(s.key)}
                  className="text-left text-xs min-h-10 px-3 transition-all"
                  style={{
                    fontFamily: 'var(--font-inter)',
                    background: status === s.key ? 'rgba(122,92,36,0.05)' : 'transparent',
                    border: status === s.key ? '1px solid rgba(20,19,15,0.15)' : '1px solid transparent',
                    color: status === s.key ? '#7a5c24' : '#5e584c',
                  }}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* Reset */}
          {(category !== 'all' || status !== 'all' || search || budgetOn) && (
            <button
              onClick={() => { setCategory('all'); setStatus('all'); setSearch(''); setBudget({}) }}
              className="min-h-11 text-xs tracking-wider underline"
              style={{ color: '#5e584c', fontFamily: 'var(--font-inter)' }}
            >
              Clear all filters
            </button>
          )}
        </aside>

        {/* Grid */}
        <div className="flex-1 min-w-0">
          {/* Result count */}
          <p
            aria-live="polite"
            className="text-xs tracking-wider mb-6"
            style={{ color: '#5e584c', fontFamily: 'var(--font-inter)' }}
          >
            {filtered.length} asset{filtered.length !== 1 ? 's' : ''} found{budgetOn ? ` · budget ${budget.min !== undefined && budget.max !== undefined ? `${formatNaira(budget.min)} to ${formatNaira(budget.max)}` : budget.max !== undefined ? `up to ${formatNaira(budget.max)}` : `from ${formatNaira(budget.min!)}`}` : ''}
          </p>

          {filtered.length === 0 ? (
            <div className="text-center py-24">
              <p className="text-lg mb-2" style={{ fontFamily: 'var(--font-playfair)', color: '#14130f' }}>
                No assets match your criteria
              </p>
              <p className="text-sm" style={{ color: '#5e584c', fontFamily: 'var(--font-inter)' }}>
                {budgetOn ? 'Nothing fits that budget. Try a higher budget, or clear it to see everything.' : 'Try broadening your search or clearing filters.'}
              </p>
            </div>
          ) : (
            <motion.div layout className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
              <AnimatePresence mode="popLayout" initial={false}>
                {filtered.map((asset, i) => (
                  <motion.div
                    key={asset.id}
                    layout
                    initial={{ opacity: 0, y: 20, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.6, ease: EASE_OUT_EXPO, delay: Math.min(i, 8) * 0.04 } }}
                    exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.2 } }}
                  >
                    <AssetCard asset={asset} href={`${categoryHrefs[asset.category] ?? '/catalog'}/${asset.slug}`} />
                  </motion.div>
                ))}
              </AnimatePresence>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  )
}
