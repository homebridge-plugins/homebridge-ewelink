import { afterEach, describe, expect, it, vi } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import platformConsts from '../lib/utils/constants.js'
import { buildHandler } from './build-handlers.js'

/**
 * A multi-channel device with power readings (such as the DUALR3, UIID 126) can
 * be shown as one garage door, lock, tap and so on. These handlers only looked
 * for multi-channel devices in `switchMulti`, and most of the power models were
 * only listed in `switchMultiPower`, so the tile sent and reported nothing.
 */

let cleanups = []

afterEach(() => {
  cleanups.forEach(cleanup => cleanup())
  cleanups = []
  vi.useRealTimers()
})

function build(name, uiid) {
  // Some handlers wait for the door to move, and most start a power poll
  vi.useFakeTimers()
  const built = buildHandler(`sim.${name}`, deviceTypes.sim[name], {}, { eweUIID: uiid, channelCount: 2 })
  cleanups.push(built.cleanup)
  expect(built.error).toBeUndefined()
  return built
}

describe.each(platformConsts.devices.switchMultiPower)('uiid %i shown as one accessory', (uiid) => {
  it('sends the open relay for a garage door', async () => {
    const { device, platform } = build('deviceGarageOne', uiid)
    device.service.updateCharacteristic('CurrentDoorState', 1)
    device.internalUpdate(0)
    await vi.advanceTimersByTimeAsync(100)
    expect(platform.sent.map(entry => entry.params)).toContainEqual({
      switches: [
        { switch: 'on', outlet: 0 },
        { switch: 'off', outlet: 1 },
      ],
    })
  })

  it.each([
    ['deviceGateOne', 'internalStateUpdate', 0],
    ['deviceLockOne', 'internalTimedUpdate', 0],
    ['deviceTapOne', 'internalUpdate', 1],
    ['deviceValveOne', 'internalUpdate', 1],
    ['devicePurifier', 'internalStateUpdate', 1],
    ['deviceTv', 'internalUpdate', 1],
  ])('sends a command from %s', async (name, method, value) => {
    const { device, platform } = build(name, uiid)
    device[method](value)
    await vi.advanceTimersByTimeAsync(100)
    const sent = platform.sent.map(entry => entry.params).find(params => params.switches)
    expect(sent?.switches[0]).toEqual({ switch: 'on', outlet: 0 })
  })

  it.each([
    'deviceSensor',
    'devicePButton',
    'deviceDoorbell',
  ])('reacts to the device in %s', async (name) => {
    const { device } = build(name, uiid)
    const updated = vi.spyOn(device.service, 'updateCharacteristic')
    device.externalUpdate({
      switches: [
        { switch: 'on', outlet: 0 },
        { switch: 'off', outlet: 1 },
      ],
      updateSource: 'WS',
    })
    await vi.advanceTimersByTimeAsync(100)
    expect(updated).toHaveBeenCalled()
  })
})
