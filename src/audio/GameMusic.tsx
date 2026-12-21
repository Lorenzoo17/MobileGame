import { useEffect } from 'react'
import { GAMES, type GameId } from '../../shared/games.ts'
import { askSong, play } from './engine.ts'

/** Finché resta in pagina suona la musica del gioco; poi torna quella dell'app. */
export function GameMusic({ game }: { game: string }) {
  useEffect(() => {
    if (!Object.hasOwn(GAMES, game)) return
    play('game.start')
    return askSong(game as GameId)
  }, [game])
  return null
}
