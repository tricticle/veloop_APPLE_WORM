import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Lightbulb,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Undo2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { Direction } from '@/lib/game/engine'

type GameControlsProps = {
  disabled?: boolean
  busy?: boolean
  canUndo: boolean
  canPause?: boolean
  isPaused?: boolean
  isFullscreen?: boolean
  hintDirection: Direction | null
  onMove: (direction: Direction) => void
  onUndo: () => void
  onHint: () => void
  onPauseToggle: () => void
  onRestart: () => void
  onFullscreenToggle?: () => void
}

const directionButtons: Array<{
  direction: Direction
  label: string
  Icon: typeof ArrowUp
  className: string
}> = [
  { direction: 'up', label: 'Move up', Icon: ArrowUp, className: 'direction-up' },
  { direction: 'left', label: 'Move left', Icon: ArrowLeft, className: 'direction-left' },
  { direction: 'down', label: 'Move down', Icon: ArrowDown, className: 'direction-down' },
  { direction: 'right', label: 'Move right', Icon: ArrowRight, className: 'direction-right' },
]

export function GameControls({
  disabled = false,
  busy = false,
  canUndo,
  canPause = true,
  isPaused = false,
  isFullscreen = false,
  hintDirection,
  onMove,
  onUndo,
  onHint,
  onPauseToggle,
  onRestart,
  onFullscreenToggle,
}: GameControlsProps) {
  return (
    <div className="game-controls">
      <div className="direction-pad" role="group" aria-label="Worm movement controls">
        {directionButtons.map(({ direction, label, Icon, className }) => (
          <Button
            key={direction}
            type="button"
            className={`direction-button ${className} ${hintDirection === direction ? 'direction-hint' : ''}`}
            variant="secondary"
            size="icon-lg"
            aria-label={label}
            disabled={disabled}
            onClick={() => onMove(direction)}
          >
            <Icon aria-hidden="true" />
          </Button>
        ))}
        <span className="direction-center" aria-hidden="true" />
      </div>

      <div className="utility-controls" role="group" aria-label="Level actions">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="utility-button"
          disabled={!canUndo || busy || isPaused}
          onClick={onUndo}
        >
          <Undo2 data-icon="inline-start" aria-hidden="true" /> Undo
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="utility-button"
          disabled={disabled}
          onClick={onHint}
        >
          <Lightbulb data-icon="inline-start" aria-hidden="true" /> Hint
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={`utility-button ${isPaused ? 'utility-button-active' : ''}`}
          disabled={!canPause || busy}
          aria-pressed={isPaused}
          onClick={onPauseToggle}
        >
          {isPaused ? (
            <>
              <Play data-icon="inline-start" aria-hidden="true" /> Resume
            </>
          ) : (
            <>
              <Pause data-icon="inline-start" aria-hidden="true" /> Pause
            </>
          )}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="utility-button utility-restart"
          disabled={busy}
          onClick={onRestart}
        >
          <RotateCcw data-icon="inline-start" aria-hidden="true" /> Restart
        </Button>
        {onFullscreenToggle && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="utility-button utility-fullscreen"
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            aria-pressed={isFullscreen}
            onClick={onFullscreenToggle}
          >
            {isFullscreen ? (
              <Minimize2 aria-hidden="true" />
            ) : (
              <Maximize2 aria-hidden="true" />
            )}
          </Button>
        )}
      </div>

      <p className="control-hint">
        <kbd>↑</kbd> <kbd>←</kbd> <kbd>↓</kbd> <kbd>→</kbd>
        <span>or swipe board · tap adjacent tiles · P pause</span>
      </p>
    </div>
  )
}
