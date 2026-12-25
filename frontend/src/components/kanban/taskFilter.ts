import type { Task } from '@/lib/api'

export function matchesTaskFilter(task: Task, filter: string): boolean {
  const query = filter.trim().toLowerCase()
  if (!query) return true

  const numberQuery = query.startsWith('#') ? query.slice(1) : query
  return task.title.toLowerCase().includes(query) ||
    task.categories.some((category) => category.toLowerCase().includes(query)) ||
    (/^\d+$/.test(numberQuery) && String(task.number).includes(numberQuery))
}
