import { eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { db, ensureExtendedSchema, isDatabaseConfigured } from '@/lib/db'
import { ensurePreviewProfile } from '@/lib/db/preview-store'
import { gameProfiles } from '@/lib/db/schema'
import type { WormSkinId } from '@/lib/game/types'
import {
  BOOSTERS_CATALOG,
  debitCoinsServer,
  getEconomyConfigServer,
  getPlayerSnapshotServer,
  getServerActor,
  logEconomyEvent,
  WORM_SKINS_CATALOG,
} from '@/lib/server/economy-service'

export async function GET() {
  const actor = await getServerActor(true)
  if (!actor) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const [snapshot, config] = await Promise.all([
    getPlayerSnapshotServer(actor.userId),
    getEconomyConfigServer(),
  ])

  const boosters = BOOSTERS_CATALOG.map((item) => ({
    ...item,
    cost: item.id === 'SAFE_MOVE' ? config.boosterCoinCost : Math.round(config.boosterCoinCost * (item.cost / 80)),
    owned: snapshot.profile.boosters[item.inventoryKey] ?? 0,
  }))

  return NextResponse.json({
    coins: snapshot.profile.coins,
    equippedSkin: snapshot.profile.equippedSkin,
    unlockedSkins: snapshot.profile.unlockedSkins,
    skins: WORM_SKINS_CATALOG,
    boosters,
    hintCoinCost: config.hintCoinCost,
    extraUndoCoinCost: config.extraUndoCoinCost,
  })
}

export async function POST(request: Request) {
  const actor = await getServerActor(true)
  if (!actor) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let body: { action?: unknown; skinId?: unknown; boosterId?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const config = await getEconomyConfigServer()

  if (body.action === 'BUY_SKIN' || body.action === 'EQUIP_SKIN') {
    const skin = WORM_SKINS_CATALOG.find((s) => s.id === body.skinId)
    if (!skin) return NextResponse.json({ error: 'Skin not found' }, { status: 404 })

    const snapshot = await getPlayerSnapshotServer(actor.userId)
    const alreadyUnlocked = snapshot.profile.unlockedSkins.includes(skin.id)

    if (body.action === 'EQUIP_SKIN') {
      if (!alreadyUnlocked) {
        return NextResponse.json({ error: 'Unlock this skin first!' }, { status: 403 })
      }
      if (!isDatabaseConfigured) {
        ensurePreviewProfile(actor.userId).equippedSkin = skin.id
      } else {
        await ensureExtendedSchema()
        await db
          .update(gameProfiles)
          .set({ equippedSkin: skin.id, updatedAt: new Date() })
          .where(eq(gameProfiles.userId, actor.userId))
      }
      return NextResponse.json({ ok: true, equippedSkin: skin.id, coins: snapshot.profile.coins })
    }

    if (alreadyUnlocked) {
      return NextResponse.json({ ok: true, equippedSkin: skin.id, unlockedSkins: snapshot.profile.unlockedSkins, coins: snapshot.profile.coins })
    }

    const debit = await debitCoinsServer({
      userId: actor.userId,
      amount: skin.cost,
      type: 'COSMETIC_PURCHASE',
      source: `SKIN_${skin.id.toUpperCase()}`,
    })
    if (!debit.ok) return NextResponse.json({ error: debit.error }, { status: 400 })

    const nextUnlocked = Array.from(new Set([...snapshot.profile.unlockedSkins, skin.id]))
    if (!isDatabaseConfigured) {
      const p = ensurePreviewProfile(actor.userId)
      p.unlockedSkins = nextUnlocked
      p.equippedSkin = skin.id
    } else {
      await ensureExtendedSchema()
      await db
        .update(gameProfiles)
        .set({ unlockedSkins: nextUnlocked, equippedSkin: skin.id, updatedAt: new Date() })
        .where(eq(gameProfiles.userId, actor.userId))
    }

    await logEconomyEvent({
      userId: actor.userId,
      eventName: 'cosmetic_purchased',
      metadata: { skinId: skin.id, cost: skin.cost },
    })

    return NextResponse.json({
      ok: true,
      coins: debit.balanceAfter,
      unlockedSkins: nextUnlocked,
      equippedSkin: skin.id as WormSkinId,
    })
  }

  if (body.action === 'BUY_BOOSTER') {
    const booster = BOOSTERS_CATALOG.find((b) => b.id === body.boosterId)
    if (!booster) return NextResponse.json({ error: 'Booster not found' }, { status: 404 })

    const cost =
      booster.id === 'SAFE_MOVE'
        ? config.boosterCoinCost
        : Math.round(config.boosterCoinCost * (booster.cost / 80))

    const debit = await debitCoinsServer({
      userId: actor.userId,
      amount: cost,
      type: 'BOOSTER_PURCHASE',
      source: `BOOSTER_${booster.id}`,
    })
    if (!debit.ok) return NextResponse.json({ error: debit.error }, { status: 400 })

    const snapshot = await getPlayerSnapshotServer(actor.userId)
    const nextBoosters = {
      ...snapshot.profile.boosters,
      [booster.inventoryKey]: (snapshot.profile.boosters[booster.inventoryKey] ?? 0) + 1,
    }
    if (!isDatabaseConfigured) {
      ensurePreviewProfile(actor.userId).boosters = nextBoosters
    } else {
      await ensureExtendedSchema()
      await db
        .update(gameProfiles)
        .set({ boosters: nextBoosters, updatedAt: new Date() })
        .where(eq(gameProfiles.userId, actor.userId))
    }

    await logEconomyEvent({
      userId: actor.userId,
      eventName: 'booster_purchased',
      metadata: { boosterId: booster.id, cost },
    })

    return NextResponse.json({ ok: true, coins: debit.balanceAfter, boosters: nextBoosters })
  }

  return NextResponse.json({ error: 'Unsupported shop action' }, { status: 400 })
}
