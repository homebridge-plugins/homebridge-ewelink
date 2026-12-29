import { describe, expect, it } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import { makeAccessory, makePlatform } from './harness.js'

/**
 * A leak sensor says once that it is wet, and once that it is dry. A leak that was
 * still there when homebridge started, or that was reported late, was shown as no
 * leak, and stayed so until the sensor had been dry and got wet again.
 */

const HOURS_AGO = Date.now() - 5 * 60 * 60 * 1000

function build() {
  const accessory = makeAccessory('Leak', { eweDeviceId: 'leak1' })
  const control = new deviceTypes.zb.deviceSensorLeak(makePlatform(), accessory)
  return {
    update: params => control.externalUpdate(params),
    leak: () => accessory.getService('LeakSensor').getCharacteristic('LeakDetected').value,
  }
}

describe('a zigbee leak sensor', () => {
  it('shows a leak that was there when homebridge started, until it is dry', async () => {
    const { update, leak } = build()
    await update({ water: 1, trigTime: HOURS_AGO })
    expect(leak()).toBe(1)

    await update({
      water: 1,
      trigTime: Date.now(),
      updateSource: 'WS',
    })
    expect(leak()).toBe(1)

    await update({
      water: 0,
      trigTime: Date.now(),
      updateSource: 'WS',
    })
    expect(leak()).toBe(0)
  })

  it('shows a leak that was reported late', async () => {
    const { update, leak } = build()
    await update({ water: 1, trigTime: HOURS_AGO, updateSource: 'WS' })
    expect(leak()).toBe(1)
  })
})
