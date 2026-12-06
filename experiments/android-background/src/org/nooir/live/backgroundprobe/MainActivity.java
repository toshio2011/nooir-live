package org.nooir.live.backgroundprobe;
import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.os.*;
import android.widget.*;

public final class MainActivity extends Activity {
 private final Handler ui=new Handler(Looper.getMainLooper());
 private TextView status;private Button start,stop;private RadioButton malay;
 private String notice="";
 private final Runnable refresh=new Runnable(){public void run(){
  boolean running=SpeechService.running;
  SharedPreferences p=getSharedPreferences("probe",MODE_PRIVATE);
  String state=p.getString("state","Ready. No test started.");
  if(!running&&p.getBoolean("active",false))state="Previous test interrupted. Start again explicitly.";
  status.setText(notice.isEmpty()?state+"\nCompletion callbacks: "+p.getInt("completed",0)+"\nCallbacks are not proof of audible speech.":notice);
  start.setEnabled(!running);stop.setEnabled(running);ui.postDelayed(this,1000L);
 }};
 @Override public void onCreate(Bundle saved){
  super.onCreate(saved);
  ScrollView scroll=new ScrollView(this);LinearLayout body=new LinearLayout(this);body.setOrientation(LinearLayout.VERTICAL);
  int pad=(int)(24*getResources().getDisplayMetrics().density);body.setPadding(pad,pad,pad,pad);scroll.addView(body);
  TextView title=new TextView(this);title.setText("Nooir Live");title.setTextSize(28);body.addView(title);
  TextView desc=new TextView(this);desc.setText("Background audio experiment\n\nStart a two-minute test. Switch apps or lock the screen. Listen for numbered phrases every ten seconds. No LIVE connection, account or microphone.");desc.setTextSize(16);body.addView(desc);
  RadioGroup languages=new RadioGroup(this);malay=new RadioButton(this);malay.setId(1001);malay.setText("Bahasa Melayu");
  RadioButton english=new RadioButton(this);english.setId(1002);english.setText("English");languages.addView(malay);languages.addView(english);languages.check(1001);body.addView(languages);
  start=new Button(this);start.setText("Start background test");body.addView(start);
  stop=new Button(this);stop.setText("Stop test");body.addView(stop);
  status=new TextView(this);status.setTextSize(16);body.addView(status);
  TextView hint=new TextView(this);hint.setText("\nStop is also available in the notification. A matching offline voice is required. Test safely away from important broadcasts; stop if other audio is disrupted.");body.addView(hint);
  start.setOnClickListener(v->{
   if(SpeechService.running)return;
   if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){
    notice="Allow notifications, then tap Start again.";requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},17);return;
   }
   NotificationManager nm=getSystemService(NotificationManager.class);
   if(!nm.areNotificationsEnabled()){notice="Enable notifications to keep Stop available.";return;}
   notice="";
   try{startForegroundService(new Intent(this,SpeechService.class).setAction(SpeechService.START).putExtra("lang",malay.isChecked()?"ms-MY":"en-US"));start.setEnabled(false);}
   catch(RuntimeException e){notice="Cannot start test. Reopen Nooir and try again.";}
  });
  stop.setOnClickListener(v->{notice="";stopService(new Intent(this,SpeechService.class));});
  setContentView(scroll);
 }
 @Override protected void onResume(){super.onResume();ui.removeCallbacks(refresh);refresh.run();}
 @Override protected void onPause(){ui.removeCallbacks(refresh);super.onPause();}
}
