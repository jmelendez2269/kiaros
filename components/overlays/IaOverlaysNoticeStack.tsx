'use client'

import { ReflectionNotification } from '@/components/reflections/ReflectionNotification'
import { AppNoticeArea } from './AppNoticeArea'

export function IaOverlaysNoticeStack() {
  return (
    <AppNoticeArea>
      <ReflectionNotification placement="notice" />
    </AppNoticeArea>
  )
}
