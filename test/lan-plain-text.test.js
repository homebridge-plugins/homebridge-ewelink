import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import lanClient from '../lib/connection/lan.js'
import dnsSd from '../lib/node-dns-sd/lib/dns-sd.js'
import platformLang from '../lib/utils/lang-en.js'

/**
 * The air quality sensors (UIID 266) send their readings over the home network without
 * encryption. Those were dropped, so the sensor only worked through the cloud.
 */

const DEVICE_ID = '1000abcdef'
const READING = { temperature: '25.6', humidity: '54.8', co2: 520 }

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(dnsSd, 'startMonitoring').mockResolvedValue()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

/** The updates and warnings of a client that knows one device of this type. */
async function startClient(uiid) {
  const warnings = []
  const client = new lanClient({
    ipOverride: {},
    lang: platformLang,
    log: Object.assign(() => {}, {
      debug: () => {},
      warn: (...args) => warnings.push(args),
    }),
    config: { mode: 'auto' },
  })
  client.deviceMap.set(DEVICE_ID, { ip: '192.0.2.1', lanKey: 'test-lan-key', uiid })
  const received = []
  client.receiveUpdate(update => received.push(update.params))
  await client.startMonitor()
  return { received, warnings }
}

function broadcast(seq, params) {
  dnsSd.ondata({
    address: '192.0.2.1',
    answers: [
      {
        name: `eWeLink_${DEVICE_ID}._ewelink._tcp.local`,
        type: 'TXT',
        rdata: {
          id: DEVICE_ID,
          encrypt: 'false',
          seq,
          data1: JSON.stringify(params),
        },
      },
    ],
  })
}

describe('a local message without encryption', () => {
  it('is read for an air quality sensor, and each one only once', async () => {
    const { received, warnings } = await startClient(266)
    broadcast('95', {
      ...READING,
      autoUpgrade: { enable: false },
    })
    broadcast('95', {
      ...READING,
      autoUpgrade: { enable: false },
    })
    broadcast('96', { ...READING, co2: 530 })

    const source = { online: true, updateSource: 'LAN' }
    expect(received).toEqual([
      {
        ...READING,
        ...source,
      },
      {
        ...READING,
        ...source,
        co2: 530,
      },
    ])
    expect(warnings).toEqual([])
  })

  it.each([1, 102, undefined])('is not accepted for a device of type %s', async (uiid) => {
    const { received, warnings } = await startClient(uiid)
    broadcast('95', { switch: 'on' })
    broadcast('96', { switch: 'off' })
    expect(received).toEqual([])
    expect(warnings).toEqual([])
  })
})
