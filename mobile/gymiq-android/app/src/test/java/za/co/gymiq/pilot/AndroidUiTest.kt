package za.co.gymiq.pilot

import android.Manifest.permission.*
import android.view.View
import android.webkit.PermissionRequest
import androidx.core.graphics.Insets
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Robolectric
import org.robolectric.Shadows.shadowOf
import android.net.Uri
import android.webkit.WebView
import androidx.activity.ComponentActivity
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk=[34,35])
class AndroidUiTest {
    @Test fun liveAudioRoutingDeclaredAlongsideMicAccess(){
        val app = RuntimeEnvironment.getApplication()
        val declared = app.packageManager.getPackageInfo(
            app.packageName, android.content.pm.PackageManager.GET_PERMISSIONS
        ).requestedPermissions.orEmpty()
        assertTrue(RECORD_AUDIO in declared)
        assertTrue(MODIFY_AUDIO_SETTINGS in declared)
    }

    @Test fun allowOnlyExplicitTrustedMedia(){
        assertTrue(trustedPage("https://www.gym-iq.co.za/workout"))
        assertFalse(trustedPage("https://example.com/"))
        assertFalse(trustedPage("http://www.gym-iq.co.za/"))
        assertFalse(trustedPage(null))
        assertEquals(listOf(RECORD_AUDIO),mediaPermissions(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE)))
        assertEquals(listOf(CAMERA),mediaPermissions(arrayOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE)))
        assertNull(mediaPermissions(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE,"unknown")))
        assertNull(mediaPermissions(emptyArray()))
    }

    private class Request(val url:String, val needs:Array<String>):PermissionRequest(){
        var received:List<String>?=null
        var denied=false
        override fun getOrigin()=Uri.parse(url)
        override fun getResources()=needs
        override fun deny(){denied=true}
        override fun grant(values:Array<String>){received=values.toList()}
    }

    @Test fun liveMediaRequiresPermissionAndTheTrustedOrigin(){
        val controller=Robolectric.buildActivity(ComponentActivity::class.java).create()
        val activity=controller.get()
        val page=WebView(activity)
        page.loadUrl(ORIGIN+"/workout")
        val media=MediaAccess(activity,page)
        controller.start().resume()
        val app=shadowOf(activity.application)
        app.grantPermissions(RECORD_AUDIO,CAMERA)
        val audio=Request(ORIGIN,arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
        media.onPermissionRequest(audio)
        assertEquals(audio.needs.toList(),audio.received)
        val video=Request(ORIGIN,arrayOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE))
        media.onPermissionRequest(video)
        assertEquals(video.needs.toList(),video.received)
        val external=Request("https://example.com",audio.needs)
        media.onPermissionRequest(external)
        assertTrue(external.denied)
        app.denyPermissions(CAMERA)
        val missing=Request(ORIGIN,video.needs)
        media.onPermissionRequest(missing)
        assertNull(missing.received)
        media.onPermissionRequestCanceled(missing)
        media.clear()
        page.destroy()
        controller.pause().stop().destroy()
    }

    @Test fun keyboardAndBarsConstrainActualChildWithoutDoubleCounting(){
        val child=View(RuntimeEnvironment.getApplication())
        var keyboard=false
        val root=viewport(child){keyboard=it}
        fun apply(bottom:Int,ime:Int,cutout:Int=0){
            val insets=WindowInsetsCompat.Builder()
                .setInsets(WindowInsetsCompat.Type.statusBars(),Insets.of(0,78,0,0))
                .setInsets(WindowInsetsCompat.Type.navigationBars(),Insets.of(0,0,0,bottom))
                .setInsets(WindowInsetsCompat.Type.displayCutout(),Insets.of(cutout,0,0,0))
                .setInsets(WindowInsetsCompat.Type.ime(),Insets.of(0,0,0,ime)).build()
            ViewCompat.dispatchApplyWindowInsets(root,insets)
            fun exact(n:Int)=View.MeasureSpec.makeMeasureSpec(n,View.MeasureSpec.EXACTLY)
            root.measure(exact(1080),exact(2340))
            root.layout(0,0,1080,2340)
            assertEquals(78,child.top)
            assertEquals(cutout,child.left)
            assertEquals(2340-maxOf(ime,bottom),child.bottom)
            assertEquals(ime>bottom,keyboard)
        }
        apply(144,0)
        apply(144,900)
        apply(144,0)
        apply(42,0,80)
    }
}
