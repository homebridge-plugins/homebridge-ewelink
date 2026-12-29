import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import axios from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import dnsSd from '../lib/node-dns-sd/lib/dns-sd.js'
import Platform from '../lib/platform.js'
import platformConsts from '../lib/utils/constants.js'
import platformLang from '../lib/utils/lang-en.js'
import { makeAccessory, makePlatform } from './harness.js'

/**
 * Which accessories are removed at startup. A device that is gone from the list
 * loses its accessory, but without a login, or with a list that is empty for
 * another reason, that is not known. Removing them anyway also took their rooms,
 * scenes and automations away.
 */

// What the plugin does when the cloud connection is lost, and when it is back
const cloudEvents = {}

vi.mock('../lib/connection/ws.js', () => ({
  default: class {
    login() {}
    stop() {}
    receiveUpdate() {}
    receiveLoss(f) {
      cloudEvents.loss = f
    }

    receiveRelogin(f) {
      cloudEvents.relogin = f
    }
  },
}))
vi.mock('../lib/fakegato/fakegato-history.js', () => ({
  default: () => class {},
}))
vi.mock('../lib/utils/custom-chars.js', () => ({ default: class {} }))
vi.mock('../lib/utils/eve-chars.js', async importActual => ({
  ...await importActual(),
  default: class {},
}))

const defaultAdapter = axios.defaults.adapter
const LOGIN = { username: 'user@example.com', password: 'password' }
const HOMES = [
  { id: 'home1', name: 'Home' },
]

let storageDir
let platform

beforeEach(() => {
  storageDir = mkdtempSync(join(tmpdir(), 'ewelink-'))
  vi.spyOn(dnsSd, 'discover').mockResolvedValue([])
  vi.spyOn(dnsSd, 'startMonitoring').mockResolvedValue()
})

afterEach(() => {
  platform.pluginShutdown()

  // The accessories are kept in one place for the whole file
  platform.removeAccessory(platform.restored)
  vi.restoreAllMocks()
  axios.defaults.adapter = defaultAdapter
  rmSync(storageDir, { recursive: true, force: true })
})

/** Starts the plugin with one restored accessory, and says whether it was removed. */
async function start(config, { homes = HOMES, things = [], ignoredDevices = [] } = {}) {
  axios.defaults.adapter = async (request) => {
    const replies = {
      '/v2/user/login': {
        at: 'token',
        user: { apikey: 'key' },
      },
      '/v2/family': { familyList: homes },
      '/v2/device/thing': { thingList: things },
    }
    return {
      config: request,
      data: { error: 0, data: replies[new URL(request.url).pathname] },
      headers: {},
      status: 200,
      statusText: 'OK',
    }
  }
  platform = Object.create(Platform.prototype)
  Object.assign(platform, makePlatform(), {
    config: {
      ...platformConsts.defaultConfig,
      ...config,
    },
    hideChannels: [],
    ignoredDevices,
    ipOverride: {},
  })
  platform.api.user = {
    persistPath: () => join(storageDir, 'persist'),
  }
  platform.api.unregisterPlatformAccessories = vi.fn()

  const accessory = makeAccessory('Lamp', {
    eweDeviceId: 'lamp1',
    hbDeviceId: 'lamp1SWX',
    firmware: undefined,
  })
  accessory.services = []
  platform.configureAccessory(accessory)
  platform.restored = accessory

  await platform.pluginSetup()
  return {
    removed: platform.api.unregisterPlatformAccessories.mock.calls.length > 0,
    warnings: platform.log.entries
      .filter(({ level }) => level === 'warn')
      .flatMap(({ args }) => args),
  }
}

/** A camera, as that needs no handler. */
function thing(deviceid) {
  return {
    itemType: 1,
    itemData: {
      deviceid,
      name: deviceid,
      extra: { uiid: 87 },
      params: {},
    },
  }
}

describe('a restored accessory', () => {
  it.each([
    [
      'username',
      { password: 'password' },
    ],
    [
      'password',
      { username: 'user@example.com' },
    ],
  ])('is kept when the %s is missing', async (name, config) => {
    const { removed, warnings } = await start({ mode: 'auto', ...config })

    expect(removed).toBe(false)
    expect(warnings).toContain(platformLang.missingCreds)
  })

  it.each([
    [
      'devices',
      { things: [] },
    ],
    [
      'homes',
      { homes: [] },
    ],
  ])('is kept when eWeLink gives no %s at all', async (name, replies) => {
    const { removed, warnings } = await start({ mode: 'wan', ...LOGIN }, replies)

    expect(removed).toBe(false)
    expect(warnings).toContain(platformLang.noDeviceList)
  })

  it('is kept in lan mode without a login when nothing is stored', async () => {
    const { removed, warnings } = await start({ mode: 'lan' })

    expect(removed).toBe(false)
    expect(warnings).toContain(platformLang.noDeviceList)
  })

  it('is removed when its device is gone from the list', async () => {
    const { removed, warnings } = await start({ mode: 'wan', ...LOGIN }, {
      things: [
        thing('camera1'),
      ],
    })

    expect(removed).toBe(true)
    expect(warnings).not.toContain(platformLang.noDeviceList)
  })

  it('is removed when the user ignores the only device', async () => {
    const { removed } = await start({ mode: 'wan', ...LOGIN }, {
      things: [
        thing('lamp1'),
      ],
      ignoredDevices: ['lamp1'],
    })

    expect(removed).toBe(true)
  })

  it('is removed when the user ignores the only home', async () => {
    const { removed } = await start({ mode: 'wan', ...LOGIN, ignoredHomes: 'home1' })

    expect(removed).toBe(true)
  })
})

describe('the cloud connection', () => {
  it('has its loss and its return passed on to the devices', async () => {
    await start({ mode: 'wan', ...LOGIN })
    const markStatus = vi.fn()
    platform.restored.control = { markStatus }
    platform.restored.context.reachableWAN = true
    platform.refreshOnlineStatus = vi.fn()

    cloudEvents.relogin()
    expect(markStatus).not.toHaveBeenCalled()
    cloudEvents.loss()
    expect(markStatus).toHaveBeenLastCalledWith(false)
    cloudEvents.relogin()
    expect(markStatus).toHaveBeenLastCalledWith(true)
    expect(platform.refreshOnlineStatus).toHaveBeenCalledTimes(2)
  })
})
