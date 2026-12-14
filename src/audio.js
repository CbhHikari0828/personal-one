// The score and the meadow share the AudioContext clock. Suspending the
// context freezes both without restarting a phrase or layering new voices.
let meadow
let enabled = false

const random = (min, max) => min + (max - min) * Math.random()

function createMeadow() {
  const context = new (window.AudioContext || window.webkitAudioContext)()
  const rate = context.sampleRate

  function gain(destination, value) {
    const node = context.createGain()
    node.gain.value = value
    node.connect(destination)
    return node
  }

  function filter(destination, type, frequency, q = 0.65) {
    const node = context.createBiquadFilter()
    node.type = type
    node.frequency.value = frequency
    node.Q.value = q
    node.connect(destination)
    return node
  }

  const master = gain(context.destination, 0)

  // Independent, progressively darker reflections in each ear.
  const impulse = context.createBuffer(2, Math.ceil(2.6 * rate), rate)
  for (let ear = 0; ear < 2; ear++) {
    const channel = impulse.getChannelData(ear)
    let low = 0
    for (let i = Math.ceil(rate * 0.023); i < channel.length; i++) {
      const t = i / rate
      low += (0.36 / (1 + t)) * (random(-1, 1) - low)
      channel[i] = low * Math.exp(-2.8 * t) * 0.014 * Math.sqrt(48000 / rate)
    }
    for (const delay of [0.028, 0.046, 0.073, 0.092]) {
      channel[Math.floor((delay + random(0, 0.008)) * rate)] += 0.32 * Math.exp(-14 * delay)
    }
  }
  const reverb = context.createConvolver()
  reverb.normalize = false
  reverb.buffer = impulse
  reverb.connect(master)
  const notes = gain(master, 1)
  const birds = gain(master, 1)
  notes.connect(gain(reverb, 0.58))
  birds.connect(gain(reverb, 0.34))

  function place(destination, position) {
    const pan = context.createStereoPanner()
    pan.pan.value = position
    pan.connect(destination)
    return pan
  }

  // Slowly varying low wind and a brighter, quicker rustle above it.
  const noise = context.createBuffer(2, Math.ceil(rate * 8.74), rate)
  for (let c = 0; c < 2; c++) {
    const samples = noise.getChannelData(c)
    for (let i = 0; i < samples.length; i++) samples[i] = random(-1, 1)
  }
  const air = context.createBufferSource()
  air.buffer = noise
  air.loop = true
  const breeze = filter(gain(master, 0.118), 'lowpass', 565)
  const leaves = gain(master, 0.014)
  air.connect(filter(breeze, 'highpass', 95))
  air.connect(filter(filter(leaves, 'lowpass', 4200), 'bandpass', 2300, 0.8))
  air.start()

  function modulate(param, frequency, depth) {
    const wave = context.createOscillator()
    wave.frequency.value = frequency
    wave.connect(gain(param, depth))
    wave.start()
  }
  modulate(breeze.frequency, 0.059, 180)
  modulate(breeze.frequency, 0.167, 92)
  modulate(leaves.gain, 0.059, 0.006)
  modulate(leaves.gain, 0.29, 0.004)
  modulate(leaves.gain, 0.731, 0.002)

  // Each string has its own decay. The detuned unison creates gentle beating.
  function piano(time, semitones, level, bell = false) {
    const hz = 293.665 * 2 ** (semitones / 12)
    const pan = place(notes, random(-0.25, 0.25) + semitones * 0.012)
    const partials = [
      [1, 1, 5.8],
      [1.0024, 0.31, 4.2],
      [2.001, 0.43, 2.7],
      [3.006, 0.16, 1.6],
      [4.013, 0.065, 0.72],
    ]
    if (bell) partials.push([2.71, 0.18, 3.7], [5.42, 0.05, 1.6])
    else {
      // Brief, soft felt attack from filtered noise at a different offset per key.
      const felt = context.createBufferSource()
      felt.buffer = noise
      const touch = gain(pan, 0)
      touch.gain.setValueAtTime(0, time)
      touch.gain.linearRampToValueAtTime(level * 0.58, time + 0.006)
      touch.gain.exponentialRampToValueAtTime(0.00001, time + 0.095)
      felt.connect(filter(touch, 'lowpass', 1000 + hz))
      felt.start(time, random(0, 8), 0.1)
    }
    for (const [ratio, amplitude, duration] of partials) {
      const oscillator = context.createOscillator()
      oscillator.frequency.value = hz * ratio
      const envelope = gain(pan, 0)
      const peak = level * amplitude
      envelope.gain.setValueAtTime(0, time)
      envelope.gain.linearRampToValueAtTime(peak, time + (bell ? 0.024 : 0.012))
      envelope.gain.exponentialRampToValueAtTime(peak * 0.001, time + duration)
      oscillator.connect(envelope)
      oscillator.start(time)
      oscillator.stop(time + duration)
    }
  }

  // Pentatonic fragments above changing bass notes, relative to D4.
  const phrases = [
    [-12, 4, 7, 14, 9],
    [-15, 7, 4, 2, 0],
    [-5, 9, 14, 12, 7],
    [-3, 2, 4, 7, 2],
  ]
  let bar = 0
  function phrase(time) {
    const [bass, ...melody] = phrases[bar++ % phrases.length]
    piano(time, bass, 0.047)
    let next = time + random(0.2, 0.65)
    for (const note of melody) {
      piano(next, note, random(0.031, 0.048))
      next += random(0.8, 1.75)
    }
    if (Math.random() < 0.55) piano(next, melody[1] + 12, 0.013, true)
    return next + random(2.8, 5)
  }

  const song = context.createPeriodicWave(new Float32Array(3), new Float32Array([0, 1, 0.09]))
  function twitter(time) {
    const voice = place(birds, (Math.random() < 0.5 ? -1 : 1) * random(0.3, 0.85))
    const pitch = random(1750, 2650)
    const volume = random(0.008, 0.017)
    // Delay, length, opening pitch, closing pitch and bend for each syllable.
    const call = Math.random() < 0.5
      ? [[0, .19, .8, 1.21, .15], [.2, .14, 1.12, .87, .1], [.43, .22, .87, 1.07, .2]]
      : [[0, .24, .96, 1, .07], [.33, .09, 1.16, .94, .1], [.44, .08, 1.18, .96, .1], [.54, .16, 1.1, .79, .09]]
    for (const [delay, length, from, to, bend] of call) {
      const start = time + delay
      const whistle = context.createOscillator()
      whistle.setPeriodicWave(song)
      const contour = new Float32Array(40)
      for (let i = 0; i < contour.length; i++) {
        const t = i / (contour.length - 1)
        contour[i] = pitch * (from + (to - from) * t + bend * Math.sin(Math.PI * t) + 0.013 * Math.sin(29 * t))
      }
      whistle.frequency.setValueCurveAtTime(contour, start, length)
      const envelope = gain(voice, 0)
      envelope.gain.setValueAtTime(0, start)
      envelope.gain.linearRampToValueAtTime(volume, start + 0.018)
      envelope.gain.exponentialRampToValueAtTime(volume * 0.6, start + length * 0.58)
      envelope.gain.exponentialRampToValueAtTime(0.00001, start + length)
      whistle.connect(envelope)
      whistle.start(start)
      whistle.stop(start + length)
    }
    return time + random(4.8, 11)
  }

  let nextSong = context.currentTime + 0.4
  let nextBird = context.currentTime + 1.9
  let schedule, suspend
  function tick() {
    const now = context.currentTime
    if (nextSong < now + 0.8) nextSong = phrase(Math.max(now + 0.05, nextSong))
    if (nextBird < now + 0.8) nextBird = twitter(Math.max(now + 0.05, nextBird))
  }

  return async function sync() {
    clearTimeout(suspend)
    clearInterval(schedule)
    const play = enabled && !document.hidden
    const now = context.currentTime
    master.gain.setTargetAtTime(play ? 1 : 0, now, play ? 0.18 : 0.035)
    if (play) {
      tick()
      schedule = setInterval(tick, 450)
      await context.resume()
    } else {
      suspend = setTimeout(() => context.suspend(), 190)
    }
  }
}

/** Call in a user gesture. No audio buffers, timers or nodes exist before opt-in. */
export async function setAudio(on) {
  enabled = Boolean(on)
  if (enabled && !meadow) {
    meadow = createMeadow()
    document.addEventListener('visibilitychange', meadow)
  }
  await meadow?.()
}
