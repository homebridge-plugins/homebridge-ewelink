import platformConsts from '../../utils/constants.js'
import { generateRandomString, hasProperty, sleep } from '../../utils/functions.js'

export default class {
  constructor(platform, accessory) {
    // Set up variables from the platform
    this.eveChar = platform.eveChar
    this.hapChar = platform.api.hap.Characteristic
    this.hapErr = platform.api.hap.HapStatusError
    this.hapServ = platform.api.hap.Service
    this.hapUUIDGen = platform.api.hap.uuid.generate
    this.lang = platform.lang
    this.log = platform.log
    this.platform = platform

    // Set up variables from the accessory
    this.name = accessory.displayName
    this.accessory = accessory

    // Initially set the online flag as true (to be then updated as false if necessary)
    this.isOnline = true

    // Set up custom variables for this device type
    const deviceConf = platform.deviceConf[accessory.context.eweDeviceId] || {}
    this.operationTimeUp = deviceConf.operationTime || platformConsts.defaultValues.operationTime
    this.operationTimeDown = deviceConf.operationTimeDown || this.operationTimeUp

    // Some users' garage door reports the opposite state to reality (e.g. a
    // MINI-D wired to the NO contact). This option swaps the reported open and
    // closed states for this device.
    this.invertGarage = deviceConf.invertGarageState === true

    // Set the correct logging variables for this accessory
    switch (deviceConf.overrideLogging) {
      case 'standard':
        this.enableLogging = true
        this.enableDebugLogging = false
        break
      case 'debug':
        this.enableLogging = true
        this.enableDebugLogging = true
        break
      case 'disable':
        this.enableLogging = false
        this.enableDebugLogging = false
        break
      default:
        this.enableLogging = !platform.config.disableDeviceLogging
        this.enableDebugLogging = false
        break
    }

    // Check the sensor is valid if defined by the user
    if (deviceConf.sensorId) {
      this.definedSensor = true
      this.sensorId = deviceConf.sensorId
    }

    // The gate motor (uiid 216) opens with 'on' and closes with 'off', and its doorState
    // is 0 when the gate is closed and 1 when it is not. It does not say more than that
    this.hasDoorState = accessory.context.eweUIID === 216 && !this.definedSensor

    // If the accessory has a switch service then remove it
    if (this.accessory.getService(this.hapServ.Switch)) {
      this.accessory.removeService(this.accessory.getService(this.hapServ.Switch))
    }

    // If the accessory has a contact sensor service then remove it
    if (this.accessory.getService(this.hapServ.ContactSensor)) {
      this.accessory.removeService(this.accessory.getService(this.hapServ.ContactSensor))
    }

    // Add the garage door service if it doesn't already exist
    this.service = this.accessory.getService(this.hapServ.GarageDoorOpener)
    if (!this.service) {
      this.service = this.accessory.addService(this.hapServ.GarageDoorOpener)
      this.service.updateCharacteristic(this.hapChar.CurrentDoorState, this.invPos(1))
      this.service.updateCharacteristic(this.hapChar.TargetDoorState, this.invPos(1))
      this.service.updateCharacteristic(this.hapChar.ObstructionDetected, false)
      this.service.addCharacteristic(this.eveChar.LastActivation)
      this.service.addCharacteristic(this.eveChar.ResetTotal)
      this.service.addCharacteristic(this.eveChar.TimesOpened)
    }

    // A door that was moving when Homebridge stopped has reached its position by now
    const doorState = this.service.getCharacteristic(this.hapChar.CurrentDoorState).value
    if (doorState > 1) {
      this.service.updateCharacteristic(this.hapChar.CurrentDoorState, doorState % 2)
      this.service.updateCharacteristic(this.hapChar.TargetDoorState, doorState % 2)
    }

    // Remove unneeded characteristics
    if (this.service.testCharacteristic(this.hapChar.ContactSensorState)) {
      this.service.removeCharacteristic(
        this.service.getCharacteristic(this.hapChar.ContactSensorState),
      )
    }
    if (this.service.testCharacteristic(this.hapChar.OpenDuration)) {
      this.service.removeCharacteristic(this.service.getCharacteristic(this.hapChar.OpenDuration))
    }
    if (this.service.testCharacteristic(this.hapChar.ClosedDuration)) {
      this.service.removeCharacteristic(this.service.getCharacteristic(this.hapChar.ClosedDuration))
    }

    // Set up the device type and power readings if necessary
    if (platformConsts.devices.switchSingle.includes(this.accessory.context.eweUIID)) {
      this.setup = 'switchSingle'
    } else if (platformConsts.devices.switchSinglePower.includes(this.accessory.context.eweUIID)) {
      this.setup = 'switchSingle'

      // Add Eve power characteristics
      this.powerReadings = true
      if (!this.service.testCharacteristic(this.eveChar.CurrentConsumption)) {
        this.service.addCharacteristic(this.eveChar.CurrentConsumption)
      }
      if (this.accessory.context.eweUIID === 32) {
        if (!this.service.testCharacteristic(this.eveChar.ElectricCurrent)) {
          this.service.addCharacteristic(this.eveChar.ElectricCurrent)
        }
        if (!this.service.testCharacteristic(this.eveChar.Voltage)) {
          this.service.addCharacteristic(this.eveChar.Voltage)
        }
      }
    } else if (platformConsts.devices.switchMulti.includes(this.accessory.context.eweUIID)) {
      this.setup = 'switchMulti'
      if (platformConsts.devices.switchMultiPower.includes(this.accessory.context.eweUIID)) {
        // Add Eve power characteristics
        this.powerReadings = true
        if (!this.service.testCharacteristic(this.eveChar.CurrentConsumption)) {
          this.service.addCharacteristic(this.eveChar.CurrentConsumption)
        }
        if (!this.service.testCharacteristic(this.eveChar.ElectricCurrent)) {
          this.service.addCharacteristic(this.eveChar.ElectricCurrent)
        }
        if (!this.service.testCharacteristic(this.eveChar.Voltage)) {
          this.service.addCharacteristic(this.eveChar.Voltage)
        }
        this.isDualR3 = true
      }
    } else if (platformConsts.devices.switchSCM.includes(this.accessory.context.eweUIID)) {
      this.setup = 'switchMulti'
    } else if (platformConsts.devices.switchSCMPower.includes(this.accessory.context.eweUIID)) {
      // Could do power here
      this.setup = 'switchMulti'
    }

    // Add the set handler to the garage door reset total characteristic
    this.service.getCharacteristic(this.eveChar.ResetTotal).onSet(() => {
      this.service.updateCharacteristic(this.eveChar.TimesOpened, 0)
    })

    // Add the set handler to the target position characteristic
    this.service.getCharacteristic(this.hapChar.TargetDoorState).onSet((value) => {
      // We don't use await as we want the callback to be run straight away.
      // Map the HomeKit target to the internal logical position first.
      this.internalUpdate(this.invPos(value))
    })

    // Add the get handlers only if the user hasn't disabled the disableNoResponse setting
    if (!platform.config.disableNoResponse) {
      this.service.getCharacteristic(this.hapChar.CurrentDoorState).onGet(() => {
        if (!this.isOnline) {
          throw new this.hapErr(-70402)
        }
        return this.service.getCharacteristic(this.hapChar.CurrentDoorState).value
      })
      this.service.getCharacteristic(this.hapChar.TargetDoorState).onGet(() => {
        if (!this.isOnline) {
          throw new this.hapErr(-70402)
        }
        return this.service.getCharacteristic(this.hapChar.TargetDoorState).value
      })
    }

    // Pass the accessory to Fakegato to set up with Eve
    this.accessory.eveService = new platform.eveService('door', this.accessory, {
      log: () => {},
    })
    this.accessory.eveService.addEntry({
      status: this.service.getCharacteristic(this.hapChar.CurrentDoorState).value === 0
        ? 0
        : 1,
    })

    // Set up an interval to get eWeLink to send power updates
    if (
      this.powerReadings
      && (!this.isDualR3 || (this.isDualR3 && platform.config.mode !== 'lan'))
    ) {
      setTimeout(() => {
        this.internalUIUpdate()
        this.intervalPoll = setInterval(() => this.internalUIUpdate(), 120000)
      }, 5000)
    }

    // Output the customised options to the log
    const normalLogging = this.enableLogging ? 'standard' : 'disable'
    const opts = JSON.stringify({
      logging: this.enableDebugLogging ? 'debug' : normalLogging,
      operationTimeDown: this.operationTimeDown,
      operationTimeUp: this.operationTimeUp,
      showAs: 'garage',
    })
    this.log('[%s] %s %s.', this.name, this.lang.devInitOpts, opts)
  }

