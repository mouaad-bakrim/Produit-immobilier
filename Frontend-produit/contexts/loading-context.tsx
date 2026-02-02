"use client"

import React, { createContext, useContext, useState, ReactNode } from 'react'

interface LoadingContextType {
  isLoading: boolean
  message: string
  setLoading: (loading: boolean, message?: string) => void
}

const LoadingContext = createContext<LoadingContextType | undefined>(undefined)

export function LoadingProvider({ children }: { children: ReactNode }) {
  const [isLoading, setIsLoading] = useState(false)
  const [message, setMessage] = useState("Chargement...")

  const setLoading = (loading: boolean, customMessage?: string) => {
    setIsLoading(loading)
    if (customMessage) {
      setMessage(customMessage)
    } else if (loading) {
      setMessage("Chargement...")
    }
  }

  return (
    <LoadingContext.Provider value={{ isLoading, message, setLoading }}>
      {children}
    </LoadingContext.Provider>
  )
}

export function useLoading() {
  const context = useContext(LoadingContext)
  if (context === undefined) {
    throw new Error('useLoading must be used within a LoadingProvider')
  }
  return context
}
