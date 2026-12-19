import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'

import { afterEach, describe, it, vi } from 'vitest'

import Blind from '../lib/device/simulation/blind.js'
import Door from '../lib/device/simulation/door.js'
import Window from '../lib/device/simulation/window.js'

const characteristic = {
  CurrentPosition: 'current',
  TargetPosition: 'target',
  PositionState: 'state',
}

function makeCovering(Type, position = 0, sendUpdate = () => {}, operationTime = 1500) {
  const writes = []
  const errors = []
  const service = {
    getCharacteristic: () => ({
      onSet: () => {},
    }),
    updateCharacteristic: () => {},
  }
  const context = {
    eweDeviceId: 'covering',
    eweUIID: 2,
    cacheCurrentPosition: position,
    cacheTargetPosition: position,
    cachePositionState: 2,
  }
  const covering = new Type({
    api: {
      hap: { Characteristic: characteristic, Service: {}, HapStatusError: Error },
    },
    config: { disableDeviceLogging: true, disableNoResponse: true },
    deviceConf: {
      covering: { operationTime, operationTimeDown: 1200 },
    },
    lang: {},
    log: () => {},
    sendDeviceUpdate(_accessory, params) {
      writes.push(params.switches.map(({ outlet, switch: state }) => [outlet, state]))
      return sendUpdate(params)
    },
    deviceUpdateError(_accessory, error) { errors.push(error) },
  }, {
    context,
    getService: () => service,
  })
  return { context, covering, errors, writes }
}

const bothOff = [
  [0, 'off'],
  [1, 'off'],
]

afterEach(() => vi.useRealTimers())

for (const [name, Type] of [
  ['blind', Blind],
  ['door', Door],
  ['window', Window],
]) {
  describe(`timed ${name} position`, () => {
    it('continues opening when the new target exceeds the elapsed estimate', async () => {
      vi.useFakeTimers({
        now: 100000,
        toFake: ['Date', 'setTimeout'],
      })
      const { context, covering, errors, writes } = makeCovering(Type)

      void covering.internalPositionUpdate(100)
      await setImmediate()
      await vi.advanceTimersByTimeAsync(1000)
      void covering.internalPositionUpdate(25)
      await setImmediate()

      assert.equal(context.cacheCurrentPosition, 0) // 0.67%, rounded down
      assert.deepEqual(writes, [
        [
          [0, 'on'],
        ],
        bothOff,
        [
          [0, 'on'],
        ],
      ])
      assert.deepEqual(errors, [])
    })

    it('uses the closing travel time when estimating an interrupted close', async () => {
      vi.useFakeTimers({
        now: 100000,
        toFake: ['Date', 'setTimeout'],
      })
      const { context, covering, errors, writes } = makeCovering(Type, 100)

      void covering.internalPositionUpdate(0)
      await setImmediate()
      await vi.advanceTimersByTimeAsync(1200)
      void covering.internalPositionUpdate(60)
      await setImmediate()

      assert.equal(context.cacheCurrentPosition, 99)
      assert.deepEqual(writes, [
        [
          [1, 'on'],
        ],
        bothOff,
        [
          [1, 'on'],
        ],
      ])
      assert.deepEqual(errors, [])
    })

    it('settles an exact target without floating-point undercount', async () => {
      vi.useFakeTimers({
        now: 100000,
        toFake: ['Date', 'setTimeout'],
      })
      const { context, covering, errors, writes } = makeCovering(Type, 0, undefined, 28)

      void covering.internalPositionUpdate(100)
      await setImmediate()
      await vi.advanceTimersByTimeAsync(700)
      void covering.internalPositionUpdate(25)
      await setImmediate()

      assert.deepEqual(writes, [
        [
          [0, 'on'],
        ],
        bothOff,
      ])
      assert.equal(context.cacheCurrentPosition, 25)
      assert.equal(context.cacheTargetPosition, 25)
      assert.deepEqual(errors, [])
    })

    it('does not start a relay when the interrupted estimate equals the new target', async () => {
      vi.useFakeTimers({
        now: 100000,
        toFake: ['Date', 'setTimeout'],
      })
      const { context, covering, errors, writes } = makeCovering(Type)

      void covering.internalPositionUpdate(100)
      await setImmediate()
      await vi.advanceTimersByTimeAsync(15000)
      void covering.internalPositionUpdate(10)
      await setImmediate()

      assert.deepEqual(writes, [
        [
          [0, 'on'],
        ],
        bothOff,
      ])
      assert.equal(context.cacheCurrentPosition, 10)
      assert.equal(context.cacheTargetPosition, 10)
      assert.equal(context.cachePositionState, 2)
      assert.deepEqual(errors, [])
    })
  })
}
