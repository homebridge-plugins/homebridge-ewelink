import { beforeEach, describe, expect, it } from 'vitest'

import Platform from '../lib/platform.js'
import platformConsts from '../lib/utils/constants.js'
import platformLang from '../lib/utils/lang-en.js'
import { makeAccessory, makePlatform } from './harness.js'

/**
 * A garage door that says "closing" for too long is shown as open again, but only
 * when its sensor says that it is open, and could say something else.
 */

let platform
let sensor

beforeEach(() => {
  platform = new Platform()
  platform.api = makePlatform().api
  platform.wsClient = { wsIsConnected: true }
  platform.config = {}
  platform.lang = platformLang
  platform.log = Object.assign(() => {}, {
    debug: () => {},
    warn: () => {},
  })
  sensor = makeAccessory('Sensor', {
    eweDeviceId: 'sensorOpen',
    reachableWAN: true,
    firmware: undefined,
  })
  sensor.UUID = platform.api.hap.uuid.generate('sensorOpenSWX')
  sensor.services = []
  sensor.control = { cacheState: 1 }
  platform.configureAccessory(sensor)
})

describe('the state of a door sensor', () => {
  it('is open when it said so', () => {
    expect(platform.isSensorOpen('sensorOpen')).toBe(true)
  })

  it.each([
    [
      'is closed',
      () => (sensor.control.cacheState = 0),
    ],
    [
      'is offline',
      () => (sensor.context.reachableWAN = false),
    ],
    [
      'cannot be heard without the web socket',
      () => (platform.wsClient.wsIsConnected = false),
    ],
    [
      'cannot be heard in lan mode',
      () => (platform.wsClient = false),
    ],
  ])('is not open when it %s', (_name, change) => {
    change()
    expect(platform.isSensorOpen('sensorOpen')).toBe(false)
  })

  it('is not open for a sensor that is not there', () => {
    expect(platform.isSensorOpen('otherSensor')).toBe(false)
  })

  it('is used from every contact sensor the plugin knows', () => {
    const { garageSensors, sensorContact, zbSensorContact } = platformConsts.devices
    expect(garageSensors).toEqual(expect.arrayContaining([
      ...sensorContact,
      ...zbSensorContact,
    ]))
  })
})
