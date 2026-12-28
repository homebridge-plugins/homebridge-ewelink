import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import { buildHandler } from './build-handlers.js'

/**
 * A garage door is shown as moving before its command is sent. When the command
 * failed it stayed that way, and as a closing door counts as closed, every new
 * close command was then ignored while the door was still open.
 */

const OPEN = 0
const CLOSED = 1
const CLOSING = 3

let cleanups = []

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  cleanups.forEach(cleanup => cleanup())
  cleanups = []
  vi.useRealTimers()
})

// Each simulation, the service of one of its doors, and the device it is made for
const SIMULATIONS = [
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
  ['deviceGarageTwo', 'Garage 1', 4, {}],
  ['deviceGarageTwo', 'Garage 2', 4, {}],
  ['deviceGarageFour', 'Garage D', 4, {}],
]

/** An open door, whose next commands fail for as long as `fail` is true. */
async function build(name, serviceName, eweUIID, deviceConf) {
  const failing = { fail: false, sent: [] }
  const { device, accessory, error, cleanup } = buildHandler(
    `sim.${name}`,
    deviceTypes.sim[name],
    {
      deviceConf: { '10001abcde': deviceConf },
      sendDeviceUpdate: async (acc, params) => {
        if (failing.fail) {
          throw new Error('device unreachable')
        }
        failing.sent.push(params)
      },
    },
    { eweUIID },
  )
  expect(error).toBeUndefined()
  cleanups.push(cleanup)
  const service = accessory.getService(serviceName)
  const value = characteristic => service.getCharacteristic(characteristic).value
  const set = async (target) => {
    // Homebridge keeps the new target itself, as the handler reports no error
    service.getCharacteristic('TargetDoorState').setHandler(target)
    service.updateCharacteristic('TargetDoorState', target)
    await vi.advanceTimersByTimeAsync(0)
  }
  service.updateCharacteristic('CurrentDoorState', CLOSED)
  await set(OPEN)
  await vi.advanceTimersByTimeAsync(60000)
  expect(value('CurrentDoorState')).toBe(OPEN)
  failing.sent = []
  return { device, failing, set, value }
}

describe.each(SIMULATIONS)('%s, %s', (...simulation) => {
  it('goes back to open when a close command fails, and closes on the next one', async () => {
    const { failing, set, value } = await build(...simulation)
    failing.fail = true
    await set(CLOSED)
    await vi.advanceTimersByTimeAsync(2000)

    expect(value('CurrentDoorState')).toBe(OPEN)
    expect(value('TargetDoorState')).toBe(OPEN)

    failing.fail = false
    await set(CLOSED)
    expect(failing.sent).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(60000)
    expect(value('CurrentDoorState')).toBe(CLOSED)
  })

  it('leaves a new close command alone that comes right after the failed one', async () => {
    const { failing, set, value } = await build(...simulation)
    failing.fail = true
    await set(CLOSED)
    failing.fail = false
    await vi.advanceTimersByTimeAsync(1000)
    await set(CLOSED)
    await vi.advanceTimersByTimeAsync(1500)

    expect(value('CurrentDoorState')).toBe(CLOSING)
    expect(value('TargetDoorState')).toBe(CLOSED)
  })
})

describe('a garage door with a sensor', () => {
  it('keeps what the sensor said while the failed command was on its way', async () => {
    const { device, set, value } = await build(...SIMULATIONS[0])
    device.platform.sendDeviceUpdate = async () => {
      device.service.updateCharacteristic('CurrentDoorState', CLOSED)
      throw new Error('no answer')
    }
    await set(CLOSED)
    await vi.advanceTimersByTimeAsync(2000)

    expect(value('CurrentDoorState')).toBe(CLOSED)
    expect(value('TargetDoorState')).toBe(CLOSED)
  })
})