  // Swap Open<->Closed and Opening<->Closing when this device is inverted.
  // This is an involution, so the same function maps a HomeKit-facing value to
  // the internal logical value and back. A no-op when inversion is disabled, or
  // when a contact sensor is defined (the sensor already reports the real state),
  // or for a gate motor that does this itself.
  invPos(pos) {
    if (!this.invertGarage || this.definedSensor || this.hasDoorState) {
      return pos
    }
    switch (pos) {
      case 0:
        return 1
      case 1:
        return 0
      case 2:
        return 3
      case 3:
        return 2
      default:
        return pos
    }
  }

  async internalUpdate(value) {
    const newPos = value
    let prevState
    try {
      const params = {}
      let delay = 0
      prevState = this.invPos(this.service.getCharacteristic(this.hapChar.CurrentDoorState).value)
      if (newPos === prevState % 2) {
        return
      }
      this.inUse = true
      this.cacheState = value
      clearTimeout(this.arrivedTimeout)
      if (this.setup === 'switchSingle' && [2, 3].includes(prevState)) {
        this.service.updateCharacteristic(this.hapChar.CurrentDoorState, this.invPos(((prevState * 2) % 3) + 2))
        delay = 1500
      }
      if (this.cacheState !== newPos) {
        return
      }
      await sleep(delay)
      this.service.updateCharacteristic(this.hapChar.TargetDoorState, this.invPos(newPos))
      this.service.updateCharacteristic(this.hapChar.CurrentDoorState, this.invPos(newPos + 2))
      // SCM (single-channel multi-format) devices use the switches[] array
      // but only expose outlet 0. True dual-channel garage controllers
      // (e.g. DUALR3) use separate outlets for open/close relay action.
      const isScm = platformConsts.devices.switchSCM.includes(this.accessory.context.eweUIID)
        || platformConsts.devices.switchSCMPower.includes(this.accessory.context.eweUIID)

      switch (this.setup) {
        case 'switchSingle':
          params.switch = this.accessory.context.eweUIID === 216 && newPos === 1
            ? 'off'
            : 'on'
          break
        case 'switchMulti':
          if (isScm) {
            // SCM device: send a single momentary pulse on outlet 0
            params.switches = [
              { switch: 'on', outlet: 0 },
            ]
          } else {
            // Dual-channel device with separate open/close relays
            params.switches = [
              {
                switch: newPos === 0
                  ? 'on'
                  : 'off',
                outlet: 0,
              },
              {
                switch: newPos === 1
                  ? 'on'
                  : 'off',
                outlet: 1,
              },
            ]
          }
          break
        default:
          return
      }
      await this.platform.sendDeviceUpdate(this.accessory, params, true)

      // Only now, as a command that fails leaves an earlier movement going
      const updateKey = generateRandomString(5)
      this.updateKey = updateKey

      // Saved now, as after a power cut the door is shown the way it was saved
      this.platform.saveAccessoryUpdate(this.accessory)
      await sleep(2000)
      this.inUse = false
      if (!this.definedSensor && newPos === 0) {
        this.accessory.eveService.addEntry({ status: 0 })
        const initialTime = this.accessory.eveService.getInitialTime()
        this.service.updateCharacteristic(
          this.eveChar.LastActivation,
          Math.round(new Date().valueOf() / 1000) - initialTime,
        )
        this.service.updateCharacteristic(
          this.eveChar.TimesOpened,
          this.service.getCharacteristic(this.eveChar.TimesOpened).value + 1,
        )
      }
      const operationTime = newPos === 0
        ? this.operationTimeUp
        : this.operationTimeDown
      await sleep(Math.max((operationTime - 20) * 100, 0))
      if (this.updateKey !== updateKey) {
        return
      }
      if (!this.definedSensor && !(newPos === 1 && this.gateOpen)) {
        this.service.updateCharacteristic(this.hapChar.CurrentDoorState, this.invPos(newPos))
        if (newPos === 1) {
          this.accessory.eveService.addEntry({ status: 1 })
        }
        if (this.enableLogging) {
          this.log(
            '[%s] %s [%s].',
            this.name,
            this.lang.curState,
            this.invPos(newPos) === 0
              ? this.lang.doorOpen
              : this.lang.doorClosed,
          )
        }
      } else if (newPos === 1) {
        this.checkSensorClosed()
      }
    } catch (err) {
      const currentState = this.service.getCharacteristic(this.hapChar.CurrentDoorState)

      // Nobody knows where the door is if the command may have arrived, unless there is
      // a sensor. It is shown as open then, as an open door shown as closed is worse
      const mayBeOpen = err.mayHaveArrived
        && (!this.definedSensor || this.platform.isSensorOpen(this.sensorId))
      if (mayBeOpen) {
        // This ends an earlier movement too, which would show the door as closed later
        this.updateKey = generateRandomString(5)
        this.service.updateCharacteristic(this.hapChar.CurrentDoorState, 0)
        this.platform.saveAccessoryUpdate(this.accessory)
      } else {
        this.inUse = false

        // The door did not move, so stop showing it as moving, unless its state has
        // been updated since
        if (currentState.value === this.invPos(newPos + 2)) {
          this.service.updateCharacteristic(this.hapChar.CurrentDoorState, this.invPos(prevState))
        }
      }

      // The relay does not say where the door is, and would count as a new press
      this.platform.deviceUpdateError(this.accessory, err, !mayBeOpen)
      setTimeout(() => {
        // Unless a new command is under way by now
        if (mayBeOpen && currentState.value === 0) {
          this.inUse = false
        }
        this.service.updateCharacteristic(this.hapChar.TargetDoorState, currentState.value % 2)
      }, 2000)
      this.service.updateCharacteristic(this.hapChar.TargetDoorState, new this.hapErr(-70402))
    }
  }

