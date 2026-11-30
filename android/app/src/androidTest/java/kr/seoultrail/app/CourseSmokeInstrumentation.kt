package kr.seoultrail.app

import android.app.Activity
import android.app.Instrumentation
import android.content.Intent
import android.graphics.Bitmap
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import org.json.JSONTokener
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

// Android 기본 검사 API만 사용합니다. 기존 기록을 지우거나 서버 자료를 변경하지 않습니다.
class CourseSmokeInstrumentation : Instrumentation() {
    private var mockOffline=false
    private var publicControlOnly=false
    override fun onCreate(arguments: Bundle?) { mockOffline=arguments?.getString("mockOffline")=="true";publicControlOnly=arguments?.getString("publicControlOnly")=="true";super.onCreate(arguments); start() }
    override fun onStart() {
        val result = Bundle()
        var activity: Activity? = null
        var web: WebView? = null
        var originalStore: String? = null
        fun js(script: String): String {
            val latch = CountDownLatch(1)
            var value = ""
            runOnMainSync { web!!.evaluateJavascript(script) { value = it; latch.countDown() } }
            check(latch.await(10, TimeUnit.SECONDS)) { "JavaScript timeout" }
            return value
        }
        fun until(script: String) {
            val deadline = System.currentTimeMillis() + 30000
            while (System.currentTimeMillis() < deadline) {
                if (js(script) == "true") return
                Thread.sleep(150)
            }
            error("Screen assertion failed: $script")
        }
        fun capture(name: String) {
            waitForIdleSync()
            Thread.sleep(1500) // WebView 화면 그리기가 완료된 뒤 캡처합니다.
            val bitmap = uiAutomation.takeScreenshot() ?: error("Screenshot unavailable")
            val folder = File(targetContext.cacheDir, "course-check").apply { mkdirs() }
            File(folder, "$name.png").outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
            bitmap.recycle()
        }
        fun scrollToSection(selector: String) {
            repeat(40) {
                val top=js("document.querySelector("+org.json.JSONObject.quote(selector)+").getBoundingClientRect().top").toDoubleOrNull() ?: error("Section position unavailable")
                if(top>=70&&top<300)return
                run {
                    val metrics=targetContext.resources.displayMetrics
                    val x=metrics.widthPixels*.5f
                    val y=metrics.heightPixels*.78f
                    val delta=((top-140)*metrics.density).toFloat().coerceIn(-metrics.heightPixels*.4f,metrics.heightPixels*.4f)
                    val endY=y-delta
                    val down=android.os.SystemClock.uptimeMillis()
                    fun touch(action: Int, position: Float) {
                        val event=android.view.MotionEvent.obtain(down,android.os.SystemClock.uptimeMillis(),action,x,position,0)
                        event.source=android.view.InputDevice.SOURCE_TOUCHSCREEN
                        uiAutomation.injectInputEvent(event,true);event.recycle()
                    }
                    touch(android.view.MotionEvent.ACTION_DOWN,y)
                    for(step in 1..12){Thread.sleep(20);touch(android.view.MotionEvent.ACTION_MOVE,y+(endY-y)*step/12)}
                    touch(android.view.MotionEvent.ACTION_UP,endY)
                    Thread.sleep(350)
                }
            }
            error("Section did not enter viewport: $selector")
        }
        try {
            activity = startActivitySync(Intent(targetContext, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            fun find(view: View): WebView? {
                if (view is WebView) return view
                if (view is ViewGroup) for (i in 0 until view.childCount) find(view.getChildAt(i))?.let { return it }
                return null
            }
            runOnMainSync {
                web = find(activity!!.window.decorView)
                if(mockOffline){
                    val target=web!!
                    target.removeJavascriptInterface("AndroidTrail")
                    target.addJavascriptInterface(object {
                        @android.webkit.JavascriptInterface fun appVersion(): String = targetContext.packageManager.getPackageInfo(targetContext.packageName,0).versionName ?: ""
                        @android.webkit.JavascriptInterface fun postMessage(message: String){
                            val request=org.json.JSONObject(message)
                            if(request.optString("action")=="api"){
                                val reply=org.json.JSONObject().put("requestId",request.getString("requestId")).put("error","검사용 오프라인 통신")
                                target.post { target.evaluateJavascript("window.onTrailAPI?.("+reply.toString()+")",null) }
                            }
                            if(request.optString("action")=="export"&&request.optString("filename")=="sangil-ttara-records-encrypted.json"){
                                val content=org.json.JSONObject.quote(request.optString("content"))
                                target.post { target.evaluateJavascript("window.__encryptedBackupForTest="+content,null) }
                            }
                        }
                    },"AndroidTrail")
                    target.evaluateJavascript("document.documentElement.removeAttribute('data-app-ready')",null)
                    target.reload()
                }
            }
            result.putBoolean("mockOffline",mockOffline)
            until("Boolean(document.querySelector('#mountain-grid article'))")
            until("document.documentElement.getAttribute('data-app-ready')==='true'")
            originalStore = JSONTokener(js("localStorage.getItem('seoul-trail-v1')")).nextValue() as? String
            // 진행 중인 산행이 있으면 검사를 중단합니다.
            check(js("!JSON.parse(localStorage.getItem('seoul-trail-v1')||'{}').activeSession") == "true") { "Active hike: test refused" }
            val installedVersion = targetContext.packageManager.getPackageInfo(targetContext.packageName, 0).versionName
            check(js("document.querySelector('.release-strip').textContent.includes(" + org.json.JSONObject.quote(installedVersion) + ")") == "true")
            check(js("AndroidTrail.appVersion()===" + org.json.JSONObject.quote(installedVersion)) == "true")
            if(publicControlOnly){
                check(!mockOffline)
                js("location.hash='mountain/national-8ccc33ae3326'")
                until("Boolean(document.querySelector('#national-control-panel'))")
                js("document.querySelector('#national-park-control').open=true;document.querySelector('#national-control-panel [data-action=\"notices-refresh\"]').click()")
                until("document.querySelectorAll('#national-control-panel .notice-list li').length===3")
                check(js("['지리산경남','지리산전북','지리산전남'].every(name=>document.querySelector('#national-control-panel').textContent.includes(name))") == "true")
                check(js("!document.querySelector('#national-control-panel').textContent.includes('북한산')&&!document.querySelector('[data-action=\"start\"]')") == "true")
                scrollToSection("#national-control-panel")
                capture("20-live-park-control")
                result.putBoolean("livePublicControlReceived",true)
                result.putBoolean("individualRouteOpeningVerified",false)
                result.putBoolean("userGPSStarted",false)
                result.putBoolean("passed",true)
            }else{
            capture("00-update-home")
            check(js("document.querySelector('#results-count').textContent.includes('106개의 산')") == "true")
            js("document.querySelector('#search').value='한라산';document.querySelector('#search').dispatchEvent(new Event('input',{bubbles:true}))")
            until("document.querySelectorAll('#mountain-grid .mountain-card').length===1")
            js("document.querySelector('#mountain-grid [data-action=\"detail\"]').click()")
            until("Boolean(document.querySelector('.national-detail'))")
            check(js("document.querySelector('.national-detail h1').textContent==='한라산'") == "true")
            check(js("!document.querySelector('#main [data-action=\"start\"]')") == "true")
            capture("07-national-hallasan")
            check(js("document.querySelectorAll('.official-review-card').length===4&&document.querySelectorAll('.official-review-card details').length===2") == "true")
            check(js("document.querySelector('#official-course-review').textContent.includes('현재 개방 여부는 미확인')") == "true")
            result.putBoolean("officialCourseReviewConflictAndScopeTested",true)
            js("window.__officialCheckReturn=location.hash;location.hash='mountain/national-8ccc33ae3326'")
            until("document.querySelectorAll('.official-review-card').length===4&&document.querySelector('.national-detail h1').textContent==='지리산'")
            js("document.querySelectorAll('[data-action=\"national-official-compare\"]')[0].click();document.querySelectorAll('[data-action=\"national-official-compare\"]')[1].click()")
            until("Boolean(document.querySelector('#official-course-comparison'))")
            check(js("document.querySelector('#official-course-comparison').textContent.includes('10.8 km')&&document.querySelector('#official-course-comparison').textContent.includes('왕복')&&document.querySelector('#official-course-comparison').textContent.includes('거리·시간의 기준이 서로 다릅니다')") == "true")
            result.putBoolean("officialExpandedComparisonBasisTested",true)
            js("location.hash=window.__officialCheckReturn")
            until("document.querySelector('.national-detail h1').textContent==='한라산'")


            js("document.querySelector('#national-route-search').value='없는경유지검사';document.querySelector('#national-route-search').dispatchEvent(new Event('input',{bubbles:true}))")
            check(js("document.querySelector('#national-route-browser').textContent.includes('조건에 맞는 경로가 없어요')") == "true")
            js("document.querySelector('[data-action=\"national-gpx-reset\"]').click();document.querySelectorAll('[data-action=\"national-gpx-select\"]')[1].click()")
            check(js("document.querySelector('#national-route-preview h3').textContent.startsWith('경로 2')") == "true")
            js("const check=document.querySelector('[data-trip-check=\"water\"]');check.checked=true;check.dispatchEvent(new Event('change',{bubbles:true}))")
            check(js("JSON.stringify(JSON.parse(localStorage.getItem('seoul-trail-v1')).tripPreparation).includes('water')") == "true")
            check(js("document.querySelectorAll('.mountain-quick-nav button').length===6") == "true")
            result.putBoolean("nationalRouteBrowserAndPreparationTested",true)

            js("document.querySelector('#national-preparation-details').open=true;document.querySelector('#national-weather-panel [data-action=\"weather-refresh\"]').click()")
            until("document.querySelector('#national-weather-panel').textContent.includes('기상청 날씨 연결 준비 중')")
            check(js("!document.querySelector('#national-weather-panel .weather-now')") == "true")
            scrollToSection("#national-weather-panel")
            capture("11-national-weather-pending")
            result.putBoolean("nationalWeatherPendingTested",true)
            check(js("document.querySelectorAll('#national-route-select option').length===5") == "true")
            js("(()=>{const select=document.querySelector('#national-route-select');select.selectedIndex=1;select.dispatchEvent(new Event('change',{bubbles:true}));return true;})()")
            until("document.querySelector('#national-route-preview').textContent.includes('15.33km')")
            scrollToSection("#national-route-preview")
            capture("09-national-gpx-preview")
            result.putBoolean("nationalGPXPreviewTested",true)
            js("document.querySelector('.national-facility-panel').open=true;const select=document.querySelector('#national-facility-radius');select.value='1.5';select.dispatchEvent(new Event('change',{bubbles:true}))")
            until("document.querySelector('.national-facility-panel').open")
            check(js("document.querySelectorAll('.national-facility-panel .facility-item').length>0") == "true")
            scrollToSection(".national-facility-panel .facility-list")
            capture("14-national-facilities")
            js("(()=>{const kind=document.querySelector('#national-facility-kind');kind.value='parking';kind.dispatchEvent(new Event('change',{bubbles:true}));return true;})()")
            check(js("document.querySelectorAll('.national-facility-panel .facility-item').length>0&&Array.from(document.querySelectorAll('.national-facility-panel .facility-item .tag')).every(el=>el.textContent==='주차장')") == "true")
            js("(()=>{const kind=document.querySelector('#national-facility-kind');kind.value='restaurant';kind.dispatchEvent(new Event('change',{bubbles:true}));return true;})()")
            check(js("document.querySelectorAll('.national-facility-panel .facility-item').length===0&&document.querySelector('.national-facility-panel').textContent.includes('실제 시설이 없다는 뜻은 아닙니다')") == "true")
            check(js("Array.from(document.querySelectorAll('.national-facility-panel .facility-item .tag')).every(el=>el.textContent==='식당')") == "true")
            js("const origin=document.querySelector('#national-facility-origin');origin.value='end';origin.dispatchEvent(new Event('change',{bubbles:true}))")
            check(js("document.querySelector('#national-route-select').selectedIndex===1") == "true")
            js("document.querySelector('.national-facility-panel').open=false")
            result.putBoolean("nationalFacilitiesFilterTested",true)
            js("document.querySelector('.national-route-compare-controls [data-action=\"national-gpx-compare\"]').click()")
            js("(()=>{const select=document.querySelector('#national-route-select');select.selectedIndex=2;select.dispatchEvent(new Event('change',{bubbles:true}));return true;})()")
            js("document.querySelector('.national-route-compare-controls [data-action=\"national-gpx-compare\"]').click()")
            until("Boolean(document.querySelector('#national-gpx-comparison'))")
            check(js("document.querySelectorAll('#national-gpx-comparison svg polyline').length>=2") == "true")
            js("(()=>{const select=document.querySelector('#national-route-sort');select.value='short';select.dispatchEvent(new Event('change',{bubbles:true}));return true;})()")
            check(js("document.querySelector('#national-route-select option').textContent.includes('7.89km')") == "true")
            check(js("document.querySelector('#national-route-preview h3').textContent.includes('7.89km')") == "true")
            check(js("document.querySelector('#national-route-preview a').href.startsWith('https://www.openstreetmap.org/?mlat=')") == "true")
            scrollToSection("#national-gpx-comparison")
            capture("10-national-gpx-compare")
            result.putBoolean("nationalGPXComparisonTested",true)
            val savedNationalRoute = js("document.querySelector('#national-route-select').value")
            js("window.__savedNationalRoute=document.querySelector('#national-route-select').value;(()=>{const button=document.querySelector('[data-action=\"national-gpx-favorite\"]');if(button.getAttribute('aria-pressed')!=='true')button.click();return true;})()")
            js("location.hash='my'")
            until("Boolean(document.querySelector('.national-saved-panel'))")
            check(js("Array.from(document.querySelectorAll('.national-saved-panel [data-action=\"open-national-route\"]')).some(b=>b.dataset.id===window.__savedNationalRoute)") == "true")
            scrollToSection(".national-saved-panel")
            capture("12-national-saved-routes")
            js("Array.from(document.querySelectorAll('.national-saved-panel [data-action=\"open-national-route\"]')).find(b=>b.dataset.id===window.__savedNationalRoute).click()")
            until("Boolean(document.querySelector('#national-route-select'))")
            check(js("document.querySelector('#national-route-select').value===window.__savedNationalRoute") == "true")
            js("document.documentElement.removeAttribute('data-app-ready');location.reload()")
            until("document.documentElement.getAttribute('data-app-ready')==='true'")
            check(js("document.querySelector('[data-action=\"national-gpx-favorite\"]')!==null") == "true")
            js("location.hash='my'")
            until("Boolean(document.querySelector('.national-saved-panel'))")
            check(js("Array.from(document.querySelectorAll('.national-saved-panel [data-action=\"open-national-route\"]')).some(b=>b.dataset.id==="+savedNationalRoute+")") == "true")
            js("Array.from(document.querySelectorAll('.national-saved-panel [data-action=\"open-national-route\"]')).find(b=>b.dataset.id==="+savedNationalRoute+").click()")
            until("Boolean(document.querySelector('.national-detail'))")
            result.putBoolean("nationalRouteFavoritePersistenceTested",true)
            js("document.querySelector('[data-action=\"national-gpx-favorite\"]').click();location.hash='my'")
            until("Boolean(document.querySelector('.national-saved-panel'))")
            js("document.querySelector('[data-action=\"national-route-import\"]').click()")
            until("Boolean(document.querySelector('#national-route-backup-file-form'))")
            js("(()=>{const dt=new DataTransfer();dt.items.add(new File([JSON.stringify({format:'sangil-ttara-national-route-favorites',schemaVersion:1,favorites:["+savedNationalRoute+"]})],'test-national-favorites.json',{type:'application/json'}));const form=document.querySelector('#national-route-backup-file-form');form.querySelector('input').files=dt.files;form.requestSubmit();return true;})()")
            until("Boolean(document.querySelector('#national-route-restore-form'))")
            check(js("document.querySelector('#dialog-body').textContent.includes('추가 1개')") == "true")
            capture("13-national-favorite-restore")
            js("document.querySelector('#national-route-restore-form').requestSubmit()")
            until("Boolean(document.querySelector('.national-saved-panel'))")
            check(js("Array.from(document.querySelectorAll('.national-saved-panel [data-action=\"open-national-route\"]')).some(b=>b.dataset.id==="+savedNationalRoute+")") == "true")
            js("Array.from(document.querySelectorAll('.national-saved-panel [data-action=\"open-national-route\"]')).find(b=>b.dataset.id==="+savedNationalRoute+").click()")
            until("Boolean(document.querySelector('.national-detail'))")
            result.putBoolean("nationalRouteBackupRestoreTested",true)
            js("document.querySelectorAll('.reference-course [data-action=\"national-compare\"]')[0].click()")
            js("document.querySelectorAll('.reference-course [data-action=\"national-compare\"]')[1].click()")
            until("Boolean(document.querySelector('.national-detail .course-comparison'))")
            scrollToSection(".course-table-scroll")
            capture("08-national-comparison")
            js("location.hash='home'")
            until("Boolean(document.querySelector('#search'))")
            js("document.querySelector('#search').value='';document.querySelector('#search').dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#discovery-region').value='제주';document.querySelector('#discovery-region').dispatchEvent(new Event('change',{bubbles:true}))")
            until("document.querySelectorAll('#mountain-grid .mountain-card').length===1")
            check(js("document.querySelector('#mountain-grid').textContent.includes('한라산')") == "true")
            js("document.querySelector('#discovery-region').value='all';document.querySelector('#discovery-region').dispatchEvent(new Event('change',{bubbles:true}))")
            result.putBoolean("nationalSearchAndRegionTested",true)
            js("document.querySelector('[data-action=\"detail\"][data-id=\"bukhansan\"]').click()")
            until("document.querySelectorAll('.course-option').length===4")
            capture("01-courses")
            js("(()=>{const button=document.querySelector('[data-action=\"course-favorite\"][data-id=\"bukhan-baegundae\"]');if(button.getAttribute('aria-pressed')!=='true')button.click();return true;})()")
            check(js("(()=>{const s=JSON.parse(localStorage.getItem('seoul-trail-v1'));return s.coursePersonal[s.user?.id||'guest'].favorites.includes('bukhan-baegundae');})()") == "true")
            js("location.hash='my'")
            until("Boolean(document.querySelector('.personal-course-row'))")
            scrollToSection(".personal-courses")
            capture("06-personal-courses")
            js("location.hash='courses'")
            until("document.querySelectorAll('.course-option').length===4")
            js("document.querySelector('.course-option h3 a').click()")
            until("Boolean(document.querySelector('.course-nearby'))")
            check(js("document.querySelector('.course-arrival').textContent.includes('백운대탐방지원센터')") == "true")
            js("document.querySelector('[data-action=\"plan\"][data-course-id=\"bukhan-baegundae\"]').click()")
            until("Boolean(document.querySelector('#plan-form')||document.querySelector('#login-form'))")
            if(mockOffline){
                js("(()=>{const form=document.querySelector('#login-form');if(form){form.querySelector('[name=nickname]').value='코스일정검사';form.requestSubmit();}return Boolean(form);})()")
                until("Boolean(document.querySelector('#plan-form'))")
            }
            result.putString("planDialogState",js("JSON.stringify({login:!!document.querySelector('#login-form'),password:!!document.querySelector('#login-form [name=password]'),plan:!!document.querySelector('#plan-form'),storage:document.querySelector('#plan-form [data-plan-storage]')?.getAttribute('data-plan-storage')})"))
            capture("05-course-plan-form")
            val localPlan=js("Boolean(document.querySelector('#plan-form [data-plan-storage=\"device\"]'))") == "true"
            result.putBoolean("localCoursePlanSaved",localPlan)
            if(localPlan){
                capture("05-course-plan-form")
                js("document.querySelector('#plan-form [name=title]').value='코스 일정 기능 검사';document.querySelector('#plan-form [name=date]').value='2026-12-20';document.querySelector('#plan-form').requestSubmit()")
                until("Boolean(document.querySelector('.plan-course-summary'))")
                check(js("JSON.parse(localStorage.getItem('seoul-trail-v1')).plans.some(p=>p.title==='코스 일정 기능 검사'&&p.courseId==='bukhan-baegundae'&&p.storage==='device')") == "true")
                js("location.hash='course/bukhan-baegundae'")
                until("Boolean(document.querySelector('.course-nearby'))")
            }else{js("document.querySelector('#dialog [data-action=\"close\"]').click()")}
            js("document.querySelector('#course-facility-radius').value='0.5';document.querySelector('#course-facility-radius').dispatchEvent(new Event('change',{bubbles:true}))")
            until("document.querySelector('#course-facility-radius').value==='0.5'")
            js("document.querySelector('[data-action=\"course-facility-filter\"][data-kind=\"restaurant\"]').click()")
            until("document.querySelector('[data-kind=\"restaurant\"]').getAttribute('aria-pressed')==='true'")
            js("document.querySelector('#course-facility-radius').value='1';document.querySelector('#course-facility-radius').dispatchEvent(new Event('change',{bubbles:true}))")
            until("document.querySelector('#course-facility-radius').value==='1'")
            scrollToSection(".course-nearby")
            result.putString("facilitiesScroll",js("window.scrollY"))
            capture("04-course-facilities")
            js("document.querySelector('a[href=\"#courses\"]').click()")
            until("document.querySelectorAll('.course-option').length===4")
            js("document.querySelector('[data-action=\"compare-toggle\"][data-id=\"bukhan-baegundae\"]').click()")
            js("document.querySelector('[data-action=\"compare-toggle\"][data-id=\"bukhan-fortress\"]').click()")
            js("document.querySelector('[data-action=\"compare-open\"]').click()")
            until("document.querySelectorAll('.course-comparison thead th').length===3")
            capture("02-compare")
            js("document.querySelector('[data-action=\"choose-course\"][data-id=\"bukhan-baegundae\"]').click()")
            until("Boolean(document.querySelector('[data-action=\"start\"]:disabled'))")
            check(js("document.querySelector('.recording').textContent.includes('1.9')") == "true")
            check(js("getComputedStyle(document.querySelector('.map-tools')).display==='none'") == "true")
            capture("03-selected")
            js("document.querySelector('[data-action=\"reset-course\"]').click()")
            until("Boolean(document.querySelector('[data-action=\"start\"]:not(:disabled)'))")
            // 검사 전용 예시 기록. finally에서 기존 저장소를 복원합니다.
            js("(()=>{const s=JSON.parse(localStorage.getItem('seoul-trail-v1')||'{}'),t=Date.now()-1800000; s.user=null;s.activeSession=null;s.reviews=[];s.records=[{id:'record-view-test',mountainId:'national-17874a8786b0',date:'가상기기 예시 기록',mode:'record-only',complete:false,startedAt:t,km:1.85,minutes:23,points:Array.from({length:120},(_,i)=>({lat:33.36+i*.00005,lng:126.53+Math.sin(i/16)*.0015,time:t+i*10000+(i>=60?180000:0),accuracy:5}))}];localStorage.setItem('seoul-trail-v1',JSON.stringify(s));location.hash='#my';document.documentElement.removeAttribute('data-app-ready');location.reload()})()")
            until("document.documentElement.getAttribute('data-app-ready')==='true'&&Boolean(document.querySelector('[data-action=\"record-detail\"]'))")
            js("document.querySelector('#record-search').value='없는예시산';document.querySelector('#record-search').dispatchEvent(new Event('input',{bubbles:true}))")
            check(js("!document.querySelector('.record')&&JSON.parse(localStorage.getItem('seoul-trail-v1')).records.length===1") == "true")
            js("document.querySelector('[data-action=\"record-filter-reset\"]').click();const mode=document.querySelector('#record-mode');mode.value='guided';mode.dispatchEvent(new Event('change',{bubbles:true}))")
            check(js("!document.querySelector('.record')") == "true")
            js("document.querySelector('#record-mode').value='record-only';document.querySelector('#record-mode').dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#record-sort').value='distance';document.querySelector('#record-sort').dispatchEvent(new Event('change',{bubbles:true}))")
            check(js("Boolean(document.querySelector('.record'))&&JSON.parse(localStorage.getItem('seoul-trail-v1')).records[0].points.length===120") == "true")
            scrollToSection("#record-library-results")
            capture("18-record-library")
            result.putBoolean("recordLibraryFiltersAndOriginalPointsTested",true)

            js("document.querySelector('[data-action=\"record-detail\"]').click()")
            until("Boolean(document.querySelector('.record-path'))")
            check(js("document.querySelectorAll('.record-path polyline').length===2") == "true")
            check(js("document.querySelector('.record-detail').textContent.includes('완주 판정 없음')&&document.querySelector('.record-detail').textContent.includes('연결하지 않은 구간 1곳')") == "true")
            check(js("document.querySelector('.record-path').getBoundingClientRect().right<=innerWidth") == "true")
            capture("15-record-path")
            js("document.querySelector('[data-action=\"close\"]').click()")
            check(js("JSON.parse(localStorage.getItem('seoul-trail-v1')).records[0].points.length===120") == "true")
            result.putBoolean("recordPathDetailTested",true)
            check(js("Boolean(globalThis.crypto?.subtle)") == "true")
            js("document.querySelector('[data-action=\"export-encrypted\"]').click()")
            until("Boolean(document.querySelector('#encrypted-export-form'))")
            capture("17-encrypted-backup")
            js("(()=>{const f=document.querySelector('#encrypted-export-form');f.querySelector('[name=backupPassword]').value='example-backup-phrase-long';f.querySelector('[name=backupRepeat]').value='example-backup-phrase-long';f.querySelector('[name=understand]').checked=true;f.requestSubmit()})()")
            until("typeof window.__encryptedBackupForTest==='string'")
            val encryptedBackup=JSONTokener(js("window.__encryptedBackupForTest")).nextValue() as String
            check(org.json.JSONObject(encryptedBackup).getString("format")=="sangil-ttara-encrypted-records")
            check(!encryptedBackup.contains("example-backup-phrase-long")&&!encryptedBackup.contains("mountainId"))
            js("(()=>{const s=JSON.parse(localStorage.getItem('seoul-trail-v1'));s.records=[];localStorage.setItem('seoul-trail-v1',JSON.stringify(s));document.documentElement.removeAttribute('data-app-ready');location.reload()})()")
            until("document.documentElement.getAttribute('data-app-ready')==='true'&&Boolean(document.querySelector('[data-action=\"import-records\"]'))")
            js("document.querySelector('[data-action=\"import-records\"]').click()")
            until("Boolean(document.querySelector('#backup-file-form'))")
            js("(()=>{const f=document.querySelector('#backup-file-form'),dt=new DataTransfer();dt.items.add(new File(["+org.json.JSONObject.quote(encryptedBackup)+"],'encrypted-test.json',{type:'application/json'}));f.querySelector('input[type=file]').files=dt.files;f.querySelector('[name=backupPassword]').value='wrong-backup-phrase-long';f.requestSubmit()})()")
            until("document.querySelector('#backup-file-form #form-error').textContent.includes('일치하지')")
            check(js("JSON.parse(localStorage.getItem('seoul-trail-v1')).records.length===0") == "true")
            js("document.querySelector('#backup-file-form [name=backupPassword]').value='example-backup-phrase-long';document.querySelector('#backup-file-form').requestSubmit()")
            until("Boolean(document.querySelector('#restore-records-form'))")
            js("document.querySelector('#restore-records-form').requestSubmit()")
            until("Boolean(document.querySelector('.record'))")
            check(js("(()=>{const r=JSON.parse(localStorage.getItem('seoul-trail-v1')).records;return r.length===1&&r[0].points.length===120&&!r[0].complete})()") == "true")
            result.putBoolean("encryptedGPSBackupTested",true)
            js("document.querySelector('.record [data-action=\"review\"]').click()")
            until("Boolean(document.querySelector('#review-form')||document.querySelector('#login-form'))")
            js("(()=>{const f=document.querySelector('#login-form');if(f){f.querySelector('[name=nickname]').value='전국후기검사';f.requestSubmit()}})()")
            until("Boolean(document.querySelector('#review-form'))")
            check(js("document.querySelector('#review-form').dataset.storage==='device'") == "true")
            js("document.querySelector('#review-form [name=text]').value='가상기기에서 작성한 한라산 예시 후기';document.querySelector('#review-form').requestSubmit()")
            until("Boolean(document.querySelector('#national-review-panel .review'))")
            check(js("document.querySelector('#national-review-panel').textContent.includes('가상기기에서 작성한 한라산 예시 후기')") == "true")
            js("document.querySelector('#national-review-panel [data-action=\"edit-review\"]').click()")
            until("Boolean(document.querySelector('#review-form'))")
            js("document.querySelector('#review-form [name=text]').value='수정한 한라산 예시 후기';document.querySelector('#review-form').requestSubmit()")
            until("Boolean(document.querySelector('#national-review-panel'))&&document.querySelector('#national-review-panel').textContent.includes('수정한 한라산 예시 후기')")
            js("document.documentElement.removeAttribute('data-app-ready');location.reload()")
            until("document.documentElement.getAttribute('data-app-ready')==='true'&&Boolean(document.querySelector('#national-review-panel .review'))")
            scrollToSection("#national-review-panel")
            check(js("(()=>{const p=document.querySelector('#national-review-panel').getBoundingClientRect();return p.top>=0&&p.top<300})()") == "true")
            capture("16-national-review")
            js("document.querySelector('#national-review-panel [data-action=\"delete-review\"]').click()")
            until("Boolean(document.querySelector('[data-action=\"confirm-delete-review\"]'))")
            js("document.querySelector('[data-action=\"confirm-delete-review\"]').click()")
            until("Boolean(document.querySelector('#national-review-panel'))&&!document.querySelector('#national-review-panel .review')")
            result.putBoolean("nationalReviewCRUDAndPersistenceTested",true)
            result.putString("result", "PASS: installed version matches screen, home entry, favorite persistence and personal list, course start facilities and filters, 4 courses, comparison, selection, GPS guard, legacy switch")
            result.putString("screenshots", "course-check/01-courses.png,02-compare.png,03-selected.png")
            result.putBoolean("passed", true)
            }
        } catch (error: Throwable) {
            result.putBoolean("passed", false)
            result.putString("error", error.toString())
        } finally {
            if (originalStore != null && web != null) {
                val quoted = org.json.JSONObject.quote(originalStore)
                js("localStorage.setItem('seoul-trail-v1',$quoted)")
            }
            activity?.let { runOnMainSync { it.finish() } }
        }
        finish(if (result.getBoolean("passed")) Activity.RESULT_OK else Activity.RESULT_CANCELED, result)
    }
}
