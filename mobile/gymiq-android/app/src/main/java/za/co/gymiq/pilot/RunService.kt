package za.co.gymiq.pilot

import android.annotation.SuppressLint
import android.app.*
import android.content.Intent
import android.location.*
import android.os.Bundle
import android.os.Looper
import org.json.JSONArray
import org.json.JSONObject

// All access is on the application main thread. The queue also covers suspended WebView timers.
internal object RunBuffer {
    var session: String? = null
        private set
    private val fixes = ArrayDeque<JSONObject>()

    private var sequence = 0L
    private var delivered = 0L

    fun begin(id: String) {
        sequence = 0
        delivered = 0
        fixes.clear()
        session = id
    }
    fun clear() { session = null; fixes.clear() }
    fun add(id: String, fix: Location) {
        if (session != id || !fix.hasAccuracy()) return
        if (fixes.size >= 18000) fixes.removeFirst()
        fixes.addLast(JSONObject().put("seq",++sequence)
            .put("receivedAt",System.currentTimeMillis()).put("latitude",fix.latitude).put("longitude",fix.longitude)
            .put("accuracy",fix.accuracy.toDouble()).put("timestamp",fix.time).apply {
                if(fix.hasAltitude() && fix.hasVerticalAccuracy()){
                    put("altitude",fix.altitude)
                    put("altitudeAccuracy",fix.verticalAccuracyMeters.toDouble())
                }
            })
    }
    // Keep an unconfirmed page available if WebView sleeps or loses the reply.
    fun page(id: String, ack: Long): JSONArray? {
        if (session != id || ack < 0 || ack > delivered) return null
        while (fixes.isNotEmpty() && fixes.first().getLong("seq") <= ack) fixes.removeFirst()
        return JSONArray().apply {
            for (fix in fixes) {
                put(fix)
                delivered = maxOf(delivered,fix.getLong("seq"))
                if (length() == 300) break
            }
        }
    }

    // Older cached web clients still consume a page in a single request.
    fun drain(id: String): JSONArray? {
        if(session != id) return null
        return JSONArray().apply { repeat(minOf(300,fixes.size)) { put(fixes.removeFirst()) } }
    }
}

class RunService: Service(), LocationListener {
    private lateinit var manager: LocationManager
    private var recording: String? = null
    override fun onBind(intent:Intent?) = null
    @SuppressLint("MissingPermission")
    override fun onStartCommand(intent:Intent?, flags:Int, startId:Int):Int {
        val token=intent?.getStringExtra("session")
        if(intent?.action=="stop") {
            if(token==recording) { RunBuffer.clear(); stopSelf() }
            return START_NOT_STICKY
        }
        if(token==null || token!=RunBuffer.session) {
            if(recording==null) stopSelf(startId)
            return START_NOT_STICKY
        }
        recording=token
        try {
            val channel="gymiq-outdoor-run"
            getSystemService(NotificationManager::class.java).createNotificationChannel(
                NotificationChannel(channel,"GymIQ Run",NotificationManager.IMPORTANCE_LOW))
            val stop=PendingIntent.getService(this,1,Intent(this,RunService::class.java)
                .setAction("stop").putExtra("session",token),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            val open=PendingIntent.getActivity(this,2,Intent(this,MainActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP),PendingIntent.FLAG_IMMUTABLE)
            startForeground(112,Notification.Builder(this,channel)
                .setSmallIcon(android.R.drawable.ic_menu_mylocation).setContentTitle("GymIQ Run")
                .setContentText("Recording your route · Tap to return").setOngoing(true).setContentIntent(open)
                .addAction(Notification.Action.Builder(null as android.graphics.drawable.Icon?,"Stop GPS",stop).build())
                .build())
            manager=getSystemService(LocationManager::class.java)
            manager.requestLocationUpdates(LocationManager.GPS_PROVIDER,1000L,0f,this,Looper.getMainLooper())
        } catch (_:Exception) {
            RunBuffer.clear()
            stopSelf()
        }
        return START_NOT_STICKY
    }
    override fun onLocationChanged(location:Location) { recording?.let { RunBuffer.add(it,location) } }
    override fun onProviderDisabled(provider:String) { if(provider==LocationManager.GPS_PROVIDER)stopSelf() }
    override fun onProviderEnabled(provider:String) {}
    @Deprecated("For Android 8 and 9")
    override fun onStatusChanged(provider:String?, status:Int, extras:Bundle?) {}
    override fun onDestroy() {
        if(::manager.isInitialized) manager.removeUpdates(this)
        if(recording==RunBuffer.session)RunBuffer.clear()
        stopForeground(STOP_FOREGROUND_REMOVE)
        super.onDestroy()
    }
}
