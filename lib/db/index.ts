import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import * as schema from './schema'

const globalForPg = globalThis as typeof globalThis & { pgPool?: Pool }

export const isDatabaseConfigured = Boolean(process.env.DATABASE_URL)

function createMockPool(): Pool {
  const mockPool = {
    query: async () => ({ rows: [], rowCount: 0 }),
    connect: async () => ({
      query: async () => ({ rows: [], rowCount: 0 }),
      release: () => {},
    }),
    on: () => mockPool,
    end: async () => {},
  }
  return mockPool as unknown as Pool
}

type DbInstance = ReturnType<typeof drizzle<typeof schema>>

function createMockDb(): DbInstance {
  const noOp = {
    findMany: async () => [],
    findFirst: async () => null,
    findUnique: async () => null,
    create: async (d: { data?: unknown }) => d?.data ?? {},
    update: async (d: { data?: unknown }) => d?.data ?? {},
    delete: async () => ({}),
  }

  const createMockQuery = (): unknown =>
    new Proxy(() => Promise.resolve([]), {
      get(_target, prop) {
        if (prop === 'then') {
          return (resolve: (value: unknown[]) => void, reject?: (reason: unknown) => void) =>
            Promise.resolve([]).then(resolve, reject)
        }
        if (prop === 'catch') {
          return (reject: (reason: unknown) => void) => Promise.resolve([]).catch(reject)
        }
        if (prop === 'finally') {
          return (cb: () => void) => Promise.resolve([]).finally(cb)
        }
        if (prop === 'transaction') {
          return async (fn: (tx: DbInstance) => Promise<unknown>) => fn(mockDb)
        }
        if (prop === 'query') {
          return new Proxy({}, { get: () => noOp })
        }
        return (..._args: unknown[]) => createMockQuery()
      },
      apply() {
        return createMockQuery()
      },
    })

  const mockDb = createMockQuery() as DbInstance
  return mockDb
}

let pool: Pool
let db: DbInstance

if (!process.env.DATABASE_URL) {
  console.warn('[AI Studio] DATABASE_URL not set — using in-memory database mock')
  pool = createMockPool()
  db = createMockDb()
} else {
  try {
    pool =
      globalForPg.pgPool ??
      new Pool({
        connectionString: process.env.DATABASE_URL,
        max: 5,
      })
    pool.on('error', (err) => {
      console.warn('[AI Studio] Postgres pool error:', err.message)
    })
    if (process.env.NODE_ENV !== 'production') globalForPg.pgPool = pool
    db = drizzle(pool, { schema })
  } catch (err) {
    console.warn('[AI Studio] Database not connected — using mock:', err)
    pool = createMockPool()
    db = createMockDb()
  }
}

let extendedSchemaPromise: Promise<void> | null = null

