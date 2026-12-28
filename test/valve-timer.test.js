import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import { buildHandler } from './build-handlers.js'
import { FakeService } from './harness.js'

/**
 * The run timer of the simulated valves. A second "on" used to start a second
 * timer and leave the first one running, which then closed the valve early. The
 * remaining time was also set once and then never moved.
 */

const SECOND = 1000
const DURATION = 120

let handlers = []

beforeEach(() => {
  vi.useFakeTimers()
  handlers = []
})

afterEach(() => {
  handlers.forEach(handler => handler.destroy())
  vi.useRealTimers()
})

// Each simulation, the service of its last valve, and what the cloud reports for it
const SIMULATIONS = [
  ['deviceValveOne', 'Valve', 1, 1],
  ['deviceValveTwo', 'Valve 2', 2, 126],
  ['deviceValveFour', 'Valve D', 4, 4],
  ['deviceSwitchValve', 'Valve', 2, 126],
]

function build(name, valveName, channels, eweUIID) {
  const { device, accessory, error } = buildHandler(
    `sim.${name}`,
    deviceTypes.sim[name],
    {},
    { eweUIID },
  )
  expect(error).toBeUndefined()
  handlers.push(device)
  const valve = accessory.getService(valveName)
  const value = characteristic => valve.getCharacteristic(characteristic).value

  // In Homebridge, setting a characteristic also runs its set handler
  valve.setCharacteristic = (characteristic, newValue) => {
    FakeService.prototype.setCharacteristic.call(valve, characteristic, newValue)
    valve.getCharacteristic(characteristic).setHandler?.(newValue)
    return valve
  }

  return {
    device,
    valve,
    value,
    set: async (characteristic, newValue) => {
      valve.setCharacteristic(characteristic, newValue)
      await vi.advanceTimersByTimeAsync(0)
    },
    report: state => device.externalUpdate({
      switch: state,
      switches: Array.from({ length: channels }, (_, outlet) => ({ outlet, switch: state })),
    }),
  }
}

describe.each(SIMULATIONS)('%s', (...simulation) => {
  it('runs for the whole duration again after a repeated on', async () => {
    const { set, value } = build(...simulation)
    await set('Active', 1)
    await vi.advanceTimersByTimeAsync(100 * SECOND)
    await set('Active', 1)

    await vi.advanceTimersByTimeAsync(119 * SECOND)
    expect(value('Active')).toBe(1)
    await vi.advanceTimersByTimeAsync(SECOND)
    expect(value('Active')).toBe(0)
  })

  it('clears the older timer when the device reports on again', async () => {
    const { set, report, value, valve } = build(...simulation)
    await set('Active', 1)
    await vi.advanceTimersByTimeAsync(50 * SECOND)

    // This is how a valve is put back to off when a command to it fails, which
    // leaves its timer running
    valve.updateCharacteristic('Active', 0)
    await report('on')

    await vi.advanceTimersByTimeAsync(119 * SECOND)
    expect(value('Active')).toBe(1)
    await vi.advanceTimersByTimeAsync(SECOND)
    expect(value('Active')).toBe(0)
  })

  it.each([
    [
      'home',
      async ({ set }) => set('Active', 1),
    ],
    [
      'the device',
      async ({ report }) => report('on'),
    ],
  ])('counts the remaining duration down after an on from %s', async (from, turnOn) => {
    const built = build(...simulation)
    await turnOn(built)
    expect(built.value('RemainingDuration')).toBe(DURATION)

    await vi.advanceTimersByTimeAsync(45 * SECOND)
    expect(built.value('RemainingDuration')).toBe(DURATION - 45)

    await vi.advanceTimersByTimeAsync((DURATION - 45) * SECOND)
    expect(built.value('RemainingDuration')).toBe(0)
    expect(built.value('SetDuration')).toBe(DURATION)
  })

  it.each([
    [
      'home',
      async ({ set }) => set('Active', 0),
    ],
    [
      'the device',
      async ({ report }) => report('off'),
    ],
  ])('stops counting after an off from %s', async (from, turnOff) => {
    const built = build(...simulation)
    await built.set('Active', 1)
    await vi.advanceTimersByTimeAsync(10 * SECOND)
    await turnOff(built)

    await vi.advanceTimersByTimeAsync(10 * SECOND)
    expect(built.value('RemainingDuration')).toBe(0)
  })

  it('counts down from a new duration set during the run', async () => {
    const { set, value } = build(...simulation)
    await set('Active', 1)
    await vi.advanceTimersByTimeAsync(10 * SECOND)
    await set('SetDuration', 300)

    await vi.advanceTimersByTimeAsync(299 * SECOND)
    expect(value('RemainingDuration')).toBe(1)
    expect(value('Active')).toBe(1)
    await vi.advanceTimersByTimeAsync(SECOND)
    expect(value('Active')).toBe(0)
  })

  it('leaves no timer running when Homebridge shuts down', async () => {
    const { set, device } = build(...simulation)
    vi.clearAllTimers()
    await set('Active', 1)
    device.destroy()

    expect(vi.getTimerCount()).toBe(0)
  })
})
