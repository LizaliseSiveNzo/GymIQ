package za.co.gymiq.pilot

import android.Manifest.permission.CAMERA
import android.Manifest.permission.RECORD_AUDIO
import android.app.AlertDialog
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.Settings
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebView
import androidx.activity.ComponentActivity
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.FileProvider
import androidx.webkit.JavaScriptReplyProxy
import java.io.File
import java.net.URI

internal fun trustedPage(value:String?):Boolean = runCatching {
    val url=URI(value ?: return false)
    url.scheme=="https" && url.rawAuthority=="www.gym-iq.co.za"
}.getOrDefault(false)

internal fun mediaPermissions(resources:Array<String>):List<String>? {
    if(resources.isEmpty())return null
    return resources.map {
        when(it){
            PermissionRequest.RESOURCE_AUDIO_CAPTURE -> RECORD_AUDIO
            PermissionRequest.RESOURCE_VIDEO_CAPTURE -> CAMERA
            else -> return null
        }
    }.distinct()
}

internal class MediaAccess(private val activity:ComponentActivity,private val page:WebView):WebChromeClient() {
    private var webRequest:PermissionRequest?=null
    private var fileReply:ValueCallback<Array<Uri>>?=null
    private var cameraUri:Uri?=null
    private var waiting:((Boolean)->Unit)?=null
    private var generation=0
    private val voice=Dictation(activity)
    private fun trusted()=!activity.isDestroyed && !activity.isFinishing && trustedPage(page.url)
    private fun allowed(name:String)=activity.checkSelfPermission(name)==PackageManager.PERMISSION_GRANTED

    private val permissionLauncher=activity.registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()){
        val callback=waiting
        waiting=null
        callback?.invoke(it.isNotEmpty() && it.values.all { ok->ok })
    }
    private fun ask(names:List<String>,done:(Boolean)->Unit){
        val missing=names.filterNot(::allowed)
        if(missing.isEmpty()){done(true);return}
        if(waiting!=null){done(false);return}
        val token=generation
        waiting={granted->
            if(token==generation && trusted()){
                val success=granted && names.all(::allowed)
                done(success)
                if(!success && missing.any{!allowed(it) && !activity.shouldShowRequestPermissionRationale(it)}){
                    val label=if(names.contains(CAMERA))"Camera" else "Microphone"
                    AlertDialog.Builder(activity).setTitle("$label is off")
                        .setMessage("To use this feature, open GymIQ settings and choose Permissions → $label.")
                        .setNegativeButton("Not now",null)
                        .setPositiveButton("Settings"){_,_->runCatching {
                            activity.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                Uri.fromParts("package",activity.packageName,null)))
                        }}.show()
                }
            }
        }
        try{ permissionLauncher.launch(missing.toTypedArray()) }
        catch(_:Exception){ waiting=null;done(false) }
    }

    override fun onPermissionRequest(request:PermissionRequest) {
        val permissions=mediaPermissions(request.resources)
        if(!trusted() || request.origin.toString().trimEnd('/')!=ORIGIN ||
            permissions==null || webRequest!=null){request.deny();return}
        if(RECORD_AUDIO in permissions)voice.abort()
        webRequest=request
        ask(permissions){ok->
            if(webRequest===request){
                webRequest=null
                if(ok && trusted()){
                    request.grant(permissions.map {
                        if(it==CAMERA)PermissionRequest.RESOURCE_VIDEO_CAPTURE else PermissionRequest.RESOURCE_AUDIO_CAPTURE
                    }.toTypedArray())
                } else request.deny()
            }
        }
    }
    override fun onPermissionRequestCanceled(request:PermissionRequest){
        if(webRequest===request)webRequest=null
    }

    fun speech(raw:String,channel:JavaScriptReplyProxy){
        if(trusted())voice.handle(raw,channel){callback->ask(listOf(RECORD_AUDIO),callback)}
    }
    fun stopSpeech(){voice.abort()}

    private fun finishFile(uris:List<Uri>){
        val callback=fileReply
        fileReply=null
        cameraUri=null
        val safe=uris.filter { it.scheme=="content" && runCatching {
            activity.contentResolver.getType(it)?.startsWith("image/")==true
        }.getOrDefault(false) }
        callback?.onReceiveValue(if(trusted() && safe.isNotEmpty())safe.toTypedArray() else null)
    }
    private val photo=activity.registerForActivityResult(ActivityResultContracts.TakePicture()){ok->
        finishFile(if(ok)listOfNotNull(cameraUri) else emptyList())
    }
    private val picker=activity.registerForActivityResult(ActivityResultContracts.PickVisualMedia()){
        finishFile(listOfNotNull(it))
    }
    private val multiple=activity.registerForActivityResult(ActivityResultContracts.PickMultipleVisualMedia(10)){
        finishFile(it)
    }

    override fun onShowFileChooser(view:WebView,callback:ValueCallback<Array<Uri>>,params:FileChooserParams):Boolean {
        if(!trusted() || fileReply!=null || params.acceptTypes.none{it.startsWith("image/")})return false
        fileReply=callback
        try{
            if(params.isCaptureEnabled){
                ask(listOf(CAMERA)){ok->
                    if(fileReply===callback){
                        if(!ok){ finishFile(emptyList()) }
                        else try {
                            val dir=File(activity.cacheDir,"meal-photos").apply{mkdirs()}
                            dir.listFiles()?.filter { it.isFile && it.lastModified()<System.currentTimeMillis()-86400000L }
                                ?.forEach { it.delete() }
                            val file=File.createTempFile("photo-",".jpg",dir)
                            val uri=FileProvider.getUriForFile(activity,activity.packageName+".photos",file)
                            cameraUri=uri
                            photo.launch(uri)
                        }catch(_:Exception){ finishFile(emptyList()) }
                    }
                }
            }else{
                val images=PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                if(params.mode==FileChooserParams.MODE_OPEN_MULTIPLE)multiple.launch(images) else picker.launch(images)
            }
        }catch(_:Exception){finishFile(emptyList())}
        return true
    }

    fun clear(){
        generation++
        voice.abort()
        val old=webRequest
        webRequest=null
        old?.deny()
        finishFile(emptyList())
    }
}
