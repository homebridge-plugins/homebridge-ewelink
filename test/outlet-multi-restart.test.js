import { beforeEach, describe, expect, it, vi } from 'vitest'

import Platform from '../lib/platform.js'
import { makeAccessory, makePlatform } from './harness.js'

/**
 * A device with several channels has one accessory for each. With "Show As" set
 * to outlet, these were all removed and added again each time Homebridge started.
 */

const deviceid = '1000outlet'
let platform

beforeEach(() => {
  platform = Object.create(Platform.prototype)
  Object.assign(platform, makePlatform(), {
    hideChannels: [],
    hideMasters: [],
    ignoredDevices: [],
    ipOverride: {},
  })
  platform.api.unregisterPlatformAccessories = vi.fn()
})

async function start(showAs) {
  platform.deviceConf = {
    [deviceid]: { showAs },
  }
  const restored = [0, 1, 2, 3, 4].map((channel) => {
    const accessory = makeAccessory(`Channel ${channel}`, {
      eweDeviceId: deviceid,
      hbDeviceId: `${deviceid}SW${channel}`,
      eweUIID: 4,
    })
    accessory.UUID = platform.api.hap.uuid.generate(`${deviceid}SW${channel}`)
    platform.configureAccessory(accessory)
    return accessory
  })
  await platform.initialiseDevice({
    deviceid,
    extra: { uiid: 4 },
    name: 'Four channels',
    online: true,
    params: {
      switches: [0, 1, 2, 3].map(outlet => ({ outlet, switch: 'off' })),
    },
    productModel: 'TEST',
    brandName: 'TEST',
  })
  const removed = platform.api.unregisterPlatformAccessories.mock.calls.flatMap(call => call[2])
  return restored.filter(accessory => removed.includes(accessory)).length
}

describe('the accessories of a device with four channels, after a restart', () => {
  it.each(['default', 'outlet'])('stay when it is shown as %s', async (showAs) => {
    expect(await start(showAs)).toBe(0)
  })

  it('go when it is shown as one garage door', async () => {
    expect(await start('garage')).toBe(5)
  })
})
