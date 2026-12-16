package za.co.gymiq.pilot

import android.app.Notification
import android.app.NotificationManager
import android.content.Intent
import android.os.Looper
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.time.Duration

@RunWith(RobolectricTestRunner::class)
@Config(sdk=[34])
class TimerTest {
    @Test fun validatesOriginPathsAndLimits(){
        val now=System.currentTimeMillis()
        val message="""{"slot":"workout","since":$now,"end":${now+90000},"sound":false}"""
        val url="$ORIGIN/workout/session/free"
        assertNull(timerCommand("https://example.com/workout/session/free",message,now))
        assertNull(timerCommand("$ORIGIN/workout",message,now))
        assertNull(timerCommand(url,"""{"slot":"tool","end":${now+9000000}}""",now))
        assertEquals(TimerCommand("workout",now,now+90000,false),timerCommand(url,message,now))
        assertNotNull(timerCommand("$ORIGIN/workout","""{"slot":"workout"}""",now))
    }

    @Test fun twoIndependentClocksExtendSkipAndStopWithoutRepeating(){
        val state=TimerState()
        state.applyCommand(TimerCommand("workout",10,90))
        state.applyCommand(TimerCommand("tool",0,200))
        state.applyCommand(TimerCommand("workout",10,105,false))
        assertTrue(state.expire(90).isEmpty())
        assertFalse(state.expire(105).single().sound)
        assertTrue(state.expire(105).isEmpty())
        assertEquals(10L,state.workout.since)
        assertEquals(200L,state.nextEnd)
        state.applyCommand(TimerCommand("workout",10,155))
        state.applyCommand(TimerCommand("workout",10))
        assertEquals("tool",state.expire(201).single().slot)
        assertTrue(state.active)
        state.applyCommand(TimerCommand("clear"))
        assertFalse(state.active)
    }

    @Test fun postsRunningCountUpAndDownThenRemovesOnlyTheRestClock(){
        val controller=Robolectric.buildService(TimerService::class.java).create()
        val s=controller.get()
        try {
            val now=System.currentTimeMillis()
            TimerService.submit(s,TimerCommand("workout",now-42000,now+3000,false))
            s.onStartCommand(Intent(),0,1)
            TimerService.submit(s,TimerCommand("tool",now-12000))
            val manager=s.getSystemService(NotificationManager::class.java)
            val notes=shadowOf(manager)
            assertTrue(notes.getNotification(130).extras.getBoolean(Notification.EXTRA_SHOW_CHRONOMETER))
            assertFalse(notes.getNotification(130).extras.getBoolean(Notification.EXTRA_CHRONOMETER_COUNT_DOWN))
            assertTrue(notes.getNotification(132).extras.getBoolean(Notification.EXTRA_CHRONOMETER_COUNT_DOWN))
            assertTrue(notes.getNotification(131).extras.getBoolean(Notification.EXTRA_SHOW_CHRONOMETER))
            shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(4000))
            assertNull(notes.getNotification(132))
            assertNotNull(notes.getNotification(130))
            assertNotNull(notes.getNotification(131))
            assertNotNull(notes.getNotification(133))
            TimerService.submit(s,TimerCommand("clear"))
            assertNull(notes.getNotification(133))
        }finally{controller.destroy()}
    }

    @Test fun bellRequestsTransientDuckingAndReleasesWithoutChangingVolume(){
        val controller=Robolectric.buildService(TimerService::class.java).create()
        val s=controller.get()
        try{
            val audio=s.getSystemService(android.media.AudioManager::class.java)
            val manager=shadowOf(audio)
            manager.setNextFocusRequestResponse(android.media.AudioManager.AUDIOFOCUS_REQUEST_GRANTED)
            val before=audio.getStreamVolume(android.media.AudioManager.STREAM_MUSIC)
            val now=System.currentTimeMillis()
            TimerService.submit(s,TimerCommand("tool",0,now+2000))
            s.onStartCommand(Intent(),0,1)
            shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(3000))
            assertTrue(org.robolectric.shadows.ShadowLog.getLogsForTag("GymIQTimer").isEmpty())
            assertNotNull(shadowOf(s.getSystemService(NotificationManager::class.java)).getNotification(133))
            assertEquals(android.media.AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK,manager.lastAudioFocusRequest.durationHint)
            shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(2200))
            assertNotNull(manager.lastAbandonedAudioFocusRequest)
            assertEquals(before,audio.getStreamVolume(android.media.AudioManager.STREAM_MUSIC))
        }finally{controller.destroy()}
    }

    @Test fun twoStrikesFitTheFocusWindow(){
        val pcm=bellSamples()
        assertTrue(pcm.size<22050*1.9)
        assertTrue(pcm.take(4400).max()>7000)
        assertTrue(pcm.slice(13000..16000).max()>7000)
        assertTrue(pcm.takeLast(2500).max()<40)
    }
}
