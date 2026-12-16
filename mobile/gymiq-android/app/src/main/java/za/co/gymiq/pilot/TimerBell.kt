package za.co.gymiq.pilot

import android.content.Context
import android.media.*
import kotlin.math.*

// Match the two short strikes used by the GymIQ web timer.
internal fun bellSamples():ShortArray {
    val frequencies=doubleArrayOf(261.625,523.25,627.9,784.875,1046.5,1444.17)
    val levels=doubleArrayOf(.10,.28,.13,.085,.07,.035)
    val samples=ShortArray(39690)
    for(offset in intArrayOf(0,12789)){
        for(i in 0 until 25137){
            val t=i/22050.0
            val env=if(t<.008)t/.008 else exp(-7*(t-.008))
            var value=0.0
            for(j in frequencies.indices)value+=levels[j]*sin(2*PI*t*frequencies[j])
            samples[offset+i]=(samples[offset+i]+value*env*31500).roundToInt().coerceIn(-32768,32767).toShort()
        }
    }
    return samples
}

internal class TimerBell(context:Context){
    private val audio=context.getSystemService(AudioManager::class.java)
    private val attributes=AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
    private val focus=AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
        .setAudioAttributes(attributes).setOnAudioFocusChangeListener { change->
            if(change==AudioManager.AUDIOFOCUS_LOSS || change==AudioManager.AUDIOFOCUS_LOSS_TRANSIENT)stop()
        }.build()
    private val samples by lazy {
        val samples=bellSamples()
        val buffer=java.nio.ByteBuffer.allocate(samples.size*2).order(java.nio.ByteOrder.nativeOrder())
        buffer.asShortBuffer().put(samples)
        buffer.array()
    }
    private var track:AudioTrack?=null
    private var held=false
    fun play(){
        stop()
        try {
            val pcm=samples
            val t=AudioTrack.Builder().setAudioAttributes(attributes)
                .setAudioFormat(AudioFormat.Builder().setSampleRate(22050)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_MONO).setEncoding(AudioFormat.ENCODING_PCM_16BIT).build())
                .setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(pcm.size).build()
            track=t
            check(t.write(pcm,0,pcm.size)==pcm.size)
            held=audio.requestAudioFocus(focus)==AudioManager.AUDIOFOCUS_REQUEST_GRANTED
            if(held)t.play() else stop()
        }catch(e:Exception){android.util.Log.w("GymIQTimer","Audio output unavailable",e);stop()}
    }
    fun stop(){
        runCatching { track?.release() }
        track=null
        if(held)runCatching { audio.abandonAudioFocusRequest(focus) }
        held=false
    }
}
