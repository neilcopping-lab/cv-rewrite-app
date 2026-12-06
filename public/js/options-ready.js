/* Moved out of options.html so the page works under the content policy (no inline scripts). */
fetch("/api/options/cards",{credentials:"same-origin"}).then(function(r){return r.json()}).then(function(d){if(d&&d.data&&!d.data.ready){document.getElementById("notReady").hidden=false}}).catch(function(){});
