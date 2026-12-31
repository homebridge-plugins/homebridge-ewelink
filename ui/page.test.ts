import { openPage } from '@bwp91/plugin-ui-kit/testing'
import { afterEach, describe, expect, it, vi } from 'vitest'

import sample from './sample.js'

afterEach(() => {
  document.body.innerHTML = ''
})

/** The page keeps the answer of the server, so each test gets a new page. */
async function open(data = {}) {
  vi.resetModules()
  const { default: ui } = await import('./main.js')
  return {
    ui,
    ...await openPage(ui, {
      ...sample,
      ...data,
    }, 'eWeLink'),
  }
}

describe('the settings page', () => {
  it('keeps all settings as they were when a user looks around and saves', async () => {
    const { click, host, ui } = await open()
    for (const { label } of [...ui.tabs, ui.tabs[0]]) {
      await click(label)
    }
    expect(host.save()).toEqual([
      { platform: 'eWeLink', ...sample.config },
    ])
  })

  it('gives a new user the first settings', async () => {
    const { click, host, text } = await open({ config: undefined })
    expect(text()).toContain('Enter your eWeLink username and password')
    await click('Continue →')
    expect(host.isFormShown).toBe(true)
    expect(host.save()).toEqual([
      { platform: 'eWeLink', name: 'eWeLink' },
    ])
  })

  it('shows the details of a device', async () => {
    const { choose, click, text } = await open()
    await click('My Devices')
    await choose('Device', 'Kettle')
    expect(text()).toContain('Cloud StatusOffline')
    expect(text()).toContain('LAN StatusOnline')
    expect(text()).toContain('IP Address192.168.1.30')
    expect(text()).toContain('Homebridge ID1000aSWX')
    expect(text()).toContain('Device ID1000a')
    expect(text()).toContain('ManufacturerSONOFF')
    expect(text()).toContain('ModelMINIR2 (UIID 1)')
    expect(text()).toContain('Firmware Version3.7.0')
    expect(text()).toContain('MAC AddressAA:BB:CC:00:11:33')
    expect(text()).toContain('Shared DeviceNo')
    await choose('Device', 'Hall 1')
    expect(text()).toContain('Shared DeviceYes (by you@example.com)')
  })
})

describe('the devices in the settings', () => {
  it('go into the list of their model, and the channels of one device share an entry', async () => {
    const { click, host } = await open()
    await click('My Devices')
    await click('Add all devices to the config')
    expect(host.save()).toEqual([
      {
        platform: 'eWeLink',
        ...sample.config,
        singleDevices: [
          ...sample.config.singleDevices,
          { label: 'New Thing', deviceId: '1000d' },
        ],
        multiDevices: [
          { label: 'Hall 1', deviceId: '1000b' },
        ],
      },
    ])
    expect(host.toasts.at(-1)!.message).toBe('2 device(s) added, 2 already in the config - press Save to apply.')
  })

  it('go into singleDevices when the server does not answer', async () => {
    const { choose, click, host } = await open({ requests: {} })
    await click('My Devices')
    await choose('Device', 'Hall 2')
    await click('Hide this device from Apple Home')
    expect(host.save()[0].singleDevices).toEqual([
      ...sample.config.singleDevices,
      { label: 'Hall 2', deviceId: '1000b', ignoreDevice: true },
    ])
  })

  it('are really gone after Remove All Devices and Save', async () => {
    const { click, host } = await open()
    await click('My Devices')
    await click('Remove all devices from the config')
    await click('Confirm: Remove all devices from the config')
    expect(host.save()).toEqual([
      {
        platform: 'eWeLink',
        ...sample.config,
        singleDevices: undefined,
        thDevices: undefined,
      },
    ])
    expect(Object.keys(host.saved[0]).filter(key => key.endsWith('Devices'))).toEqual([])
  })
})
