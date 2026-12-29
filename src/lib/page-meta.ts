import { useEffect } from 'react'

const BASE = 'GranthanAI'

/** The tab title and meta description of a public page; put back when the page is left. */
export function usePageMeta(title: string, description?: string) {
  useEffect(() => {
    document.title = title
    const meta = document.querySelector<HTMLMetaElement>('meta[name="description"]')
    const before = meta?.content
    if (meta && description) meta.content = description
    return () => {
      document.title = BASE
      if (meta && before !== undefined) meta.content = before
    }
  }, [title, description])
}
