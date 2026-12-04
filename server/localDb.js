// A MongoDB for development that keeps its data in server/.data between runs.
import { mkdirSync } from 'node:fs'
import { MongoMemoryServer } from 'mongodb-memory-server'

const dbPath = new URL('.data', import.meta.url).pathname
mkdirSync(dbPath, { recursive: true })
const db = await MongoMemoryServer.create({ instance: { port: 27018, dbPath, storageEngine: 'wiredTiger' } })
console.log(`Database running at ${db.getUri()}`)
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    await db.stop({ doCleanup: false })
    process.exit()
  })
}
