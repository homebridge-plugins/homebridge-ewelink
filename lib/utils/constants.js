export default {
  defaultConfig: {
    name: 'eWeLink',
    username: '',
    password: '',
    mode: 'auto',
    language: 'en',
    disableDeviceLogging: false,
    disableNoResponse: false,
    ignoredHomes: '',
    countryCode: '+44',
    httpHost: 'eu-apia.coolkit.cc',
    apiPort: 0,
    singleDevices: [],
    multiDevices: [],
    lightDevices: [],
    thDevices: [],
    fanDevices: [],
    sensorDevices: [],
    bridgeSensors: [],
    platform: 'eWeLink',
  },

  defaultValues: {
    adaptiveLightingShift: 0,
    apiPort: 0,
    brightnessStep: 1,
    curtainType: 'buttons',
    deviceType: 'button',
    httpHost: 'eu-apia.coolkit.cc',
    humidityOffset: 0,
    inUsePowerThreshold: 0,
    language: 'en',
    lowBattThreshold: 25,
    maxTarget: 30,
    minTarget: 10,
    mode: 'auto',
    offset: 0,
    operationTime: 100,
    operationTimeDown: 100,
    sensorTimeDifference: 60,
    sensorTimeLength: 60,
    sensorWebHook: '',
    showAs: 'default',
    showAsMotor: 'blind',
    targetTempThreshold: 0,
  },

  minValues: {
    adaptiveLightingShift: -1,
    apiPort: 0,
    brightnessStep: 1,
    inUsePowerThreshold: 0,
    lowBattThreshold: 5,
    maxTarget: 1,
    minTarget: 0,
    operationTime: 20,
    operationTimeDown: 20,
    sensorTimeDifference: 5,
    sensorTimeLength: 1,
    targetTempThreshold: 0,
  },

  // A Node timer holds its delay in a signed 32-bit integer. Over 2147483647 ms
  // it does not throw - it quietly becomes 1 ms, so a device set past that point
  // would run its reset timer immediately and repeatedly. operationTime is
  // multiplied by 100 and sensorTimeLength by 1000, so both are capped well
  // inside the limit.
  maxValues: {
    operationTime: 2073600,
    operationTimeDown: 2073600,
    sensorTimeDifference: 2073600,
    sensorTimeLength: 2073600,
  },

  appId: 'Uw83EKZFxdif7XFXEsrpduz5YyjP7nTl',

  appSecret: 'mXLOjea0woSMvK9gw7Fjsy7YlFO4iSu6',

  // Network faults that usually pass, so an http request is worth sending again
  httpRetryCodes: [
    'ENOTFOUND',
    'ETIMEDOUT',
    'EAI_AGAIN',
    'ECONNABORTED',
    'ECONNRESET',
    'ECONNREFUSED',
    'ENETUNREACH',
    'EHOSTUNREACH',
  ],

  // The web socket host lookup has a fallback host to use straight away, so it
  // only waits for these
  wsHostRetryCodes: [
    'ENOTFOUND',
    'ETIMEDOUT',
    'EAI_AGAIN',
    'ECONNABORTED',
  ],

  allowed: {
    language: ['en', 'fr', 'th'],
    httpHosts: [
      'auto',
      'eu-apia.coolkit.cc',
      'us-apia.coolkit.cc',
      'as-apia.coolkit.cc',
      'cn-apia.coolkit.cn',
    ],
    mode: ['auto', 'wan', 'lan'],
    singleDevices: [
      'label',
      'deviceId',
      'ignoreDevice',
      'deviceModel',
      'showAs',
      'showAsMotor',
      'showAsEachen',
      'inUsePowerThreshold',
      'disableTimer',
      'temperatureSource',
      'isInched',
      'operationTime',
      'operationTimeDown',
      'sensorId',
      'hideSensor',
      'obstructId',
      'sensorType',
      'invertGarageState',
      'ipAddress',
    ],
    multiDevices: [
      'label',
      'deviceId',
      'ignoreDevice',
      'deviceModel',
      'showAs',
      'showAsMotor',
      'hideChannels',
      'inUsePowerThreshold',
      'disableTimer',
      'inchChannels',
      'sensorType',
      'operationTime',
      'operationTimeDown',
      'sensorId',
      'hideSensor',
      'obstructId',
      'invertGarageState',
      'ipAddress',
    ],
    lightDevices: [
      'label',
      'deviceId',
      'ignoreDevice',
      'deviceModel',
      'showAs',
      'brightnessStep',
      'adaptiveLightingShift',
      'offlineAsOff',
      'ipAddress',
    ],
    thDevices: [
      'label',
      'deviceId',
      'ignoreDevice',
      'deviceModel',
      'showAs',
      'showHeatCool',
      'hideSwitch',
      'offset',
      'offsetFactor',
      'humidityOffset',
      'humidityOffsetFactor',
      'targetTempThreshold',
      'minTarget',
      'maxTarget',
      'ipAddress',
    ],
    fanDevices: [
      'label',
      'deviceId',
      'ignoreDevice',
      'deviceModel',
      'hideLight',
      'speedAsPercent',
      'ipAddress',
    ],
    sensorDevices: [
      'label',
      'deviceId',
      'ignoreDevice',
      'deviceModel',
      'showAs',
      'lowBattThreshold',
      'offset',
      'offsetFactor',
      'humidityOffset',
      'humidityOffsetFactor',
      'hideLongDouble',
      'scaleBattery',
      'sensorTimeDifference',
    ],
    rfDevices: [
      'label',
      'deviceId',
      'ignoreDevice',
      'resetOnStartup',
      'ipAddress',
    ],
    models: {
      singleDevices: [
        'single',
        't',
        'pow',
        'iw',
        's',
        'micro',
        'slampher',
        'gddc5',
        'gate',
        'king',
        'zb',
      ],
      multiDevices: [
        'dual_dualr2',
        'dualr3_switch',
        'dualr3_motor',
        '4ch',
        't',
        'zb',
      ],
      lightDevices: [
        'd1',
        'b1',
        'l1',
        'bulbB02BA60',
        'bulbB02FA60',
        'bulbB02FST64',
        'bulbB05BA60',
        'bulbB05BLA19',
        'king',
        'zl_d',
        'zl_dc',
      ],
      thDevices: ['th', 'panel', 'sc', 'hc'],
      fanDevices: ['ifan'],
      sensorDevices: [
        'dw',
        'snzb01',
        'snzb02',
        'snzb03',
        'snzb04',
        'leak',
      ],
      rfDevices: [],
    },
    sensorType: [
      'water',
      'smoke',
      'co',
      'co2',
      'contact',
      'occupancy',
      'motion',
      'p_button',
      'doorbell',
    ],
    showAs: [
      'audio',
      'blind',
      'box',
      'cooler',
      'default',
      'dehumidifier',
      'door',
      'doorbell',
      'fan',
      'garage',
      'garage_eachen',
      'garage_four',
      'garage_two',
      'gate',
      'heater',
      'humidifier',
      'lock',
      'outlet',
      'purifier',
      'p_button',
      'sensor',
      'sensor_leak',
      'stick',
      'switch_valve',
      'tap',
      'tap_two',
      'thermostat',
      'valve',
      'valve_two',
      'valve_four',
      'window',
    ],
    showAsMomentary: [
      'doorbell',
      'garage',
      'garage_four',
      'garage_two',
      'gate',
      'lock',
      'p_button',
    ],
    showAsMotor: ['blind', 'door', 'garage', 'window'],
    showAsEachen: ['garage', 'lock'],
    curtainType: ['buttons', 'blind', 'door', 'window'],
    deviceType: ['button', 'curtain', 'sensor'],
  },

  devices: {
    lan: [
      1,
      2,
      3,
      4,
      5,
      6,
      7,
      8,
      9,
      14,
      15,
      28,
      32,
      34,
      44,
      77,
      78,
      112,
      113,
      114,
      104,
      126,
      133,
      136,
      138,
      160,
      161,
      162,
      165,
      181,
      182,
      190,
      191,
      209,
      210,
      211,
      212,
      258,
      268,
      275,
      277,
    ],
    switchSingle: [
      1,
      6,
      14,
      24,
      27,
      216,
      225,
      226,
      268,
      1009,
      1256,
      7004,
      7005,
      7010,
      7020,
      7028,
      20001,
    ],

    // Their switch is true or false, where other single switches have 'on' and 'off'
    switchBoolean: [226, 7020],
    switchSCM: [
      77,
      78,
      81,
      107,
      112,
      138,
      160,
      191,
      209,
      264,
    ],
    switchSCMPower: [182, 190, 276, 283, 294, 7032, 7054],
    switchSinglePower: [5, 32],
    switchMulti: [
      2,
      3,
      4,
      7,
      8,
      9,
      29,
      30,
      31,
      41,
      82,
      83,
      84,
      113,
      114,
      126,
      130,
      139,
      140,
      141,
      161,
      162,
      163,
      165,
      210,
      211,
      212,
      262,
      275,
      278,
      289,
      290,
      2256,
      3256,
      4256,
      7029,
      7030,
      7040,
      20004,
    ],
    // Every model here must be in switchMulti too, as the simulations look for a
    // multi-channel device there first and only then check for power readings
    switchMultiPower: [126, 130, 262, 289, 290],

    // The DUALR3 family can be switched into motor (workMode 2) or meter
    // (workMode 3) mode. This is kept separate from switchMultiPower because
    // the Lite has those modes but no power monitoring (#778).
    dualr3: [126, 165],
    switchMate: [177],
    switchMan: [174],
    lightDimmer: [36, 44, 57, 277, 20006],
    lightRGB: [22],
    lightCCT: [52, 103],
    lightRGBCCT: [33, 59, 104, 135, 136, 137, 173],
    curtain: [11, 67, 91, 258],
    sensorContact: [102, 154],
    sensorAmbient: [15, 181],
    sensorTempHumi: [18],
    sensorAirQuality: [266],
    thermostat: [127],
    airConditioner: [151],
    panel: [133, 195, 228],
    virtual: [265],
    fan: [34],
    fanGear: [17],
    humidifier: [19],
    diffuser: [25],
    camera: [87],
    rfBridge: [28, 98],
    zbBridge: [66, 128, 168, 243], // 128 not technically Zigbee, but same data structure
    zbSwitchStateless: [1000, 7000, 7039],
    zbLightDimmer: [1257],
    zbLightCCT: [1258],
    zbLightRGBCCT: [3258, 7009],
    zbMotor: [1514, 7006, 7034],
    zbSensorAmbient: [
      242,
      1770,
      1771,
      7014,
      7033,
      7038,
      7052,
      7057,
      7062,
    ],
    zbSensorMotion: [2026, 7002],
    zbSensorOccupancy: [7016, 7051, 7055],
    zbSensorContact: [3026, 7003],
    zbSensorWater: [4026, 7019],
    zbSensorSmoke: [5026],
    zbSiren: [7056],
    zbThermostat: [7017, 7049, 7050],
    zbWaterValve: [7027, 7047, 7048],
    group: [5000],
    template: [], // Currently unused
    cannotSupport: [
      0,
      65,
      118,
      119,
      120,
      121,
      204,
      223,
      20000,
    ],
    garageSensors: [102, 154, 3026, 7003],
    skipUpdateRequest: [1000],
  },

  paramsToKeep: [
    'actionTime',
    'actPow_',
    'alarmSetting',
    'battery',
    'bright',
    'brState',
    'brightness',
    'calibState',
    'cctBrightness',
    'channel',
    'childLock',
    'cmd',
    'co2',
    'color',
    'colorB',
    'colorG',
    'colorMode',
    'colorR',
    'colorTemp',
    'config',
    'curPercent',
    'electromotor',
    'current',
    'currentHumidity',
    'currentTemperature',
    'current_',
    'currLocation',
    'doorState',
    'dusty',
    'autoTargetTemp',
    'curTargetTemp',
    'manTargetTemp',
    'fan',
    'hue',
    'human',
    'humidity',
    'illumination',
    'indoor_temperature',
    'key',
    'lastWorkMode',
    'localKeyPass',
    'light',
    'lightbright',
    'lightswitch',
    'lightRcolor',
    'lightGcolor',
    'lightBcolor',
    'location',
    'lock',
    'ltype',
    'mainSwitch',
    'mode',
    'motion',
    'motorClb',
    'motorTurn',
    'openPercent',
    'online',
    'outlet',
    'per',
    'pm10',
    'pm2_5',
    'phase_00',
    'phase_01',
    'phase_02',
    'phase_03',
    'phase_0_c',
    'phase_0_p',
    'phase_0_v',
    'percentageControl',
    'power',
    'op',
    'rfChl',
    'rfList',
    'rfTrig',
    'rgbBrightness',
    'saturation',
    'setclose',
    'shake',
    'smoke',
    'speed',
    'state',
    'switch',
    'switch_00',
    'switch_01',
    'switches',
    'targetTemp',
    'temperature',
    'tempScale',
    'trigTime',
    'type',
    'voltage',
    'voltage_',
    'water',
    'white',
    'wind_speed',
    'workMode',
    'workState',
    'zyx_mode',
  ],

  // Ref: https://github.com/CoolKit-Technologies/eWeLink-API/blob/main/en/UIIDProtocol.md
  supportedDevices: {
    1: 1, // "SOCKET" (MINI, BASIC, S20, S26, S55, RF, RF_R2)
    2: 2, // "SOCKET_2"
    3: 3, // "SOCKET_3"
    4: 4, // "SOCKET_4"
    5: 1, // "SOCKET_POWER" (Sonoff Pow)
    6: 1, // "SWITCH" (T1 1C, TX1C, G1)
    7: 2, // "SWITCH_2" (T1 2C, TX2C)
    8: 3, // "SWITCH_3" (T1 3C, TX3C)
    9: 4, // "SWITCH_4"
    11: 1, // "CURTAIN" (King Q4 Cover)
    14: 1, // "SWITCH_CHANGE" (Sonoff SV)
    15: 1, // "THERMOSTAT" (TH10, TH16)
    17: 1, // Three gear fan
    18: 1, // "SENSORS_CENTER" (Sonoff SC)
    19: 1, // "HUMIDIFIER"
    22: 1, // "RGB_BALL_LIGHT" (B1, B1_R2)
    24: 1, // "GSM_SOCKET"
    25: 1, // "AROMATHERAPY" (Diffuser, Komeito 1515-X)
    27: 1, // "GSM_UNLIMIT_SOCKET"
    28: 1, // "RF_BRIDGE" (RFBridge, RF_Bridge)
    29: 2, // "GSM_SOCKET_2"
    30: 3, // "GSM_SOCKET_3"
    31: 4, // "GSM_SOCKET_4"
    32: 1, // "POWER_DETECTION_SOCKET" (Pow_R2, S31, IW101)
    33: 1, // "LIGHT_BELT",
    34: 4, // "FAN_LIGHT" (iFan02, iFan)
    36: 1, // "SINGLE_CHANNEL_DIMMER_SWITCH" (KING-M4)
    41: 4, // "CUN_YOU_DOOR"
    44: 1, // "SNOFF_LIGHT" (D1)
    52: 1, // "DOUBLE_COLOR_DEMO_LIGHT" (CCT bulb, e.g. Cygnett WiFi LED)
    57: 1, // "MONOCHROMATIC_BALL_LIGHT" (mosquito killer)
    59: 1, // "MUSIC_LIGHT_BELT" (L1)
    66: 1, // "ZIGBEE_MAIN_DEVICE"
    67: 1, // "RollingDoor"
    77: 4, // "SINGLE_SOCKET_MULTIPLE" (1 socket device using data structure of four)
    78: 4, // "SINGLE_SWITCH_MULTIPLE" (1 switch device using data structure of four
    81: 1, // "GSM_SOCKET_NO_FLOW" (1 socket device using data structure of four)
    82: 2, // "GSM_SOCKET_2_NO_FLOW"
    83: 3, // "GSM_SOCKET_3_NO_FLOW"
    84: 4, // "GSM_SOCKET_4_NO_FLOW"
    87: 1, // "EWELINK_IOT_CAMERA" (GK-200MP2B)
    91: 1, // "ROLLING_DOOR" (Cover/Curtain device)
    98: 1, // "DOORBELL_RFBRIDGE"
    102: 1, // "DOOR_MAGNETIC" (OPL-DMA, DW2)
    103: 1, // "WOTEWODE_TEM_LIGHT" (B02-F)
    104: 1, // "WOTEWODE_RGB_TEM_LIGHT"
    107: 1, // "GSM_SOCKET_NO_FLOW"
    112: 1,
    113: 2,
    114: 3,
    126: 2, // "DUALR3"
    127: 1, // "GTTA127"
    128: 1, // SPM Main Unit (same data structure as zigbee bridge)
    130: 4, // SPM-4Relay sub unit
    242: 1, // Wireless temperature and humidity sensor
    133: 1, // "NSPANEL"
    135: 1, // ""
    136: 1, // RGB Five-Color Light_Support 2.4G eWeLink-Remote
    137: 1, // "L2/SPIDER CONTROLLER"
    138: 1, // "MINIR3?" (WOOLLEY WLAN SMART SWITCH)
    139: 2, // "MINIR3?"
    140: 3, // "MINIR3?"
    141: 4, // "MINIR3?"
    154: 1, // DW2-Wi-Fi-L
    160: 1, // "SwitchMan Smart Wall Switch-M5 - 1 Gang"
    161: 2, // "SwitchMan Smart Wall Switch-M5 - 2 Gang"
    162: 3, // "SwitchMan Smart Wall Switch-M5 - 3 Gang"
    163: 4, // Four-channel switch with eWeLink-Remote (2.4G), like 160-162
    165: 2, // "DUALR3 Lite"
    168: 1, // Zigbee Bridge Pro
    173: 1, // Sonoff L3
    174: 1, // SwitchMan R5 - 6 Gang
    177: 1, // Switch Mate
    181: 1, // Sonoff TH Elite THR316 and THR320
    182: 1, // Power Detection Plug Overload Alarm-Multi-Channel Protocols (S40)
    190: 1, // POWR316 POWR316D POWR320D
    191: 1, // Like the above 190
    195: 1, // NSPANEL Pro
    209: 1, // Sonoff Ultimate Switch T5-1C-86
    210: 2, // Sonoff Ultimate Switch T5-2C-86
    211: 3, // Sonoff Ultimate Switch T5-3C-86
    212: 4, // Sonoff Ultimate Switch T5-4C-86
    216: 1, // Electric gate controller (showAs 'garage' and 'gate' both show its door state)
    225: 1, // CK-BL602-PCSW-01 (Single switch with power monitoring)
    228: 1, // NSPanel Pro 120
    226: 1, // https://github.com/homebridge-plugins/homebridge-ewelink/issues/636
    243: 1, // Zigbee Bridge Ultra
    258: 1, // Additional Cover device
    268: 1, // BASIC-1GS (Single channel switch)
    275: 2, // MINI-2GS (2-channel switch)
    276: 1, // S61STPF (Smart plug with power monitoring, cloud-only)
    277: 1, // MINI-DIM (Dimmer with power monitoring)
    278: 2, // NSPanel86PB relay (2-channel switch)
    283: 1, // MINI-1GSP (Single channel switch with power monitoring)
    289: 2, // Matter two-channel metering switch
    290: 4, // Matter four-channel metering switch, the same protocol as 289
    294: 1, // Single channel two-way power metering socket, the same protocol as 283
    262: 4, // CK-BL602-SWP1-02 (4-channel switch with power monitoring)
    266: 1, // SAWF-08P and SAWF-07P Air Quality Sensors (CO2, Temperature, Humidity, and PM on the 07P)
    1000: 1, // "zigbee_ON_OFF_SWITCH_1000" (button device)
    1009: 1, // "" (Some sort of single switch device)
    1256: 1, // "ZIGBEE_SINGLE_SWITCH"
    1257: 1, // "ZigbeeWhiteLight"
    1258: 1,
    1514: 1, // Graywind Zigbee Shades
    1770: 1, // "ZIGBEE_TEMPERATURE_SENSOR"
    1771: 1, // "" some duplicate of the above https://github.com/homebridge-plugins/homebridge-ewelink/issues/494
    2026: 1, // "ZIGBEE_MOBILE_SENSOR"
    2256: 2, // "ZIGBEE_SWITCH_2"
    3026: 1, // "ZIGBEE_DOOR_AND_WINDOW_SENSOR"
    3256: 3, // "ZIGBEE_SWITCH_3"
    3258: 1, // "ZigbeeRGBLight"
    4026: 1, // "ZIGBEE_WATER_SENSOR"
    4256: 4, // "ZIGBEE_SWITCH_4"
    5000: 1, // Custom uiid for groups
    5026: 1, // Zigbee Smoke Sensor
    7000: 1, // Zigbee Button?
    7039: 1, // SNZB-01M Zigbee Button
    7002: 1, // Zigbee Human Body Sensor_Support OTA
    7003: 1, // Zigbee Door Magnet_Support OTA
    7004: 1, // Zigbee Single-Channel Switch ­_Support OTA
    7005: 1, // Some switch, not entirely sure
    7006: 1, // Zigbee Curtain_Support OTA
    7034: 1, // MINI-ZBRBS (Zigbee curtain motor)
    7009: 1, // Zigbee CCT https://github.com/homebridge-plugins/homebridge-ewelink/issues/731
    7010: 1, // Zigbee Micro https://github.com/homebridge-plugins/homebridge-ewelink/issues/630
    7014: 1, // some sensor https://github.com/homebridge-plugins/homebridge-ewelink/issues/494
    7016: 1, // https://sonoff.tech/product/gateway-and-sensors/snzb-06p/
    7017: 1, // https://github.com/homebridge-plugins/homebridge-ewelink/issues/518
    7019: 1, // Zigbee Water Sensor
    7020: 1, // Zigbee plug with power monitoring
    7027: 1, // Zigbee Smart Water Valve
    7028: 1, // ZBM5-1C-80/86 Zigbee 1-gang switch
    7029: 2, // Zigbee MINI DUO-L (MINI-ZB2GS-L) 2-gang relay
    7030: 3, // ZBM5-3C-80/86 Zigbee 3-gang switch
    7032: 1, // Zigbee Power Monitoring Switch
    7033: 1, // SNZB-02WD Zigbee Temperature and Humidity Display Sensor
    7038: 1, // SONOFF AirGuard TH Zigbee temperature and humidity sensor (#767)
    7040: 2, // SONOFF MINI DUO 2-gang Zigbee switch (#768)
    7047: 1, // SONOFF Zigbee Irrigation Valve (#778)
    7048: 1, // SWV-ZF2E two-zone Zigbee irrigation valve
    7049: 1, // TRVZB gen 2 Zigbee thermostatic radiator valve
    7050: 1, // TP-WGZBA Zigbee wall thermostat
    7051: 1, // SNZB-06P24 Zigbee presence sensor with light level
    7052: 1, // SNZB-02B Zigbee temperature and humidity sensor
    7054: 1, // MINI-ZB1GP Zigbee switch with power monitoring
    7055: 1, // SNZB-03PR2 Zigbee presence sensor with light level
    7056: 1, // SNZB-09P Zigbee indoor siren
    7057: 1, // SNZB-02M Zigbee temperature and humidity sensor
    7062: 1, // SNZB-02UL Zigbee temperature and humidity sensor
    20001: 1, // iHost sub-device single switch
    20004: 4, // iHost sub-device 4-channel switch
    20006: 1, // single-colour dimmable LED controller (#780)
  },

  cannotSupportDevices: {
    0: 0, // Placeholder for devices reported without a uiid (should be a never case)
    65: 0, // "CustomCamera" (eWeLink Camera App)
    118: 0, // "2.4G-1C" (eWeLink 2.4G Remote)
    119: 0, // "2.4G-2C" (eWeLink 2.4G Remote)
    120: 0, // "2.4G-3C" (eWeLink 2.4G Remote)
    121: 0, // "2.4G-6C" (eWeLink 2.4G Remote)
    147: 0, // NSPanel linked device (bulb) but no controls available
    204: 0, // Sonoff iHost hub (no controllable services)
    223: 0, // eWeLink CAST Tablet (display only)
    20000: 0, // iHost gateway parent (sub-devices handled separately)
  },

  yetToSupportDevices: {
    10: 0, // "OSPF"
    12: 0, // "EW-RE"
    13: 0, // "FIREPLACE"
    16: 0, // "COLD_WARM_LED"
    23: 0, // "NEST_THERMOSTAT"
    26: 0, // "RuiMiTeWenKongQi"
    35: 0, // "EZVIZ_CAMERA",
    38: 0, // "HOME_KIT_BRIDGE",
    40: 0, // "FUJIN_OPS"
    42: 0, // "SMART_BEDSIDE_AND_NEW_RGB_BALL_LIGHT"
    43: 0, // "?"
    45: 0, // "DOWN_CEILING_LIGHT"
    46: 0, // "AIR_CLEANER"
    49: 0, // "MACHINE_BED"
    51: 0, // "COLD_WARM_DESK_LIGHT"
    53: 0, // "ELECTRIC_FAN_WITH_LAMP"
    55: 0, // "SWEEPING_ROBOT"
    56: 0, // "RGB_BALL_LIGHT_4"
    60: 0, // "NEW_HUMIDIFIER"
    61: 0, // "KAI_WEI_ROUTER"
    62: 0, // "MEARICAMERA"
    64: 0, // "HeatingTable"
    68: 0, // "KOOCHUWAH"
    69: 0, // "ATMOSPHERE_LAMP"
    76: 0, // "YI_GE_ER_LAMP"
    79: 0, // "CHRISTMAS_LIGHT"
    80: 0, // "HANYUAN_AIR_CONDITION"
    86: 0, // "CLEAR_BOOT"
    88: 0, // "YK_INFRARED"
    89: 0, // "SMART_OPEN_MACHINE"
    90: 0, // "GSM_RFBridge"
    93: 0, // "HTHD_AIR_CLEANER"
    94: 0, // "YIAN_ELECTRIC_PROTECT"
    109: 0, // "YK_INFRARED_2"
    1001: 0, // "BLADELESS_FAN"
    1002: 0, // "NEW_HUMIDIFIER"
    1003: 0, // "WARM_AIR_BLOWER"
  },
}
