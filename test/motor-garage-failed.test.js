import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import { buildHandler } from './build-handlers.js'

/**
 * A curtain motor can be shown as a garage door. When a command to it failed, its last
 * position (0 to 100) was written as the target of the door, where 0 means open and 1
 * means closed. So an open door was shown as closing, and a closed one as opening.
 */

const OPEN = 0
const CLOSED = 1

let cleanup

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const MOTORS = [
  [
    'deviceMotor',
    deviceTypes.deviceMotor,
    126,
    position => ({ currLocation: position, location: position }),
  ],
  [
    'zb.deviceMotor',
    deviceTypes.zb.deviceMotor,
    1514,
    position => ({ curPercent: position, openPercent: position }),
  ],
]

describe.each(MOTORS)('%s, shown as a garage door', (name, Handler, eweUIID, report) => {
  it.each([
    ['open', 100, OPEN, CLOSED],
    ['partly open', 40, OPEN, CLOSED],
    ['closed', 0, CLOSED, OPEN],
  ])('that is %s keeps its target when a command fails', async (_, position, before, after) => {
    const built = buildHandler(name, Handler, {
      deviceConf: {
        '10001abcde': { showAsMotor: 'garage' },
      },
      sendDeviceUpdate: async () => {
        throw new Error('device unreachable')
      },
    }, { eweUIID })
    expect(built.error).toBeUndefined()
    cleanup = built.cleanup
    await built.device.externalUpdate(report(position))
    const service = built.accessory.getService('GarageDoorOpener')
    const target = service.getCharacteristic('TargetDoorState')
    expect(target.value).toBe(before)

    await expect(target.setHandler(after)).rejects.toThrow()
    await vi.advanceTimersByTimeAsync(2000)
    expect(target.value).toBe(before)
    expect(service.getCharacteristic('CurrentDoorState').value).toBe(before)
  })
})
