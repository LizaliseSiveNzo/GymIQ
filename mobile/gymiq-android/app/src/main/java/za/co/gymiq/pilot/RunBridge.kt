package za.co.gymiq.pilot

import android.Manifest.permission.*
import android.content.Intent
import android.content.pm.PackageManager
import android.location.LocationManager
import android.net.Uri
import android.util.Base64
import android.webkit.WebView
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.FileProvider
import androidx.lifecycle.lifecycleScope
import androidx.webkit.JavaScriptReplyProxy
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File

internal fun onRunPage(url:String?) = trustedPage(url) && Uri.parse(url).path=="/workout/run"

internal class RunBridge(private val activity:ComponentActivity,private val page:WebView) {
    private var token:String?=null
    private var permission:((Boolean)->Unit)?=null
    private val request=activity.registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()){
        val callback=permission
        permission=null
        callback?.invoke(it[ACCESS_FINE_LOCATION]==true)
    }
    private var document:((Uri?)->Unit)?=null
    private val save=activity.registerForActivityResult(ActivityResultContracts.CreateDocument("image/png")){
        val callback=document
        document=null
        callback?.invoke(it)
    }
    private var image=StringBuilder()

    fun close(){
        permission=null
        document=null
        image=StringBuilder()
        stop()
    }
    private fun stop(){
        if(token!=null && token==RunBuffer.session) {
            RunBuffer.clear()
            activity.stopService(Intent(activity,RunService::class.java))
        }
        token=null
    }
    fun receive(raw:String,channel:JavaScriptReplyProxy){
        if(raw.length>150000)return
        val body=runCatching{JSONObject(raw)}.getOrNull()?:return
        val id=body.optString("id")
        if(!Regex("[a-f0-9-]{36}").matches(id))return
        fun reply(code:String,data:Any?=null){
            val result=JSONObject().put("id",id).put("code",code).put("data",data)
            runCatching { channel.postMessage(result.toString()) }
        }
        val action=body.optString("action")
        if(action=="stop" && body.optString("session")==token) {
            permission=null
            stop()
            reply("ok")
            return
        }
        if(!onRunPage(page.url)){reply("denied");return}
        when(action){
            "start"->{
                if(permission!=null){reply("busy");return}
                stop()
                token=body.optString("session")
                if(!Regex("[a-f0-9-]{36}").matches(token.orEmpty())){token=null;reply("invalid");return}
                fun begin(ok:Boolean){
                    if(!ok || !onRunPage(page.url) || token==null){reply("denied");return}
                    try{
                        if(!activity.getSystemService(LocationManager::class.java).isProviderEnabled(LocationManager.GPS_PROVIDER)){
                            reply("off");return
                        }
                        RunBuffer.begin(token!!)
                        activity.startForegroundService(Intent(activity,RunService::class.java).putExtra("session",token))
                        reply("ok")
                    } catch(_:Exception){stop();reply("off")}
                }
                if(activity.checkSelfPermission(ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED) begin(true)
                else {
                    permission=::begin
                    try { request.launch(arrayOf(ACCESS_COARSE_LOCATION,ACCESS_FINE_LOCATION)) }
                    catch(_:Exception){permission=null;reply("denied")}
                }
            }
            "read"->{
                val batch=token?.takeIf{it==body.optString("session")}?.let{
                    if (body.has("ack")) RunBuffer.page(it, body.optLong("ack",-1))
                    else RunBuffer.drain(it)
                }
                if(batch==null)reply("off")else reply("ok",batch)
            }
            "chunk"->{
                if(body.optBoolean("first"))image=StringBuilder()
                image.append(body.optString("data"))
                if(image.length>9000000){image=StringBuilder();reply("invalid")}else reply("ok")
            }
            "save","share"->{
                if(document!=null){reply("busy");return}
                val encoded=image.toString()
                image=StringBuilder()
                if(!encoded.startsWith("iVBORw0KGgo")){reply("invalid");return}
                if(action=="save"){
                    document={uri->
                        if(uri==null)reply("cancel")
                        else activity.lifecycleScope.launch{
                            val ok=withContext(Dispatchers.IO){
                                runCatching{
                                    requireNotNull(activity.contentResolver.openOutputStream(uri)).use{
                                        it.write(Base64.decode(encoded,Base64.DEFAULT))
                                    }
                                }.isSuccess
                            }
                            reply(if(ok)"ok" else "failed")
                        }
                    }
                    try{save.launch("GymIQ-Run.png")}catch(_:Exception){document=null;reply("failed")}
                }else activity.lifecycleScope.launch{
                    try{
                        val file=withContext(Dispatchers.IO){
                            val dir=File(activity.cacheDir,"run-share").apply{mkdirs()}
                            dir.listFiles()?.filter{it.lastModified()<System.currentTimeMillis()-86400000L}?.forEach{it.delete()}
                            File.createTempFile("GymIQ-Run-",".png",dir).apply{writeBytes(Base64.decode(encoded,Base64.DEFAULT))}
                        }
                        if(!onRunPage(page.url))return@launch
                        val uri=FileProvider.getUriForFile(activity,activity.packageName+".photos",file)
                        val send=Intent(Intent.ACTION_SEND).setType("image/png").putExtra(Intent.EXTRA_STREAM,uri)
                            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        activity.startActivity(Intent.createChooser(send,"Share your run"))
                        reply("ok")
                    }catch(_:Exception){reply("failed")}
                }
            }
            else->reply("invalid")
        }
    }
}
