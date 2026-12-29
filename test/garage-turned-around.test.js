import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import { makeAccessory, makePlatform } from './harness.js'

/**
 * A garage door that is turned around while it moves. The end of the first movement
 * was still shown after that of the second one, so an open door was shown as closed,
 * and each new command to close it did nothing.
 */

const OPEN = 0
const CLOSED = 1

let device

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  clearInterval(device.intervalPoll)
  vi.useRealTimers()
})

describe.each([
  ['deviceGarageOne', 1, 'GarageDoorOpener'],
  ['deviceGarageTwo', 4, 'Garage 1'],
  ['deviceGarageTwo', 4, 'Garage 2'],
])('a door of a %s (type %s, %s)', (type, eweUIID, name) => {
  it('stays open when it is opened again while it closes', async () => {
    const platform = makePlatform({
      deviceConf: {
        garage1: { operationTime: 120, operationTimeDown: 200 },
      },
    })
    platform.sendDeviceUpdate = vi.fn(async () => {})
    const accessory = makeAccessory('Garage', { eweDeviceId: 'garage1', eweUIID, channelCount: 4 })
    device = new deviceTypes.sim[type](platform, accessory)
    const door = accessory.getService(name)
    const set = target => door.getCharacteristic('TargetDoorState').setHandler(target)
    const state = () => door.getCharacteristic('CurrentDoorState').value

    set(OPEN)
    await vi.advanceTimersByTimeAsync(30000)
    expect(state()).toBe(OPEN)

    set(CLOSED)
    await vi.advanceTimersByTimeAsync(5000)
    set(OPEN)
    await vi.advanceTimersByTimeAsync(60000)
    expect(state()).toBe(OPEN)
    expect(platform.sendDeviceUpdate).toHaveBeenCalledTimes(3)
  })
})
