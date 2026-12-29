import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import { buildHandler } from './build-handlers.js'

/**
 * A thermostat stored its new mode before the command was sent. When that failed, Home
 * showed "off" for a radiator valve that was still heating, and every next command to
 * turn it off was dropped without an error.
 */

const OFF = 0
const HEAT = 1
const COOL = 2
const AUTO = 3

let cleanups = []

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  cleanups.forEach(cleanup => cleanup())
  cleanups = []
  vi.useRealTimers()
})

/** A thermostat whose commands wait for `answer`, or fail for as long as `fail` is true. */
function build(name, eweUIID, deviceConf = {}) {
  const [group, handler] = name.split('.')
  const connection = { answer: undefined, fail: false, sent: [] }
  const { device, accessory, error, cleanup } = buildHandler(
    name,
    deviceTypes[group][handler],
    {
      deviceConf: { '10001abcde': deviceConf },
      sendDeviceUpdate: async (acc, params) => {
        connection.sent.push(params)
        await connection.answer
        if (connection.fail) {
          throw new Error('device unreachable')
        }
      },
    },
    { eweUIID },
  )
  expect(error).toBeUndefined()
  cleanups.push(cleanup)
  const service = accessory.getService('Thermostat')
  const target = service.getCharacteristic('TargetHeatingCoolingState')
  return {
    connection,
    device,
    // Homebridge keeps a new value only when the handler reports no error
    set: async (value) => {
      try {
        await target.setHandler(value)
        target.value = value
        return true
      } catch (err) {
        return false
      }
    },
    target: () => target.value,
  }
}

describe('a zigbee radiator valve', () => {
  it.each([
    [
      '0',
      HEAT,
      OFF,
      { workMode: '1' },
    ],
    [
      '1',
      OFF,
      HEAT,
      { workMode: '0' },
    ],
    [
      '0',
      HEAT,
      AUTO,
      { workMode: '2' },
    ],
  ])('in work mode %s keeps showing %i when setting %i fails, and sends it again', async (workMode, before, after, params) => {
    const { connection, device, set, target } = build('zb.deviceThermostat', 7017)
    await device.externalUpdate({ workMode })
    connection.fail = true
    expect(await set(after)).toBe(false)
    await vi.advanceTimersByTimeAsync(2000)
    expect(target()).toBe(before)

    // The same command again is a new try, and not dropped as done already
    expect(await set(after)).toBe(false)
    connection.fail = false
    expect(await set(after)).toBe(true)
    expect(connection.sent).toEqual([params, params, params])
    expect(target()).toBe(after)

    // Now it is in this mode, so there is nothing to send
    expect(await set(after)).toBe(true)
    expect(connection.sent).toHaveLength(3)
  })

  it('does not say off after a failed command when its mode is not known', async () => {
    const { connection, set, target } = build('zb.deviceThermostat', 7050)
    expect(target()).toBe(HEAT)
    connection.fail = true
    await set(AUTO)
    await vi.advanceTimersByTimeAsync(2000)
    expect(target()).toBe(HEAT)
  })

  it('sends heat when that is set again before the answer to off', async () => {
    const { connection, device, set, target } = build('zb.deviceThermostat', 7017)
    await device.externalUpdate({ workMode: '0' })
    let answer
    connection.answer = new Promise((resolve) => {
      answer = resolve
    })
    const commands = [
      set(OFF),
      set(HEAT),
    ]
    answer()
    await Promise.all(commands)

    expect(connection.sent).toEqual([
      { workMode: '1' },
      { workMode: '0' },
    ])
    expect(target()).toBe(HEAT)
  })
})

describe('a th device shown as a thermostat', () => {
  it.each([
    // It heats or cools only when that is needed, so without a command it is idle
    [
      { showHeatCool: true },
      HEAT,
      COOL,
      25,
    ],
    [
      { showHeatCool: true },
      COOL,
      HEAT,
      15,
    ],
    [{}, AUTO, OFF, 15],
  ])('with %o keeps its mode %i when setting %i fails', async (deviceConf, before, after, temperature) => {
    const { connection, device, set, target } = build('sim.deviceThThermostat', 15, deviceConf)
    await device.externalUpdate({
      currentTemperature: String(temperature),
    })
    expect(await set(before)).toBe(true)
    connection.fail = true
    expect(await set(after)).toBe(false)
    await vi.advanceTimersByTimeAsync(2000)

    expect(target()).toBe(before)
  })

  it('still heats when it gets cold after a command to cool has failed', async () => {
    const { connection, device, set } = build('sim.deviceThThermostat', 15, { showHeatCool: true })
    await device.externalUpdate({ currentTemperature: '25' })
    await set(HEAT)
    connection.fail = true
    await set(COOL)
    await vi.advanceTimersByTimeAsync(2000)
    connection.fail = false
    connection.sent = []

    await device.externalUpdate({ currentTemperature: '10' })
    expect(connection.sent).toHaveLength(1)
    expect(connection.sent[0].switch).toBe('on')
  })
})
