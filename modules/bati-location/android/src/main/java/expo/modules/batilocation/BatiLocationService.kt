package expo.modules.batilocation

import android.Manifest
import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import androidx.core.graphics.drawable.IconCompat

/**
 * The tracking loop: `LocationManager` at 1 Hz, inside a foreground service, for as long as an
 * outdoor session lasts. No Google Play Services anywhere in the call graph — see
 * docs/designs/gps-without-google.md.
 *
 * Everything the JS side would have to call back into native for lives here instead: the
 * accuracy and speed rejection, and `distanceTo` against the last *accepted* fix. A filter in JS
 * would leave `distFromPrev` measuring from fixes JS had already thrown away.
 */
class BatiLocationService :
  Service(),
  LocationListener {
  /** The four things the notification can truthfully say. JS supplies the words, localized. */
  private enum class State {
    ACQUIRING,
    TRACKING,
    PAUSED,
    GPS_OFF,
  }

  private val handler = Handler(Looper.getMainLooper())
  private val noFixTimeout = Runnable { onNoFix() }

  /** A restarted service with nobody to talk to is a wake lock with no owner. Two minutes, then out. */
  private val orphanTimeout = Runnable { stopSelf() }

  private var wakeLock: PowerManager.WakeLock? = null
  private var previous: Location? = null

  /**
   * Fixes the filter below threw away since the last one it kept, and why the latest went. A
   * receiver that falls silent and one whose every fix fails our filter look the same from JS,
   * and they call for opposite fixes: the no-fix event says which it was.
   */
  private var rejectedSinceFix = 0
  private var lastRejection: String? = null

  /**
   * Barometric height in metres, smoothed, or null when the phone has no barometer or it has not
   * reported yet. Rides along on every fix rather than being its own event: the reducer measures
   * a climb only on a fix that proved the hero moved, and one stream is one ordering.
   */
  private var baro: Double? = null
  private var pressureAtNs = 0L

  /** When the last reading was accepted, on the clock [freshBaro] reads, whatever the HAL stamps. */
  private var baroAtMs = 0L

  /**
   * Pressure, low-passed with a time constant rather than a fixed alpha, because the sampling
   * period is a hint the sensor HAL is free to ignore. The wake lock above is what keeps a
   * non-wakeup sensor delivering with the screen off.
   *
   * A reading outside what air on Earth weighs is dropped before it reaches the average: one zero
   * from a waking HAL is 44 km of height, and the reducer would credit every metre of it as a
   * climb. `event.accuracy` is not read: some pressure drivers report UNRELIABLE on every sample,
   * having nothing to calibrate, and trusting it would switch the barometer off on those phones.
   */
  private val pressureListener =
    object : SensorEventListener {
      override fun onSensorChanged(event: SensorEvent) {
        val hPa = event.values[0]
        if (hPa !in MIN_PRESSURE_HPA..MAX_PRESSURE_HPA) return
        val height = SensorManager.getAltitude(SensorManager.PRESSURE_STANDARD_ATMOSPHERE, hPa).toDouble()
        val last = baro
        val dt = (event.timestamp - pressureAtNs) / 1e9
        pressureAtNs = event.timestamp
        baroAtMs = SystemClock.elapsedRealtime()
        baro = if (last == null || dt <= 0) height else last + (height - last) * dt / (PRESSURE_SMOOTHING_S + dt)
      }

      override fun onAccuracyChanged(
        sensor: Sensor?,
        accuracy: Int,
      ) {}
    }
  private var tracking = false
  private var state = State.ACQUIRING

  private var title = ""

  /**
   * The channel's name in Settings, localized by JS. Empty on the START_STICKY replay: the channel
   * the last start named is then left as it is, rather than renamed to the quest's title.
   */
  private var channelName = ""

  /** The accent as `#RRGGBB`, or empty: then the system's own tint. Never colorized, which blocks promotion. */
  private var accent = ""
  private var acquiringText = ""
  private var trackingText = ""
  private var pausedText = ""
  private var gpsOffText = ""
  private var reachedText = ""

  /**
   * The word on the notification's one button, or empty when JS gave none - a service restarted
   * by the OS has no words of its own, and must not offer a way out it cannot see through.
   */
  private var finishText = ""

  /**
   * The button's other half. Registered for the life of the service and never exported: the
   * PendingIntent below names this package, so nothing outside it can end a hero's walk.
   */
  private val finishReceiver =
    object : BroadcastReceiver() {
      override fun onReceive(
        context: Context?,
        intent: Intent?,
      ) {
        if (intent?.action == ACTION_DISMISSED) promotionDismissed = true else onFinishRequested()
      }
    }

  /**
   * Sticky, and deliberately not a fifth [State]: `state` is reassigned by every GPS fix, so a
   * state value would be overwritten by the very next one. Once the goal is met the notification
   * must keep saying so even as the hero keeps walking (state flips back to TRACKING) or later
   * pauses (state flips to PAUSED) - the same precedence the JS side's `ExpeditionPanel` already
   * gives a met goal over moving or paused. Never cleared before [onDestroy]: a session has one
   * goal, met at most once.
   */
  @Volatile
  private var reached = false

  /**
   * The one line the hero reads without unlocking, pushed from JS.
   *
   * Native never computes it. The distance the notification shows has to be the distance the
   * panel and the recap show, and that is the reducer's, not a sum of every fix the service
   * accepted — those two numbers are different on purpose (see `src/gps/track.ts`), and a
   * notification quoting the second one would be the app disagreeing with itself in the one
   * place the hero cannot check.
   */
  @Volatile
  private var progressText = ""

  /**
   * When the chronometer started, in wall-clock milliseconds, or 0 before JS has said how long the
   * hero has been out. Re-based by every [setProgress]: the recorded duration is JS's, and a
   * chronometer counting from the service's own start would disagree with the panel after a pause.
   */
  @Volatile
  private var chronometerBase = 0L

  /** The same duration as a clock, for the line a paused chronometer can no longer carry. */
  @Volatile
  private var clockText = ""

  /** The figure for the status-bar chip of a promoted notification, e.g. "3.2 km". */
  @Volatile
  private var shortText = ""

  /** The outing goal met so far, 0 to 100, or -1 when the quest has none. */
  @Volatile
  private var goalPercent = -1

  /**
   * Set when the hero swipes the notification away: it is not promoted again, so a dismissal is
   * honoured for the rest of the outing.
   */
  @Volatile
  private var promotionDismissed = false

  private var maxSpeed = 8f

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    // The label survives process death; the session's own localized strings do not, so the
    // orphan restart below still has something honest to put in a notification.
    title = applicationInfo.loadLabel(packageManager).toString()
    running = this
    ContextCompat.registerReceiver(
      this,
      finishReceiver,
      IntentFilter().apply {
        addAction(ACTION_FINISH)
        addAction(ACTION_DISMISSED)
      },
      ContextCompat.RECEIVER_NOT_EXPORTED,
    )
  }

  override fun onStartCommand(
    intent: Intent?,
    flags: Int,
    startId: Int,
  ): Int {
    // A null intent is the OS replaying START_STICKY after the process died. Nothing in JS asked
    // for it, and this build buffers nothing, so it must not spend GPS or a wake lock on it.
    if (intent == null) awaitConsumer() else startTracking(intent)
    return START_STICKY
  }

  private fun startTracking(intent: Intent) {
    handler.removeCallbacks(orphanTimeout)
    readOptions(intent)
    promotionDismissed = false

    // Android 14+ throws SecurityException out of startForeground itself for a location-type
    // service without the grant, and a throw in onStartCommand is a crash rather than an error
    // path. The module checks too; the grant can be revoked between the two.
    if (!hasLocationPermission(this)) {
      fail(ERROR_PERMISSION, "ACCESS_FINE_LOCATION is not granted")
      return
    }

    val manager = getSystemService(Context.LOCATION_SERVICE) as? LocationManager
    if (manager == null || !manager.allProviders.contains(LocationManager.GPS_PROVIDER)) {
      fail(ERROR_NO_PROVIDER, "this device exposes no GPS provider")
      return
    }

    // A second start() replaces the first rather than stacking a listener.
    manager.removeUpdates(this)
    previous = null
    rejectedSinceFix = 0
    lastRejection = null
    state = if (manager.isProviderEnabled(LocationManager.GPS_PROVIDER)) State.ACQUIRING else State.GPS_OFF

    if (!enterForeground()) return
    acquireWakeLock()

    try {
      manager.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000L, 0f, this)
    } catch (error: SecurityException) {
      fail(ERROR_PERMISSION, error.message ?: "location updates refused")
      return
    }
    tracking = true
    listenToPressure()
    emit(EVENT_PROVIDER, mapOf("enabled" to (state != State.GPS_OFF)))
  }

  /**
   * The height to send with a fix, or null once the sensor has gone quiet: a stalled barometer
   * repeating its last value would freeze the climb for the rest of the walk, and null hands it
   * back to GPS instead.
   */
  private fun freshBaro(): Double? = baro?.takeIf { SystemClock.elapsedRealtime() - baroAtMs <= BARO_STALE_MS }

  /** No barometer is the common case on a cheap phone, and not an error: the climb falls back to GPS. */
  private fun listenToPressure() {
    val sensors = getSystemService(Context.SENSOR_SERVICE) as? SensorManager ?: return
    sensors.unregisterListener(pressureListener)
    baro = null
    val pressure = sensors.getDefaultSensor(Sensor.TYPE_PRESSURE) ?: return
    sensors.registerListener(pressureListener, pressure, PRESSURE_PERIOD_US, handler)
  }

  /**
   * The START_STICKY restart path. The service wears a notification because the restart carries
   * the foreground obligation with it, and does nothing else: no GPS, no wake lock. If a session
   * claims it with start() the timeout is cancelled; otherwise it stops itself. JS picks the
   * session back up through the orphan-resume rule, not through this process.
   */
  private fun awaitConsumer() {
    if (tracking) return
    if (!hasLocationPermission(this)) {
      stopSelf()
      return
    }
    // The one string this module owns: the session's own localized words died with the process,
    // so an empty, unswipeable notification is what the hero would otherwise read for two minutes.
    //
    // Both lines go in *before* enterForeground(), because that call builds and posts the
    // notification once and nothing on this path ever refreshes it: `state` is assigned rather
    // than passed through setState(), which is the only thing that renotifies. Written the other
    // way round, as it first was, the strings below exist and are never seen.
    pausedText = getString(R.string.bati_location_interrupted)
    state = State.PAUSED
    if (!enterForeground()) {
      stopSelf()
      return
    }
    handler.postDelayed(orphanTimeout, ORPHAN_TIMEOUT_MS)
  }

  private fun readOptions(intent: Intent) {
    title = intent.getStringExtra(EXTRA_TITLE)?.ifEmpty { null } ?: title
    channelName = intent.getStringExtra(EXTRA_CHANNEL).orEmpty()
    accent = intent.getStringExtra(EXTRA_COLOR).orEmpty()
    acquiringText = intent.getStringExtra(EXTRA_ACQUIRING).orEmpty()
    trackingText = intent.getStringExtra(EXTRA_TRACKING).orEmpty()
    pausedText = intent.getStringExtra(EXTRA_PAUSED).orEmpty()
    gpsOffText = intent.getStringExtra(EXTRA_GPS_OFF).orEmpty()
    reachedText = intent.getStringExtra(EXTRA_REACHED).orEmpty()
    finishText = intent.getStringExtra(EXTRA_FINISH).orEmpty()
    maxSpeed = intent.getFloatExtra(EXTRA_MAX_SPEED, maxSpeed)
  }

  override fun onLocationChanged(location: Location) {
    // An unmeasured fix cannot be filtered, and this filter is the only thing between a bad
    // receiver and a distance nobody ran.
    val rejection =
      when {
        !location.hasAccuracy() || location.accuracy > MAX_ACCURACY_M -> REJECTED_ACCURACY
        location.hasSpeed() && location.speed > maxSpeed -> REJECTED_SPEED
        else -> null
      }
    if (rejection != null) {
      rejectedSinceFix += 1
      lastRejection = rejection
      return
    }
    rejectedSinceFix = 0
    lastRejection = null

    val distFromPrev = previous?.distanceTo(location) ?: 0f
    previous = location
    armNoFixTimeout()
    setState(State.TRACKING)

    emit(
      EVENT_LOCATION,
      mapOf(
        "t" to location.time.toDouble(),
        "lat" to location.latitude,
        "lon" to location.longitude,
        "ele" to if (location.hasAltitude()) location.altitude else null,
        "baro" to freshBaro(),
        "acc" to location.accuracy.toDouble(),
        "speed" to if (location.hasSpeed()) location.speed.toDouble() else null,
        "distFromPrev" to distFromPrev.toDouble(),
      ),
    )
  }

  // Empty, and it has to exist: the default implementation only arrived in API 30, so on API 24
  // to 29 this is an abstract framework method and its absence is an AbstractMethodError on the
  // main thread the first time the provider changes state mid-walk. Not dead code.
  @Deprecated("Deprecated in Java")
  override fun onStatusChanged(
    provider: String?,
    status: Int,
    extras: Bundle?,
  ) {}

  override fun onProviderDisabled(provider: String) {
    if (provider != LocationManager.GPS_PROVIDER) return
    // The silence is explained; a no-fix event on top of it would say the same thing twice.
    handler.removeCallbacks(noFixTimeout)
    setState(State.GPS_OFF)
    emit(EVENT_PROVIDER, mapOf("enabled" to false))
  }

  override fun onProviderEnabled(provider: String) {
    if (provider != LocationManager.GPS_PROVIDER) return
    setState(State.ACQUIRING)
    emit(EVENT_PROVIDER, mapOf("enabled" to true))
  }

  /**
   * Armed by the first accepted fix and never before it: cold time-to-first-fix on a ROM with no
   * SUPL or PSDS assistance runs into minutes, and a timeout during warm-up would paint "GPS off"
   * over a receiver that is merely starting.
   */
  private fun armNoFixTimeout() {
    handler.removeCallbacks(noFixTimeout)
    handler.postDelayed(noFixTimeout, NO_FIX_TIMEOUT_MS)
  }

  private fun onNoFix() {
    setState(State.PAUSED)
    emit(
      EVENT_NO_FIX,
      mapOf(
        "sinceLastFixMs" to NO_FIX_TIMEOUT_MS.toDouble(),
        "rejected" to rejectedSinceFix.toDouble(),
        "reason" to lastRejection,
      ),
    )
  }

  private fun setState(next: State) {
    if (state == next) return
    state = next
    renotify()
  }

  private fun renotify() {
    // Dropped without POST_NOTIFICATIONS on API 33+, which costs the text and not the tracking.
    getSystemService(NotificationManager::class.java)?.notify(NOTIFICATION_ID, notification())
  }

  private fun enterForeground(): Boolean =
    try {
      ensureChannel()
      ServiceCompat.startForeground(
        this,
        NOTIFICATION_ID,
        notification(),
        ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION,
      )
      true
    } catch (error: RuntimeException) {
      // ForegroundServiceStartNotAllowedException (API 31+) and SecurityException (API 34+) both
      // land here, and both mean the same thing to the session: no tracking today.
      fail(ERROR_FOREGROUND, error.message ?: error.javaClass.simpleName)
      false
    }

  private fun ensureChannel() {
    val manager = getSystemService(NotificationManager::class.java)
    // Replay after an OS restart: JS gave no name, and the channel the last outing named stays.
    if (manager == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    if (channelName.isEmpty() && manager.getNotificationChannel(CHANNEL_ID) != null) return
    // Recreating with the same id renames rather than duplicates, so the channel follows the app
    // language. The name is the channel's own ("Outings in progress"), never the quest's title.
    val name = channelName.ifEmpty { applicationInfo.loadLabel(packageManager).toString() }
    val channel = NotificationChannel(CHANNEL_ID, name, NotificationManager.IMPORTANCE_LOW)
    channel.setShowBadge(false)
    manager.createNotificationChannel(channel)
  }

  private fun notification(): Notification {
    // Once the goal is met, the reached word replaces the state word outright rather than sitting
    // beside it - the JS side used to prepend its own "goal reached" onto the same progress
    // figure this line already carries, which said the state twice: "On the road · Goal reached
    // · 591 m". One state word, one figure.
    val text =
      if (reached) {
        reachedText
      } else {
        when (state) {
          State.ACQUIRING -> acquiringText
          State.TRACKING -> trackingText
          State.PAUSED -> pausedText
          State.GPS_OFF -> gpsOffText
        }
      }
    // "On the road" alone never changed once a walk had started, so the notification said the
    // same four words for an hour. The ground covered is the only thing about it that moves.
    // The system draws the running clock in the header; a paused outing (or one JS has not timed
    // yet) has no chronometer to draw, so the duration moves into the text and stays still.
    val chronometer = state != State.PAUSED && chronometerBase != 0L
    val parts = listOf(text, if (chronometer) "" else clockText, progressText).filter { it.isNotEmpty() }
    val line = parts.joinToString(" \u00b7 ")
    val builder =
      NotificationCompat
        .Builder(this, CHANNEL_ID)
        .setSmallIcon(R.drawable.ic_stat_bati)
        .setContentTitle(title)
        .setContentText(line)
        .setContentIntent(launchIntent())
        .setDeleteIntent(dismissIntent())
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setCategory(NotificationCompat.CATEGORY_WORKOUT)
        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
    val color = runCatching { Color.parseColor(accent) }.getOrNull()
    if (color != null) builder.setColor(color)
    if (chronometer) builder.setWhen(chronometerBase).setShowWhen(true).setUsesChronometer(true)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.BAKLAVA && !promotionDismissed) promote(builder, color)
    // The only way out that works through a locked screen, which is where a walk actually ends:
    // the hero reads the line, the thumb is already on the notification, and the app never has
    // to be reopened. No icon on purpose - a notification action shows its label, and the icon
    // is ignored on every surface this app reaches.
    if (finishText.isNotEmpty()) builder.addAction(0, finishText, finishIntent())
    return builder.build()
  }

  /**
   * Live Update (API 36): the status-bar chip carries [shortText], and a quest with a goal gets a
   * progress bar toward it, with a mark at the halfway point and the tower as the tracker.
   */
  private fun promote(
    builder: NotificationCompat.Builder,
    color: Int?,
  ) {
    builder.setRequestPromotedOngoing(true)
    if (shortText.isNotEmpty()) builder.setShortCriticalText(shortText)
    if (goalPercent < 0) return
    val half = NotificationCompat.ProgressStyle.Point(GOAL_MAX / 2)
    if (color != null) half.setColor(color)
    builder.setStyle(
      NotificationCompat
        .ProgressStyle()
        .setProgressSegments(listOf(NotificationCompat.ProgressStyle.Segment(GOAL_MAX)))
        .setProgressPoints(listOf(half))
        .setProgress(goalPercent)
        .setProgressTrackerIcon(IconCompat.createWithResource(this, R.drawable.ic_stat_bati)),
    )
  }

  /** Swiped away: the receiver above stops promoting. Immutable, and addressed to this package alone. */
  private fun dismissIntent(): PendingIntent =
    PendingIntent.getBroadcast(
      this,
      2,
      Intent(ACTION_DISMISSED).setPackage(packageName),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

  /**
   * Broadcast rather than an activity: tapping the body of this notification already reopens the
   * session, and finishing must not have to. Immutable, and addressed to this package alone.
   */
  private fun finishIntent(): PendingIntent =
    PendingIntent.getBroadcast(
      this,
      1,
      Intent(ACTION_FINISH).setPackage(packageName),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

  /**
   * The button was pressed. Who ends the walk depends on who is still alive.
   *
   * With a JS runtime listening, it ends it: the duration, the XP and the row in the journal are
   * its business, and the one thing this side must never do is write game state. With none - the
   * OS took the process and left the service - there is nobody to tell, so the service takes
   * itself and its notification down rather than holding a wake lock over a walk that is over.
   * The points are already on disk, and the recovery card is what concludes the walk at the next
   * launch (see docs/designs/outing-doors.md, decision 2 of 03/09).
   */
  private fun onFinishRequested() {
    if (emitter != null) {
      emit(EVENT_FINISH, emptyMap())
      return
    }
    stopSelf()
  }

  /** Tapping the one notification that says the phone is tracking should return to the session. */
  private fun launchIntent(): PendingIntent? {
    val intent = packageManager.getLaunchIntentForPackage(packageName) ?: return null
    return PendingIntent.getActivity(
      this,
      0,
      intent,
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
  }

  // Held with no timeout on purpose: the session decides when it ends, and Doze during a long
  // climb is exactly what puts a hole in the trace. onDestroy is the release, and the orphan
  // timeout above is what keeps a forgotten service from holding it overnight.
  @SuppressLint("WakelockTimeout")
  private fun acquireWakeLock() {
    if (wakeLock != null) return
    val power = getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return
    wakeLock = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, WAKE_LOCK_TAG).apply { acquire() }
  }

  private fun fail(
    code: String,
    message: String,
  ) {
    emit(EVENT_ERROR, mapOf("code" to code, "message" to message))
    stopSelf()
  }

  private fun emit(
    event: String,
    body: Map<String, Any?>,
  ) {
    emitter?.invoke(event, body)
  }

  override fun onDestroy() {
    // Identity-checked: begin() stops then starts, and a late onDestroy from the outgoing
    // instance would otherwise null out its replacement and freeze the notification for the walk.
    if (running === this) running = null
    unregisterReceiver(finishReceiver)
    progressText = ""
    finishText = ""
    reached = false
    handler.removeCallbacksAndMessages(null)
    (getSystemService(Context.LOCATION_SERVICE) as? LocationManager)?.removeUpdates(this)
    (getSystemService(Context.SENSOR_SERVICE) as? SensorManager)?.unregisterListener(pressureListener)
    tracking = false
    wakeLock?.takeIf { it.isHeld }?.release()
    wakeLock = null
    super.onDestroy()
  }

  companion object {
    /**
     * The JS consumer, set by the module for as long as a JS runtime exists and cleared when it
     * goes. Null is how the service knows an OS restart brought it back with nobody listening.
     */
    @Volatile
    @JvmStatic
    var emitter: ((String, Map<String, Any?>) -> Unit)? = null

    /** The live service, so JS can move the one line the notification shows. Null when stopped. */
    @Volatile
    @JvmStatic
    var running: BatiLocationService? = null

    const val EVENT_LOCATION = "onLocation"
    const val EVENT_PROVIDER = "onProviderEnabled"
    const val EVENT_NO_FIX = "onNoFixTimeout"
    const val EVENT_ERROR = "onError"

    /** The hero pressed "Finish" on the notification. No body: there is nothing to say but this. */
    const val EVENT_FINISH = "onFinishRequested"

    const val REJECTED_ACCURACY = "accuracy"
    const val REJECTED_SPEED = "speed"

    const val ERROR_PERMISSION = "permission"
    const val ERROR_NO_PROVIDER = "provider-missing"
    const val ERROR_FOREGROUND = "foreground-denied"

    const val EXTRA_TITLE = "title"
    const val EXTRA_ACQUIRING = "acquiring"
    const val EXTRA_TRACKING = "tracking"
    const val EXTRA_PAUSED = "paused"
    const val EXTRA_GPS_OFF = "gpsOff"
    const val EXTRA_REACHED = "reached"
    const val EXTRA_FINISH = "finish"
    const val EXTRA_CHANNEL = "channel"
    const val EXTRA_COLOR = "color"
    const val EXTRA_MAX_SPEED = "maxSpeedMs"

    /** Namespaced and package-local: an implicit action is still an action somebody else can send. */
    private const val ACTION_FINISH = "expo.modules.batilocation.FINISH"
    private const val ACTION_DISMISSED = "expo.modules.batilocation.DISMISSED"

    /** The progress bar's length: one segment of a hundred, so a percentage is the position. */
    private const val GOAL_MAX = 100

    /** A re-base closer than this is the same chronometer: JS pushes on a clock, not on a change. */
    private const val REBASE_TOLERANCE_MS = 2_000L

    private const val CHANNEL_ID = "bati-location"
    private const val NOTIFICATION_ID = 4711
    private const val WAKE_LOCK_TAG = "bati:location"
    private const val ORPHAN_TIMEOUT_MS = 2 * 60 * 1000L

    /**
     * Metres: above this a fix is dropped before it can become the anchor of the next distance.
     * And milliseconds of silence after the first fix before the session is told the signal is
     * gone. Constants rather than start() options: no caller ever passed anything else, and the
     * same two numbers spelled in a Record, a service field and a JSDoc line drift apart.
     */
    private const val MAX_ACCURACY_M = 50f
    private const val NO_FIX_TIMEOUT_MS = 30_000L

    /**
     * One reading a second asked for, and a few seconds of smoothing: enough to swallow a gust or a
     * pocket being zipped, short enough that a climb still lands within the step it is walked in.
     */
    private const val PRESSURE_PERIOD_US = 1_000_000
    private const val PRESSURE_SMOOTHING_S = 3.0

    /** Ten requested periods: a HAL that batches is late, one that has stopped is not coming. */
    private const val BARO_STALE_MS = 10_000L

    /** Hectopascals: the summit of Everest is about 310 and the Dead Sea shore about 1070. */
    private const val MIN_PRESSURE_HPA = 300f
    private const val MAX_PRESSURE_HPA = 1100f

    /**
     * Move the notification's second half. A no-op when nothing is running, which is what makes
     * it safe to call from a JS flush that raced the hero tapping Done.
     */
    @JvmStatic
    fun setProgress(
      text: String,
      clock: String,
      elapsedSeconds: Double,
      shortText: String,
      goalPercent: Int,
    ) {
      val service = running ?: return
      val base = System.currentTimeMillis() - (elapsedSeconds * 1000).toLong()
      // The base moves with every push, so equal text alone must not swallow it: a pause shifts
      // the recorded duration without changing a word on the line.
      val sameWords =
        service.progressText == text && service.clockText == clock && service.shortText == shortText
      val sameBase =
        service.chronometerBase != 0L && kotlin.math.abs(service.chronometerBase - base) < REBASE_TOLERANCE_MS
      if (sameWords && sameBase && service.goalPercent == goalPercent) return
      service.progressText = text
      service.clockText = clock
      service.chronometerBase = base
      service.shortText = shortText
      service.goalPercent = goalPercent
      service.renotify()
    }

    /**
     * Flip the sticky reached flag and re-notify. A no-op when nothing is running, same as
     * [setProgress], which is what makes it safe to call from a fix handler that raced the hero
     * tapping Done - and a no-op when the flag is already set, since a goal is only ever reached
     * once per session.
     */
    @JvmStatic
    fun setReached() {
      val service = running ?: return
      if (service.reached) return
      service.reached = true
      service.renotify()
    }

    /**
     * One implementation for both callers: the module refuses to start without it, the service
     * refuses to go foreground without it, and Android 14+ crashes a location-type service that
     * skips the question.
     */
    @JvmStatic
    fun hasLocationPermission(context: Context): Boolean =
      ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) ==
        PackageManager.PERMISSION_GRANTED
  }
}
