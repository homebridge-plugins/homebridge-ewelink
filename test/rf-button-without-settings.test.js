import { describe, expect, it, vi } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import { makeAccessory, makePlatform } from './harness.js'

/**
 * The settings of a button on an RF remote only exist when the user added them. A
 * press on any other button was dropped with an error in the log.
 */

describe('a press on an rf remote', () => {
  it('is shown for a button without its own settings', async () => {
    vi.useFakeTimers()
    const remote = makeAccessory('Remote', {
      eweDeviceId: '10001abcde',
      hbDeviceId: '10001abcdeSW1',
      buttons: { 0: 'Button A' },
      subType: 'button',
    })
    const button = remote.addService('Button A').getCharacteristic('On')
    const bridge = new deviceTypes.deviceRfBridge(
      makePlatform({ rfSubdevices: {} }),
      makeAccessory('Bridge', { eweDeviceId: '10001abcde' }),
      new Map([
        ['remote', remote],
      ]),
    )

    bridge.externalUpdate({ cmd: 'transmit', rfChl: 0, updateSource: 'WS' })
    await vi.advanceTimersByTimeAsync(0)
    expect(button.value).toBe(true)
    await vi.advanceTimersByTimeAsync(3000)
    expect(button.value).toBe(false)
    vi.useRealTimers()
  })
})
