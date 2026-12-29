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
  const temperature = service.getCharacteristic('TargetTemperature')

  // Homebridge keeps a new value only when the handler reports no error
  const write = async (characteristic, value) => {
    try {
      await characteristic.setHandler(value)
      characteristic.value = value
      return true
    } catch (err) {
      return false
    }
  }
  return {
    connection,
    device,
    set: value => write(target, value),
    setTemperature: value => write(temperature, value),
    target: () => target.value,
    temperature: () => temperature.value,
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

// Every command for a temperature has a mode too, so it turned on a valve that was off
describe('the temperature of a zigbee radiator valve', () => {
  const HEAT_TO_18 = { workMode: '0', manTargetTemp: 180 }

  async function buildIn(workMode) {
    const valve = build('zb.deviceThermostat', 7017)
    await valve.device.externalUpdate({ workMode, curTargetTemp: 210 })
    return valve
  }

  /** Lets the commands wait for their answer, until the returned function is called. */
  function holdAnswers(connection) {
    let answer
    connection.answer = new Promise((resolve) => {
      answer = resolve
    })
    return answer
  }

  it('does not turn on the heating when the valve is off, and goes with the next command to heat', async () => {
    const { connection, device, set, setTemperature, target, temperature } = await buildIn('1')
    expect(await setTemperature(18)).toBe(true)
    expect(connection.sent).toEqual([])
    expect(target()).toBe(OFF)

    // The valve still reports its own temperature
    await device.externalUpdate({ workMode: '1', curTargetTemp: 70 })
    expect(temperature()).toBe(18)

    await set(HEAT)
    expect(connection.sent).toEqual([HEAT_TO_18])
    expect(temperature()).toBe(18)

    // Only once
    await set(OFF)
    await set(HEAT)
    expect(connection.sent.slice(1)).toEqual([
      { workMode: '1' },
      { workMode: '0' },
    ])
  })

  it('is kept when the command to heat fails', async () => {
    const { connection, set, setTemperature, temperature } = await buildIn('1')
    await setTemperature(18)
    connection.fail = true
    expect(await set(HEAT)).toBe(false)
    await vi.advanceTimersByTimeAsync(2000)
    expect(temperature()).toBe(18)

    connection.fail = false
    await set(HEAT)
    expect(connection.sent).toEqual([HEAT_TO_18, HEAT_TO_18])
  })

  it('is the one of the schedule after a change to auto', async () => {
    const { connection, set, setTemperature, temperature } = await buildIn('1')
    await setTemperature(18)
    await set(AUTO)
    expect(connection.sent).toEqual([
      { workMode: '2' },
    ])
    expect(temperature()).toBe(21)
  })

  it('is the one of the valve when it is turned on outside homekit', async () => {
    const { connection, device, set, setTemperature, temperature } = await buildIn('1')
    await setTemperature(18)
    await device.externalUpdate({ workMode: '0' })
    expect(temperature()).toBe(21)

    await set(OFF)
    await set(HEAT)
    expect(connection.sent).toEqual([
      { workMode: '1' },
      { workMode: '0' },
    ])
  })

  it.each([
    [
      '0',
      { workMode: '0', manTargetTemp: 180 },
    ],
    [
      '2',
      { workMode: '2', autoTargetTemp: 180 },
    ],
  ])('is sent at once in work mode %s', async (workMode, params) => {
    const { connection, setTemperature } = await buildIn(workMode)
    await setTemperature(18)
    expect(connection.sent).toEqual([params])
  })

  it.each([
    [
      HEAT,
      { workMode: '0' },
      { workMode: '0', manTargetTemp: 200 },
    ],
    [
      AUTO,
      { workMode: '2' },
      { workMode: '2', autoTargetTemp: 200 },
    ],
  ])('is sent when a scene sets it together with mode %i', async (mode, ...params) => {
    const { connection, set, setTemperature, target, temperature } = await buildIn('1')
    const answer = holdAnswers(connection)
    const commands = [
      set(mode),
      setTemperature(20),
    ]
    answer()
    await Promise.all(commands)

    expect(connection.sent).toEqual(params)
    expect(target()).toBe(mode)
    expect(temperature()).toBe(20)
  })

  it('does not turn the heating on again when a scene sets it together with off', async () => {
    const { connection, set, setTemperature } = await buildIn('0')
    const answer = holdAnswers(connection)
    const commands = [
      set(OFF),
      setTemperature(18),
    ]
    answer()
    await Promise.all(commands)

    expect(connection.sent).toEqual([
      { workMode: '1' },
    ])
  })

  it('is the old one again when the command to turn it off fails in such a scene', async () => {
    const { connection, set, setTemperature, target, temperature } = await buildIn('0')
    const answer = holdAnswers(connection)
    connection.fail = true
    const commands = [
      set(OFF),
      setTemperature(18),
    ]
    answer()
    await Promise.all(commands)
    await vi.advanceTimersByTimeAsync(2000)

    expect(target()).toBe(HEAT)
    expect(temperature()).toBe(21)
  })

  it('is the newest one when it is set again before the answer to heat', async () => {
    const { connection, set, setTemperature, temperature } = await buildIn('1')
    await setTemperature(18)
    const answer = holdAnswers(connection)
    const heat = set(HEAT)

    // This one is answered first
    connection.answer = undefined
    await setTemperature(20)
    answer()
    await heat

    expect(connection.sent).toEqual([
      HEAT_TO_18,
      { workMode: '0', manTargetTemp: 200 },
    ])
    expect(temperature()).toBe(20)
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
