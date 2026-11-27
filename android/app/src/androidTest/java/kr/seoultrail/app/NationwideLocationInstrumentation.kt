package kr.seoultrail.app

import android.app.Activity
import android.app.Instrumentation
import android.content.Intent
import android.graphics.Bitmap
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

// 별도의 가상기기 검사입니다. 실제 LocationManager 서비스에 emulator geo fix를 주입합니다.
// 실행자는 가상기기 네트워크를 끄고 위치 권한을 미리 부여해야 합니다.
class NationwideLocationInstrumentation : Instrumentation() {
    override fun onCreate(arguments: Bundle?) { super.onCreate(arguments);start() }
    override fun onStart() {
        val result=Bundle()
        var activity:Activity?=null
        var web:WebView?=null
        var original:String?=null
        var captured=false
        val phase=File(targetContext.cacheDir,"nationwide-location-phase.txt")
        val gps=File(targetContext.filesDir,"gps-points.jsonl")
        val originalGPS=if(gps.exists())gps.readText() else null
        fun js(script:String):String {
            val latch=CountDownLatch(1);var value=""
            runOnMainSync { web!!.evaluateJavascript(script){value=it;latch.countDown()} }
            check(latch.await(10,TimeUnit.SECONDS)){"JS timeout"};return value
        }
        fun until(script:String) {
            val deadline=System.currentTimeMillis()+45000
            while(System.currentTimeMillis()<deadline){if(js(script)=="true")return;Thread.sleep(200)}
            error("Condition failed: $script")
        }
        try {
            activity=startActivitySync(Intent(targetContext,MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            fun find(view:View):WebView? {if(view is WebView)return view;if(view is ViewGroup)for(i in 0 until view.childCount)find(view.getChildAt(i))?.let{return it};return null}
            runOnMainSync{web=find(activity!!.window.decorView)}
            until("document.documentElement.getAttribute('data-app-ready')==='true'")
            original=js("localStorage.getItem('seoul-trail-v1')");captured=true
            js("localStorage.setItem('seoul-trail-v1',JSON.stringify({user:{id:'gps-emulator-test',name:'위치 검사 예시'},records:[],courseSelections:{bukhansan:'bukhan-baegundae'}}));document.documentElement.removeAttribute('data-app-ready');location.hash='home';location.reload()")
            until("document.documentElement.getAttribute('data-app-ready')==='true'")
            js("document.querySelector('#search').value='한라산';document.querySelector('#search').dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#mountain-grid [data-action=\"detail\"]').click()")
            until("Boolean(document.querySelector('[data-action=\"record-only\"]'))")
            js("document.querySelector('[data-action=\"record-only\"]').click()")
            until("Boolean(document.querySelector('[data-action=\"start-record-only\"]'))")
            js("document.querySelector('[data-action=\"start-record-only\"]').click()")
            until("Boolean(JSON.parse(localStorage.getItem('seoul-trail-v1')).activeSession)")
            check(js("(()=>{const s=JSON.parse(localStorage.getItem('seoul-trail-v1')).activeSession;return s.mode==='record-only'&&!s.alertsEnabled&&s.routeSegments.length===0;})()") == "true")
            phase.writeText("waiting-for-gps")
            until("JSON.parse(localStorage.getItem('seoul-trail-v1')).activeSession.points.length>=3")
            val before=js("JSON.parse(localStorage.getItem('seoul-trail-v1')).activeSession.points.length").toInt()
            val distance=js("JSON.parse(localStorage.getItem('seoul-trail-v1')).activeSession.km").toDouble()
            check(distance>0&&distance<0.2){"Distance out of range: $distance"}
            js("document.documentElement.removeAttribute('data-app-ready');location.reload()")
            until("document.documentElement.getAttribute('data-app-ready')==='true'")
            until("Boolean(document.querySelector('[data-action=\"resume-session\"]'))")
            js("document.querySelector('[data-action=\"resume-session\"]').click()")
            until("Boolean(document.querySelector('[data-action=\"finish\"]'))")
            check(js("JSON.parse(localStorage.getItem('seoul-trail-v1')).activeSession.points.length").toInt()>=before)
            check(js("JSON.parse(localStorage.getItem('seoul-trail-v1')).activeSession.km").toDouble()<0.2)
            repeat(10) {
                if(js("document.querySelector('#live-map').getBoundingClientRect().top<180")!="true"){
                    val metrics=targetContext.resources.displayMetrics
                    val x=metrics.widthPixels*.5f;val y=metrics.heightPixels*.78f;val endY=metrics.heightPixels*.25f
                    val down=android.os.SystemClock.uptimeMillis()
                    fun touch(action:Int,position:Float){val event=android.view.MotionEvent.obtain(down,android.os.SystemClock.uptimeMillis(),action,x,position,0);event.source=android.view.InputDevice.SOURCE_TOUCHSCREEN;uiAutomation.injectInputEvent(event,true);event.recycle()}
                    touch(android.view.MotionEvent.ACTION_DOWN,y)
                    for(step in 1..12){Thread.sleep(20);touch(android.view.MotionEvent.ACTION_MOVE,y+(endY-y)*step/12)}
                    touch(android.view.MotionEvent.ACTION_UP,endY);Thread.sleep(350)
                }
            }
            waitForIdleSync();Thread.sleep(1500)
            val bitmap=uiAutomation.takeScreenshot()?:error("Screenshot unavailable")
            File(targetContext.cacheDir,"nationwide-location.png").outputStream().use{bitmap.compress(Bitmap.CompressFormat.PNG,100,it)}
            bitmap.recycle()
            js("document.querySelector('[data-action=\"finish\"]').click()")
            check(js("!document.querySelector('#finish-form [name=\"complete\"]')") == "true")
            js("document.querySelector('#finish-form').requestSubmit()")
            until("JSON.parse(localStorage.getItem('seoul-trail-v1')).records.length===1")
            check(js("(()=>{const r=JSON.parse(localStorage.getItem('seoul-trail-v1')).records[0];return r.mode==='record-only'&&!r.complete&&r.points.length>=3&&r.km>0;})()") == "true")
            check(js("JSON.parse(localStorage.getItem('seoul-trail-v1')).courseSelections.bukhansan==='bukhan-baegundae'") == "true")
            result.putBoolean("nativeLocationServiceTested",true)
            result.putBoolean("recordOnlyRecoveryAndFinishTested",true)
            result.putBoolean("fieldTested",false)
            result.putInt("receivedPointsBeforeReload",before)
            result.putDouble("distanceKmBeforeReload",distance)
            result.putBoolean("passed",true)
        }catch(error:Throwable){result.putBoolean("passed",false);result.putString("error",error.toString())}
        finally {
            targetContext.stopService(Intent(targetContext,TrailLocationService::class.java))
            if(captured&&web!=null)runCatching{js("(()=>{const previous=$original;if(previous===null)localStorage.removeItem('seoul-trail-v1');else localStorage.setItem('seoul-trail-v1',previous);return true;})()")}
            if(originalGPS==null)gps.delete() else gps.writeText(originalGPS)
            phase.writeText("finished")
            activity?.let{runOnMainSync{it.finish()}}
        }
        finish(if(result.getBoolean("passed"))Activity.RESULT_OK else Activity.RESULT_CANCELED,result)
    }
}
