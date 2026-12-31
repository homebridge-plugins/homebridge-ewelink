import type { Sample } from '@bwp91/plugin-ui-kit/testing'

/** Made-up data for the tests and for `npm run ui:preview`. */
export default {
  config: {
    name: 'eWeLink',
    username: 'me@example.com',
    password: 'secret',
    mode: 'auto',
    singleDevices: [
      { label: 'Kettle', deviceId: '1000A', showAs: 'switch' },
    ],
    thDevices: [
      { label: 'Cellar', deviceId: '1000C' },
    ],
  },
  accessories: [
    {
      UUID: '1',
      displayName: 'Kettle',
      context: {
        eweBrandName: 'SONOFF',
        eweDeviceId: '1000a',
        eweModel: 'MINIR2',
        eweShared: false,
        eweUIID: 1,
        firmware: '3.7.0',
        hbDeviceId: '1000aSWX',
        ip: '192.168.1.30',
        macAddress: 'AA:BB:CC:00:11:33',
        reachableLAN: true,
        reachableWAN: false,
      },
    },
    {
      UUID: '2',
      displayName: 'Hall 1',
      context: {
        eweDeviceId: '1000b',
        eweShared: 'you@example.com',
        eweUIID: 7,
        hbDeviceId: '1000bSW1',
        reachableWAN: true,
      },
    },
    {
      UUID: '3',
      displayName: 'Hall 2',
      context: { eweDeviceId: '1000b', eweUIID: 7, hbDeviceId: '1000bSW2' },
    },
    {
      UUID: '4',
      displayName: 'New Thing',
      context: { eweDeviceId: '1000d', eweUIID: 99999, hbDeviceId: '1000dSWX' },
    },
  ],
  requests: {
    '/getUiidMap': () => ({ 7: 'multiDevices', 15: 'thDevices' }),
  },
} satisfies Sample
