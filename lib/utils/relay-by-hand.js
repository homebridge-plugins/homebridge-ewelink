/**
 * A relay that is shown as a heater, cooler, thermostat, humidifier or dehumidifier
 * is turned on and off by the plugin. But somebody can also use its button or the
 * eWeLink app, and it can still be on after a power cut that Homebridge has missed.
 * With a tile that says off, nothing would turn such a relay off again.
 *
 * It can also go off without a command, by hand or in a power cut. It must not come
 * on again by itself then, and the tile must not say that it is still running.
 */

// What a relay says just after a command can be about the time before that
const LATE_UPDATE = 10000

export default class {
  constructor() {
    // Whether the relay, and not HomeKit, was the one that turned the tile on
    this.onByHand = false

    // The last state the plugin has sent, if nobody has changed it by hand since
    this.sent = undefined
    this.sentAt = 0
    this.tileOffAt = 0
  }

  /** Note a command from the plugin. */
  sending(params) {
    this.sent = relayState(params)
    this.sentAt = Date.now()
  }

  /** Note that the tile was turned on or off in HomeKit. */
  tileSet(state) {
    this.onByHand = false
    if (state === 'off') {
      this.tileOffAt = Date.now()
    }
  }

  /**
   * What an update from the device means: 'on' or 'off' when the tile has to follow
   * it, and when the tile stays on, 'running' or 'idle' for a relay that turns out to
   * be on or off.
   */
  read(params, tileState, isRunning) {
    const state = relayState(params)
    if (state === 'off') {
      if (
        tileState !== 'on'
        || !isRunning
        || (this.sent === 'on' && Date.now() - this.sentAt < LATE_UPDATE)
      ) {
        return undefined
      }

      // Without a command to turn it on, this is only news after a restart, or about
      // a command to turn it off at the target
      if (this.sent === 'off' || (!this.sent && !this.onByHand)) {
        return 'idle'
      }
      this.onByHand = false
      return 'off'
    }
    if (state !== 'on') {
      return undefined
    }
    if (tileState === 'on') {
      if (isRunning) {
        return undefined
      }
      this.sent = undefined
      return 'running'
    }
    if (Date.now() - this.tileOffAt < LATE_UPDATE) {
      return undefined
    }
    this.onByHand = true
    this.sent = undefined
    return 'on'
  }
}

function relayState(params) {
  return params.switch ?? params.switches?.find(el => el.outlet === 0)?.switch
}
