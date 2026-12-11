import { WORDMARK_VIEWBOX, MARK_VIEWBOX, wordmarkShapes, markShapes } from '@/lib/brand-art'

// The ALLIO logo, drawn (no font needed): the wordmark, or the keyhole A alone.
// Decorative inside a link that carries its own name ("ALLIO, home").
type Props = { variant?: 'wordmark' | 'mark'; tone?: 'ink' | 'ivory'; className?: string; height?: number }

export default function BrandLogo({ variant = 'wordmark', tone = 'ink', className, height = 24 }: Props) {
  const ink = tone === 'ink' ? '#14130f' : '#f4f0e8'
  const key = tone === 'ink' ? '#9a7a37' : '#c9a867'
  const mark = variant === 'mark'
  const [, , w, h] = (mark ? MARK_VIEWBOX : WORDMARK_VIEWBOX).split(' ').map(Number)
  return (
    <svg
      viewBox={mark ? MARK_VIEWBOX : WORDMARK_VIEWBOX}
      height={height}
      width={Math.round((height * w) / h)}
      className={className}
      aria-hidden
      focusable="false"
      data-brand-logo
      dangerouslySetInnerHTML={{ __html: mark ? markShapes(ink, key) : wordmarkShapes(ink, key) }}
    />
  )
}
