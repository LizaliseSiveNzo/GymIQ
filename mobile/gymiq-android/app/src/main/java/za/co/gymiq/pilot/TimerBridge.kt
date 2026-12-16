package za.co.gymiq.pilot

import android.Manifest.permission.POST_NOTIFICATIONS
import android.app.NotificationManager
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.webkit.WebView
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.webkit.JavaScriptReplyProxy
import org.json.JSONObject

internal const val OPEN_TIMER="za.co.gymiq.unified.OPEN_TIMER"
internal const val TIMER_CHANNEL="gymiq-clocks-v1"

internal data class TimerCommand(val slot:String,val since:Long=0,val end:Long=0,val sound:Boolean=true){
    val active get()=since!=0L || end!=0L
}

internal fun timerCommand(url:String?,raw:String,now:Long):TimerCommand? {
    if(!trustedPage(url) || raw.length>384)return null
    val body=runCatching{ JSONObject(raw) }.getOrNull()?:return null
    val slot=body.optString("slot")
    if(slot=="clear")return TimerCommand(slot)
    if(slot!="tool" && slot!="workout")return null
    val since=body.optLong("since",0)
    val end=body.optLong("end",0)
    if(since!=0L && since !in (now-7*86400000L)..(now+3000L))return null
    if(end!=0L && end !in (now-30000L)..(now+6000000L))return null
    if(slot=="tool" && since!=0L && end!=0L)return null
    if(slot=="workout" && (since!=0L || end!=0L)){
        if(since==0L || Uri.parse(url).path?.startsWith("/workout/session/")!=true)return null
    }
    return TimerCommand(slot,since,end,body.optBoolean("sound",true))
}

internal class TimerBridge(private val activity:ComponentActivity,private val page:WebView) {
    private val prefs=activity.getSharedPreferences("timer-display",0)
    private var channel:JavaScriptReplyProxy?=null
    private val permission=activity.registerForActivityResult(ActivityResultContracts.RequestPermission()){refresh()}
    private val notifications get()=activity.getSystemService(NotificationManager::class.java)
    fun refresh(){
        val enabled=notifications.areNotificationsEnabled() &&
            notifications.getNotificationChannel(TIMER_CHANNEL)?.importance!=NotificationManager.IMPORTANCE_NONE
        if(enabled)TimerService.refreshDisplay()
        send(if(enabled)"visible" else "blocked")
    }
    private fun send(status:String) {
        runCatching { channel?.postMessage(status) }
    }
    fun receive(raw:String,reply:JavaScriptReplyProxy){
        if(!trustedPage(page.url))return
        channel=reply
        if(raw=="status"){refresh();return}
        if(raw=="settings"){
            if(activity.hasWindowFocus())runCatching{
                activity.startActivity(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(Settings.EXTRA_APP_PACKAGE,activity.packageName))
            }
            return
        }
        val command=timerCommand(page.url,raw,System.currentTimeMillis())?:return
        val started=runCatching { TimerService.submit(activity,command) }.isSuccess
        if(!started){send("failed");return}
        if(!command.active)return
        if(Build.VERSION.SDK_INT>=33 && !prefs.getBoolean("asked",false) &&
            activity.checkSelfPermission(POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){
            runCatching {
                permission.launch(POST_NOTIFICATIONS)
                prefs.edit().putBoolean("asked",true).apply()
            }.onFailure { refresh() }
        } else refresh()
    }
}
