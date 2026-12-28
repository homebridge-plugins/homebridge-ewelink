import { Buffer } from 'node:buffer'
import { createCipheriv, createHash, randomBytes } from 'node:crypto'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import lanClient from '../lib/connection/lan.js'
import dnsSd from '../lib/node-dns-sd/lib/dns-sd.js'
import platformLang from '../lib/utils/lang-en.js'

/**
 * A device whose IP address changes says so in its next local broadcast. The new
 * address was stored before it was compared with the old one, so the change was
 * never passed on - and a device with an address set by the user, which should be
 * left alone, had the other address passed on instead.
 */

const DEVICE_ID = '1000abcdef'
const LAN_KEY = 'test-lan-key'

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(dnsSd, 'startMonitoring').mockResolvedValue()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

/** A monitoring client that knows one device, and the updates it reports. */
async function startClient(deviceInfo) {
  const client = new lanClient({
    ipOverride: {},
    lang: platformLang,
    log: Object.assign(() => {}, {
      debug: () => {},
      warn: () => {},
    }),
    config: { mode: 'auto' },
  })
  client.deviceMap.set(DEVICE_ID, { lanKey: LAN_KEY, ...deviceInfo })
  const received = []
  client.receiveUpdate(update => received.push(update.params))
  await client.startMonitor()
  return { client, received }
}

/** Sends in a broadcast, encrypted the way the device does it. */
function broadcast(address, text = JSON.stringify({ switch: 'on' })) {
  const iv = randomBytes(16)
  const key = createHash('md5').update(Buffer.from(LAN_KEY, 'utf8')).digest()
  const enc = createCipheriv('aes-128-cbc', key, iv)
  const data1 = Buffer.concat([
    enc.update(text),
    enc.final(),
  ]).toString('base64')
  dnsSd.ondata({
    address,
    answers: [
      {
        name: `eWeLink_${DEVICE_ID}._ewelink._tcp.local`,
        type: 'TXT',
        rdata: {
          id: DEVICE_ID,
          iv: iv.toString('base64'),
          data1,
        },
      },
    ],
  })
}

describe('a device that broadcasts from a new ip address', () => {
  it('has the change reported once, and is used at the new address', async () => {
    const { client, received } = await startClient({ ip: '192.0.2.1', ipOverride: false })

    broadcast('192.0.2.1')
    broadcast('192.0.2.2')
    broadcast('192.0.2.2')

    expect(received.map(params => params.ip)).toEqual([undefined, '192.0.2.2', undefined])
    expect(client.deviceMap.get(DEVICE_ID).ip).toBe('192.0.2.2')
  })

  it.each([
    ['could not be read', '{"switch":'],
    ['had nothing of use in it', '{"unknown":1}'],
  ])('has it reported with the next update when the first one %s', async (reason, text) => {
    const { received } = await startClient({ ip: '192.0.2.1', ipOverride: false })

    broadcast('192.0.2.2', text)
    broadcast('192.0.2.2')

    expect(received.map(params => params.ip)).toEqual(['192.0.2.2'])
  })

  it('is left alone when the user has set the address', async () => {
    const { client, received } = await startClient({ ip: '192.0.2.1', ipOverride: true })

    broadcast('192.0.2.2')

    expect(received).toHaveLength(1)
    expect(received[0]).not.toHaveProperty('ip')
    expect(client.deviceMap.get(DEVICE_ID).ip).toBe('192.0.2.1')
  })
})
