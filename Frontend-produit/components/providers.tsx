"use client"

import React, { useState } from 'react'
import { LoadingProvider, useLoading } from '@/contexts/loading-context'
import { LoadingOverlay } from '@/components/ui/loading-overlay'

function LoadingOverlayWrapper() {
  const { isLoading, message } = useLoading()
  return <LoadingOverlay isLoading={isLoading} message={message} />
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <LoadingProvider>
      {children}
      <LoadingOverlayWrapper />
    </LoadingProvider>
  )
}
