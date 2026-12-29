import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import Platform from '../lib/platform.js'
import platformLang from '../lib/utils/lang-en.js'
import { makeAccessory, makePlatform } from './harness.js'

/**
 * When the connection to the cloud was lost, devices that only work through the
 * cloud kept showing their last state, however old it was.
 */

let platform
let accessories

// Each test uses its own device ids, as the platform's accessory map is shared
let nextId = 0

beforeEach(() => {
  vi.useFakeTimers()
  accessories = []
  platform = Object.assign(new Platform(), makePlatform(), { lang: platformLang })
  platform.wsClient = {
    requestUpdate: vi.fn(async () => {}),
  }
})

afterEach(() => {
  accessories.forEach(accessory => platform.removeAccessory(accessory))
  vi.useRealTimers()
})

/** A switch that is on, and a way to read it as HomeKit would. */
function addSwitch(context) {
  nextId += 1
  const eweDeviceId = `cloud${nextId}`
  const accessory = makeAccessory(eweDeviceId, {
    eweDeviceId,
    hbDeviceId: `${eweDeviceId}SWX`,
    eweUIID: 1,
    firmware: undefined,
    ...context,
  })
  accessory.UUID = platform.api.hap.uuid.generate(`${eweDeviceId}SWX`)
  accessory.services = []
  platform.configureAccessory(accessory)
  platform.applyAccessoryLogging(accessory)
  accessory.control = new deviceTypes.deviceSwitchSingle(platform, accessory)
  accessory.control.externalUpdate({ switch: 'on' })
  accessory.control.markStatus(accessory.context.reachableWAN)
  accessories.push(accessory)
  const characteristic = accessory.getService('Switch').getCharacteristic('On')
  return {
    eweDeviceId,
    read: () => (characteristic.getHandler
      ? characteristic.getHandler()
      : characteristic.value),
  }
}

describe('devices while the cloud connection is lost', () => {
  it('show no response if they only work through the cloud, until it is back', () => {
    const { read } = addSwitch({ reachableWAN: true, reachableLAN: false })
    expect(read()).toBe(true)

    platform.markCloudDevices(false)
    expect(read).toThrow()

    platform.markCloudDevices(true)
    expect(read()).toBe(true)
  })

  it('stay as they are if they work over the home network', () => {
    const { read } = addSwitch({ reachableWAN: true, reachableLAN: '192.0.2.1' })
    platform.markCloudDevices(false)
    expect(read()).toBe(true)
  })

  it('answer again once they are heard over the home network', async () => {
    const { eweDeviceId, read } = addSwitch({ reachableWAN: true, reachableLAN: false })
    platform.markCloudDevices(false)
    expect(read).toThrow()

    await platform.receiveDeviceUpdate({
      deviceid: eweDeviceId,
      params: { switch: 'on', online: true, updateSource: 'LAN' },
    })
    expect(read()).toBe(true)
  })

  it('stay offline afterwards if they were offline before', () => {
    const { read } = addSwitch({ reachableWAN: false, reachableLAN: false })
    platform.markCloudDevices(false)
    platform.markCloudDevices(true)
    expect(read).toThrow()
  })

  it('keep their state if the user has turned no response off', () => {
    platform.config.disableNoResponse = true
    const { read } = addSwitch({ reachableWAN: true, reachableLAN: false })
    platform.markCloudDevices(false)
    expect(read()).toBe(true)
  })
})

/**
 * Contact, leak, smoke and other sensors kept their last state as well. They sleep to
 * save their battery, and eWeLink often calls them offline then. So their own offline
 * reports say nothing, and must not show as no response.
 */
describe('sensors while the cloud connection is lost', () => {
  const { sim, zb } = deviceTypes
  const sensors = [
    [
      'contact',
      deviceTypes.deviceSensorContact,
      102,
      'ContactSensor',
      'ContactSensorState',
    ],
    [
      'contact with a garage',
      sim.deviceSensorVisible,
      102,
      'ContactSensor',
      'ContactSensorState',
    ],
    [
      'contact as leak',
      sim.deviceSensorLeak,
      102,
      'LeakSensor',
      'LeakDetected',
    ],
    [
      'zigbee contact',
      zb.deviceSensorContact,
      3026,
      'ContactSensor',
      'ContactSensorState',
    ],
    [
      'zigbee leak',
      zb.deviceSensorLeak,
      4026,
      'LeakSensor',
      'LeakDetected',
    ],
    [
      'zigbee smoke',
      zb.deviceSensorSmoke,
      5026,
      'SmokeSensor',
      'SmokeDetected',
    ],
    [
      'zigbee occupancy',
      zb.deviceSensorOccupancy,
      7016,
      'OccupancySensor',
      'OccupancyDetected',
    ],
    [
      'zigbee temperature',
      zb.deviceSensorAmbient,
      1770,
      'TemperatureSensor',
      'CurrentTemperature',
    ],
    [
      'zigbee humidity',
      zb.deviceSensorAmbient,
      1770,
      'HumiditySensor',
      'CurrentRelativeHumidity',
    ],
  ]

  function addSensor([, Handler, eweUIID, service, characteristic], context) {
    nextId += 1
    const eweDeviceId = `cloud${nextId}`
    const accessory = makeAccessory(eweDeviceId, {
      eweDeviceId,
      hbDeviceId: `${eweDeviceId}SWX`,
      firmware: undefined,
      reachableWAN: true,
      reachableLAN: false,
      ...context,
      eweUIID,
    })
    accessory.UUID = platform.api.hap.uuid.generate(`${eweDeviceId}SWX`)
    accessory.services = []
    platform.configureAccessory(accessory)
    platform.applyAccessoryLogging(accessory)
    accessory.control = new Handler(platform, accessory, makeAccessory('garage'))
    accessories.push(accessory)
    const found = accessory.getService(service).getCharacteristic(characteristic)
    found.updateValue(1)
    return {
      eweDeviceId,
      read: () => (found.getHandler
        ? found.getHandler()
        : found.value),
    }
  }

  it.each(sensors)('%s shows no response until it is back', (...sensor) => {
    const { read } = addSensor(sensor)
    expect(read()).toBe(1)

    platform.markCloudDevices(false)
    expect(read).toThrow()

    platform.markCloudDevices(true)
    expect(read()).toBe(1)
  })

  it.each(sensors)('%s keeps its state when only the sensor sleeps', async (...sensor) => {
    const { eweDeviceId, read } = addSensor(sensor)

    await platform.receiveDeviceUpdate({
      deviceid: eweDeviceId,
      params: { online: false, updateSource: 'WS' },
    })
    expect(read()).toBe(1)

    // But not even a sleeping one can be heard without the cloud
    platform.markCloudDevices(false)
    expect(read).toThrow()
    platform.markCloudDevices(true)
    expect(read()).toBe(1)
  })

  it.each(sensors)('%s keeps its state if the user has turned no response off', (...sensor) => {
    platform.config.disableNoResponse = true
    const { read } = addSensor(sensor)
    platform.markCloudDevices(false)
    expect(read()).toBe(1)
  })
})
