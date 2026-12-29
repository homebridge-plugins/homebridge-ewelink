import platformConsts from '../../utils/constants.js'
import { generateRandomString, hasProperty, sleep } from '../../utils/functions.js'

export default class {
  constructor(platform, accessory) {
    // Set up variables from the platform
    this.eveChar = platform.eveChar
    this.hapChar = platform.api.hap.Characteristic
    this.hapErr = platform.api.hap.HapStatusError
    this.hapServ = platform.api.hap.Service
    this.lang = platform.lang
    this.log = platform.log
    this.platform = platform

    // Set up variables from the accessory
    this.name = accessory.displayName
    this.accessory = accessory

    // Initially set the online flag as true (to be then updated as false if necessary)
    this.isOnline = true

    // Set up custom variables for this device type
    const deviceConf = platform.rfSubdevices[accessory.context.hbDeviceId] || {}
    this.operationTimeUp = deviceConf.operationTime || platformConsts.defaultValues.operationTime
    this.operationTimeDown = deviceConf.operationTimeDown || this.operationTimeUp;
    [this.chOpen, this.chStop, this.chClose] = Object.keys(this.accessory.context.buttons)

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

    // If the accessory has a door service (from an old simulation) then remove it
    if (this.accessory.getService(this.hapServ.Door)) {
      this.accessory.removeService(this.accessory.getService(this.hapServ.Door))
    }

    // If the accessory has a window service (from an old simulation) then remove it
    if (this.accessory.getService(this.hapServ.Window)) {
      this.accessory.removeService(this.accessory.getService(this.hapServ.Window))
    }

    // Remove old switch services from before the simulation was configured
    this.accessory.services
      .filter(el => el.constructor.name === 'Switch')
      .forEach(el => this.accessory.removeService(el))

    // Set up the accessory with default positions when added the first time
    if (!hasProperty(this.accessory.context, 'cacheCurrentPosition')) {
      this.accessory.context.cacheCurrentPosition = 0
      this.accessory.context.cachePositionState = 2
      this.accessory.context.cacheTargetPosition = 0
    }

    // Add the window covering service if it doesn't already exist
    this.service = this.accessory.getService(this.hapServ.WindowCovering)
    if (!this.service) {
      this.service = this.accessory.addService(this.hapServ.WindowCovering)
      this.service.updateCharacteristic(this.hapChar.CurrentPosition, 0)
      this.service.updateCharacteristic(this.hapChar.TargetPosition, 0)
      this.service.updateCharacteristic(this.hapChar.PositionState, 2)
    }

    // Add the set handler to the target position characteristic
    this.service.getCharacteristic(this.hapChar.TargetPosition).onSet((value) => {
      // We don't use await as we want the callback to be run straight away
      this.internalPositionUpdate(value)
    })

    // Add the get handlers only if the user hasn't disabled the disableNoResponse setting
    if (!platform.config.disableNoResponse) {
      this.service.getCharacteristic(this.hapChar.CurrentPosition).onGet(() => {
        if (!this.isOnline) {
          throw new this.hapErr(-70402)
        }
        return this.service.getCharacteristic(this.hapChar.CurrentPosition).value
      })
      this.service.getCharacteristic(this.hapChar.TargetPosition).onGet(() => {
        if (!this.isOnline) {
          throw new this.hapErr(-70402)
        }
        return this.service.getCharacteristic(this.hapChar.TargetPosition).value
      })
    }

    // Output the customised options to the log
    const normalLogging = this.enableLogging ? 'standard' : 'disable'
    const opts = JSON.stringify({
      logging: this.enableDebugLogging ? 'debug' : normalLogging,
      operationTime: this.operationTimeUp,
      operationTimeDown: this.operationTimeDown,
    })
    this.log('[%s] %s %s.', this.name, this.lang.devInitOpts, opts)
  }

