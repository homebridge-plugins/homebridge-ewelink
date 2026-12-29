import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import { buildHandler } from './build-handlers.js'

/**
 * A garage door or gate that does not get its command. The Home app kept showing it
 * as opening or closing, as the state that was put back was one that does not exist.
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

it.each([
  [
    'deviceGarageEachen',
    1,
    OPEN,
    CLOSED,
  ],
  [
    'deviceGarageEachen',
    1,
    CLOSED,
    OPEN,
  ],
  [
    'deviceGateOne',
    1,
    CLOSED,
    OPEN,
  ],
])('a %s (type %s) goes back to its state after a failed command', async (name, eweUIID, before, target) => {
  const built = buildHandler(
    `sim.${name}`,
    deviceTypes.sim[name],
    {
      sendDeviceUpdate: async () => {
        throw new Error('device unreachable')
      },
    },
    { eweUIID },
  )
  cleanup = built.cleanup
  const service = built.accessory.getService('GarageDoorOpener')
  service.updateCharacteristic('CurrentDoorState', before)
  service.getCharacteristic('TargetDoorState').setHandler(target)
  service.updateCharacteristic('TargetDoorState', target)
  await vi.advanceTimersByTimeAsync(3000)
  expect(service.getCharacteristic('TargetDoorState').value).toBe(before)
  expect(service.getCharacteristic('CurrentDoorState').value).toBe(before)
})
