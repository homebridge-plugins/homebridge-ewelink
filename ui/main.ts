import { definePluginUi, devicesTab, request, settingsTab, supportTab } from '@bwp91/plugin-ui-kit'

import logo from '../branding/Homebridge_x_eWeLink.png'
import Intro from './Intro.vue'

let listOfModel: Promise<Record<string, string>> | undefined

/** The list for each model (uiid) of eWeLink. The server makes it from the same constants as the plugin itself. */
function readListOfModel(): Promise<Record<string, string>> {
  listOfModel ??= request('/getUiidMap').catch(() => {
    listOfModel = undefined
    return {}
  })
  return listOfModel
}

export default definePluginUi({
  name: 'homebridge-ewelink',
  logo: { src: logo, width: '60%' },
  firstConfig: { name: 'eWeLink' },
  intro: Intro,
  tabs: [
    settingsTab(),
    devicesTab({
      fields: [
        {
          label: 'Cloud Status',
          status: device => device.context.reachableWAN,
          statusText: ['Online', 'Offline'],
        },
        {
          label: 'LAN Status',
          status: device => device.context.reachableLAN,
          statusText: ['Online', 'Offline'],
        },
        {
          label: 'LAN IP',
          value: device => device.context.ip,
        },
        {
          label: 'Homebridge ID',
          value: device => device.context.hbDeviceId,
        },
        {
          label: 'eWeLink ID',
          value: device => device.context.eweDeviceId,
        },
        {
          label: 'Brand',
          value: device => device.context.eweBrandName,
        },
        {
          label: 'Model (UIID)',
          value: ({ context }) => `${context.eweModel || 'N/A'} (${context.eweUIID || 'N/A'})`,
        },
        {
          label: 'Firmware',
          value: device => device.context.firmware,
        },
        {
          label: 'MAC Address',
          value: device => device.context.macAddress,
        },
        {
          label: 'Shared Device',
          value: ({ context }) => context.eweShared
            ? `Yes (by ${context.eweShared})`
            : 'No',
        },
        {
          label: 'Brand Logo',
          picture: device => device.context.eweBrandLogo,
        },
      ],
      config: {
        lists: [
          'singleDevices',
          'multiDevices',
          'lightDevices',
          'thDevices',
          'fanDevices',
          'sensorDevices',
          'rfDevices',
        ],
        idKey: 'deviceId',
        // All channels of a device have the same eWeLink ID, so they share one entry
        idOf: device => device.context.eweDeviceId,
        newEntry: device => ({ label: device.displayName, deviceId: device.context.eweDeviceId }),
        // An unknown model can go into singleDevices, as the plugin looks in all lists for the id
        listFor: async device => (await readListOfModel())[device.context.eweUIID] ?? 'singleDevices',
        hideKey: 'ignoreDevice',
      },
    }),
    supportTab(),
  ],
})
