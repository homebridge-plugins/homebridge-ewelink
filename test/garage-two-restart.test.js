import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import { makeAccessory, makePlatform } from './harness.js'

/**
 * Two garage doors on one device. After a restart the plugin took both doors as
 * closed, while HomeKit still showed the state it had kept. A close command for
 * an open door was then ignored.
 */

const OPEN = 0
const CLOSED = 1
const OPENING = 2

let devices = []

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  devices.forEach(device => clearInterval(device.intervalPoll))
  devices = []
  vi.useRealTimers()
})

function start(platform, accessory) {
  const device = new deviceTypes.sim.deviceGarageTwo(platform, accessory)
  devices.push(device)
}

/** Restarts the plugin with the doors as given, then closes both. */
function restart(...doorStates) {
  const platform = makePlatform()
  const accessory = makeAccessory('Garage', { eweUIID: 4, channelCount: 4 })
  start(platform, accessory)
  const doors = ['Garage 1', 'Garage 2'].map(name => accessory.getService(name))
  doors.forEach((door, i) => door.updateCharacteristic('CurrentDoorState', doorStates[i]))
  start(platform, accessory)
  return { platform, doors }
}

describe('two garage doors after a restart', () => {
  it.each([
    [
      'first',
      0,
      [OPEN, CLOSED],
      [0, 1],
    ],
    [
      'second',
      1,
      [CLOSED, OPEN],
      [2, 3],
    ],
  ])('closes the %s door when that one was left open', async (name, index, doorStates, outlets) => {
    const { platform, doors } = restart(...doorStates)
    doors[index].getCharacteristic('TargetDoorState').setHandler(CLOSED)
    await vi.advanceTimersByTimeAsync(0)

    expect(platform.sent.map(({ params }) => params.switches)).toEqual([
      [
        { switch: 'off', outlet: outlets[0] },
        { switch: 'on', outlet: outlets[1] },
      ],
    ])
  })

  it('sends nothing to close a door that is closed', async () => {
    const { platform, doors } = restart(OPEN, CLOSED)
    doors[1].getCharacteristic('TargetDoorState').setHandler(CLOSED)
    await vi.advanceTimersByTimeAsync(0)

    expect(platform.sent).toEqual([])
  })

  it('shows a door as open that was opening when Homebridge stopped', () => {
    const { doors } = restart(OPENING, CLOSED)

    expect(doors[0].getCharacteristic('CurrentDoorState').value).toBe(OPEN)
  })
})
