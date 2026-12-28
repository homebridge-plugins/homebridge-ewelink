// The run timer of a valve. It is kept on the valve's service, as an accessory
// can have more than one valve.

// How long to wait before closing a valve again when that has failed, in seconds
const CLOSE_RETRY_TIME = 60

function stopValveTimer(service) {
  clearTimeout(service.timer)
  clearInterval(service.updateInterval)
}

function clearValveTimer(service, hapChar) {
  stopValveTimer(service)
  service.updateCharacteristic(hapChar.RemainingDuration, 0)
}

function startValveTimer(service, hapChar, duration, onFinish) {
  // An older timer left running would close the valve early
  stopValveTimer(service)
  service.updateCharacteristic(hapChar.RemainingDuration, duration)

  // Set a new timer
  const endTime = Date.now() + duration * 1000
  service.timer = setTimeout(() => {
    clearValveTimer(service, hapChar)
    onFinish()
  }, duration * 1000)

  // Start a periodic update of the remaining duration
  service.updateInterval = setInterval(() => {
    const remaining = Math.round((endTime - Date.now()) / 1000)
    if (remaining > 0) {
      service.updateCharacteristic(hapChar.RemainingDuration, remaining)
    }
  }, 1000)
}

// How long an open valve still has to run after a restart, in seconds
function remainingTime(service, hapChar) {
  return service.getCharacteristic(hapChar.RemainingDuration).value
    || service.getCharacteristic(hapChar.SetDuration).value
}

export { clearValveTimer, CLOSE_RETRY_TIME, remainingTime, startValveTimer, stopValveTimer }
