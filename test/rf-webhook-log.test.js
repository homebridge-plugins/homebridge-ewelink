import axios from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import { makeAccessory, makePlatform } from './harness.js'

/**
 * The web address that an RF sensor calls often has a secret key in it, and logs
 * are shared to ask for help, so the log only names the host.
 */

const WEBHOOK = 'https://user:secret1@maker.example.com/trigger/door/with/key/secret2?token=secret3'

afterEach(() => {
  vi.restoreAllMocks()
})

/** Triggers the sensor, and gives back everything that was logged. */
async function trigger() {
  const sensor = makeAccessory('Doorbell', {
    hbDeviceId: '10001abcdeSW1',
    buttons: { 0: 'Doorbell' },
    subType: 'sensor',
  })
  sensor.addService('Doorbell')
  const platform = makePlatform({
    rfSubdevices: {
      '10001abcdeSW1': { type: 'doorbell', sensorWebHook: WEBHOOK },
    },
  })
  const bridge = new deviceTypes.deviceRfBridge(
    platform,
    makeAccessory('Bridge'),
    new Map([
      ['sensor', sensor],
    ]),
  )
  await bridge.externalUpdate({
    cmd: 'trigger',
    rfTrig0: new Date().toISOString(),
    updateSource: 'WS',
  })
  return JSON.stringify(platform.log.entries)
}

describe('the webhook of an rf sensor', () => {
  it('is called with the whole address, but logged as the host only', async () => {
    const get = vi.spyOn(axios, 'get').mockResolvedValue({})
    const logged = await trigger()

    expect(get).toHaveBeenCalledWith(WEBHOOK, expect.any(Object))
    expect(logged).toContain('GET %s')
    expect(logged).toContain('maker.example.com')
    expect(logged).not.toContain('secret')
  })

  it('does not log the address when the request fails either', async () => {
    vi.spyOn(axios, 'get').mockRejectedValue(new Error('Request failed with status code 401'))
    const logged = await trigger()

    expect(logged).toContain('status code 401')
    expect(logged).not.toContain('secret')
  })
})
