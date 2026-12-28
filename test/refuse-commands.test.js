import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import Platform from '../lib/platform.js'
import platformConsts from '../lib/utils/constants.js'
import platformLang from '../lib/utils/lang-en.js'
import { makePlatform } from './harness.js'

/**
 * Homebridge shows restored accessories before the plugin has set them up, and
 * also when the plugin cannot start. A command was then accepted and shown as
 * done, while nothing was sent to the device.
 */

let platform
let added
let deviceId
let nextId = 0

beforeEach(() => {
  // The handlers start timers for polling, which are not needed here
  vi.useFakeTimers()
})

afterEach(() => {
  added.forEach((accessory) => {
    accessory.control?.destroy?.()
    platform.removeAccessory(accessory)
  })
  vi.useRealTimers()
})

function makeDevice(uiid) {
  return {
    deviceid: deviceId,
    extra: { uiid },
    name: `Device ${uiid}`,
    online: true,
    params: { workMode: 1, calibState: 1 },
    productModel: 'TEST',
    // Only used by the RF bridges
    tags: {
      zyx_info: ['4', '5', '6'].map((type, i) => ({
        name: `Remote ${type}`,
        remote_type: type,
        buttonName: type === '5'
          ? [
              { [i]: 'Open' },
              { [i + 1]: 'Stop' },
              { [i + 2]: 'Close' },
            ]
          : [
              { [i]: 'Button' },
            ],
      })),
    },
  }
}

function start(deviceConf = {}) {
  added = new Set()

  // The platform keeps its accessories in one map for all tests
  nextId += 1
  deviceId = `refuse${nextId}`
  platform = Object.create(Platform.prototype)
  Object.assign(platform, makePlatform({
    deviceConf: { [deviceId]: deviceConf },
  }), {
    hideChannels: [],
    ignoredDevices: [],
    ipOverride: {},
  })
  const add = (name, alias, accessories) => accessories.forEach(accessory => added.add(accessory))
  platform.api.registerPlatformAccessories = add
  platform.api.publishExternalAccessories = () => {}
  platform.api.unregisterPlatformAccessories = (name, alias, accessories) => {
    accessories.forEach(accessory => added.delete(accessory))
  }
}

/** Sets a device up, then has Homebridge restore its accessories after a restart. */
async function restore(uiid, deviceConf) {
  start(deviceConf)
  await platform.initialiseDevice(makeDevice(uiid))
  added.forEach((accessory) => {
    accessory.control?.destroy?.()
    delete accessory.control
    accessory.services.forEach((service) => {
      service.characteristics.forEach((characteristic) => {
        characteristic.setHandler = undefined
      })
    })
    platform.configureAccessory(accessory)
  })
  platform.log.entries.length = 0
  return [...added]
}

/** The characteristics of an accessory that something outside the plugin can write. */
function writable(accessory) {
  return accessory.services
    .filter(service => service.type !== 'AccessoryInformation')
    .flatMap(service => [
      ...service.characteristics.values(),
    ])
}

function refuses(characteristic) {
  return () => characteristic.setHandler(1)
}

describe('a restored accessory', () => {
  it('refuses commands until its device is set up', async () => {
    const [accessory] = await restore(1)
    const on = accessory.getService('Switch').getCharacteristic('On')
    expect(refuses(on)).toThrow(platform.api.hap.HapStatusError)

    await platform.initialiseDevice(makeDevice(1))
    await on.setHandler(true)
    expect(platform.sent.at(-1).params).toEqual({ switch: 'on' })
  })

  it('still refuses commands when the login is missing', async () => {
    const [accessory] = await restore(1)
    Object.assign(platform.config, { mode: 'auto', username: '', password: '' })
    await platform.pluginSetup()

    expect(platform.log.entries.flatMap(({ args }) => args)).toContain(platformLang.missingCreds)
    expect(refuses(accessory.getService('Switch').getCharacteristic('On')))
      .toThrow(platform.api.hap.HapStatusError)
  })

  it('still refuses commands when its own set-up fails', async () => {
    const [accessory] = await restore(1, { showAs: 'garage' })
    platform.eveService = class {
      constructor() {
        throw new Error('no history')
      }
    }
    await platform.initialiseDevice(makeDevice(1))

    expect(refuses(accessory.getService('GarageDoorOpener').getCharacteristic('TargetDoorState')))
      .toThrow(platform.api.hap.HapStatusError)
  })

  it('leaves the accessory information alone', async () => {
    const [accessory] = await restore(1)
    const information = accessory.getService('AccessoryInformation')

    expect(information.getCharacteristic('Identify').setHandler).toBeUndefined()
  })

  it('shows the old value again a moment after a refused command', async () => {
    const [accessory] = await restore(1)
    const on = accessory.getService('Switch').getCharacteristic('On')
    on.updateValue(true)
    const updated = vi.spyOn(on, 'updateValue')
    expect(refuses(on)).toThrow(platform.api.hap.HapStatusError)
    vi.advanceTimersByTime(2000)

    expect(updated).toHaveBeenCalledWith(true)
  })
})

describe('after the set-up nothing is refused any more', () => {
  async function check(uiid, deviceConf) {
    const accessories = await restore(uiid, deviceConf)
    const refusing = new Map(accessories
      .flatMap(accessory => writable(accessory))
      .map(characteristic => [characteristic, characteristic.setHandler]))
    refusing.forEach((handler, characteristic) => {
      expect(refuses(characteristic), characteristic.name).toThrow(platform.api.hap.HapStatusError)
    })

    await platform.initialiseDevice(makeDevice(uiid))

    expect(platform.log.entries.filter(({ args }) => args.includes(platformLang.devNotInit))).toEqual([])
    // Some settings make the plugin replace an accessory, so look at those there now
    const left = [...added]
      .flatMap(accessory => writable(accessory))
      .filter(({ setHandler }) => setHandler && [
        ...refusing.values(),
      ].includes(setHandler))
      .map(characteristic => characteristic.name)
    expect(left).toEqual([])
    return refusing.size
  }

  it.each(Object.keys(platformConsts.supportedDevices).map(Number))('for uiid %i', async (uiid) => {
    await check(uiid)
  })

  // The settings that change which handler is used, on the kinds of device they are for
  it.each(platformConsts.allowed.showAs.flatMap(showAs => [
    [showAs, 1],
    [showAs, 4],
    [showAs, 15],
    [showAs, 102],
  ]))('for a device shown as %s with uiid %i', async (showAs, uiid) => {
    await check(uiid, { showAs, temperatureSource: 'other' })
  })

  it('checks more than a few characteristics', async () => {
    expect(await check(1)).toBeGreaterThan(0)
    expect(await check(33)).toBeGreaterThan(3)
  })
})
