import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import lanClient from '../lib/connection/lan.js'
import dnsSd from '../lib/node-dns-sd/lib/dns-sd.js'
import platformLang from '../lib/utils/lang-en.js'

/**
 * The search for devices on the local network fails when the network is not up
 * yet, such as after a power cut. That used to turn the whole plugin off until
 * the next restart, even when the cloud could be used.
 */

const DEVICE = { address: '192.168.1.20', fqdn: 'eWeLink_1000abcdef._ewelink._tcp.local' }

let warnings

beforeEach(() => {
  vi.useFakeTimers()
  warnings = []
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

function makeClient(mode) {
  return new lanClient({
    ipOverride: {},
    lang: platformLang,
    log: Object.assign(() => {}, {
      debug: () => {},
      warn: (...args) => warnings.push(args),
    }),
    config: { mode },
  })
}

function networkDown() {
  return Object.assign(new Error('send ENETUNREACH 224.0.0.251:5353'), { code: 'ENETUNREACH' })
}

describe('a local network that is not up yet', () => {
  it('is waited for in lan mode', async () => {
    const discover = vi.spyOn(dnsSd, 'discover')
      .mockRejectedValueOnce(networkDown())
      .mockResolvedValue([DEVICE])
    const hosts = makeClient('lan').getHosts()
    hosts.catch(() => {})

    await vi.advanceTimersByTimeAsync(29000)
    expect(discover).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1000)

    expect((await hosts).get('1000abcdef').ip).toBe(DEVICE.address)
    expect(warnings).toEqual([
      [
        expect.any(String),
        platformLang.lanRetry,
        expect.stringContaining('ENETUNREACH'),
      ],
    ])
  })

  it('is not waited for any more once Homebridge shuts down', async () => {
    const discover = vi.spyOn(dnsSd, 'discover').mockRejectedValue(networkDown())
    vi.spyOn(dnsSd, 'stopMonitoring').mockResolvedValue()
    const client = makeClient('lan')
    const hosts = expect(client.getHosts()).rejects.toThrow('ENETUNREACH')
    await vi.advanceTimersByTimeAsync(1000)
    await client.closeConnection()

    await vi.advanceTimersByTimeAsync(60000)
    await hosts
    expect(discover).toHaveBeenCalledTimes(1)
  })

  it('does not stop the cloud from being used in auto mode', async () => {
    vi.spyOn(dnsSd, 'discover').mockRejectedValue(networkDown())
    vi.spyOn(dnsSd, 'startMonitoring').mockRejectedValue(networkDown())
    const client = makeClient('auto')

    await expect(client.getHosts()).resolves.toEqual(new Map())
    await expect(client.startMonitor()).resolves.toBeUndefined()
    expect(warnings).toHaveLength(2)
  })
})
