'use client'
import { usePathname } from 'next/navigation'
import ClassicFrame from './_components/ClassicFrame'

export default function OnboardingLayout({children}:{children:React.ReactNode}) {
  return usePathname() === '/onboarding' ? children : <ClassicFrame>{children}</ClassicFrame>
}
