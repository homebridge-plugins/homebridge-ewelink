import { afterEach, describe, expect, it } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import platformLang from '../lib/utils/lang-en.js'
import { buildHandler } from './build-handlers.js'

/**
 * A TH switch shown as a heater, cooler, thermostat, humidifier or dehumidifier
 * is turned off by the plugin once the wanted value is reached. When the probe
 * stopped giving a value nothing did that any more, so the device stayed on.
 */

const OFF = { deviceType: 'normal', mainSwitch: 'off', switch: 'off' }
const ON = { deviceType: 'normal', mainSwitch: 'on', switch: 'on' }

// What the probe reports: the param, a usual reading, readings that are no use,
// and the warning about those
const TEMPERATURE = {
  param: 'currentTemperature',
  usual: '20',
  useless: ['unavailable', '-273', 'nan'],
  warning: platformLang.probeLost,
}
const HUMIDITY = {
  param: 'currentHumidity',
  usual: '50',
  useless: ['unavailable', '0', 'nan'],
  warning: platformLang.probeLostHumi,
}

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
  [
    'deviceThCooler',
    'HeaterCooler',
    {
      state: 'Active',
      target: 'CoolingThresholdTemperature',
      on: 1,
      wanted: 15,
    },
    {},
  ],
  [
    'deviceThHumidifier',
    'HumidifierDehumidifier',
    {
      state: 'Active',
      target: 'RelativeHumidityHumidifierThreshold',
      on: 1,
      wanted: 60,
    },
    {},
    HUMIDITY,
  ],
  [
    'deviceThDehumidifier',
    'HumidifierDehumidifier',
    {
      state: 'Active',
      target: 'RelativeHumidityDehumidifierThreshold',
      on: 1,
      wanted: 40,
    },
    {},
    HUMIDITY,
  ],
]

/** A device that is on, with the room at 20 degrees and 50 percent. */
async function build(name, serviceName, { state, target, on, wanted }, deviceConf, probe = TEMPERATURE) {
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
  const report = async (reading) => {
    await device.externalUpdate({ [probe.param]: reading, updateSource: 'WS' })
    // The command that may follow is not waited for by the handler
    await new Promise(resolve => setImmediate(resolve))
  }
  await report(probe.usual)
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
      .filter(({ level, args }) => level === 'warn' && args.includes(probe.warning)),
  }
}

describe.each(SIMULATIONS)('%s without a reading', (...simulation) => {
  const { usual, useless } = simulation[4] ?? TEMPERATURE

  it.each(useless)('turns off when the probe reports %s', async (reading) => {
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

  it('goes on again when the same reading as before comes back', async () => {
    const { connection, report } = await build(...simulation)
    await report('unavailable')
    await report(usual)

    expect(connection.sent).toEqual([OFF, ON])
  })
})
