import { describe, expect, it } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import { buildHandler } from './build-handlers.js'

/** The log said "smoke not detected" during a smoke alarm, and the other way round. */

describe('the zigbee smoke sensor', () => {
  it.each([
    [1, 'smoke detected'],
    [0, 'smoke not detected'],
  ])('with value %i shows and logs "%s"', async (smoke, text) => {
    const { accessory, device, error, platform } = buildHandler(
      'zb.deviceSensorSmoke',
      deviceTypes.zb.deviceSensorSmoke,
      {},
      { eweUIID: 5026 },
    )
    expect(error).toBeUndefined()
    await device.externalUpdate({ smoke, updateSource: 'WS' })

    expect(accessory.getService('SmokeSensor').getCharacteristic('SmokeDetected').value).toBe(smoke)
    expect(platform.log.entries.at(-1).args.at(-1)).toBe(text)
  })
})
