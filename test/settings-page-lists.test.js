import fs from 'node:fs'

import { expect, it, vi } from 'vitest'

/**
 * The My Devices tab of the settings page puts a device into the list that the
 * server names for its model. The plugin and the settings form only know the
 * lists below, so a device in any other list keeps none of its settings.
 */

const requests = vi.hoisted(() => new Map())

vi.mock('@homebridge/plugin-ui-utils', () => ({
  HomebridgePluginUiServer: class {
    onRequest(path, handler) {
      requests.set(path, handler)
    }

    ready() {}
  },
}))

it('only names lists that the settings form knows', async () => {
  await import('../lib/homebridge-ui/server.js')
  const schema = JSON.parse(fs.readFileSync(new URL('../config.schema.json', import.meta.url), 'utf8'))
  const known = Object.keys(schema.schema.properties).filter(key => key.endsWith('Devices'))
  const lists = Object.entries(requests.get('/getUiidMap')())

  expect(lists.length).toBeGreaterThan(50)
  expect(lists.filter(([, list]) => !known.includes(list))).toEqual([])
})
