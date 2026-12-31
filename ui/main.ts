import { definePluginUi, deviceFields, devicesTab, onlineField, request, settingsTab, supportTab } from '@bwp91/plugin-ui-kit'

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
      fields: deviceFields({
        online: [
          onlineField('Cloud Status', device => device.context.reachableWAN),
          onlineField('LAN Status', device => device.context.reachableLAN),
        ],
        id: device => device.context.eweDeviceId,
        manufacturer: device => device.context.eweBrandName,
        model: ({ context }) => `${context.eweModel || 'N/A'} (UIID ${context.eweUIID || 'N/A'})`,
        firmware: device => device.context.firmware,
        ipAddress: device => device.context.ip,
        macAddress: device => device.context.macAddress,
        more: [
          {
            label: 'Homebridge ID',
            value: device => device.context.hbDeviceId,
          },
          {
            label: 'Shared Device',
            value: ({ context }) => context.eweShared
              ? `Yes (by ${context.eweShared})`
              : 'No',
          },
        ],
        picture: device => device.context.eweBrandLogo,
      }),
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
