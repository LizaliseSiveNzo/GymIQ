package za.co.gymiq.pilot

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import androidx.webkit.JavaScriptReplyProxy
import org.json.JSONObject

// Android WebView does not reliably expose the Web Speech recognition API.
internal class Dictation(private val context:Context) {
    private var active:String?=null
    private var recognizer:SpeechRecognizer?=null
    private var responses:JavaScriptReplyProxy?=null

    fun handle(raw:String,reply:JavaScriptReplyProxy,request:((Boolean)->Unit)->Unit){
        if(raw.length>256)return
        val msg=runCatching{ JSONObject(raw) }.getOrNull()?:return
        val id=msg.optString("id")
        if(!Regex("[a-f0-9-]{36}").matches(id))return
        when(msg.optString("action")){
            "abort" -> if(active==id)abort()
            "stop" -> if(active==id){
                if(recognizer==null)finish("end")
                else runCatching { recognizer?.stopListening() }.onFailure {finish("end")}
            }
            "start" -> {
                abort()
                active=id
                responses=reply
                if(!SpeechRecognizer.isRecognitionAvailable(context)){finish("unavailable");return}
                request{ok->if(active==id){
                    if(!ok)finish("denied") else start(id)
                }}
            }
        }
    }

    private fun start(id:String) {
        try{
            val speech=SpeechRecognizer.createSpeechRecognizer(context)
            recognizer=speech
            speech.setRecognitionListener(object:RecognitionListener{
                override fun onReadyForSpeech(params:Bundle?){}
                override fun onBeginningOfSpeech(){}
                override fun onRmsChanged(rmsdB:Float){}
                override fun onBufferReceived(buffer:ByteArray?){}
                override fun onEndOfSpeech(){}
                override fun onEvent(eventType:Int,params:Bundle?){}
                override fun onError(error:Int){
                    if(active!=id)return
                    finish(when(error){
                        SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "denied"
                        SpeechRecognizer.ERROR_SPEECH_TIMEOUT,SpeechRecognizer.ERROR_NO_MATCH -> "noSpeech"
                        else -> "unavailable"
                    })
                }
                private fun first(data:Bundle?)=data?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                    ?.firstOrNull()?.take(2000).orEmpty()
                override fun onPartialResults(partialResults:Bundle?){
                    if(active==id && first(partialResults).isNotBlank())send("partial",first(partialResults))
                }
                override fun onResults(results:Bundle?){
                    if(active==id)finish("end",first(results))
                }
            })
            speech.startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply{
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS,true)
                putExtra(RecognizerIntent.EXTRA_MAX_RESULTS,1)
            })
        }catch(_:Exception){finish("unavailable")}
    }
    private fun send(code:String,text:String){
        val json=JSONObject().put("id",active).put("code",code).put("text",text)
        runCatching {responses?.postMessage(json.toString())}
    }
    private fun finish(code:String,text:String=""){
        if(active!=null)send(code,text)
        active=null
        responses=null
        recognizer?.destroy()
        recognizer=null
    }
    fun abort(){finish("end")}
}
