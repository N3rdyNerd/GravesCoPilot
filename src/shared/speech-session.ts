export function speechConfigKey(keyphrase: string, armed: boolean): string {
  return `${keyphrase.trim().toLowerCase()}|${armed ? 'armed' : 'idle'}`
}

export class SpeechSessionGuard {
  generation = 0
  activeKey: string | null = null

  begin(key: string): number {
    this.generation += 1
    this.activeKey = key
    return this.generation
  }

  isCurrent(id: number): boolean {
    return id === this.generation && this.activeKey !== null
  }

  shouldReuse(key: string, healthy: boolean): boolean {
    return healthy && this.activeKey === key
  }

  clear(): void {
    this.generation += 1
    this.activeKey = null
  }
}

export function shouldAcceptSpeechEvent(sessionId: number, currentId: number): boolean {
  return sessionId === currentId
}
