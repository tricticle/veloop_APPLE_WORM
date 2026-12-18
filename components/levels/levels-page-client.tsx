'use client'

import { useRouter } from 'next/navigation'
import { LevelSelect } from '@/components/game/level-select'
import { BONUS_LEVELS, LEVELS } from '@/lib/game/levels'

type LevelsPageClientProps = {
  unlockedThrough: number
  completedLevels: Record<number, number>
  levelStats: Record<number, { score: number; bestMoves: number | null; noUndoClear?: boolean }>
}

export function LevelsPageClient({
  unlockedThrough,
  completedLevels,
  levelStats,
}: LevelsPageClientProps) {
  const router = useRouter()
  return (
    <LevelSelect
      levels={LEVELS}
      bonusLevels={BONUS_LEVELS}
      unlockedThrough={unlockedThrough}
      completedLevels={completedLevels}
      levelStats={levelStats}
      onSelect={(levelId) => router.push(`/game/${levelId}`)}
      onSelectDaily={() => router.push('/game/daily')}
    />
  )
}
