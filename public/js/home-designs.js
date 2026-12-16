/* Moved out of index.html so the page works under the content policy (no inline scripts). */
(function(){
  var items=[
    {id:'s-boardroom',name:'The Boardroom',tag:'Stand out PDF',bg:'#0E3B3B',fg:'#ffffff'},
    {id:'s-front-page',name:'The Front Page',tag:'Stand out PDF',bg:'#17191C',fg:'#ffffff'},
    {id:'s-fanzine',name:'The Fanzine',tag:'Stand out PDF',bg:'#FF5C9A',fg:'#161F29'},
    {id:'s-course',name:'The Course',tag:'Stand out PDF',bg:'#0E3B3B',fg:'#ffffff'},
    {id:'d-teal-sidebar',name:'Teal Sidebar',tag:'Designer PDF',bg:'#14707E',fg:'#ffffff'},
    {id:'two-column-sidebar',name:'Two-Column Sidebar',tag:'Word / ATS',bg:'#1F3346',fg:'#ECE6D8'},
    {id:'d-executive-navy',name:'Executive Navy',tag:'Designer PDF',bg:'#161F29',fg:'#ECE6D8'},
    {id:'bold-header-block',name:'Bold Header Block',tag:'Word / ATS',bg:'#D2691E',fg:'#161F29'},
    {id:'d-header-band',name:'Header Band',tag:'Designer PDF',bg:'#E0B03C',fg:'#161F29'},
    {id:'vertical-timeline',name:'Vertical Timeline',tag:'Word / ATS',bg:'#1F6372',fg:'#ffffff'},
    {id:'d-minimal-elegant',name:'Minimal Elegant',tag:'Designer PDF',bg:'#5B2A4E',fg:'#ECE6D8'},
    {id:'classic-serif',name:'Classic Serif',tag:'Word / ATS',bg:'#1F3346',fg:'#ECE6D8'},
    {id:'d-timeline',name:'Timeline',tag:'Designer PDF',bg:'#14707E',fg:'#ffffff'},
    {id:'consultant-pro',name:'Consultant Pro',tag:'Word / ATS',bg:'#27476E',fg:'#ffffff'}
  ];
  var t=document.getElementById('vtrack'); if(!t) return;
  function card(d){return '<div class="vcard" style="background:'+d.bg+';color:'+d.fg+'">'+
    '<img src="/img/thumbs/'+d.id+'.png" alt="'+d.name+' CV design" loading="lazy">'+
    '<span class="nm">'+d.name+'</span><span class="tag">'+d.tag+'</span></div>';}
  var html=items.map(card).join('');
  t.innerHTML=html+html; // duplicated for a seamless loop
})();
