import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import Platform from '../lib/platform.js'
import platformConsts from '../lib/utils/constants.js'
import { makePlatform } from './harness.js'

/**
 * Every device model the settings screen offers must also be one the plugin
 * accepts. "Zigbee Multi Channel" was offered for multi-channel devices but
 * missing from the accepted list, so choosing it logged a false "is not
 * configured correctly so ignoring" warning.
 */
const schema = JSON.parse(readFileSync(new URL('../config.schema.json', import.meta.url), 'utf8'))
const sections = Object.entries(schema.schema.properties)
  .filter(([, value]) => value.items?.properties?.deviceModel?.oneOf)

describe('the device models the settings screen offers', () => {
  it.each(sections.map(([key, value]) => [
    key,
    value.items.properties.deviceModel.oneOf.map(option => option.enum[0]),
  ]))('are all accepted for %s', (key, offered) => {
    expect(platformConsts.allowed.models[key]).toEqual(expect.arrayContaining(offered))
  })
})

/**
 * The owner of an electric gate (UIID 216) found no model for it, and "Show As" only
 * appears after a model is chosen. So they first had to choose a model that was wrong.
 */
describe('the model of an electric gate', () => {
  const { deviceModel, ...options } = schema.schema.properties.singleDevices.items.properties

  /** Whether the settings screen shows an option for a device with these settings. */
  function isShown(option, settings) {
    // eslint-disable-next-line no-new-func
    const condition = new Function('model', 'arrayIndices', options[option].condition.functionBody)
    return !!condition({
      singleDevices: [
        { deviceId: '10001abcde', ...settings },
      ],
    }, [0])
  }

  /** What the plugin makes of these settings, and what it warns about. */
  function read(settings) {
    const platform = Object.assign(new Platform(), makePlatform({ deviceConf: {} }))
    platform.applyUserConfig({
      singleDevices: [
        { deviceId: '10001abcde', ...settings },
      ],
    })
    return {
      settings: platform.deviceConf['10001abcde'],
      warnings: platform.log.entries.filter(({ level }) => level === 'warn'),
    }
  }

  it('can be chosen, and then shows the options that work for a gate', () => {
    expect(deviceModel.oneOf.map(option => option.enum[0])).toContain('gate')
    expect(isShown('showAs', { deviceModel: 'gate' })).toBe(true)
    expect(isShown('operationTime', { deviceModel: 'gate', showAs: 'gate' })).toBe(true)

    // A gate has no local control
    expect(isShown('ipAddress', { deviceModel: 'gate' })).toBe(false)
  })

  it.each(['garage', 'gate'])('is accepted, and a gate that is shown as a %s stays one', (showAs) => {
    expect(read({ deviceModel: 'gate', showAs })).toEqual({
      settings: { showAs },
      warnings: [],
    })
  })

  it.each([
    'single',
    't',
    'pow',
    'iw',
    's',
    'micro',
    'slampher',
    'zb',
  ])('is not needed by a gate that is already set up as the model %s', (model) => {
    expect(isShown('showAs', { deviceModel: model, showAs: 'gate' })).toBe(true)
    expect(read({ deviceModel: model, showAs: 'gate' })).toEqual({
      settings: { showAs: 'gate' },
      warnings: [],
    })
  })
})
