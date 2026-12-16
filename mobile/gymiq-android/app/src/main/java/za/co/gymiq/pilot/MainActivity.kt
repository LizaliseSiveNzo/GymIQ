package za.co.gymiq.pilot

import android.annotation.SuppressLint
import android.app.AlertDialog
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.webkit.*
import androidx.activity.ComponentActivity
import androidx.activity.addCallback
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.activity.enableEdgeToEdge
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebMessageCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature

import org.json.JSONArray
import org.json.JSONObject

class MainActivity : ComponentActivity() {
    private lateinit var page: WebView
    private lateinit var timers: TimerBridge
    private lateinit var runBridge: RunBridge
    private lateinit var media: MediaAccess
    private var keyboardOpen = false
    private val updateKeyboard = Runnable {
        if (!isDestroyed && trustedPage(page.url)) {
            page.evaluateJavascript("""
                (() => {
                  document.documentElement.toggleAttribute('data-gymiq-ime', $keyboardOpen);
                  if (!$keyboardOpen) return;
                  requestAnimationFrame(() => {
                    const el = document.activeElement;
                    if (!el || !el.matches('input,textarea,[contenteditable=true]')) return;
                    const rect = el.getBoundingClientRect();
                    if (rect.bottom > innerHeight - 8 || rect.top < 0)
                      el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
                  });
                })()
            """.trimIndent(), null)
        }
    }

    private fun updateViewport() {
        page.removeCallbacks(updateKeyboard)
        page.postOnAnimation(updateKeyboard)
    }

    private val preferences by lazy { getSharedPreferences("health-consent", MODE_PRIVATE) }
    private var current: Request? = null

