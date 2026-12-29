import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import { buildHandler } from './build-handlers.js'

/**
 * A partial update holds only the channel that changed, at position 0, with its
 * real channel in `outlet` (#804). The simulations read it by position, so
 * closing valve 2 at its button showed valve 1 as closed and dropped its timer,
 * while the water of valve 1 kept running.
 */
let handlers = []

beforeEach(() => {
  vi.useFakeTimers()
  handlers = []
})

afterEach(() => {
  handlers.forEach(handler => handler.destroy?.())
  vi.useRealTimers()
})

function build(name, setup = {}) {
  const { device, accessory, error } = buildHandler(`sim.${name}`, deviceTypes.sim[name], {}, { eweUIID: 126 })
  expect(error).toBeUndefined()
  Object.assign(device, setup)
  device.platform.deviceUpdateError = (_, err) => {
    throw err
  }
  handlers.push(device)
  return {
    device,
    active: name => accessory.getService(name).getCharacteristic('Active').value,
    accessory,
  }
}

const all = (state, count) => Array.from({ length: count }, (_, outlet) => ({ switch: state, outlet }))

describe('a simulation, on an update of one channel', () => {
  it.each([
    [
      'deviceValveTwo',
      'Valve 1',
      'Valve 2',
      2,
    ],
    [
      'deviceValveFour',
      'Valve A',
      'Valve B',
      4,
    ],
    ['deviceTapTwo', 'Tap 1', 'Tap 2', 2],
  ])('%s changes only the one that is named', async (name, first, second, count) => {
    const { device, active } = build(name)
    await device.externalUpdate({
      switches: all('on', count),
    })
    expect([
      active(first),
      active(second),
    ]).toEqual([1, 1])

    await device.externalUpdate({
      switches: [
        { switch: 'off', outlet: 1 },
      ],
    })
    expect([
      active(first),
      active(second),
    ]).toEqual([1, 0])
  })

  it('deviceSwitchValve changes the valve and not the switch', async () => {
    const { device, active, accessory } = build('deviceSwitchValve')
    const isOn = () => accessory.getService('Switch').getCharacteristic('On').value
    await device.externalUpdate({
      switches: all('on', 2),
    })

    await device.externalUpdate({
      switches: [
        { switch: 'off', outlet: 1 },
      ],
    })
    expect(isOn()).toBe(true)
    expect(active('Valve')).toBe(0)
  })

  it.each([
    ['deviceValveOne', 'Valve'],
    ['deviceTapOne', 'Valve'],
  ])('%s, made of channel 1, ignores the others', async (name, service) => {
    const { device, accessory } = build(name, { setup: 'switchMulti' })
    const active = () => accessory.getService(service).getCharacteristic('Active').value
    await device.externalUpdate({
      switches: all('on', 2),
    })
    expect(active()).toBe(1)
    await device.externalUpdate({
      switches: [
        { switch: 'off', outlet: 1 },
      ],
    })
    expect(active()).toBe(1)
  })
})