  // The sensor only says when the door has moved. If it said open and nothing since,
  // the door did not close (it met something, or missed the signal). Left as closing,
  // every new command to close it would be dropped. A sensor that cannot be heard says
  // nothing either way, and then the door stays shown as closing: for a door with one
  // relay a second command to close it would open it. There is no such check after a
  // command to open, as an open door that is shown as closed is worse.
  checkSensorClosed() {
    clearTimeout(this.arrivedTimeout)
    this.arrivedTimeout = setTimeout(() => {
      if (
        this.service.getCharacteristic(this.hapChar.CurrentDoorState).value !== 3
        || !(this.definedSensor
          ? this.platform.isSensorOpen(this.sensorId)
          : this.gateOpen)
      ) {
        return
      }
      this.service.updateCharacteristic(this.hapChar.TargetDoorState, 0)
      this.service.updateCharacteristic(this.hapChar.CurrentDoorState, 0)
      if (this.enableLogging) {
        this.log('[%s] %s [%s].', this.name, this.lang.curState, this.lang.doorOpen)
      }
    }, 5000)
  }

  // Whether the gate is closed, as its motor says
  readDoorState(params) {
    const isClosed = Number(params.doorState) === 0

    // Next to the switch it can be from before a command, so it does not count right
    // after one, and a gate that was told to open is not shown as closed because of it
    if (
      hasProperty(params, 'switch')
      && (this.inUse || (params.updateSource && isClosed && params.switch === 'on'))
    ) {
      return
    }
    this.gateOpen = !isClosed

    // A gate that is not closed can still be opening or closing
    const current = this.service.getCharacteristic(this.hapChar.CurrentDoorState).value
    if (isClosed === (current === 1)) {
      return
    }

    // This ends a movement too, which would show something else later
    this.updateKey = generateRandomString(5)
    clearTimeout(this.arrivedTimeout)
    const newState = isClosed
      ? 1
      : 0
    this.service.updateCharacteristic(this.hapChar.TargetDoorState, newState)
    this.service.updateCharacteristic(this.hapChar.CurrentDoorState, newState)
    this.accessory.eveService.addEntry({ status: newState })
    if (!isClosed) {
      const initialTime = this.accessory.eveService.getInitialTime()
      this.service.updateCharacteristic(
        this.eveChar.LastActivation,
        Math.round(new Date().valueOf() / 1000) - initialTime,
      )
      this.service.updateCharacteristic(
        this.eveChar.TimesOpened,
        this.service.getCharacteristic(this.eveChar.TimesOpened).value + 1,
      )
    }
    this.platform.saveAccessoryUpdate(this.accessory)
    if (params.updateSource && this.enableLogging) {
      this.log(
        '[%s] %s [%s].',
        this.name,
        this.lang.curState,
        isClosed
          ? this.lang.doorClosed
          : this.lang.doorOpen,
      )
    }
  }

