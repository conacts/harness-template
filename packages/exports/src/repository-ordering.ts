import { sql, type SQLWrapper } from "drizzle-orm"

const textEncoder = new TextEncoder()

export function compareRepositoryIds(left: string, right: string): number {
  const leftBytes = textEncoder.encode(left)
  const rightBytes = textEncoder.encode(right)
  const sharedLength = Math.min(leftBytes.length, rightBytes.length)

  for (let index = 0; index < sharedLength; index += 1) {
    const leftByte = leftBytes[index]
    const rightByte = rightBytes[index]

    if (leftByte === undefined || rightByte === undefined) {
      break
    }

    const difference = leftByte - rightByte

    if (difference !== 0) {
      return difference
    }
  }

  return leftBytes.length - rightBytes.length
}

export function postgresCText(value: SQLWrapper) {
  return sql`${value} collate "C"`
}
