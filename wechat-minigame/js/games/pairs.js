/* 两种配对模式共用牌组。每轮剔除同义或重名的牌，保证答案唯一。 */
(function(LG){
  function shuffle(a){
    for(var i=a.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1)),tmp=a[j];a[j]=a[i];a[i]=tmp;}
    return a;
  }
  var levels=[['简单',3,9],['进阶',6,20],['挑战',8,28]];
  function register(hidden){
    var name=hidden?'翻盖记忆':'找配对';
    LG.register({id:hidden?'memory':'matchup',name:name,kind:'word',mount:function(ctx){
      var u=ctx.ui,art=LG.grove,cards=[],first=null,second=null,matched=0,flips=0,misses=0;
      var timer=null,phase='choose',level,dead=false,tip='';
      function delay(ms,cb){clearTimeout(timer);timer=setTimeout(function(){if(dead)return;cb();ctx.redraw();},ms);}
      function start(index){
        level=levels[index]; var names=Object.create(null),meanings=Object.create(null);
        var pool=shuffle(ctx.dict.slice()).filter(function(w){
          var key=w.n.trim().toLowerCase(),label=w.t.trim();
          if(!label || !key || names[key] || meanings[label] || (hidden && !/^[a-z]{2,12}$/.test(key)))return false;
          names[key]=meanings[label]=true; return true;
        });
        if(pool.length<level[1]){tip='需要 '+level[1]+' 组不同的词义，请切换词库';return;}
        pool.slice(0,level[1]).forEach(function(w,j){
          cards.push({pair:j,text:w.n,word:w.n,en:true},{pair:j,text:w.t,word:w.n,en:false});
        });
        shuffle(cards); phase='play'; tip='';
        if(hidden && index!==2){phase='preview';delay(2000,function(){phase='play';});}
      }
      if(!hidden)start(2);
      function draw(){
        if(phase==='choose'){
          art.panda(195,215,1); u.text(name,195,311,30,'#eef3f9');
          if(hidden)levels.forEach(function(l,i){
            var y=371+i*105; u.roundRect(22,y,346,86,19,'#1d242e','#2c3646');
            u.text(l[0],48,y+42,22,'#eef3f9','left'); u.text(l[1]*2+' 张  ·  '+(i===2?'无预览':'预览 2 秒'),132,y+27,17,'#cfd8e3','left');
            u.text('目标不超过 '+l[2]+' 次',132,y+58,15,'#ffc857','left'); u.zone('level:'+i,22,y,346,86);
          });
          if(tip)u.text(tip,195,715,16,'#ff8a8a');
          if(!hidden){art.action('__home','返回大厅',88,756,214);} return;
        }
        u.text(name,18,157,23,'#eef3f9','left'); u.text('配好 '+matched+' / '+level[1]+' 组',370,157,17,'#8fdca8','right');
        u.text(hidden?level[0]+'    翻牌 '+flips+' 次  ·  目标 ≤ '+level[2]:'点一组中英文消除  ·  失误 '+misses+' 次',195,201,16,'#cfd8e3');
        var cols=level[1]===3?3:4, w=366/cols, h=447/(level[1]*2/cols);
        cards.forEach(function(c,j){
          var x=16+j%cols*w,y=231+Math.floor(j/cols)*h,up=c===first||c===second;
          var back=hidden && !c.done && !up && phase!=='preview';
          u.roundRect(x,y+3,w-8,h-9,15,'#2c3646');
          u.roundRect(x,y,w-8,h-9,15,c.done?'#243027':up&&phase==='miss'?'#3a1f28':back?'#222c38':c.en?'#1d242e':'#162638',up?'#ffc857':null);
          var cx=x+(w-8)/2,cy=y+(h-9)/2;
          if(back){art.panda(cx,cy-6,.4); u.text(String(j+1),cx,cy+31,13,'#cfd8e3');}
          else {
            var tw=w-16,size=18,rows=u.wrap(c.text,tw,size);
            while(size>11 && (rows.length>2 || c.text.split(/\s+/).some(function(token){return u.measure(token,size)>tw;}))){size--;rows=u.wrap(c.text,tw,size);}
            rows=rows.slice(0,Math.max(2,Math.floor((h-24)/(size+3))));
            rows.forEach(function(line,k){u.text(u.fit(line,tw,size),cx,cy+(k-(rows.length-1)/2)*(size+3),size,'#eef3f9');});
            if(c.done)u.text('✓',x+w-21,y+12,13,'#8fdca8');
          }
          if(phase==='play' && !c.done)u.zone('card:'+j,x,y,w-8,h-9);
        });
        if(phase==='done'){
          u.text(hidden?(flips<=level[2]?'达标啦！':'全部配好啦！'):'八组全部消除！',195,680,22,'#8fdca8');
          if(!hidden)art.panda(195,414,1.65);
          art.action('__again',hidden?'再选难度':'再玩一局',88,724,214);
        }else if(phase!=='done')u.text(phase==='preview'?'记住位置，2 秒后盖住':phase==='miss'?'不是一对，再试一次':first?'再选一张配对':hidden?'翻开两张，找出意思相同的一对':'选一个词，再选它的意思',195,719,17,phase==='miss'?'#ff8a8a':'#cfd8e3');
      }
      function onTouch(id){
        if(dead)return;
        if(phase==='choose' && hidden && /^level:[012]$/.test(id))return start(+id.slice(6));
        if(phase!=='play' || !/^card:\d+$/.test(id))return;
        var c=cards[+id.slice(5)]; if(!c || c.done)return;
        if(c===first){if(!hidden)first=null;return;}
        flips++; if(!first){first=c;return;}
        second=c;
        if(c.pair!==first.pair){
          misses++; phase='miss'; ctx.onResult(first.en?first.word:c.word,false,0);
          delay(760,function(){first=second=null;phase='play';}); return;
        }
        first.done=c.done=true; matched++; ctx.onResult(c.word,true,2); first=second=null;
        if(!hidden)cards=cards.filter(function(v){return !v.done;});
        if(matched===level[1]){phase='done';ctx.finish(name+' '+matched+' 组');}
      }
      return {draw:draw,onTouch:onTouch,destroy:function(){dead=true;clearTimeout(timer);},probe:function(){return {phase:phase,matched:matched,flips:flips,cards:JSON.parse(JSON.stringify(cards))};}};
    }});
  }
  register(true); register(false);
})(globalThis.LG);
