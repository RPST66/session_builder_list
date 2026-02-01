'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const LINKS = [
  { href: '/', label: 'Home' },
  { href: '/students', label: 'Students' },
  { href: '/sessions', label: 'Sessions' },
] as const

type NavPillsProps = {
  className?: string
}

export default function NavPills({ className = '' }: NavPillsProps) {
  const pathname = usePathname()

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/'
    return pathname.startsWith(href)
  }

  return (
    <nav className={`flex flex-wrap items-center gap-2 ${className}`}>
      {LINKS.map((l) => {
        const active = isActive(l.href)
        return (
          <Link
            key={l.href}
            href={l.href}
            className={[
              'inline-flex items-center rounded-full border',
              'px-4 py-2 text-sm font-medium',
              'transition-colors',
              active
                ? 'bg-black text-white border-black'
                : 'bg-white text-gray-900 border-gray-200 hover:bg-gray-50',
            ].join(' ')}
          >
            {l.label}
          </Link>
        )
      })}
    </nav>
  )
}
