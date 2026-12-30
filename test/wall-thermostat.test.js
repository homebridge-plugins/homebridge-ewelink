import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import { buildHandler } from './build-handlers.js'

/**
 * The TP-WGZBA wall thermostat (7050). It shares its handler with the zigbee radiator
 * valves, but it has modes that are not known, such as 5. Home must never show off for
 * those, and no command may turn the heating on or end the schedule unasked.
 */

const OFF = 0
const HEAT = 1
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

/** A wall thermostat that has reported `params`, and the commands it was sent. */
async function build(params, eweUIID = 7050) {
  const sent = []
  const connection = { fail: false }
  const { device, accessory, error, cleanup } = buildHandler(
    'zb.deviceThermostat',
    deviceTypes.zb.deviceThermostat,
    {
      sendDeviceUpdate: async (acc, command) => {
        sent.push(command)
        if (connection.fail) {
          throw new Error('device unreachable')
        }
      },
    },
    { eweUIID },
  )
  expect(error).toBeUndefined()
  cleanups.push(cleanup)
  if (params) {
    await device.externalUpdate(params)
  }
  const service = accessory.getService('Thermostat')

  // Homebridge keeps a new value once the handler is done
  const write = async (name, value) => {
    const characteristic = service.getCharacteristic(name)
    await characteristic.setHandler(value)
    characteristic.value = value
  }
  return {
    accessory,
    connection,
    device,
    sent,
    setMode: value => write('TargetHeatingCoolingState', value),
    setTemperature: value => write('TargetTemperature', value),
    mode: () => service.getCharacteristic('TargetHeatingCoolingState').value,
    temperature: () => service.getCharacteristic('TargetTemperature').value,
  }
}

describe('turning the wall thermostat off', () => {
  it('sends work mode 1', async () => {
    const { mode, sent, setMode } = await build({ workMode: '0' })
    await setMode(OFF)
    expect(sent).toEqual([
      { workMode: '1' },
    ])
    expect(mode()).toBe(OFF)
  })

  it('keeps a new temperature for the next command to heat', async () => {
    const { mode, sent, setMode, setTemperature } = await build({ workMode: '1', curTargetTemp: 50 })
    await setTemperature(18)
    expect(sent).toEqual([])
    expect(mode()).toBe(OFF)

    await setMode(HEAT)
    expect(sent).toEqual([
      { workMode: '0', manTargetTemp: 180 },
    ])
  })

  it('is no longer shown once it reports a mode that is not known', async () => {
    const { device, mode, setTemperature, temperature } = await build({ workMode: '1', curTargetTemp: 50 })
    await setTemperature(18)
    await device.externalUpdate({ workMode: '5', curTargetTemp: 220 })
    expect(mode()).toBe(HEAT)
    expect(temperature()).toBe(22)
  })

  it('is still shown after a restart of homebridge, until the device says something else', async () => {
    const { accessory, device, mode } = await build({ workMode: '1' })
    const restarted = new deviceTypes.zb.deviceThermostat(device.platform, accessory)
    expect(mode()).toBe(OFF)

    await restarted.externalUpdate({ workMode: '5' })
    expect(mode()).toBe(HEAT)
  })
})

describe('a new temperature for the wall thermostat', () => {
  it.each([
    [
      '0',
      { manTargetTemp: 185 },
    ],
    [
      '2',
      { autoTargetTemp: 185 },
    ],
  ])('is sent without a mode in work mode %s', async (workMode, params) => {
    const { sent, setTemperature } = await build({ workMode, curTargetTemp: 210 })
    await setTemperature(18.5)
    expect(sent).toEqual([params])
  })

  it('does not change a mode that is not known', async () => {
    const { sent, setTemperature } = await build({ workMode: '5', curTargetTemp: 220 })
    await setTemperature(18)
    expect(sent).toHaveLength(1)
    expect(sent[0]).not.toHaveProperty('workMode')
  })

  it('still has a mode for a radiator valve', async () => {
    const { sent, setTemperature } = await build({ workMode: '2', curTargetTemp: 210 }, 7017)
    await setTemperature(18)
    expect(sent).toEqual([
      { workMode: '2', autoTargetTemp: 180 },
    ])
  })
})

describe('a wall thermostat that starts in a mode that is not known', () => {
  it.each([
    [
      '0',
      HEAT,
      { manTargetTemp: 180 },
    ],
    [
      '2',
      AUTO,
      { autoTargetTemp: 180 },
    ],
  ])('goes by its last work mode %s', async (lastWorkMode, shown, params) => {
    const { mode, sent, setTemperature } = await build({ workMode: '5', lastWorkMode })
    expect(mode()).toBe(shown)
    await setTemperature(18)
    expect(sent).toEqual([params])
  })

  it.each(['1', '5', undefined])('is not shown as off with last work mode %s', async (lastWorkMode) => {
    const { mode } = await build({ workMode: '5', lastWorkMode })
    expect(mode()).toBe(HEAT)
  })

  it('goes by the mode it reported itself, when there is one', async () => {
    const { device, mode } = await build({ workMode: '2' })
    await device.externalUpdate({ workMode: '5', lastWorkMode: '0' })
    expect(mode()).toBe(AUTO)
  })
})

describe('setting the mode that home shows already', () => {
  it('is sent when the wall thermostat is in a mode that is not known, and only once', async () => {
    const { device, sent, setMode } = await build({ workMode: '2' })
    await setMode(AUTO)
    expect(sent).toEqual([])

    await device.externalUpdate({ workMode: '5' })
    await setMode(AUTO)
    await setMode(AUTO)
    expect(sent).toEqual([
      { workMode: '2' },
    ])
  })
})

describe('the temperature range of the wall thermostat', () => {
  const rangeOf = (accessory) => {
    const { minValue, maxValue } = accessory.getService('Thermostat')
      .getCharacteristic('TargetTemperature')
      .props
    return [minValue, maxValue]
  }

  it('is 5 to 30 degrees, and stays 5 to 45 for a radiator valve', async () => {
    const thermostat = await build()
    const valve = await build(undefined, 7017)
    expect(rangeOf(thermostat.accessory)).toEqual([5, 30])
    expect(rangeOf(valve.accessory)).toEqual([5, 45])
  })

  it.each([
    [350, 30],
    [300, 30],
    [50, 5],
    [0, 5],
  ])('shows a reported %i within it, as %i degrees', async (curTargetTemp, shown) => {
    const { temperature } = await build({ workMode: '0', curTargetTemp })
    expect(temperature()).toBe(shown)
  })

  it.each([
    [
      '0',
      [
        { manTargetTemp: 300 },
      ],
    ],
    ['1', []],
  ])('is kept when an old scene asks for more in work mode %s', async (workMode, commands) => {
    const { sent, setTemperature, temperature } = await build({ workMode, curTargetTemp: 210 })
    await setTemperature(35)
    await vi.advanceTimersByTimeAsync(2000)
    expect(sent).toEqual(commands)
    expect(temperature()).toBe(30)
  })
  it('is kept when a command for a new temperature fails', async () => {
    const { connection, setTemperature, temperature } = await build({ workMode: '0', curTargetTemp: 350 })
    connection.fail = true
    await expect(setTemperature(20)).rejects.toThrow()
    await vi.advanceTimersByTimeAsync(2000)
    expect(temperature()).toBe(30)
  })
})
