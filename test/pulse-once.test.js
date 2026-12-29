import { createServer } from 'node:http'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import Platform from '../lib/platform.js'
import platformLang from '../lib/utils/lang-en.js'
import { buildHandler } from './build-handlers.js'
import { makePlatform } from './harness.js'

/**
 * A garage door with one relay moves again on every command that arrives. When the
 * device did not answer over the home network in time, the same command also went
 * through the cloud, so the door could stop or turn back.
 */

// Requests go to the server below, which cannot use the port of a real device
let port
let lookup

vi.mock('axios', async (importOriginal) => {
  const { default: axios } = await importOriginal()
  return {
    default: config => axios({
      ...config,
      url: config.url.replace(':8081', `:${port}`),
      timeout: 200,
      lookup,
    }),
  }
})

const { default: LANClient } = await import('../lib/connection/lan.js')

const PULSE = { switch: 'on' }

let server
let requests
let answer
let platform
let accessory

beforeEach(async () => {
  requests = 0
  lookup = undefined
  server = createServer((req, res) => {
    requests += 1
    answer(req, res)
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  port = server.address().port

  platform = new Platform()
  platform.lang = platformLang
  platform.wsClient = {
    sendUpdate: vi.fn(async () => true),
  }
  platform.lanClient = new LANClient({
    ipOverride: {},
    lang: platformLang,
    log: () => {},
    config: { mode: 'auto' },
  })
  platform.lanClient.deviceMap.set('door1', {
    ip: '127.0.0.1',
    lanKey: 'test-lan-key',
    uiid: 1,
    productModel: 'BASIC',
  })
  accessory = {
    context: { eweDeviceId: 'door1', eweUIID: 1, reachableWAN: true },
    logDebug: () => {},
  }
})

afterEach(() => {
  server.closeAllConnections()
  server.close()
})

function reply(body, status = 200) {
  return (req, res) => {
    res.writeHead(status, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(body))
  }
}

describe('a pulse sent over the home network', () => {
  it('is not sent again when the device was reached but did not answer', async () => {
    answer = () => {}

    await expect(platform.sendDeviceUpdate(accessory, PULSE, true)).rejects.toMatchObject({
      mayHaveArrived: true,
    })
    expect(requests).toBe(1)
    expect(platform.wsClient.sendUpdate).not.toHaveBeenCalled()
  })

  it('is not sent again when the device drops the connection after the request', async () => {
    answer = req => req.socket.destroy()

    await expect(platform.sendDeviceUpdate(accessory, PULSE, true)).rejects.toMatchObject({
      mayHaveArrived: true,
    })
    expect(requests).toBe(1)
    expect(platform.wsClient.sendUpdate).not.toHaveBeenCalled()
  })

  it('does not hold up the next one after that', async () => {
    answer = () => {}
    await expect(platform.sendDeviceUpdate(accessory, PULSE, true)).rejects.toThrow()

    answer = reply({ error: 0 })
    await expect(platform.sendDeviceUpdate(accessory, PULSE, true)).resolves.toBe(true)
    expect(platform.wsClient.sendUpdate).not.toHaveBeenCalled()
  })

  it('counts for a whole request when it is joined with an ordinary command', async () => {
    answer = () => {}
    const channel = outlet => ({
      deviceid: 'door1',
      params: {
        switches: [
          { switch: 'on', outlet },
        ],
      },
    })

    const results = await Promise.allSettled([
      platform.lanClient.sendUpdate(channel(0)),
      platform.lanClient.sendUpdate(channel(1), true),
    ])
    expect(requests).toBe(1)
    expect(results.map(result => result.reason?.mayHaveArrived)).toEqual([true, true])
  })

  it('goes through the cloud when the connection is refused', async () => {
    await new Promise(resolve => server.close(resolve))

    await expect(platform.sendDeviceUpdate(accessory, PULSE, true)).resolves.toBe(true)
    expect(platform.wsClient.sendUpdate).toHaveBeenCalledTimes(1)
  })

  it('goes through the cloud when no connection was made in time', async () => {
    platform.lanClient.deviceMap.get('door1').ip = 'device.test'
    lookup = () => {}

    await expect(platform.sendDeviceUpdate(accessory, PULSE, true)).resolves.toBe(true)
    expect(requests).toBe(0)
    expect(platform.wsClient.sendUpdate).toHaveBeenCalledTimes(1)
  })

  it.each([
    [
      'an error',
      reply({ error: 422 }),
    ],
    [
      'a http error',
      reply({}, 500),
    ],
  ])('goes through the cloud when the device answers with %s', async (name, answerWith) => {
    answer = answerWith

    await expect(platform.sendDeviceUpdate(accessory, PULSE, true)).resolves.toBe(true)
    expect(platform.wsClient.sendUpdate).toHaveBeenCalledTimes(1)
  })
})

describe('an ordinary command sent over the home network', () => {
  it('still goes through the cloud when the device does not answer', async () => {
    answer = () => {}

    await expect(platform.sendDeviceUpdate(accessory, PULSE)).resolves.toBe(true)
    expect(platform.wsClient.sendUpdate).toHaveBeenCalledTimes(1)
  })
})

describe('which commands are a pulse', () => {
  const cleanups = []

  afterEach(() => {
    cleanups.splice(0).forEach(cleanup => cleanup())
    vi.useRealTimers()
  })

  // The handler, its service and characteristic, the value to set, and its device
  it.each([
    [
      'sim.deviceGarageOne',
      'GarageDoorOpener',
      'TargetDoorState',
      0,
      true,
      { eweUIID: 1 },
    ],
    [
      'sim.deviceGarageTwo',
      'Garage 1',
      'TargetDoorState',
      0,
      true,
      { eweUIID: 4 },
    ],
    [
      'sim.deviceGarageFour',
      'Garage A',
      'TargetDoorState',
      0,
      true,
      { eweUIID: 4 },
    ],
    [
      'sim.deviceGateOne',
      'GarageDoorOpener',
      'TargetDoorState',
      0,
      true,
      { eweUIID: 1 },
    ],
    [
      'sim.deviceLockOne',
      'LockMechanism',
      'LockTargetState',
      0,
      true,
      { eweUIID: 1 },
    ],
    [
      'sim.deviceLockEachen',
      'LockMechanism',
      'LockTargetState',
      1,
      false,
      { eweUIID: 1 },
    ],
    [
      'deviceSwitchSingleInched',
      'Switch',
      'On',
      true,
      true,
      { eweUIID: 1 },
    ],
    [
      'deviceOutletSingleInched',
      'Outlet',
      'On',
      true,
      true,
      { eweUIID: 1 },
    ],
    [
      'deviceSwitchSingle',
      'Switch',
      'On',
      true,
      false,
      { eweUIID: 1 },
    ],
    [
      'deviceRfButton',
      'Button',
      'On',
      true,
      true,
      {},
    ],
  ])('%s', async (name, serviceName, characteristic, value, isPulse, context) => {
    vi.useFakeTimers()
    const sent = []
    const handler = name.split('.').reduce((types, key) => types[key], deviceTypes)
    const built = buildHandler(name, handler, {
      api: makePlatform().api,
      sendDeviceUpdate: async (...args) => sent.push(args),
    }, context)
    expect(built.error).toBeUndefined()
    cleanups.push(built.cleanup)

    const service = built.accessory.getService(serviceName)
    service.updateCharacteristic('CurrentDoorState', 1)
    service.getCharacteristic(characteristic).setHandler(value)
    await vi.advanceTimersByTimeAsync(0)

    expect(sent).toHaveLength(1)
    expect(sent[0][2] ?? false).toBe(isPulse)
  })
})
