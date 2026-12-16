/* 本机日期与 Web daily 使用同一套种子；复练只取当前词库有过错误且等级不足 2 的词。 */
(function(LG){
  function rng(seed){
    var s=seed>>>0;
    for(var i=0;i<2;i++) s=Math.imul(s^(s>>>16),0x45d9f3b)>>>0;
    s=(s^(s>>>16))>>>0;
    return function(){ s=(Math.imul(s,1664525)+1013904223)>>>0; return s/4294967296; };
  }
  function take(a,r){ return a.splice(Math.floor(r()*a.length),1)[0]; }
  function make(dict,key,review){
    var pool=dict.slice(), pick=rng(key*7+13), words=[];
    if(review) {
      var byName=Object.create(null);
      dict.forEach(function(w){ byName[w.n]=w; });
      words=review.slice(0,5).map(function(row){return byName[row.word];}).filter(Boolean);
    } else while(words.length<5 && pool.length) words.push(take(pool,pick));
    return words.map(function(w,i){
      var r=rng(key*131+i*17+5), options=[w.t];
      var rest=dict.filter(function(d){ return d.t!==w.t && d.n!==w.n; });
      while(options.length<4 && rest.length){ var t=take(rest,r).t; if(options.indexOf(t)<0) options.push(t); }
      for(var j=options.length-1;j>0;j--){var k=Math.floor(r()*(j+1)), tmp=options[j]; options[j]=options[k]; options[k]=tmp;}
      return {w:w,options:options};
    });
  }
  function register(review){
    var name=review?'错词复练':'今日五词';
    LG.register({id:review?'review':'daily',name:name,kind:'word',mount:function(ctx){
      var d=new Date(), key=d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate();
      var questions=make(ctx.dict,key,review?ctx.review:null), n=questions.length;
      var u=ctx.ui, art=LG.grove, i=0, right=0, selected=-1, answers=[], ended=false, dead=false;
      var tiny=n && questions[0].options.length<2;
      function draw(){
        if(!n || tiny){
          art.panda(195,285,1.15);
          u.text(tiny?'至少需要两种释义':review?'暂时没有需要复练的错词':'这本词库是空的',195,412,21,'#eef3f9');
          u.text(tiny?'点顶部词库，换一本再试':review?'答错的词会来到这里，连续答对两次后移出':'请在上方选择词库',195,461,15,'#cfd8e3');
          art.action('__home','返回大厅',85,550,220); return;
        }
        if(ended){
          u.roundRect(16,136,358,534,24,'#1d242e'); art.panda(286,224,.94);
          u.text(right===n?'全部答对！':'本轮完成',42,193,24,'#eef3f9','left');
          u.text(right+' / '+n,42,250,43,'#ffc857','left');
          questions.forEach(function(q,j){var y=315+j*68;
            u.rect(36,y-31,318,1,'#2c3646'); u.text(answers[j]?'✓':'×',51,y,22,answers[j]?'#8fdca8':'#ff8a8a');
            art.lines(q.w.n,77,y,142,60,17,'left'); art.lines(q.w.t,222,y,150,60,15,'left');
          });
          art.action('__again',review?'继续复练':'重做这套',16,684,174);
          u.button('__home','返回大厅',201,684,173,54,{size:18,bg:'#222c38'}); return;
        }
        var q=questions[i], marked=selected>=0;
        u.text(name+'   '+(i+1)+' / '+n,22,152,18,'#eef3f9','left'); u.text('答对 '+right,366,152,16,'#8fdca8','right');
        var step=352/n;
        questions.forEach(function(item,j){u.roundRect(20+j*step,178,step-5,9,4,answers[j]===true?'#8fdca8':answers[j]===false?'#ff8a8a':i===j?'#ffc857':'#2c3646');});
        u.roundRect(16,209,358,175,22,'#1d242e');
        u.text('选出对应的中文意思',195,239,15,'#cfd8e3'); art.lines(q.w.n,195,299,318,75,38);
        if(q.w.p)u.text(u.fit('/'+q.w.p+'/',310,18),195,354,18,'#cfd8e3');
        q.options.forEach(function(t,j){
          var y=402+78*j, correct=marked&&t===q.w.t, bad=marked&&!correct&&j===selected;
          u.roundRect(16,y,358,68,16,correct?'#243027':bad?'#3a1f28':'#1d242e',correct?'#8fdca8':bad?'#ff8a8a':'#2c3646');
          u.roundRect(29,y+15,38,38,11,'#222c38'); u.text(correct?'✓':bad?'×':'ABCD'[j],48,y+34,19,correct?'#8fdca8':bad?'#ff8a8a':'#cfd8e3');
          art.lines(t,218,y+34,271,58,20); if(!marked)u.zone('answer:'+j,16,y,358,68);
        });
        if(marked){
          art.lines(answers[i]?'答对了！':'答案：'+q.w.t,102,751,176,64,16);
          art.action('advance',i===n-1?'看回顾':'下一题  ›',202,724,170);
        } else u.text('先想一想，再点选答案',195,764,16,'#cfd8e3');
      }
      function onTouch(id){
        if(dead || ended || !n || tiny) return;
        var q=questions[i];
        if(id==='advance' && selected>=0){ ended=++i===n; selected=-1; return; }
        if(selected>=0 || !/^answer:[0-3]$/.test(id)) return;
        var j=Number(id.slice(7)); if(j>=q.options.length)return;
        selected=j; var ok=q.options[j]===q.w.t; answers.push(ok); if(ok)right++;
        ctx.onResult(q.w.n,ok,ok?2:0);
        if(i===n-1)ctx.finish(name+' '+right+'/'+n);
      }
      return {draw:draw,onTouch:onTouch,destroy:function(){dead=true;},probe:function(){return {i:i,ended:ended,selected:selected,questions:JSON.parse(JSON.stringify(questions))};}};
    }});
  }
  register(false); register(true);
})(globalThis.LG);
