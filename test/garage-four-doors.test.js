import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import { buildHandler } from './build-handlers.js'

/**
 * Four garage doors on one device. A command for one door also ended the wait of
 * any other door that was still moving, so that one stayed on opening or closing.
 */

const OPEN = 0
const CLOSED = 1
const OPENING = 2

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

function build() {
  const connection = { fail: false }
  const { accessory, error } = buildHandler(
    'sim.deviceGarageFour',
    deviceTypes.sim.deviceGarageFour,
    {
      deviceConf: {
        '10001abcde': { operationTime: 200 },
      },
      sendDeviceUpdate: async () => {
        if (connection.fail) {
          throw new Error('device unreachable')
        }
      },
    },
    { eweUIID: 4, channelCount: 4 },
  )
  expect(error).toBeUndefined()
  const characteristic = (door, name) => accessory.getService(`Garage ${door}`).getCharacteristic(name)
  return {
    connection,
    set: async (door, target) => {
      characteristic(door, 'TargetDoorState').setHandler(target)
      await vi.advanceTimersByTimeAsync(5000)
    },
    state: door => characteristic(door, 'CurrentDoorState').value,
  }
}

describe('four garage doors', () => {
  it('each finish their own movement when used one after the other', async () => {
    const { set, state } = build()
    await set('A', OPEN)
    await set('B', OPEN)
    expect([
      state('A'),
      state('B'),
    ]).toEqual([OPENING, OPENING])

    await vi.advanceTimersByTimeAsync(10000)
    expect([
      state('A'),
      state('B'),
    ]).toEqual([OPEN, OPENING])
    await vi.advanceTimersByTimeAsync(5000)
    expect([
      state('A'),
      state('B'),
    ]).toEqual([OPEN, OPEN])
  })

  it('finish the newer movement of a door that is turned around', async () => {
    const { set, state } = build()
    await set('A', OPEN)
    await set('A', CLOSED)

    await vi.advanceTimersByTimeAsync(11000)
    expect(state('A')).not.toBe(OPEN)
    await vi.advanceTimersByTimeAsync(5000)
    expect(state('A')).toBe(CLOSED)
  })

  it('finish opening when a command to turn around fails', async () => {
    const { connection, set, state } = build()
    await set('A', OPEN)
    connection.fail = true
    await set('A', CLOSED)

    await vi.advanceTimersByTimeAsync(20000)
    expect(state('A')).toBe(OPEN)
  })
})
