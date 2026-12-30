import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import { buildHandler } from './build-handlers.js'

/**
 * The gate motor (UIID 216) opens with 'on' and closes with 'off'. Its doorState is 0
 * when the gate is closed and 1 when it is not. It was sent 'on' to close too, and was
 * shown as closed after a while, whether it was or not.
 */

const OPEN = 0
const CLOSED = 1
const OPENING = 2
const CLOSING = 3

let cleanups = []

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  cleanups.forEach(cleanup => cleanup())
  cleanups = []
  vi.useRealTimers()
})

async function build(params, { deviceConf = {}, eweUIID = 216, isSensorOpen } = {}) {
  const sent = []
  const { device, accessory, error, cleanup } = buildHandler(
    'sim.deviceGarageOne',
    deviceTypes.sim.deviceGarageOne,
    {
      deviceConf: { '10001abcde': deviceConf },
      isSensorOpen,
      sendDeviceUpdate: async (acc, command) => {
        sent.push(command)
      },
    },
    { eweUIID },
  )
  expect(error).toBeUndefined()
  cleanups.push(cleanup)
  const service = accessory.getService('GarageDoorOpener')

  // The device list at the start has no update source
  if (params) {
    await device.externalUpdate(params)
  }
  return {
    sent,
    report: update => device.externalUpdate({ updateSource: 'WS', ...update }),
    set: async (target) => {
      service.getCharacteristic('TargetDoorState').setHandler(target)
      service.updateCharacteristic('TargetDoorState', target)
      await vi.advanceTimersByTimeAsync(0)
    },
    shown: () => ['CurrentDoorState', 'TargetDoorState']
      .map(name => service.getCharacteristic(name).value),
    wait: seconds => vi.advanceTimersByTimeAsync(seconds * 1000),
  }
}

const IS_OPEN = { switch: 'on', doorState: 1 }
const IS_CLOSED = { switch: 'off', doorState: 0 }

describe('the gate motor', () => {
  it('is shown as it is when homebridge starts', async () => {
    expect((await build(IS_OPEN)).shown()).toEqual([OPEN, OPEN])
    expect((await build(IS_CLOSED)).shown()).toEqual([CLOSED, CLOSED])
    expect((await build({ switch: 'on', doorState: 0 })).shown()).toEqual([CLOSED, CLOSED])
  })

  it('is sent on to open and off to close', async () => {
    const { report, sent, set, wait } = await build(IS_CLOSED)
    await set(OPEN)
    await report({ doorState: 1 })
    await wait(60)
    await set(CLOSED)
    expect(sent).toEqual([
      { switch: 'on' },
      { switch: 'off' },
    ])
  })

  it('is closed only when it says so', async () => {
    const { report, set, shown, wait } = await build(IS_OPEN)
    await set(CLOSED)

    // The answer to the command still has the state from before it
    await report({ switch: 'off', doorState: 1 })
    await wait(5)
    expect(shown()).toEqual([CLOSING, CLOSED])

    await report({ doorState: 0 })
    expect(shown()).toEqual([CLOSED, CLOSED])
    await wait(60)
    expect(shown()).toEqual([CLOSED, CLOSED])
  })

  it('is shown as open when it did not close, and can be closed again', async () => {
    const { sent, set, shown, wait } = await build(IS_OPEN)
    await set(CLOSED)
    await wait(60)
    expect(shown()).toEqual([OPEN, OPEN])

    await set(CLOSED)
    expect(sent).toEqual([
      { switch: 'off' },
      { switch: 'off' },
    ])
  })

  it('is shown as opening and then as open', async () => {
    const { report, set, shown, wait } = await build(IS_CLOSED)
    await set(OPEN)

    // The answer to the command still has the state from before it, and so can the list
    await report({ switch: 'on', doorState: 0 })
    await report({ updateSource: undefined, switch: 'on', doorState: 0 })
    expect(shown()).toEqual([OPENING, OPEN])
    await wait(3)
    await report({ switch: 'on', doorState: 0 })
    await report({ doorState: 1 })
    expect(shown()).toEqual([OPENING, OPEN])

    await wait(60)
    expect(shown()).toEqual([OPEN, OPEN])
  })

  it('follows a gate that is moved with its remote control', async () => {
    const { report, shown, wait } = await build(IS_CLOSED)
    await report({ doorState: 1 })
    expect(shown()).toEqual([OPEN, OPEN])
    await report({ doorState: 0 })
    expect(shown()).toEqual([CLOSED, CLOSED])
    await wait(60)
    expect(shown()).toEqual([CLOSED, CLOSED])
  })

  it('is not turned round by the setting for a door that reports the opposite', async () => {
    const { sent, set, shown } = await build(IS_OPEN, {
      deviceConf: { invertGarageState: true },
    })
    expect(shown()).toEqual([OPEN, OPEN])
    await set(CLOSED)
    expect(sent).toEqual([
      { switch: 'off' },
    ])
  })

  it('leaves the state to a sensor that is set for it', async () => {
    const { report, sent, set, shown } = await build(IS_OPEN, {
      deviceConf: { sensorId: '1000sensor' },
      isSensorOpen: () => true,
    })
    expect(shown()).toEqual([CLOSED, CLOSED])
    await set(OPEN)
    await report({ doorState: 0 })
    expect(shown()).toEqual([OPENING, OPEN])
    expect(sent).toEqual([
      { switch: 'on' },
    ])
  })
})

describe('a normal relay for a garage door', () => {
  it('is still sent on to close, and closed after its time', async () => {
    const { sent, set, shown, wait } = await build(undefined, { eweUIID: 1 })
    await set(OPEN)
    await wait(60)
    await set(CLOSED)
    await wait(60)
    expect(sent).toEqual([
      { switch: 'on' },
      { switch: 'on' },
    ])
    expect(shown()).toEqual([CLOSED, CLOSED])
  })
})
