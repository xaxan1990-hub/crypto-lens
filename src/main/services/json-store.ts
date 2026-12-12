import { promises as fs } from 'node:fs'
import { dirname } from 'node:path'
import log from 'electron-log/main'

export class JsonStore<T extends object> {
  private cached: T | null = null
  private writeQueue: Promise<void> = Promise.resolve()

  constructor(
    private readonly filePath: string,
    private readonly createInitial: () => T
  ) {}

  async get(): Promise<T> {
    if (this.cached !== null) {
      return this.cached
    }
    try {
      const raw = await fs.readFile(this.filePath, 'utf8')
      const parsed = JSON.parse(raw) as T
      this.cached = { ...this.createInitial(), ...parsed }
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (code !== 'ENOENT') {
        log.warn(`[store] Не удалось прочитать ${this.filePath}`, error)
        try {
          await fs.rename(this.filePath, `${this.filePath}.corrupt-${Date.now()}`)
        } catch {
          // ignore
        }
      }
      this.cached = this.createInitial()
    }
    return this.cached
  }

  async update(mutator: (data: T) => T | void): Promise<T> {
    const data = await this.get()
    const result = mutator(data)
    const next = (result ?? data) as T
    this.cached = next
    await this.persist(next)
    return next
  }

  async set(data: T): Promise<void> {
    this.cached = data
    await this.persist(data)
  }

  private persist(data: T): Promise<void> {
    const serialized = JSON.stringify(data)
    const task = this.writeQueue.then(async () => {
      await fs.mkdir(dirname(this.filePath), { recursive: true })
      const tmpPath = `${this.filePath}.tmp`
      await fs.writeFile(tmpPath, serialized, 'utf8')
      await fs.rename(tmpPath, this.filePath)
    })
    this.writeQueue = task.catch(() => {
      // Цепочка не должна ломаться из-за одной неудачной записи.
    })
    return task
  }
}
