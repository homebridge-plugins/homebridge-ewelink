import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import Platform from '../lib/platform.js'
import { makeAccessory, makePlatform } from './harness.js'

/**
 * An accessory that Homebridge restored, but whose set-up stopped early, has no
 * logging and no handler. The next message from its device then caused an error
 * that nothing caught, which stopped the bridge.
 */

let platform
let controls
let nextId = 0

beforeEach(() => {
  controls = []
  platform = Object.create(Platform.prototype)
  Object.assign(platform, makePlatform(), {
    hideChannels: [],
    ignoredDevices: [],
    ipOverride: {},
  })
  platform.api.unregisterPlatformAccessories = vi.fn()
})

afterEach(() => {
  controls.forEach(control => control?.destroy?.())
})

/** An accessory the way Homebridge restores it, before any set-up. */
function restore(eweUIID) {
  nextId += 1
  const deviceid = `restored${nextId}`
  const accessory = makeAccessory(deviceid, {
    eweDeviceId: deviceid,
    hbDeviceId: `${deviceid}SWX`,
    eweUIID,
    firmware: undefined,
  })
  accessory.UUID = platform.api.hap.uuid.generate(`${deviceid}SWX`)
  accessory.services.forEach((service) => {
    service.characteristics.filter = () => []
  })
  ;[
    'log',
    'logWarn',
    'logDebug',
    'logDebugWarn',
  ].forEach(name => delete accessory[name])
  platform.configureAccessory(accessory)
  return {
    accessory,
    deviceid,
    setUp: async (params = {}) => {
      await platform.initialiseDevice({
        deviceid,
        extra: { uiid: eweUIID },
        name: deviceid,
        online: true,
        params,
        productModel: 'TEST',
      })
      controls.push(accessory.control)
    },
    report: params => platform.receiveDeviceUpdate({
      deviceid,
      params: { online: true, updateSource: 'WS', ...params },
    }),
  }
}

describe('a restored accessory whose set-up did not finish', () => {
  it('ignores a message from its device', async () => {
    const { report } = restore(15)

    await expect(report({ currentTemperature: '20' })).resolves.toBeUndefined()
  })

  it('is removed when it is a dehumidifier and the probe has no humidity', async () => {
    const { accessory, deviceid, setUp, report } = restore(15)
    platform.deviceConf[deviceid] = { showAs: 'dehumidifier' }
    await setUp({ sensorType: 'DS18B20' })

    expect(platform.api.unregisterPlatformAccessories)
      .toHaveBeenCalledWith(expect.any(String), expect.any(String), [accessory])
    await expect(report({ currentTemperature: '20' })).resolves.toBeUndefined()
  })
})

describe('a door sensor that is linked to a device not shown as a garage or lock', () => {
  it.each(['default', 'garage_two', undefined])('is set up as a normal sensor (%s)', async (showAs) => {
    const { accessory, deviceid, setUp } = restore(102)
    platform.deviceConf.other = { showAs, sensorId: deviceid }
    await setUp({ switch: 'on' })

    expect(accessory.control?.constructor).toBe(deviceTypes.deviceSensorContact)
  })
})
