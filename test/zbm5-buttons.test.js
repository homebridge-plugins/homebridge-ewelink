import { describe, expect, it, vi } from 'vitest'

import deviceTypes from '../lib/device/index.js'
import { makeAccessory, makePlatform } from './harness.js'

/**
 * The ZBM5-3C wall switch (UIID 7030) can separate a wall button from its relay. The
 * button then only sends a press, which becomes a HomeKit button on that channel. It is
 * added on the first press, so a switch that is used as normal has none.
 */

const BUTTON = 'StatelessProgrammableSwitch'

/** A switch with three channels, or without those in `hidden`. */
function build({ eweUIID = 7030, hidden = [] } = {}) {
  const platform = makePlatform()
  const devicesInHB = new Map()
  const channels = [0, 1, 2, 3].map((number) => {
    const accessory = makeAccessory(`Channel ${number}`, {
      channelCount: 3,
      eweUIID,
      switchNumber: String(number),
    })
    if (!hidden.includes(number)) {
      devicesInHB.set(platform.api.hap.uuid.generate(`10001abcdeSW${number}`), accessory)
      accessory.control = new deviceTypes.deviceSwitchMulti(platform, accessory, devicesInHB)
    }
    return accessory
  })
  return {
    channels,
    buttons: () => channels.map(channel => !!channel.getService(BUTTON)),
    restart: number => new deviceTypes.deviceSwitchMulti(platform, channels[number], devicesInHB),
    update: params => channels[0].control.externalUpdate({ updateSource: 'WS', ...params }),
  }
}

function press(outlet, key) {
  return {
    isPress: true,
    localKeyPass: { outlet, key },
  }
}

describe('a wall button of the zbm5-3c', () => {
  it.each([
    [0, 0],
    [1, 1],
    [2, 2],
  ])('of outlet %i shows press %i on its own channel, and stays after a restart', async (outlet, key) => {
    const { buttons, channels, restart, update } = build()
    expect(buttons()).toEqual([false, false, false, false])

    await update(press(outlet, key))
    const expected = [0, 1, 2, 3].map(number => number === outlet + 1)
    expect(buttons()).toEqual(expected)
    expect(channels[outlet + 1].getService(BUTTON)
      .getCharacteristic('ProgrammableSwitchEvent').value).toBe(key)

    restart(outlet + 1)
    expect(buttons()).toEqual(expected)
  })

  it('shows each of two presses that are the same', async () => {
    const { channels, update } = build()
    await update(press(0, 0))
    const presses = vi.spyOn(channels[1].getService(BUTTON), 'updateCharacteristic')
    await update(press(0, 0))
    expect(presses).toHaveBeenCalledTimes(1)
  })

  it.each([
    [
      'the last press reported with the state',
      {},
      {
        ...press(0, 0),
        isPress: undefined,
        switches: [
          { outlet: 0, switch: 'on' },
        ],
      },
    ],
    [
      'a press that homekit does not have',
      {},
      press(0, 3),
    ],
    [
      'a press for a hidden channel',
      {
        hidden: [1],
      },
      press(0, 0),
    ],
    [
      'a press of another switch',
      { eweUIID: 3256 },
      press(0, 0),
    ],
  ])('is not added for %s', async (reason, options, params) => {
    const { buttons, update } = build(options)
    await update(params)
    expect(buttons()).toEqual([false, false, false, false])
  })
})
