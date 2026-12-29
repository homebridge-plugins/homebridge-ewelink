import { beforeEach, describe, expect, it, vi } from 'vitest'

import Platform from '../lib/platform.js'
import platformLang from '../lib/utils/lang-en.js'
import { makeAccessory, makePlatform } from './harness.js'

/**
 * A device says it is back online once, over the web socket. If the web socket
 * was down at that moment the plugin kept the device as offline, and refused
 * every cloud command to it until the next restart. So after a reconnect the
 * device list is read again for its online flags.
 */

let platform
let saved
let debugWarnings

// Each test uses its own device ids, as the platform's accessory map is shared
let nextId = 0

beforeEach(() => {
  saved = []
  debugWarnings = []
  platform = new Platform()
  platform.api = makePlatform().api
  platform.api.updatePlatformAccessories = ([accessory]) => saved.push(accessory)
  platform.api.unregisterPlatformAccessories = vi.fn()
  platform.config = {}
  platform.lang = platformLang
  platform.log = Object.assign(vi.fn(), {
    debug: () => {},
    debugWarn: (...args) => debugWarnings.push(args),
    warn: vi.fn(),
  })
  platform.wsClient = {
    requestUpdate: vi.fn(async () => {}),
    sendUpdate: vi.fn(async () => true),
  }
})

function addDevice(reachableWAN, suffix = 'SWX', channelCount = 1) {
  nextId += 1
  const deviceid = `device${nextId}`
  const add = (sw) => {
    const accessory = makeAccessory(`${deviceid}${sw}`, {
      eweDeviceId: deviceid,
      hbDeviceId: `${deviceid}${sw}`,
      channelCount,
      reachableWAN,
      firmware: undefined,
    })
    accessory.UUID = platform.api.hap.uuid.generate(`${deviceid}${sw}`)
    accessory.services = []
    accessory.control = {
      externalUpdate: vi.fn(),
      markStatus: vi.fn(),
    }
    platform.configureAccessory(accessory)
    return accessory
  }
  return {
    deviceid,
    add,
    accessory: add(suffix),
  }
}

function listing(...devices) {
  platform.httpClient = {
    getDevices: vi.fn(async () => ({ httpDeviceList: devices, httpGroupList: [] })),
  }
}

describe('the online status after a web socket reconnect', () => {
  it('lets commands through again for a device that came back during the gap', async () => {
    const { deviceid, accessory } = addDevice(false)
    listing({ deviceid, online: true })
    await expect(platform.sendDeviceUpdate(accessory, { switch: 'on' })).rejects.toThrow()

    await platform.refreshOnlineStatus()

    expect(accessory.context.reachableWAN).toBe(true)
    expect(accessory.control.markStatus).toHaveBeenCalledWith(true)
    expect(platform.wsClient.requestUpdate).toHaveBeenCalledWith(accessory)
    await expect(platform.sendDeviceUpdate(accessory, { switch: 'on' })).resolves.toBe(true)
  })

  it('marks a device that went offline during the gap', async () => {
    const { deviceid, accessory } = addDevice(true)
    listing({ deviceid, online: false })

    await platform.refreshOnlineStatus()

    expect(accessory.context.reachableWAN).toBe(false)
    expect(accessory.control.markStatus).toHaveBeenCalledWith(false)
  })

  it('reaches every channel of a multi-channel device', async () => {
    const { deviceid, add } = addDevice(false, 'SW0', 2)
    const channels = [
      add('SW1'),
      add('SW2'),
    ]
    listing({ deviceid, online: true })

    await platform.refreshOnlineStatus()

    expect(channels.map(channel => channel.context.reachableWAN)).toEqual([true, true])
  })

  it('leaves alone a device whose status is the same or not given', async () => {
    const same = addDevice(true)
    const missing = addDevice(true)
    listing({ deviceid: same.deviceid, online: true }, { deviceid: missing.deviceid })

    await platform.refreshOnlineStatus()

    expect(missing.accessory.context.reachableWAN).toBe(true)
    expect(same.accessory.control.externalUpdate).not.toHaveBeenCalled()
    expect(saved).toEqual([])
  })

  it('keeps what a device said while the list was on its way', async () => {
    const { deviceid, accessory } = addDevice(false)
    let sendList
    platform.httpClient = {
      getDevices: () => new Promise((resolve) => {
        sendList = resolve
      }),
    }
    const refresh = platform.refreshOnlineStatus()
    await platform.receiveDeviceUpdate({
      deviceid,
      params: { online: true, updateSource: 'WS' },
    })

    sendList({
      httpDeviceList: [
        { deviceid, online: false },
      ],
    })
    await refresh

    expect(accessory.context.reachableWAN).toBe(true)
  })

  it('shows what happened during the gap', async () => {
    const { deviceid, accessory } = addDevice(true)
    listing({
      deviceid,
      online: true,
      params: { lock: 1 },
    })

    await platform.refreshOnlineStatus()

    expect(accessory.control.externalUpdate).toHaveBeenCalledExactlyOnceWith({ lock: 1 })
  })

  // The cloud still says "off" for a valve that was opened over the home network,
  // and showing that would also end its run timer
  it('leaves out the old state of a device that only works over the home network', async () => {
    const { deviceid, accessory } = addDevice(false)
    accessory.context.reachableLAN = true
    listing({
      deviceid,
      online: false,
      params: { switch: 'off' },
    })

    await platform.refreshOnlineStatus()

    expect(accessory.control.externalUpdate).not.toHaveBeenCalled()
  })

  it('does not take a relay that is on for a button that was pressed', async () => {
    const { deviceid, accessory } = addDevice(true)
    accessory.context.showAs = 'garage'
    listing({
      deviceid,
      online: true,
      params: { switch: 'on' },
    })

    await platform.refreshOnlineStatus()

    expect(accessory.control.externalUpdate).not.toHaveBeenCalled()
  })

  it('keeps the newer state of a device that was heard from', async () => {
    const { deviceid, accessory } = addDevice(true)
    platform.httpClient = {
      getDevices: async () => {
        await platform.receiveDeviceUpdate({
          deviceid,
          params: { online: true, lock: 0, updateSource: 'WS' },
        })
        return {
          httpDeviceList: [
            {
              deviceid,
              online: true,
              params: { lock: 1 },
            },
          ],
        }
      },
    }

    await platform.refreshOnlineStatus()

    expect(accessory.control.externalUpdate).toHaveBeenCalledTimes(1)
  })

  it('only logs a failed list at debug level, and removes nothing', async () => {
    const { accessory } = addDevice(false)
    platform.httpClient = {
      getDevices: async () => {
        throw new Error('no answer')
      },
    }

    await platform.refreshOnlineStatus()

    expect(debugWarnings).toHaveLength(1)
    expect(platform.log.warn).not.toHaveBeenCalled()
    expect(accessory.context.reachableWAN).toBe(false)
    expect(platform.api.unregisterPlatformAccessories).not.toHaveBeenCalled()
  })

  it('removes no accessory for a device missing from the list', async () => {
    const { accessory } = addDevice(true)
    listing()

    await platform.refreshOnlineStatus()

    expect(platform.findMainAccessory(accessory.context.eweDeviceId)).toBe(accessory)
    expect(platform.api.unregisterPlatformAccessories).not.toHaveBeenCalled()
  })
})
