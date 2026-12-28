import { afterEach, describe, expect, it } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import platformLang from '../lib/utils/lang-en.js'
import { buildHandler } from './build-handlers.js'

/**
 * A TH switch shown as a heater or thermostat is turned off by the plugin when
 * it is warm enough. When the probe stopped giving a temperature nothing did
 * that any more, so the heater stayed on.
 */

const OFF = { deviceType: 'normal', mainSwitch: 'off', switch: 'off' }
const ON = { deviceType: 'normal', mainSwitch: 'on', switch: 'on' }

let cleanups = []

afterEach(() => {
  cleanups.forEach(cleanup => cleanup())
  cleanups = []
})

// Each simulation, its service, and the characteristic, target and mode that turn it on
const SIMULATIONS = [
  [
    'deviceThHeater',
    'HeaterCooler',
    {
      state: 'Active',
      target: 'HeatingThresholdTemperature',
      on: 1,
      wanted: 25,
    },
    {},
  ],
  [
    'deviceThThermostat',
    'Thermostat',
    {
      state: 'TargetHeatingCoolingState',
      target: 'TargetTemperature',
      on: 3,
      wanted: 25,
    },
    {},
  ],
  [
    'deviceThThermostat',
    'Thermostat',
    {
      state: 'TargetHeatingCoolingState',
      target: 'TargetTemperature',
      on: 2,
      wanted: 15,
    },
    { showHeatCool: true },
  ],
]

/** A device that is on, with the room at 20 degrees. */
async function build(name, serviceName, { state, target, on, wanted }, deviceConf) {
  const connection = { fail: false, sent: [] }
  const { device, platform, accessory, error, cleanup } = buildHandler(
    `sim.${name}`,
    deviceTypes.sim[name],
    {
      deviceConf: { '10001abcde': deviceConf },
      sendDeviceUpdate: async (acc, params) => {
        connection.sent.push(params)
        if (connection.fail) {
          throw new Error('device unreachable')
        }
      },
    },
    { eweUIID: 15 },
  )
  cleanups.push(cleanup)
  expect(error).toBeUndefined()
  const service = accessory.getService(serviceName)
  const set = async (characteristic, value) => {
    await service.getCharacteristic(characteristic).setHandler(value)
    service.updateCharacteristic(characteristic, value)
  }
  const report = async (currentTemperature) => {
    await device.externalUpdate({ currentTemperature, updateSource: 'WS' })
    // The command that may follow is not waited for by the handler
    await new Promise(resolve => setImmediate(resolve))
  }
  await report('20')
  await set(target, wanted)
  await set(state, on)
  expect(connection.sent).toEqual([ON])
  connection.sent = []
  return {
    connection,
    report,
    turnOn: () => set(state, on),
    setTarget: value => set(target, value),
    wanted,
    warnings: () => platform.log.entries
      .filter(({ level, args }) => level === 'warn' && args.includes(platformLang.probeLost)),
  }
}

describe.each(SIMULATIONS)('%s without a temperature', (...simulation) => {
  it.each(['unavailable', '-273', 'nan'])('turns off when the probe reports %s', async (reading) => {
    const { connection, report, warnings } = await build(...simulation)
    await report(reading)
    await report(reading)

    expect(connection.sent).toEqual([OFF])
    expect(warnings()).toHaveLength(1)
  })

  it('tries again with the next report if turning off fails', async () => {
    const { connection, report } = await build(...simulation)
    connection.fail = true
    await report('unavailable')
    connection.fail = false
    await report('unavailable')
    await report('unavailable')

    expect(connection.sent).toEqual([OFF, OFF])
  })

  it('is not turned on again from home', async () => {
    const { connection, report, turnOn, setTarget, wanted } = await build(...simulation)
    await report('unavailable')
    await turnOn()
    await setTarget(wanted + 1)
    await turnOn()

    expect(connection.sent).toEqual([OFF])
  })

  it('goes on again when the same temperature as before comes back', async () => {
    const { connection, report } = await build(...simulation)
    await report('unavailable')
    await report('20')

    expect(connection.sent).toEqual([OFF, ON])
  })
})
