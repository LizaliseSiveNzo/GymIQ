package za.co.gymiq.pilot

import android.app.*
import android.content.Context
import android.content.Intent
import android.os.*

internal class TimerState {
    var workout=TimerCommand("workout")
        private set
    var tool=TimerCommand("tool")
        private set
    val active get()=workout.active || tool.active
    val nextEnd get()=listOf(workout.end,tool.end).filter{it!=0L}.minOrNull()

    fun applyCommand(c:TimerCommand) {
        when(c.slot){
            "workout"->workout=c
            "tool"->tool=c
            "clear"->{ workout=TimerCommand("workout");tool=TimerCommand("tool") }
        }
    }

    // Consume each deadline once, even when a web visibility event races the Android callback.
    fun expire(now:Long):List<TimerCommand>{
        val finished=listOf(workout,tool).filter{it.end!=0L && it.end<=now}
        finished.forEach{applyCommand(it.copy(end=0))}
        return finished
    }
}

class TimerService:Service(){
    companion object {
        private const val PRIMARY=130
        private const val EXTRA=131
        private const val REST=132
        private const val DONE=133
        private var service:TimerService?=null
        private val waiting=mutableListOf<TimerCommand>()

        internal fun refreshDisplay(){ service?.update(null) }

        // All commands and timer callbacks run on the main looper.
        internal fun submit(context:Context,c:TimerCommand) {
            val current=service
            if(current!=null){current.update(c);return}
            if(waiting.isEmpty()){
                if(!c.active)return
                context.startForegroundService(Intent(context,TimerService::class.java))
            }
            waiting.add(c)
        }
    }

    private val state=TimerState()
    private val handler=Handler(Looper.getMainLooper())
    private val notifications by lazy {getSystemService(NotificationManager::class.java)}
    private val wake by lazy {
        getSystemService(PowerManager::class.java).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,"GymIQ:countdown")
            .apply{setReferenceCounted(false)}
    }
    private val bell by lazy {TimerBell(this)}
    private var playing=false
    private var releaseAt=0L
    private val next=Runnable { update(null) }
    private val release=Runnable {
        bell.stop()
        playing=false
        update(null)
    }
    private val clockBase=System.currentTimeMillis()-SystemClock.elapsedRealtime()
    private fun now()=clockBase+SystemClock.elapsedRealtime()
    override fun onBind(intent:Intent?)=null

    override fun onCreate(){
        super.onCreate()
        notifications.createNotificationChannel(NotificationChannel(TIMER_CHANNEL,"Workout and timer clocks",
            NotificationManager.IMPORTANCE_LOW).apply{
            setSound(null,null)
            enableVibration(false)
            description="Live workout time, countdowns and rest periods"
        })
    }

    override fun onStartCommand(intent:Intent?,flags:Int,startId:Int):Int{
        service=this
        val commands=waiting.toList()
        waiting.clear()
        for(c in commands)state.applyCommand(c)
        // Promote even when an immediate cancel reached the queue before Android started us.
        show()
        update(null)
        return START_NOT_STICKY
    }

    private fun notification(title:String,subtitle:String,time:Long,down:Boolean,tool:Boolean,done:Boolean=false):Notification {
        val intent=Intent(this,MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        if(tool)intent.action=OPEN_TIMER
        val tap=PendingIntent.getActivity(this,if(tool)3 else 4,intent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val b=Notification.Builder(this,TIMER_CHANNEL)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm).setContentTitle(title).setContentText(subtitle)
            .setCategory(Notification.CATEGORY_STOPWATCH).setVisibility(Notification.VISIBILITY_PRIVATE)
            .setContentIntent(tap).setColor(0xff1a5338.toInt()).setOnlyAlertOnce(true)
            .setOngoing(!done).setAutoCancel(done).setShowWhen(time!=0L)
        if(time!=0L)b.setWhen(System.currentTimeMillis()+(time-now())).setUsesChronometer(true).setChronometerCountDown(down)
        if(done)b.setTimeoutAfter(20000)
        if(Build.VERSION.SDK_INT>=31)b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE)
        return b.build()
    }

    private fun toolCard():Notification {
        val c=state.tool
        return if(c.end>0)notification("GymIQ timer","Time remaining",c.end,true,true)
            else notification("GymIQ stopwatch","Elapsed time",c.since,false,true)
    }

    private fun show(){
        val workout=state.workout
        val primary=when{
            workout.active->notification("GymIQ workout",if(workout.end>0)"Workout time · Resting" else "Workout time",workout.since,false,false)
            state.tool.active->toolCard()
            else->notification("GymIQ","Timer complete",0,false,true)
        }
        startForeground(PRIMARY,primary)
        if(workout.active && state.tool.active)notifications.notify(EXTRA,toolCard())
        else notifications.cancel(EXTRA)
        if(workout.end>0)notifications.notify(REST,notification("Rest time","Until your next set",workout.end,true,false))
        else notifications.cancel(REST)
    }

    private fun update(command:TimerCommand?){
        val time=now()
        val finished=state.expire(time)
        if(command!=null){
            state.applyCommand(command)
            if(command.active || command.slot=="clear")notifications.cancel(DONE)
        }
        val due=finished+state.expire(time)
        val recent=due.filter{time-it.end<15000}
        if(recent.isNotEmpty()){
            val tool=recent.any{it.slot=="tool"}
            notifications.notify(DONE,notification(if(tool)"Time’s up" else "Rest complete",
                if(tool)"GymIQ timer" else "Ready for the next set",0,false,tool,true))
            if(recent.any{it.sound}){
                playing=true
                releaseAt=time+1950
                handler.removeCallbacks(release)
                bell.play()
                handler.postDelayed(release,1950)
            }
        }
        if(command?.slot=="clear"){
            bell.stop()
            playing=false
        }
        handler.removeCallbacks(next)
        if(!state.active && !playing){
            if(wake.isHeld)wake.release()
            service=null
            stopForeground(STOP_FOREGROUND_REMOVE)
            stopSelf()
            return
        }
        show()
        // Let Android draw the live clocks. Keep the CPU available only for bounded
        // countdowns and the end cue, never for a plain elapsed-time display.
        val deadline=state.nextEnd
        val keepUntil=maxOf(deadline?:0L,if(playing)releaseAt else 0L)
        if(keepUntil>time)wake.acquire(keepUntil-time+3000)
        else if(wake.isHeld)wake.release()
        if(deadline!=null)handler.postDelayed(next,maxOf(1L,deadline-now()))
    }

    override fun onDestroy(){
        handler.removeCallbacksAndMessages(null)
        if(wake.isHeld)wake.release()
        bell.stop()
        notifications.cancel(EXTRA)
        notifications.cancel(REST)
        if(service===this)service=null
        super.onDestroy()
    }
}
