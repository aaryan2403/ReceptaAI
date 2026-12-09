import type { ComponentType } from 'react'

export type ArticleMeta = {
  slug: string
  /** Visible H1. */
  title: string
  /** <title> tag. */
  seoTitle: string
  description: string
  excerpt: string
  category: string
  published: string
  updated: string
  readingMinutes: number
  related: string[]
  relatedIndustries: string[]
}

export type Article = { meta: ArticleMeta; Body: ComponentType }
