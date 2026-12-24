import axios from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'

import lanClient from '../lib/connection/lan.js'
import deviceTypes from '../lib/device/index.js'
import platformLang from '../lib/utils/lang-en.js'
import { buildHandler } from './build-handlers.js'

vi.mock('axios', () => ({
  default: vi.fn(),
}))

/**
 * The MINI-DIM (UIID 277). It has no dimmable LAN endpoint and answers 404 there,
 * and takes both the switch and the brightness (1-100) on the switch endpoint.
 */

const name = 'deviceLightDimmer'
let cleanups = []

afterEach(() => {
  cleanups.forEach(cleanup => cleanup())
  cleanups = []
})

function build() {
  const built = buildHandler(name, deviceTypes[name], {}, { eweUIID: 277 })
  cleanups.push(built.cleanup)
  expect(built.error).toBeUndefined()
  return built
}

async function lanUrl(uiid) {
  axios.mockReset()
  axios.mockResolvedValue({
    data: { error: 0 },
  })
  const client = new lanClient({
    ipOverride: {},
    lang: platformLang,
    log: Object.assign(() => {}, {
      debug: () => {},
      warn: () => {},
    }),
    config: { mode: 'lan' },
  })
  client.deviceMap.set('10001abcde', {
    ip: '192.0.2.1',
    lanKey: 'test-lan-key',
    uiid,
    productModel: 'TEST',
  })
  await client.sendUpdate({
    deviceid: '10001abcde',
    params: { switch: 'on', brightness: 40 },
  })
  return axios.mock.calls[0][0].url
}

describe('the mini-dim', () => {
  it('sends brightness to the switch endpoint', async () => {
    expect(await lanUrl(277)).toBe('http://192.0.2.1:8081/zeroconf/switch')
  })

  it('leaves the d1 on the dimmable endpoint', async () => {
    expect(await lanUrl(44)).toBe('http://192.0.2.1:8081/zeroconf/dimmable')
  })

  it('switches on and off', async () => {
    const { device, platform } = build()

    await device.internalStateUpdate(true)
    expect(platform.sent.at(-1).params).toEqual({ switch: 'on' })

    await device.internalStateUpdate(false)
    expect(platform.sent.at(-1).params).toEqual({ switch: 'off' })
  })

  it('switches off at brightness 0', async () => {
    const { device, platform } = build()

    await device.internalBrightnessUpdate(0)

    expect(platform.sent.at(-1).params).toEqual({ switch: 'off' })
  })

  it('reads the brightness the device reports', async () => {
    const { device } = build()

    await device.externalUpdate({ switch: 'on', brightness: 55 })

    expect(device.cacheBright).toBe(55)
  })
})