    private data class Request(val account:String, val id:String, val action:String, val chosen:List<Int>, val channel:JavaScriptReplyProxy)

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        page = WebView(this)
        val frame = viewport(page) {
            keyboardOpen = it
            updateViewport()
        }
        page.addOnLayoutChangeListener { _, _, _, _, _, _, _, _, _ -> if (keyboardOpen) updateViewport() }
        setContentView(frame)
        WindowCompat.getInsetsController(window,frame).apply {
            isAppearanceLightStatusBars = true
            isAppearanceLightNavigationBars = true
        }
        ViewCompat.requestApplyInsets(frame)
        timers = TimerBridge(this, page)
        runBridge = RunBridge(this, page)
        media = MediaAccess(this, page)
        page.webChromeClient = media
        page.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        }
        page.webViewClient = object:WebViewClient(){
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val url=request.url
                if (url.scheme=="https" && url.authority=="www.gym-iq.co.za") return false
                if (request.isForMainFrame && request.hasGesture() && url.scheme in listOf("https","mailto","tel"))
                    runCatching { startActivity(Intent(Intent.ACTION_VIEW,url)) }
                return true
            }
            override fun onPageStarted(view:WebView,url:String?,favicon:android.graphics.Bitmap?){
                runBridge.close()
                media.clear()
                clearRequest()
            }
            override fun onPageFinished(view:WebView,url:String?){
                updateViewport()
            }
            override fun onReceivedError(view:WebView,request:WebResourceRequest,error:WebResourceError){
                if(request.isForMainFrame && !isFinishing && !isDestroyed)
                    AlertDialog.Builder(this@MainActivity).setTitle("Couldn’t open GymIQ")
                        .setMessage("Check your connection and try again.")
                        .setPositiveButton("Retry"){_,_->page.loadUrl("$ORIGIN/workout")}
                        .setNegativeButton("Close"){_,_->finish()}.show()
            }
        }
        if(WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)){
            WebViewCompat.addWebMessageListener(page,"GymIQTimers",setOf(ORIGIN)){_,message,origin,main,channel->
                if(main && origin.toString().trimEnd('/')==ORIGIN && message.type==WebMessageCompat.TYPE_STRING)
                    timers.receive(message.data.orEmpty(),channel)
            }
            WebViewCompat.addWebMessageListener(page,"GymIQRun",setOf(ORIGIN)){_,message,origin,main,channel->
                if(main && origin.toString().trimEnd('/')==ORIGIN && message.type==WebMessageCompat.TYPE_STRING)
                    runBridge.receive(message.data.orEmpty(),channel)
            }
            WebViewCompat.addWebMessageListener(page,"GymIQSpeech",setOf(ORIGIN)){_,message,origin,main,channel->
                if(main && origin.toString().trimEnd('/')==ORIGIN && message.type==WebMessageCompat.TYPE_STRING)
                    media.speech(message.data.orEmpty(),channel)
            }
            WebViewCompat.addWebMessageListener(page,"GymIQDevice",setOf(ORIGIN)){_,message,origin,main,channel->
                if(main && origin.toString().trimEnd('/')==ORIGIN && message.type==WebMessageCompat.TYPE_STRING)
                    receive(message.data.orEmpty(),channel)
            }
        }
        onBackPressedDispatcher.addCallback(this){
            if(page.canGoBack())page.goBack() else finish()
        }
        page.loadUrl("$ORIGIN/workout")
    }

    private fun receive(raw:String,channel:JavaScriptReplyProxy){
        if(raw.length>1024)return
        val body=runCatching { JSONObject(raw) }.getOrNull()?:return
        val user=body.optString("user")
        val account = accountDigest(user) ?: return
        val id=body.optString("id")
        if(!Regex("[a-f0-9-]{36}").matches(id))return
        val action=body.optString("action")
        val numbers=body.optJSONArray("chosen")?:return
        if(numbers.length()>3)return
        val selected=(0 until numbers.length()).map { numbers.optInt(it,-1) }.distinct()
        val prior=preferences.getStringSet("allowed",emptySet()).orEmpty().map { it.toInt() }.sorted()
        val chosen=if(action=="refresh" && selected.isEmpty()) prior else selected
        val r=Request(account,id,action,chosen,channel)
        if (!mayUseConnection(action,account,preferences.getString("account",null))) {
            send(r,"denied")
            return
        }
        if(current!=null){ send(r,"busy");return }
        val allowed=prior.toSet()
        if(!permits(Uri.parse(page.url.orEmpty()).path,action,chosen,allowed)){ send(r,"denied");return }
        current=r
        if(action=="disconnect"){
            preferences.edit().remove("account").remove("allowed").apply()

        }
        if(action!="connect"){runModule(r);return}

        val labels=chosen.joinToString(", "){listOf("steps","sleep","resting heart rate")[it]}
        AlertDialog.Builder(this).setTitle("Enable GymIQ Health?")
            .setMessage("Share $labels from this phone with the signed-in GymIQ account? This replaces any previous connection on this phone. Readings refresh when you open Health. Disconnect in Account.")
            .setPositiveButton("Continue"){_,_->
                if(current===r){runModule(r)}
            }.setNegativeButton("Cancel"){_,_->finishRequest(r,"cancel")}
            .setOnCancelListener {finishRequest(r,"cancel")}.show()
    }

    private fun runModule(r:Request){

        try {

            val module=za.co.gymiq.health.PhoneModule()
            module.run(this,r.action,r.chosen){code,data->finishRequest(r,code,data)}
        } catch (_: Exception){finishRequest(r,"retry")}
          catch (_: LinkageError){finishRequest(r,"retry")}
    }

    private fun send(r:Request,code:String,data:String?=null){
        val value=JSONObject().put("id",r.id).put("code",code)
        if(data!=null)value.put("payload",JSONArray(data))
        runCatching{r.channel.postMessage(value.toString())}
    }

    private fun finishRequest(r:Request,code:String,data:String?=null){
        if(current!==r)return
        if(r.action=="connect" && code in listOf("ok","empty"))
            preferences.edit().putString("account",r.account).putStringSet("allowed",r.chosen.map{it.toString()}.toSet()).apply()
        clearRequest()
        send(r,code,data)
    }
    private fun clearRequest(){

        current=null
    }
    override fun onResume(){
        super.onResume()
        if(::timers.isInitialized)timers.refresh()
    }

    override fun onNewIntent(intent:Intent){
        super.onNewIntent(intent)
        if(intent.action==OPEN_TIMER && trustedPage(page.url))
            page.evaluateJavascript("window.dispatchEvent(new Event('gymiq-open-timer'))",null)
    }

    override fun onStop(){
        media.stopSpeech()
        super.onStop()
    }

    override fun onDestroy(){
        page.removeCallbacks(updateKeyboard)
        media.clear()
        clearRequest()
        runBridge.close()
        page.destroy()
        super.onDestroy()
    }
}
