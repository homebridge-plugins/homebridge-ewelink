import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import { buildHandler } from './build-handlers.js'

/**
 * The festive scene of the L2 light (UIID 137) turns the light on too. The light was
 * stored as on before that command was sent, so when it failed, turning the light on
 * was then dropped as done already.
 */

let cleanup

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

async function build() {
  const connection = { fail: false, sent: [] }
  const built = buildHandler('deviceLightRGBCCT', deviceTypes.deviceLightRGBCCT, {
    sendDeviceUpdate: async (accessory, params) => {
      if (connection.fail) {
        throw new Error('device unreachable')
      }
      connection.sent.push(params)
    },
  }, { eweUIID: 137 })
  expect(built.error).toBeUndefined()
  cleanup = built.cleanup
  built.accessory.alController.disableAdaptiveLighting = () => {}
  await built.device.externalUpdate({ switch: 'on' })
  await built.device.externalUpdate({ switch: 'off' })
  const service = built.accessory.getService('Lightbulb')
  return {
    connection,
    set: (characteristic, value) => service.getCharacteristic(characteristic).setHandler(value),
  }
}

describe('the festive scene of a light that is off', () => {
  it('leaves the light known as off when its command fails', async () => {
    const { connection, set } = await build()
    connection.fail = true
    await expect(set('FestiveScene', true)).rejects.toThrow()

    connection.fail = false
    await set('On', true)
    expect(connection.sent).toEqual([
      { switch: 'on' },
    ])
  })

  it('turns the light on, so nothing more has to be sent for that', async () => {
    const { connection, set } = await build()
    await set('FestiveScene', true)
    await set('On', true)

    expect(connection.sent).toEqual([
      { mode: 16, switch: 'on' },
    ])
  })
})
