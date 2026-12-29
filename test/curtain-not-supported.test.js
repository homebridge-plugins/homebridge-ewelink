import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import Platform from '../lib/platform.js'
import { makeAccessory, makePlatform } from './harness.js'

/**
 * Two types of rolling door (91 and 258) are set up as a curtain, but the plugin has no
 * messages for them. Commands were accepted without anything being sent, and Home showed
 * a position that the plugin did not know.
 */

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

/** A curtain, set up by the platform and reported online by the cloud. */
async function setUp(uiid, deviceConf = {}) {
  let accessory
  const platform = Object.create(Platform.prototype)
  Object.assign(platform, makePlatform({
    deviceConf: { '10001abcde': deviceConf },
  }), {
    ignoredDevices: [],
    ipOverride: {},
    lanDevices: new Map(),
    wsClient: {},
  })
  platform.addAccessory = (device) => {
    accessory = makeAccessory(device.name, { eweUIID: uiid })
    return accessory
  }
  platform.applyAccessoryLogging = () => {}
  platform.saveAccessoryUpdate = () => {}
  await platform.initialiseDevice({
    deviceid: '10001abcde',
    extra: { uiid },
    name: 'Rolling door',
    online: true,
    params: { some: 'param' },
    productModel: 'TEST',
  })
  expect(accessory.control).toBeInstanceOf(deviceTypes.deviceCurtain)
  return {
    accessory,
    platform,
    warnings: platform.log.entries.filter(entry => entry.level === 'warn'),
  }
}

describe.each([91, 258])('a curtain of type %i', (uiid) => {
  it.each([
    [
      {},
      'WindowCovering',
      'TargetPosition',
      'CurrentPosition',
      100,
    ],
    [
      { showAsMotor: 'garage' },
      'GarageDoorOpener',
      'TargetDoorState',
      'CurrentDoorState',
      1,
    ],
  ])('with %o refuses commands and shows no made-up position', async (conf, type, target, current, value) => {
    const { accessory, platform } = await setUp(uiid, conf)
    const service = accessory.getService(type)
    const command = expect(service.getCharacteristic(target).setHandler(value))
      .rejects
      .toThrow(platform.api.hap.HapStatusError)
    await vi.advanceTimersByTimeAsync(2000)
    await command

    expect(platform.sent).toEqual([])
    expect(service.getCharacteristic(target).value).toBe(0)
    expect(() => service.getCharacteristic(current).getHandler()).toThrow()
  })

  it('asks the user for what is needed to support it', async () => {
    const { warnings } = await setUp(uiid)

    expect(warnings).toHaveLength(1)
    expect(warnings[0].args.slice(1)).toEqual([
      'Rolling door',
      'is not supported, do create a GitHub issue with the following info',
      uiid,
      '{"some":"param"}',
    ])
  })
})

describe.each([
  [
    11,
    { switch: 'on' },
  ],
  [
    67,
    { per: 100 },
  ],
])('a curtain of type %i', (uiid, params) => {
  it('still works as before', async () => {
    const { accessory, platform, warnings } = await setUp(uiid)
    const service = accessory.getService('WindowCovering')
    service.getCharacteristic('TargetPosition').setHandler(100)
    await vi.advanceTimersByTimeAsync(500)

    expect(warnings).toEqual([])
    expect(platform.sent.map(update => update.params)).toEqual([params])
    expect(() => service.getCharacteristic('CurrentPosition').getHandler()).not.toThrow()
  })
})
