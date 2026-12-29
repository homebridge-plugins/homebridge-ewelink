import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import { FakeService, makeAccessory, makePlatform } from './harness.js'

/**
 * The run timer of a simulated valve is only in memory. After a restart of
 * Homebridge the valve was still open, but nothing closed it any more.
 */

const SECOND = 1000

let handlers = []

beforeEach(() => {
  vi.useFakeTimers()
  handlers = []
})

afterEach(() => {
  handlers.forEach(handler => handler.destroy())
  vi.useRealTimers()
})

/** Restarts the plugin with the last valve as given. */
function restart(name, valveName, eweUIID, saved, deviceConf = {}) {
  const platform = makePlatform({
    deviceConf: { '10001abcde': deviceConf },
  })
  const accessory = makeAccessory(name, { eweUIID })
  const start = () => {
    const handler = new deviceTypes.sim[name](platform, accessory)
    handlers.push(handler)
    return handler
  }
  start().destroy()

  const valve = accessory.getService(valveName)
  valve.setCharacteristic = (characteristic, value) => {
    FakeService.prototype.setCharacteristic.call(valve, characteristic, value)
    valve.getCharacteristic(characteristic).setHandler?.(value)
    return valve
  }
  Object.entries(saved).forEach(([characteristic, value]) => {
    valve.updateCharacteristic(characteristic, value)
  })
  return {
    device: start(),
    sent: () => platform.sent
      .map(({ params }) => params.switch ?? params.switches?.[0].switch)
      .filter(Boolean),
  }
}

describe.each([
  ['deviceValveOne', 'Valve', 1],
  ['deviceValveTwo', 'Valve 2', 126],
  ['deviceValveFour', 'Valve D', 4],
  ['deviceSwitchValve', 'Valve', 126],
])('%s after a restart', (...simulation) => {
  const OPEN = { Active: 1, InUse: 1, SetDuration: 300 }

  it('closes an open valve after the time that was left', async () => {
    const { sent } = restart(...simulation, { ...OPEN, RemainingDuration: 90 })

    await vi.advanceTimersByTimeAsync(89 * SECOND)
    expect(sent()).toEqual([])
    await vi.advanceTimersByTimeAsync(SECOND)
    expect(sent()).toEqual(['off'])
  })

  it('uses the whole run time when it is not known what was left', async () => {
    const { sent } = restart(...simulation, { ...OPEN, RemainingDuration: 0 })

    await vi.advanceTimersByTimeAsync(299 * SECOND)
    expect(sent()).toEqual([])
    await vi.advanceTimersByTimeAsync(SECOND)
    expect(sent()).toEqual(['off'])
  })

  it('sends nothing when the device reports that it is off by now', async () => {
    const { device, sent } = restart(...simulation, { ...OPEN, RemainingDuration: 90 })
    await device.externalUpdate({
      switch: 'off',
      switches: [0, 1, 2, 3].map(outlet => ({ outlet, switch: 'off' })),
    })

    await vi.advanceTimersByTimeAsync(600 * SECOND)
    expect(sent()).toEqual([])
  })

  it.each([
    [
      'a closed valve',
      { Active: 0, InUse: 0 },
      {},
    ],
    // The valve of a switch and valve always has a timer
    ...simulation[0] === 'deviceSwitchValve'
      ? []
      : [
          [
            'a valve without a timer',
            { Active: 1, InUse: 1 },
            { disableTimer: true },
          ],
        ],
  ])('leaves %s alone', async (text, saved, deviceConf) => {
    const { sent } = restart(...simulation, saved, deviceConf)

    await vi.advanceTimersByTimeAsync(600 * SECOND)
    expect(sent()).toEqual([])
  })
})