  async internalPositionUpdate(value) {
    const earlierKey = this.updateKey
    const updateKey = generateRandomString(5)
    let hasArrived = false
    try {
      let prevPosition = this.accessory.context.cacheCurrentPosition
      const prevState = this.accessory.context.cachePositionState

      // While it moves, the saved position is still the one where the movement started
      if (prevState === 2 && value === prevPosition) {
        return
      }
      const params = { cmd: 'transmit' }
      const decisecondsPerPercentUp = this.operationTimeUp / 100
      const decisecondsPerPercentDown = this.operationTimeDown / 100
      this.updateKey = updateKey
      if (prevState !== 2) {
        // The full travel time is in tenths of a second, so the part already
        // travelled is the time since the start divided by it
        const elapsedDeciseconds = Math.floor(Date.now() / 100) - this.accessory.context.cacheLastStartTime
        const fullTravelTime = prevState === 0
          ? this.operationTimeDown
          : this.operationTimeUp
        const travelledPercent = Math.floor(elapsedDeciseconds * 100 / fullTravelTime)
        prevPosition += prevState === 0
          ? -travelledPercent
          : travelledPercent
        prevPosition = Math.min(Math.max(prevPosition, 0), 100)
        this.service.updateCharacteristic(this.hapChar.CurrentPosition, prevPosition)
      }
      const diffPosition = value - prevPosition
      if (diffPosition === 0) {
        // Already where it should be. Unlike a wired motor, nothing has told this
        // one to stop yet, so it would carry on to the end of its travel
        params.rfChl = Number.parseInt(this.chStop, 10)
        await this.platform.sendDeviceUpdate(this.accessory, params)
        hasArrived = true
        this.accessory.context.cacheCurrentPosition = value
        this.accessory.context.cacheTargetPosition = value
        this.accessory.context.cachePositionState = 2
        this.service.updateCharacteristic(this.hapChar.PositionState, 2)
        return
      }
      const setToMoveUp = diffPosition > 0
      let decisecondsToMove
      if (setToMoveUp) {
        decisecondsToMove = Math.round(Math.abs(diffPosition) * decisecondsPerPercentUp)
        params.rfChl = Number.parseInt(this.chOpen, 10)
      } else {
        decisecondsToMove = Math.round(Math.abs(diffPosition) * decisecondsPerPercentDown)
        params.rfChl = Number.parseInt(this.chClose, 10)
      }

      // temp extra debug logging
      this.log(
        '[%s] from %s% to %s% - moving %s for %s seconds',
        this.name,
        prevPosition,
        value,
        setToMoveUp ? 'up' : 'down',
        decisecondsToMove / 10,
      )

      // Send the update
      await this.platform.sendDeviceUpdate(this.accessory, params)
      hasArrived = true
      this.accessory.context.cacheCurrentPosition = prevPosition
      this.accessory.context.cacheTargetPosition = value
      this.accessory.context.cachePositionState = setToMoveUp ? 1 : 0
      this.accessory.context.cacheLastStartTime = Math.floor(Date.now() / 100)
      await sleep(decisecondsToMove * 100)
      if (this.updateKey !== updateKey) {
        return
      }
      params.rfChl = Number.parseInt(this.chStop, 10)
      await this.platform.sendDeviceUpdate(this.accessory, params)
      this.service.updateCharacteristic(this.hapChar.PositionState, 2)
      this.service.updateCharacteristic(this.hapChar.CurrentPosition, value)
      this.accessory.context.cachePositionState = 2
      this.accessory.context.cacheCurrentPosition = value
      if (this.enableLogging) {
        this.log('[%s] %s [%s%]', this.name, this.lang.curPos, value)
      }
    } catch (err) {
      // An earlier movement goes on when this command did not arrive, and still has to be
      // stopped at its own target
      if (!hasArrived && this.updateKey === updateKey) {
        this.updateKey = earlierKey
      }
      this.platform.deviceUpdateError(this.accessory, err, true)
      setTimeout(() => {
        this.service.updateCharacteristic(
          this.hapChar.TargetPosition,
          this.accessory.context.cacheTargetPosition,
        )
      }, 2000)
      this.service.updateCharacteristic(this.hapChar.TargetPosition, new this.hapErr(-70402))
    }
  }

  markStatus(isOnline) {
    this.isOnline = isOnline
  }
}
