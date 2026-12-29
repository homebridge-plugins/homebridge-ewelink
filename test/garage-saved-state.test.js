import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import { makeAccessory, makePlatform } from './harness.js'

/**
 * Homebridge only saves an accessory when it is asked to, or when it stops in a
 * normal way. After a power cut with an open door, the door was shown as closed,
 * and a command to close it did nothing.
 */

const OPEN = 0

const DOORS = [
  [
    'deviceGarageOne',
    1,
    'GarageDoorOpener',
    device => device.internalUpdate(OPEN),
  ],
  [
    'deviceGarageTwo',
    4,
    'Garage 1',
    device => device.internalUpdate('Garage 1', OPEN),
  ],
  [
    'deviceGarageFour',
    4,
    'Garage A',
    device => device.internalStateUpdate('A', OPEN),
  ],
]

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

function build(type, eweUIID, serviceName) {
  const platform = makePlatform()
  const accessory = makeAccessory('Garage', { eweUIID, channelCount: 4 })
  const saved = []
  platform.sendDeviceUpdate = vi.fn(async () => {})
  const device = new deviceTypes.sim[type](platform, accessory)
  const door = accessory.getService(serviceName).getCharacteristic('CurrentDoorState')
  platform.saveAccessoryUpdate = () => saved.push(door.value % 2)
  return {
    platform,
    device,
    saved,
  }
}

describe.each(DOORS)('a door of a %s', (type, eweUIID, serviceName, open) => {
  it('is saved as open as soon as it opens', async () => {
    const { device, saved } = build(type, eweUIID, serviceName)
    open(device)
    await vi.advanceTimersByTimeAsync(1000)
    expect(saved).toEqual([OPEN])
    clearInterval(device.intervalPoll)
  })

  it('is not saved as open when the command failed', async () => {
    const { platform, device, saved } = build(type, eweUIID, serviceName)
    platform.sendDeviceUpdate = vi.fn(async () => {
      throw new Error('unreachable')
    })
    platform.deviceUpdateError = vi.fn()
    open(device)
    await vi.advanceTimersByTimeAsync(5000)
    expect(saved).toEqual([])
    clearInterval(device.intervalPoll)
  })
})

describe.each([
  [
    'deviceGarageOne',
    1,
    'GarageDoorOpener',
    { switch: 'on' },
  ],
  [
    'deviceGarageTwo',
    4,
    'Garage 1',
    {
      switches: [
        { switch: 'on', outlet: 0 },
        { switch: 'off', outlet: 1 },
        { switch: 'off', outlet: 2 },
        { switch: 'off', outlet: 3 },
      ],
    },
  ],
])('a door of a %s that is opened with its button', (type, eweUIID, serviceName, params) => {
  it('is saved as open', async () => {
    const { device, saved } = build(type, eweUIID, serviceName)
    device.externalUpdate({ ...params, updateSource: 'WS' })
    await vi.advanceTimersByTimeAsync(1000)
    expect(saved).toEqual([OPEN])
    clearInterval(device.intervalPoll)
  })
})
