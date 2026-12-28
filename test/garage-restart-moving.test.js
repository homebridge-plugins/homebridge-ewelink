import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import { makeAccessory, makePlatform } from './harness.js'

/**
 * A garage door that was moving when Homebridge stopped. The end of the movement
 * is only a timer in memory, so after the restart the door stayed on opening or
 * closing, and a command to where it was going was ignored.
 */

const OPEN = 0
const CLOSED = 1
const OPENING = 2
const CLOSING = 3

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe.each([
  [
    'deviceGarageOne',
    'GarageDoorOpener',
    1,
    {},
  ],
  [
    'deviceGarageOne',
    'GarageDoorOpener',
    1,
    { invertGarageState: true },
  ],
  ['deviceGarageFour', 'Garage D', 4, {}],
])('%s, %s', (name, serviceName, eweUIID, deviceConf) => {
  /** Restarts Homebridge while the last command is still being carried out. */
  async function restart(from, target) {
    const platform = makePlatform({
      deviceConf: { '10001abcde': deviceConf },
    })
    const accessory = makeAccessory('Garage', { eweUIID })
    const start = () => new deviceTypes.sim[name](platform, accessory)
    start()
    const service = accessory.getService(serviceName)
    const value = characteristic => service.getCharacteristic(characteristic).value
    const set = async (state) => {
      service.getCharacteristic('TargetDoorState').setHandler(state)
      await vi.advanceTimersByTimeAsync(3000)
    }
    service.updateCharacteristic('CurrentDoorState', CLOSED)
    await set(OPEN)
    if (target === CLOSED) {
      await vi.advanceTimersByTimeAsync(60000)
      await set(CLOSED)
    }
    expect(value('CurrentDoorState')).toBe(from)

    // The timers of the old process are gone with it
    vi.clearAllTimers()
    platform.sent.length = 0
    start()
    return { platform, set, value }
  }

  it.each([
    ['opening', OPENING, OPEN],
    ['closing', CLOSING, CLOSED],
  ])('has finished %s after the restart', async (text, from, target) => {
    const { value } = await restart(from, target)

    expect(value('CurrentDoorState')).toBe(target)
    expect(value('TargetDoorState')).toBe(target)
  })

  it('takes a command the other way after the restart', async () => {
    const { platform, set, value } = await restart(OPENING, OPEN)
    await set(CLOSED)

    expect(platform.sent).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(60000)
    expect(value('CurrentDoorState')).toBe(CLOSED)
  })
})