export async function ensureExtendedSchema(): Promise<void> {
  if (!isDatabaseConfigured) return
  if (!extendedSchemaPromise) {
    extendedSchemaPromise = (async () => {
      try {
        await pool.query(`
          ALTER TABLE "game_profiles"
            ADD COLUMN IF NOT EXISTS "noUndoClears" integer NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS "birdsRescued" integer NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS "streakDays" integer NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS "bestStreak" integer NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS "lastDailyAt" timestamp,
            ADD COLUMN IF NOT EXISTS "equippedSkin" text NOT NULL DEFAULT 'emerald',
            ADD COLUMN IF NOT EXISTS "unlockedSkins" jsonb NOT NULL DEFAULT '["emerald"]'::jsonb,
            ADD COLUMN IF NOT EXISTS "boosters" jsonb NOT NULL DEFAULT '{"safeMove":1,"extraMove":1,"removeObstacle":1}'::jsonb,
            ADD COLUMN IF NOT EXISTS "role" text NOT NULL DEFAULT 'USER';
          ALTER TABLE "level_progress"
            ADD COLUMN IF NOT EXISTS "bestRouteType" text DEFAULT 'STANDARD',
            ADD COLUMN IF NOT EXISTS "noUndoClear" boolean NOT NULL DEFAULT false;
          ALTER TABLE "game_sessions"
            ADD COLUMN IF NOT EXISTS "usedUndo" boolean NOT NULL DEFAULT false,
            ADD COLUMN IF NOT EXISTS "starsEarned" integer,
            ADD COLUMN IF NOT EXISTS "revivesUsed" integer NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS "hintsUsed" integer NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS "boostersUsed" integer NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS "invalidAttempts" integer NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS "extraMovesGranted" integer NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS "doubleScoreApplied" boolean NOT NULL DEFAULT false,
            ADD COLUMN IF NOT EXISTS "doubleCoinsApplied" boolean NOT NULL DEFAULT false,
            ADD COLUMN IF NOT EXISTS "coinsEarned" integer NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS "checkpointMove" integer NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS "checkpointScore" integer NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS "checkpointTimestamp" timestamp DEFAULT now();
          CREATE TABLE IF NOT EXISTS "achievements" (
            "id" text PRIMARY KEY,
            "key" text NOT NULL UNIQUE,
            "title" text NOT NULL,
            "description" text NOT NULL,
            "category" text NOT NULL,
            "rewardCoins" integer NOT NULL DEFAULT 25,
            "targetValue" integer NOT NULL DEFAULT 1,
            "createdAt" timestamp NOT NULL DEFAULT now()
          );
          CREATE TABLE IF NOT EXISTS "user_achievements" (
            "userId" text NOT NULL,
            "achievementKey" text NOT NULL,
            "progress" integer NOT NULL DEFAULT 0,
            "unlockedAt" timestamp,
            "claimedAt" timestamp,
            PRIMARY KEY ("userId", "achievementKey")
          );
          CREATE TABLE IF NOT EXISTS "daily_challenges" (
            "dateKey" text PRIMARY KEY,
            "levelId" integer NOT NULL,
            "rewardCoins" integer NOT NULL DEFAULT 75,
            "createdAt" timestamp NOT NULL DEFAULT now()
          );
          CREATE TABLE IF NOT EXISTS "daily_challenge_entries" (
            "userId" text NOT NULL,
            "dateKey" text NOT NULL,
            "score" integer NOT NULL DEFAULT 0,
            "moves" integer NOT NULL DEFAULT 0,
            "stars" integer NOT NULL DEFAULT 1,
            "coinsAwarded" integer NOT NULL DEFAULT 0,
            "completedAt" timestamp NOT NULL DEFAULT now(),
            PRIMARY KEY ("userId", "dateKey")
          );
          CREATE TABLE IF NOT EXISTS "economy_analytics_events" (
            "id" text PRIMARY KEY,
            "userId" text,
            "sessionId" text,
            "eventName" text NOT NULL,
            "placement" text,
            "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
            "createdAt" timestamp NOT NULL DEFAULT now()
          );
          CREATE TABLE IF NOT EXISTS "admin_settings" (
            "settingKey" text PRIMARY KEY,
            "value" text NOT NULL,
            "updatedAt" timestamp NOT NULL DEFAULT now()
          );
          DO $$
          BEGIN
            IF NOT EXISTS (SELECT 1 FROM "admin_settings" WHERE "settingKey" = 'veloop_migrated_v1') THEN
              UPDATE "economy_configs"
              SET "config" = jsonb_set(
                jsonb_set(COALESCE("config", '{}'::jsonb), '{adProvider}', '"VELOOP_WEB"'::jsonb),
                '{minimumSecondsBetweenRewardedAds}', '15'::jsonb
              ),
              "updatedAt" = now()
              WHERE "configKey" = 'default'
                AND ("config"->>'adProvider' IS NULL OR "config"->>'adProvider' = 'UNCONFIGURED');
              INSERT INTO "admin_settings" ("settingKey", "value", "updatedAt")
              VALUES ('veloop_migrated_v1', 'true', now())
              ON CONFLICT ("settingKey") DO NOTHING;
            END IF;
          END $$;
        `)
      } catch {
        // Ignore if database is offline or read-only; downstream try/catch handles gracefully.
      }
    })()
  }
  await extendedSchemaPromise
}

export { pool, db }

