package org.nooir.live.backgroundprobe;
import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.media.*;
import android.os.*;
import android.speech.tts.*;
import java.util.Locale;
import java.util.Set;

public final class SpeechService extends Service {
 static final String START="org.nooir.live.backgroundprobe.START",STOP="org.nooir.live.backgroundprobe.STOP";
 static volatile boolean running=false;
 private final Handler h=new Handler(Looper.getMainLooper());
 private static final String CHANNEL="nooir_probe";private static final int ID=71;
 private TextToSpeech tts;private AudioManager audio;private AudioFocusRequest focus;
 private PowerManager.WakeLock wake;private ProbePlan plan;
 private boolean ended=false,speaking=false;private String lang="ms-MY",utterance=null;
 private int completed=0;
 private final Runnable tick=()->step(),timeout=()->finish("Stopped: voice initialization or speech timed out.");
 private final AudioAttributes attrs=new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build();
 private void save(String state,boolean active){getSharedPreferences("probe",MODE_PRIVATE).edit().putString("state",state).putBoolean("active",active).putInt("completed",completed).apply();}
 @Override public IBinder onBind(Intent i){return null;}
 private Notification notification(){
  NotificationManager nm=getSystemService(NotificationManager.class);
  nm.createNotificationChannel(new NotificationChannel(CHANNEL,"Nooir background test",NotificationManager.IMPORTANCE_LOW));
  if(nm.getNotificationChannel(CHANNEL).getImportance()==NotificationManager.IMPORTANCE_NONE)throw new IllegalStateException("Notifications disabled");
  PendingIntent open=PendingIntent.getActivity(this,1,new Intent(this,MainActivity.class),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
  PendingIntent stop=PendingIntent.getService(this,2,new Intent(this,SpeechService.class).setAction(STOP),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
  return new Notification.Builder(this,CHANNEL).setSmallIcon(android.R.drawable.ic_media_play).setContentTitle("Nooir background audio test").setContentText("Two-minute test. Tap Stop anytime.").setContentIntent(open).setOngoing(true).setOnlyAlertOnce(true).addAction(new Notification.Action.Builder(android.R.drawable.ic_media_pause,"Stop",stop).build()).build();
 }
 @Override public int onStartCommand(Intent i,int flags,int startId){
  if(i==null||!START.equals(i.getAction())){finish("Stopped by creator.");return START_NOT_STICKY;}
  if(running)return START_NOT_STICKY;
  try{
   if(!getSystemService(NotificationManager.class).areNotificationsEnabled())throw new IllegalStateException("Notifications disabled");
   if(Build.VERSION.SDK_INT>=29)startForeground(ID,notification(),ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);else startForeground(ID,notification());
   running=true;completed=0;lang="en-US".equals(i.getStringExtra("lang"))?"en-US":"ms-MY";
   save("Initializing installed local voice…",true);
   audio=getSystemService(AudioManager.class);
   focus=new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK).setAudioAttributes(attrs).setWillPauseWhenDucked(true).setAcceptsDelayedFocusGain(false).setOnAudioFocusChangeListener(change->{if(change<0&&speaking)finish("Stopped: audio focus lost.");},h).build();
   wake=getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,"NooirLive:FiniteAudioProbe");
   wake.setReferenceCounted(false);wake.acquire(145000L);
   h.postDelayed(timeout,15000L);tts=new TextToSpeech(getApplicationContext(),r->h.post(()->voiceReady(r)));
  }catch(RuntimeException e){finish("Stopped: background audio service unavailable.");}
  return START_NOT_STICKY;
 }
 private void voiceReady(int result){
  if(ended)return;h.removeCallbacks(timeout);
  if(result!=TextToSpeech.SUCCESS||tts==null){finish("Stopped: TTS engine unavailable.");return;}
  try{
   Locale locale=Locale.forLanguageTag(lang);Set<Voice> voices=tts.getVoices();Voice selected=null;
   if(voices!=null)for(Voice v:voices){
    if(v!=null&&v.getLocale()!=null&&locale.getLanguage().equals(v.getLocale().getLanguage())&&!v.isNetworkConnectionRequired()&&(v.getFeatures()==null||!v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED))){
     if(selected==null||v.getName().compareTo(selected.getName())<0)selected=v;
    }
   }
   if(selected==null||tts.setVoice(selected)!=TextToSpeech.SUCCESS){finish("Stopped: matching installed offline voice unavailable.");return;}
   if(tts.setAudioAttributes(attrs)!=TextToSpeech.SUCCESS){finish("Stopped: audio setup unavailable.");return;}
   if(tts.setOnUtteranceProgressListener(new UtteranceProgressListener(){
    @Override public void onStart(String id){}
    @Override public void onDone(String id){h.post(()->complete(id));}
    @Override public void onError(String id){h.post(()->error(id));}
    @Override public void onStop(String id,boolean interrupted){h.post(()->error(id));}
   })!=TextToSpeech.SUCCESS){finish("Stopped: speech callbacks unavailable.");return;}
   plan=new ProbePlan(SystemClock.elapsedRealtime());step();
  }catch(RuntimeException e){finish("Stopped: offline voice setup failed.");}
 }
 private void step(){
  if(ended||plan==null)return;long now=SystemClock.elapsedRealtime();
  if(plan.expired(now)){finish("Two-minute test ended. Record what you actually heard.");return;}
  if(!speaking){int n=plan.due(now);if(n>0){
   try{
    speaking=true;if(audio.requestAudioFocus(focus)!=AudioManager.AUDIOFOCUS_REQUEST_GRANTED){finish("Stopped: audio focus unavailable.");return;}
    utterance="probe-"+n;String phrase=lang.equals("ms-MY")?"Ujian suara Nooir. Nombor "+n+".":"Nooir audio test. Number "+n+".";
    save("Test running. Phrase "+n+" requested.",true);h.postDelayed(timeout,15000L);
    if(tts.speak(phrase,TextToSpeech.QUEUE_FLUSH,null,utterance)!=TextToSpeech.SUCCESS){finish("Stopped: speech request failed.");return;}
   }catch(RuntimeException e){finish("Stopped: audio request failed.");return;}
  }}
  h.postDelayed(tick,500L);
 }
 private void complete(String id){if(ended||!speaking||!id.equals(utterance))return;speaking=false;utterance=null;completed++;h.removeCallbacks(timeout);releaseFocus();save("Background test running. Listen for next phrase.",true);}
 private void error(String id){if(!ended&&speaking&&id.equals(utterance))finish("Stopped: speech interrupted or failed.");}
 private void releaseFocus(){if(audio!=null&&focus!=null)try{audio.abandonAudioFocusRequest(focus);}catch(RuntimeException ignored){}}
 private void finish(String state){if(ended)return;ended=true;running=false;save(state,false);cleanup();stopForeground(STOP_FOREGROUND_REMOVE);stopSelf();}
 private void cleanup(){h.removeCallbacksAndMessages(null);speaking=false;if(tts!=null){try{tts.stop();tts.shutdown();}catch(RuntimeException ignored){}tts=null;}releaseFocus();if(wake!=null&&wake.isHeld())try{wake.release();}catch(RuntimeException ignored){}}
 @Override public void onDestroy(){if(!ended){ended=true;running=false;save("Stopped or interrupted. Restart explicitly.",false);cleanup();}super.onDestroy();}
}
