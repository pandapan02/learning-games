/* 词林大厅：纯 Canvas 插画与操作区，词库和存档仍由外壳提供。 */
(function (LG) {
  var u = LG.ui, tab = 0;
  var groups = [
    [['memory','翻盖记忆','记住位置再翻牌','?'],['matchup','找配对','消除八组词卡','Aa'],['memo','背诵','先想一想再揭晓','A'],['quiz','选择','挑出正确释义','✓'],['match','连线','从左到右配成对','∞'],['review','错词复练','再认一次错过的词','↺']],
    [['snake','单词蛇','滑动转向吃字母','S'],['runner','单词酷跑','选对答案跳过坑','»'],['adventure','冒险','跳起来收集金币','★'],['duel','双人对战','同屏比一比','VS'],['board','大富翁','掷骰子拼单词','6']],
    [['spell','拼写','按顺序点字母','abc'],['build','拼装','把词块组合起来','+'],['hangman','单词猜谜','补上缺失的字母','_?']]
  ];
  function color(day, night) { return LG.theme.isDark() ? night : day; }
  function dot(g,x,y,r,c) { g.fillStyle=u.color(c,'fill'); g.beginPath(); g.arc(x,y,r,0,Math.PI*2); g.fill(); }
  function poly(g,a,c) {
    g.fillStyle=u.color(c,'fill'); g.beginPath(); g.moveTo(a[0],a[1]);
    for(var j=2;j<a.length;j+=2) g.lineTo(a[j],a[j+1]); g.closePath(); g.fill();
  }
  function oval(g,x,y,rx,ry,rot,c){
    g.fillStyle=u.color(c,'fill'); g.beginPath(); g.ellipse(x,y,rx,ry,rot||0,0,Math.PI*2); g.fill();
  }
  function panda(x,y,s) {
    var g=u.ctx(), black='rgb(45,49,60)', soft='rgb(69,74,87)', white='rgb(252,250,242)';
    var page='rgb(255,248,224)', teal='rgb(47,151,116)', amber='rgb(247,190,92)', rim='rgb(93,65,30)';
    g.save(); g.translate(x,y); g.scale(s,s);
    /* 圆耳朵、黑肩膀和白肚皮，先画在头部后面 */
    [-1,1].forEach(function(d){ dot(g,d*31,-31,17,black); dot(g,d*31,-31,8,soft); });
    dot(g,0,44,33,black); oval(g,0,48,23,22,0,white);
    dot(g,-27,61,12,black); dot(g,27,61,12,black);
    dot(g,-34,43,11,black); dot(g,34,43,11,black);
    /* 白色大圆脸和黑色眼圈 */
    oval(g,0,-10,44,38,0,white);
    oval(g,-19,-10,11.5,14,-.38,black); oval(g,19,-10,11.5,14,.38,black);
    dot(g,-19,-11,5.4,'white'); dot(g,19,-11,5.4,'white');
    dot(g,-18,-11,3.1,black); dot(g,18,-11,3.1,black);
    dot(g,-19,-12,1.3,'white'); dot(g,17,-12,1.3,'white');
    dot(g,-32,7,5.5,'rgb(246,184,173)'); dot(g,32,7,5.5,'rgb(246,184,173)');
    /* 口鼻和小微笑 */
    oval(g,0,11,22,15,0,white); oval(g,0,5,6.5,4.4,0,black);
    g.strokeStyle=black; g.lineWidth=2.1; g.lineCap='round';
    g.beginPath(); g.moveTo(0,9); g.lineTo(0,13); g.stroke();
    g.beginPath(); g.arc(-4.2,13,4.2,0,Math.PI*.85); g.stroke();
    g.beginPath(); g.arc(4.2,13,4.2,Math.PI*.15,Math.PI); g.stroke();
    /* 圆框眼镜：深色外沿 + 暖金镜框，双主题都清楚 */
    g.fillStyle='rgba(190,235,227,.17)';
    [-21,21].forEach(function(cx){ g.beginPath(); g.arc(cx,-11,16.5,0,Math.PI*2); g.fill(); });
    [5.4,3.3].forEach(function(lw,k){
      g.strokeStyle=k?amber:rim; g.lineWidth=lw; g.lineCap='round';
      [-21,21].forEach(function(cx){ g.beginPath(); g.arc(cx,-11,16.5,0,Math.PI*2); g.stroke(); });
      g.beginPath(); g.moveTo(-4.5,-13); g.quadraticCurveTo(0,-16,4.5,-13); g.stroke();
      g.beginPath(); g.moveTo(-37.5,-13); g.lineTo(-46,-16); g.moveTo(37.5,-13); g.lineTo(46,-16); g.stroke();
    });
    g.strokeStyle='rgba(255,246,207,.9)'; g.lineWidth=1.4;
    g.beginPath(); g.arc(-21,-11,16.5,Math.PI*1.08,Math.PI*1.33); g.stroke();
    g.beginPath(); g.arc(21,-11,16.5,Math.PI*1.08,Math.PI*1.33); g.stroke();
    /* 抱着一本摊开的书，爪子搭在两侧 */
    u.roundRect(-33,35,66,29,7,teal);
    u.roundRect(-29,33,27,25,4,page); u.roundRect(2,33,27,25,4,page);
    u.rect(-1,34,2,24,'rgb(205,186,146)');
    g.strokeStyle='rgba(119,133,137,.48)'; g.lineWidth=1.4;
    [-24,-18,8,14].forEach(function(ly){ g.beginPath(); g.moveTo(-24,ly); g.lineTo(-9,ly); g.stroke(); g.beginPath(); g.moveTo(8,ly); g.lineTo(24,ly); g.stroke(); });
    dot(g,-34,49,8,black); dot(g,34,49,8,black);
    g.restore();
  }
  function landscape(y) {
    var g=u.ctx(), sky=color('rgb(25,118,113)','rgb(36,48,87)');
    u.roundRect(16,y,358,186,25,sky); g.save(); g.clip(); g.translate(16,y);
    dot(g,300,42,24,'rgb(255,220,136)');
    if(LG.theme.isDark()) dot(g,292,34,21,sky);
    for(var i=0;i<10;i++) { var x=164+(i*59)%180, h=15+i*17%74; dot(g,x,h,i%3?1:2,'ivory'); }
    poly(g,[0,146,122,105,164,118,244,58,314,115,358,70,358,186,0,186],color('rgb(63,157,131)','rgb(55,87,117)'));
    poly(g,[0,158,112,133,207,147,310,98,358,120,358,186,0,186],color('rgb(112,187,131)','rgb(49,112,117)'));
    [174,207,320,341].forEach(function(x,i){var b=155-i%2*14; for(var k=0;k<3;k++)poly(g,[x-17-k*3,b+k*14-24,x,b-63+k*13,x+17+k*3,b+k*14-24],'rgb(22,90,78)');});
    dot(g,280,416,282,color('rgb(20,91,76)','rgb(24,71,74)')); panda(258,98,1.12);
    g.restore();
  }
  function action(id,label,x,y,w) {
    u.roundRect(x,y+4,w,52,17,'rgb(196,127,44)'); u.roundRect(x,y,w,52,17,'#ffc857');
    u.text(label,x+w/2,y+26,18,'rgb(52,40,24)'); u.zone(id,x,y,w,56);
  }
  function draw(st) {
    var now=new Date(), ink='#eef3f9', muted='#cfd8e3';
    landscape(102);
    u.text((now.getMonth()+1)+' 月 '+now.getDate()+' 日   /   每日练习',36,134,14,'ivory','left');
    u.text('今日五词',35,176,32,'white','left'); action('go:daily','开始练习  ›',35,210,140);
    u.roundRect(16,301,358,70,19,'#1d242e');
    var wrong=LG.wrongBook(LG.dicts.words()).filter(function(r){return r.wrong && r.lv<2;}).length;
    [['已学',st.seen+' / '+st.total],['到期复习',st.due],['错词复练',wrong+'  ›']].forEach(function(item,i){
      var x=76+i*119; if(i) u.rect(x-60,318,1,36,'#2c3646');
      u.text(String(item[1]),x,324,19,i===2?'#ffc857':ink); u.text(item[0],x,350,13,muted);
    });
    u.zone('go:review',256,301,118,70);
    ['认一认','玩一局','拼一拼'].forEach(function(label,i){
      var x=16+i*121; if(tab===i)u.roundRect(x,386,115,46,15,color('rgb(22,105,87)','rgb(45,116,103)'));
      u.text(label,x+57,409,17,tab===i?'white':muted); u.zone('tab:'+i,x,386,115,46);
    });
    groups[tab].forEach(function(row,i){
      var x=16+(i%2)*184, y=447+Math.floor(i/2)*104;
      var colors=['#1a2230','#162638','#243027','#2a1a22','#162638','#1a2230'];
      u.roundRect(x,y+3,174,91,18,'#2c3646'); u.roundRect(x,y,174,91,18,'#1d242e');
      u.roundRect(x+10,y+12,40,36,12,colors[i]); u.text(row[3],x+30,y+31,row[3].length>2?16:20,ink);
      u.text(row[1],x+56,y+31,17,ink,'left'); u.text(row[2],x+12,y+66,12,muted,'left');
      u.zone('go:'+row[0],x,y,174,94);
    });
    if(tab===2){ panda(195,691,.68); u.text('不确定时，先回「认一认」翻翻卡片',195,616,15,muted); }
    u.roundRect(16,769,358,58,17,'#222c38'); panda(50,797,.4);
    u.text('小竹  Lv.'+LG.petLevel(),79,798,16,ink,'left'); u.text('成长值  '+LG.pet().growth,352,798,15,muted,'right');
  }
  function lines(s,x,y,w,h,size,align) {
    var a=u.wrap(s,w,size);
    while(size>12 && a.length*(size+3)>h) a=u.wrap(s,w,--size);
    var n=Math.min(a.length,Math.floor(h/(size+3)));
    for(var i=0;i<n;i++) u.text(i===n-1 && a.length>n?u.fit(a.slice(i).join(''),w,size):a[i],x,y+(i-(n-1)/2)*(size+3),size,'#eef3f9',align);
  }
  LG.grove={draw:draw,panda:panda,action:action,lines:lines,tap:function(id){ if(/^tab:[012]$/.test(id)) tab=Number(id.slice(4)); },reset:function(){tab=0;}};
})(globalThis.LG);