  async internalUIUpdate() {
    try {
      // Skip polling if device isn't online
      if (!this.isOnline) {
        return
      }

      // Send the params to request the updates
      if (this.isDualR3) {
        await this.platform.sendDeviceUpdate(this.accessory, {
          uiActive: { outlet: 0, time: 120 },
        })
      } else {
        await this.platform.sendDeviceUpdate(this.accessory, { uiActive: 120 })
      }
    } catch (err) {
      // Suppress errors here
    }
  }

  async externalUpdate(params) {
    try {
      if (this.powerReadings) {
        let logger = false
        let power
        let voltage
        let current
        if (hasProperty(params, 'actPow_00')) {
          power = Number.parseInt(params.actPow_00, 10) / 100
          this.service.updateCharacteristic(this.eveChar.CurrentConsumption, power)
          logger = true
        } else if (hasProperty(params, 'power')) {
          power = Number.parseFloat(params.power)
          this.service.updateCharacteristic(this.eveChar.CurrentConsumption, power)
          logger = true
        }
        if (hasProperty(params, 'voltage_00')) {
          voltage = Number.parseInt(params.voltage_00, 10) / 100
          this.service.updateCharacteristic(this.eveChar.Voltage, voltage)
          logger = true
        } else if (hasProperty(params, 'voltage')) {
          voltage = Number.parseFloat(params.voltage)
          this.service.updateCharacteristic(this.eveChar.Voltage, voltage)
          logger = true
        }
        if (hasProperty(params, 'current_00')) {
          current = Number.parseInt(params.current_00, 10) / 100
          this.service.updateCharacteristic(this.eveChar.ElectricCurrent, current)
          logger = true
        } else if (hasProperty(params, 'current')) {
          current = Number.parseFloat(params.current)
          this.service.updateCharacteristic(this.eveChar.ElectricCurrent, current)
          logger = true
        }
        if (params.updateSource && logger && this.enableLogging) {
          this.log(
            '[%s] %s%s%s.',
            this.name,
            power !== undefined
              ? `${this.lang.curPower} [${power}W]`
              : '',
            voltage !== undefined
              ? ` ${this.lang.curVolt} [${voltage}V]`
              : '',
            current !== undefined
              ? ` ${this.lang.curCurr} [${current}A]`
              : '',
          )
        }
      }

      if (this.hasDoorState && hasProperty(params, 'doorState')) {
        this.readDoorState(params)
      }

      // Once the gate motor has said where the gate is, its relay does not matter
      if (!this.inUse && !this.definedSensor && this.gateOpen === undefined) {
        const prevState = this.invPos(this.service.getCharacteristic(this.hapChar.CurrentDoorState).value)
        const newPos = [0, 2].includes(prevState)
          ? 3
          : 2
        if (this.setup === 'switchMulti' && params.switches?.length >= 2) {
          if (
            params.switches[0].switch === params.switches[1].switch
            || params.switches[prevState % 2].switch === 'on'
          ) {
            return
          }
        } else if (this.setup === 'switchSingle' && params.switch) {
          if (params.switch === 'off') {
            return
          }
        } else {
          return
        }
        this.inUse = true
        const updateKey = generateRandomString(5)
        this.updateKey = updateKey
        this.service.updateCharacteristic(this.hapChar.TargetDoorState, this.invPos(newPos - 2))
        this.service.updateCharacteristic(this.hapChar.CurrentDoorState, this.invPos(newPos))
        this.platform.saveAccessoryUpdate(this.accessory)
        await sleep(2000)
        this.inUse = false
        if (newPos === 2) {
          this.accessory.eveService.addEntry({ status: 0 })
          const initialTime = this.accessory.eveService.getInitialTime()
          this.service.updateCharacteristic(
            this.eveChar.LastActivation,
            Math.round(new Date().valueOf() / 1000) - initialTime,
          )
          this.service.updateCharacteristic(
            this.eveChar.TimesOpened,
            this.service.getCharacteristic(this.eveChar.TimesOpened).value + 1,
          )
        }
        const operationTime = newPos === 2
          ? this.operationTimeUp
          : this.operationTimeDown
        await sleep(Math.max((operationTime - 20) * 100, 0))
        if (this.updateKey !== updateKey) {
          return
        }
        this.service.updateCharacteristic(this.hapChar.CurrentDoorState, this.invPos(newPos - 2))
        if (newPos === 3) {
          this.accessory.eveService.addEntry({ status: 1 })
        }
        if (this.enableLogging) {
          this.log(
            '[%s] %s [%s].',
            this.name,
            this.lang.curState,
            newPos === 2
              ? this.lang.doorOpen
              : this.lang.doorClosed,
          )
        }
      }
    } catch (err) {
      this.inUse = false
      this.platform.deviceUpdateError(this.accessory, err, false)
    }
  }

  destroy() {
    clearInterval(this.intervalPoll)
  }

  markStatus(isOnline) {
    this.isOnline = isOnline
  }
}
